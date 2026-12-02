import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
const run=promisify(execFile),php=process.argv[2]||'php',dir=await fs.mkdtemp(path.join(os.tmpdir(),'sg-ai-daily-test-'));
let calls=0,bad=false,searchMode='ok';
const searchRequests=[],modelBodies=[],feedRequests=[];
const server=http.createServer(async(req,res)=>{
 if(req.url==='/search'){
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const body=JSON.parse(Buffer.concat(chunks).toString());searchRequests.push({auth:req.headers.authorization,body});
  res.setHeader('Content-Type','application/json');
  if(searchMode==='slow-fail'){await new Promise(resolve=>setTimeout(resolve,3150));res.statusCode=401;res.end(JSON.stringify({error:'unauthorized'}));return;}
  if(searchMode==='fail'||((searchMode==='paper-fail'||searchMode==='paper-empty')&&body.query.includes('研究与论文'))){res.statusCode=401;res.end(JSON.stringify({error:'unauthorized'}));return;}
  res.end(JSON.stringify({results:searchMode==='empty'||(searchMode==='paper-empty'&&body.query.includes('研究与论文'))?[]:[{title:`Search ${body.query.includes('研究与论文')?'Research':'AI'}`,url:`https://search.example/${searchRequests.length}`,content:'Verified search fact',score:0.9}]}));return;
 }
 if(req.url==='/model'){
  calls++;const chunks=[];for await(const chunk of req)chunks.push(chunk);const request=JSON.parse(Buffer.concat(chunks).toString());modelBodies.push(request);
  const content=request.messages?.[1]?.content?.includes('今天的主题：')?{title:'主题日报',desc:'测试导语',notice:'提示',items:[{i:1,titleZh:'搜索候选',summary:'搜索摘要',points:['事实一'],tags:['AI'],minutes:2}]}:{topics:bad?[{theme:'重复',items:[{i:1}]},{theme:'重复',items:[{i:3}]}]:['工具与工作流','模型应用','开放研究','无效'].map((theme,n)=>({theme,title:theme,desc:'Fixture description',items:n===3?[{i:999,url:'https://untrusted.invalid'}]:(searchMode==='paper-fail'||searchMode==='paper-empty'?[{i:1,summary:'Search selected'},{i:2,summary:'RSS selected'}]:[{i:1,summary:'A'},{i:3,summary:'B'}])}))};
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(content)}}]}));return;
 }
 if(req.url.includes('/feed/')){
  feedRequests.push(req.url);res.setHeader('Content-Type','application/rss+xml');
  res.end(`<rss><channel><item><title>Source ${req.url}</title><link>https://example.com${req.url}</link><description>Source fact</description><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`);return;
 }
 res.statusCode=404;res.end('not found');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
