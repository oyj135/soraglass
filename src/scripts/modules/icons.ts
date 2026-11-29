/**
 * iconfont 图标占位（第九十九轮，2026-11-28）。
 *
 * 语义/社交图标（sg_icon_color / sg_social_svg）的 <use href="#icon-*"> 引用
 * header.php 里 4 个 async iconfont CDN 脚本注入的 <symbol>：脚本未执行完或
 * CDN 不可达时 use 渲染为空，此前图标位留白（布局不塌但难看）。
 * 这里给「symbol 还没落位」的 svg 挂 .sg-ci--pending / .sg-si--pending，
 * CSS 画一枚呼吸的软焦光点（effects.css）；MutationObserver 监听 body 注入
 * （注入的正是 <svg> 符号表）与 PJAX 换页（#sg-main 替换），rAF 防抖后复查，
 * symbol 落位即摘类。CDN 彻底不可达则光点常驻——不留白。
 *
 * 只认 href^="#icon-"：本地自绘 sprite（#sg-ico-*，恒在）与功能线条图标
 * （sg_icon 内联 path）不受影响。
 */
export function initIcons(): void {
  let raf = 0;
  const recheck = (): void => {
    raf = 0;
    document.querySelectorAll<SVGUseElement>('use[href^="#icon-"]').forEach((use) => {
      const svg = use.ownerSVGElement;
      if (!svg) return;
      const id = (use.getAttribute('href') || '').slice(1);
      svg.classList.toggle('sg-ci--pending', !document.getElementById(id));
    });
  };
  const queue = (): void => {
    if (raf) return;
    raf = requestAnimationFrame(recheck);
  };
  queue();
  new MutationObserver((muts) => {
    for (const mut of muts) {
      for (const node of mut.addedNodes) {
        if (!(node instanceof Element)) continue;
        /* symbol 表本身是 <svg>；部分注入器只吐 <symbol>；PJAX 换页整块替换 #sg-main */
        const tag = node.tagName.toLowerCase();
        if (tag === 'svg' || tag === 'symbol' || node.querySelector('svg, symbol')) {
          queue();
          return;
        }
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
}
