import { onPageDispose } from './lifecycle';

/**
 * 全站懒加载（2026-11-17，对齐 Fomalhaut post_lazyload.js + vanilla-lazyload 链路）。
 *
 * PHP 侧把真实地址写进 data-lazy-src，src 恒为 1px 透明 GIF；这里用
 * IntersectionObserver 在图片接近视口时才换装 —— 画廊一次几十张缩略图
 * 不再全部随页面下载，减少负载。加载完成加 .is-lazy-in 淡入（源站 coverIn 同观感）。
 * 动态插入的节点（画廊「加载更多」/ 搜索结果）由 MutationObserver 自动接管。
 */
export function initLazyload(): void {
  const swap = (img: HTMLImageElement): void => {
    const real = img.dataset.lazySrc ?? '';
    if (!real) return;
    /* 源站 lazyload blur 语义（2026-11-25）：
       未加载 = [data-lazy-src] 上的 blur(8px) 占位，覆盖「进入视口 → 真图解码完成」整段；
       加载成功 = 加 .is-lazy-in → 淡入 + 移除 data-lazy-src → 模糊归零；
       加载失败 = 加 .is-error → 模糊归零，不留一团糊（源站 .error 同款）。
       关键：data-lazy-src 不能在换装时就移除 —— 那样模糊会在「刚发出请求」时消失，
       真图还没到就露出空白，正是要治的病。与源站一致，保留到 load/error 才清。
       监听常驻且幂等（2026-11-29）：once 监听会被「抢跑的 load」消费掉（占位 GIF 的
       load 迟到、看门狗中止后换回 GIF 的 load），真图 load 再来时无人收尾 →
       模糊与玻璃占位永久留在已解码的真图上。常驻后任何一次真图 load 都能收尾，
       看门狗止损后的重试写回也靠同一条监听摘掉错误态。 */
    const settle = (): void => {
      if (img.classList.contains('is-lazy-in')) return;
      /* 看门狗中止悬住请求后会换回 1px GIF，那次 load 不算真图到位：
         保留错误态与容器上的玻璃模糊占位。 */
      if (img.currentSrc.startsWith('data:')) return;
      /* Chromium 对 404 的图在 error 之后还会补发一次 load：没解出像素不算成功 */
      if (img.naturalWidth === 0) return;
      img.classList.remove('is-error');
      img.classList.add('is-lazy-in');
      img.removeAttribute('data-lazy-src');
    };
    const fail = (): void => {
      if (img.classList.contains('is-lazy-in')) return;
      /* 画廊缩略图失败时 gallery.ts 会把原图地址写回 data-lazy-src 重试；
         此时属性已变（≠ real），不急着定死错误态，等下一次 load 收尾。 */
      if ((img.dataset.lazySrc ?? '') !== real) return;
      if (img.currentSrc.startsWith('data:')) return;
      img.classList.add('is-error');
      img.removeAttribute('data-lazy-src');
    };
    img.addEventListener('load', settle);
    img.addEventListener('error', fail);
    /* 真图在挂监听前就解码完（缓存命中 / 上游直接写了真 src）：load 已派发过，
       不会再有第二次 —— 换装时立即收尾，否则模糊态永久残留。 */
    if (img.complete && img.naturalWidth > 0 && !img.currentSrc.startsWith('data:')) settle();
    else img.src = real;
  };

  if (!('IntersectionObserver' in window)) {
    /* 老浏览器兜底：直接加载，不卡住内容 */
    document.querySelectorAll<HTMLImageElement>('img[data-lazy-src]').forEach(swap);
    return;
  }

  const io = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      swap(entry.target as HTMLImageElement);
    }
  }, { rootMargin: '300px 0px', threshold: 0 });

  const scan = (scope: ParentNode = document): void => {
    scope.querySelectorAll('img[data-lazy-src]').forEach((el) => io.observe(el));
  };
  scan();

  const mo = new MutationObserver((muts) => {
    for (const mut of muts) {
      mut.addedNodes.forEach((n) => { if (n instanceof HTMLElement) scan(n); });
    }
  });
  mo.observe(document.body, { childList: true, subtree: true });
  onPageDispose(() => { io.disconnect(); mo.disconnect(); });
}
