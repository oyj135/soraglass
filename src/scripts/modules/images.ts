/**
 * 全站图片「底片未显影」状态（第九十九轮，2026-11-28，对齐源站 lazyload blur 观感）。
 *
 * 源站配方（hexo-theme-fomalhaut）：post_lazyload.js 把所有 <img> 改写成
 * 「1×1 白 GIF 占位 + data-lazy-src=真图」，CSS 对未加载态 filter: blur(8px)，
 * vanilla-lazyload 加载完挂 .loaded、失败挂 .error——图片没到位时是一团圆糊而非空白。
 *
 * Soraglass 画廊与友链走同款链路（img[data-lazy-src]，lazyload.ts 状态机）；其余图
 * （封面/头像/碎语配图/正文配图）是原生 loading=lazy 直 src，
 * 加载期无像素可画，此前只能空白。这里用 document 捕获监听在 load/error 时
 * 给 CSS 的模糊态收尾（挂 .sg-img-loaded / .sg-img-error）：
 * - 捕获监听挂在 document 上，PJAX 换页与动态插入的图天然生效，不需要额外 observer；
 * - data-lazy-src 的图不参与（画廊状态机自己管，且 1px 占位 gif 的 load 不算真图到位）；
 * - 初始扫描补登记「JS 跑起来时已解码完」的缓存图（error 先于 boot 发生的也在此兜住）。
 *
 * 配套 CSS：effects.css「底片未显影」段（img 占位底 + blur，类名归零）。
 */
export function initImages(): void {
  document.addEventListener('load', (event) => {
    if (!(event.target instanceof HTMLImageElement)) return;
    if (event.target.hasAttribute('data-lazy-src')) return;
    /* Chromium 对 404 的图在 error 之后还会补发一次 load（实测 78ms 后），
       按解码结果判定：没解出像素的 load 不算加载成功。 */
    if (event.target.naturalWidth === 0) return;
    event.target.classList.add('sg-img-loaded');
  }, true);
  document.addEventListener('error', (event) => {
    if (!(event.target instanceof HTMLImageElement)) return;
    if (event.target.hasAttribute('data-lazy-src')) return;
    event.target.classList.add('sg-img-error');
  }, true);
  document.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    if (img.hasAttribute('data-lazy-src')) return;
    if (img.complete && img.naturalWidth > 0) {
      img.classList.add('sg-img-loaded');
    } else if (img.complete && img.getAttribute('src')) {
      /* load/error 都发生在 boot 之前：坏图此刻 complete=true、naturalWidth=0 */
      img.classList.add('sg-img-error');
    }
  });
}