const invoke=async(mode,cache=dir)=>{await fs.mkdir(cache,{recursive:true});const r=await run(php,[path.join(import.meta.dirname,'test-ai-fixture.php'),mode,base,cache],{timeout:20000});assert.equal(r.stderr,'');return JSON.parse(r.stdout)};
try{
 const first=await invoke('daily-page');assert.equal(first.count,0);assert.ok(first.elapsed<.2);assert.equal(calls,1);console.log('PASS automatic theme batch starts after the homepage response');
 const second=await invoke('daily-generate');assert.equal(second.issues.length,3);assert.equal(calls,1);assert.equal(new Set(second.issues.map(i=>i.theme)).size,3);assert.ok(second.issues.every(i=>i.items.every(p=>p.url.startsWith('https://example.com/'))));console.log('PASS daily cache avoids repeat calls and accepts only trusted candidate links');
 const history=await invoke('daily-history');assert.equal(history.dates.length,3);assert.equal(new Set(history.dates).size,3);assert.equal(history.count,9);console.log('PASS history contains distinct real generation dates and groups each day’s themes');
 const before=await fs.readFile(second.file,'utf8');bad=true;const invalid=await invoke('daily-force');assert.equal(invalid.issues.length,0);assert.equal(invalid.saved.length,3);assert.equal(await fs.readFile(second.file,'utf8'),before);console.log('PASS malformed or duplicate model themes preserve the last successful edition');bad=false;
 const priorSearch=searchRequests.length,priorFeeds=feedRequests.length,priorModel=calls;
 const searched=await invoke('daily-search',path.join(dir,'search-success'));
 assert.equal(searched.issues.length,3);assert.equal(searchRequests.length-priorSearch,2);assert.ok(searchRequests.slice(-2).every(x=>x.auth==='Bearer fixture-shared-search-key'));
 assert.ok(searchRequests.slice(-2).some(x=>/alpha.*beta.*gamma/.test(x.body.query)));assert.equal(feedRequests.length,priorFeeds);
 assert.ok(modelBodies.at(-1).messages[1].content.includes('Search AI'));assert.ok(searched.issues.every(i=>i.items.every(p=>p.url.startsWith('https://search.example/'))));assert.equal(calls,priorModel+1);
 console.log('PASS shared Tavily credentials/search results become trusted daily candidates before RSS');
 const manualSearchStart=searchRequests.length,manualFeedsStart=feedRequests.length;const manual=await invoke('manual-search',path.join(dir,'manual-search'));
 assert.ok(manual.issue);assert.equal(manual.issue.items[0].url.startsWith('https://search.example/'),true);assert.equal(manual.issue.items[0].source,'web');assert.equal(searchRequests.length-manualSearchStart,2);assert.equal(feedRequests.length,manualFeedsStart);assert.ok(searchRequests.slice(-2).every(x=>x.body.query.includes('气候模型')));
 console.log('PASS manual topic editions search first and retain validated candidate URLs');
 const onlyFeeds=feedRequests.length,onlySearches=searchRequests.length;const searchOnly=await invoke('daily-search-only',path.join(dir,'search-only'));assert.equal(searchOnly.issues.length,3);assert.equal(feedRequests.length,onlyFeeds);assert.equal(searchRequests.length-onlySearches,2);console.log('PASS Tavily-only configuration works without RSS feeds');
  for(const mode of ['paper-fail','paper-empty']){
   searchMode=mode;const feedsBefore=feedRequests.length;const partial=await invoke('daily-search',path.join(dir,`partial-${mode}`));
   const items=partial.issues.flatMap(issue=>issue.items);assert.ok(items.some(item=>item.source==='web'&&item.url.startsWith('https://search.example/')));assert.ok(items.some(item=>item.source!=='web'&&item.url.startsWith('https://example.com/')));assert.equal(feedRequests.length-feedsBefore,2);
   console.log(`PASS ${mode} falls back only the missing lane to RSS`);
  }
  searchMode='fail';const failedFeeds=feedRequests.length;const failed=await invoke('daily-search',path.join(dir,'search-failure'));
 assert.equal(failed.issues.length,3);assert.ok(failed.issues.every(i=>i.items.every(p=>p.url.startsWith('https://example.com/'))));assert.equal(feedRequests.length-failedFeeds,4);
 console.log('PASS Tavily authentication failure falls back to RSS candidates');
 searchMode='empty';const empty=await invoke('daily-search',path.join(dir,'search-empty'));
 assert.equal(empty.issues.length,3);assert.ok(empty.issues.every(i=>i.items.every(p=>p.url.startsWith('https://example.com/'))));
 console.log('PASS empty Tavily results fall back to RSS candidates');
 searchMode='slow-fail';const slowFeeds=feedRequests.length,slowCache=path.join(dir,'slow-search');
 const queued=await invoke('daily-search-queued',slowCache);assert.ok(queued.elapsed<.2);
 assert.equal(feedRequests.length-slowFeeds,4,'slow search must leave a fresh RSS fallback budget');
 const latest=(await fs.readdir(slowCache)).find(name=>name.endsWith('-latest.json'));assert.ok(latest);
 assert.equal(JSON.parse(await fs.readFile(path.join(slowCache,latest),'utf8')).issues.length,3);
 console.log('PASS slow searches preserve post-response RSS fallback within the job deadline');
 const legacyPrefix='soraglass-daily-'+createHash('sha256').update(['custom',base+'/model','fixture',2,base+'/feed/a,'+base+'/feed/b',base+'/feed/c,'+base+'/feed/d','alpha,beta,gamma'].join('|')).digest('hex').slice(0,20)+'-';
 const upgradeCache=path.join(dir,'upgrade-cache');await fs.mkdir(upgradeCache);
 const legacyBundle=JSON.stringify({date:second.issues[0].date,issues:second.issues});
 await fs.writeFile(path.join(upgradeCache,legacyPrefix+'latest.json'),legacyBundle);
 await fs.writeFile(path.join(upgradeCache,legacyPrefix+second.issues[0].date.replaceAll('.','')+'.json'),legacyBundle);
 const beforeUpgradeCalls=calls,upgrade=await invoke('daily-search-read',upgradeCache);
 assert.deepEqual(upgrade.saved,second.issues,'enabling search must retain the previous successful edition');
 assert.equal(upgrade.history.length,3);assert.equal(calls,beforeUpgradeCalls);
 assert.ok(path.basename(second.file).startsWith(legacyPrefix),'RSS-only caches keep their pre-upgrade names');
 console.log('PASS enabling search retains the pre-upgrade RSS edition and its history');
}finally{
 await new Promise(r=>server.close(r));assert.ok(path.resolve(dir).startsWith(path.resolve(os.tmpdir())+path.sep+'sg-ai-daily-test-'));await fs.rm(dir,{recursive:true,force:true});
}
