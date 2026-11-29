/**
 * 碎语时间轴：标签筛选 / 正倒序 / 长文展开。
 *
 * 全部在已渲染的 DOM 上做，不发请求。
 * DOM 契约（见 partials/notes-stream.php）：
 *   根      [data-sg-notes]
 *   年份组  [data-sg-tl-month] > [data-sg-tl-items] > [data-sg-tl-item][data-ts][data-tag]
 *   标签    [data-sg-notes-tag="标签名"]（空串 = 全部）
 *   排序    [data-sg-notes-sort="desc|asc"]
 *   空态    [data-sg-notes-empty]
 */

const HIDDEN = 'sg-filtered-out';

type Month = {
  section: HTMLElement;
  items: HTMLElement[];
};

export function initNotes(): void {
  const root = document.querySelector<HTMLElement>('[data-sg-notes]');
  if (!root) return;

  const months: Month[] = Array.from(root.querySelectorAll<HTMLElement>('[data-sg-tl-month]')).map((section) => ({
    section,
    items: Array.from(section.querySelectorAll<HTMLElement>('[data-sg-tl-item]')),
  }));
  const items = months.flatMap((month) => month.items);
  if (!items.length) return;

  /* ---------- 瀑布流接管（2026-11-29） ----------
   * 行优先栅格的行高由该行最高卡片决定：一行里只要有一张带大图的卡片，
   * 同排两张短卡下方就空出一大片。接管方式是给容器加 .is-masonry（4px 细行），
   * 再把每条按「当前最矮的那一列」显式落位（grid-column + grid-row 起止），
   * 列高因此始终贴齐 —— 交给 grid-auto-flow: dense 做不到，它是按行扫描，
   * 实测三列仍有 193px 落差。
   * 卡片在 align-items: start 下高度只由内容与列宽决定，不被跨行数影响，
   * 量到的高度就是最终高度，不会来回跳。 */
  const grid = root.querySelector<HTMLElement>('[data-sg-tl-items]');
  const ROW = 4;
  let lastWidth = 0;
  let resizeTimer = 0;

  const remeasure = (): void => {
    if (!grid) return;
    const style = getComputedStyle(grid);
    const gap = parseFloat(style.columnGap) || 16;
    const cols = Math.max(1, style.gridTemplateColumns.split(' ').filter(Boolean).length);
    const used = new Array<number>(cols).fill(0);

    /* 现查现排：卡片数量不会变，但查询比闭包里的旧数组更抗「结构被外部改动」 */
    const list = Array.from(grid.querySelectorAll<HTMLElement>('[data-sg-tl-item]'));
    list.forEach((el) => {
      /* 被标签筛掉的卡片量不到高度，清掉落位，等它重新出现再排 */
      if (el.offsetParent === null) {
        el.style.removeProperty('grid-column');
        el.style.removeProperty('grid-row');
        return;
      }
      const span = Math.max(1, Math.ceil((el.getBoundingClientRect().height + gap) / ROW));
      const col = used.indexOf(Math.min(...used));
      el.style.gridColumn = String(col + 1);
      el.style.gridRow = `${used[col] + 1} / span ${span}`;
      used[col] += span;
    });
  };

  if (grid) {
    grid.classList.add('is-masonry');
    remeasure();
    lastWidth = grid.clientWidth;
    /* 列宽变了（换行/旋转屏幕）高度才会变；自身高度变化不重排，免得自激 */
    new ResizeObserver(() => {
      if (!grid || Math.abs(grid.clientWidth - lastWidth) < 2) return;
      lastWidth = grid.clientWidth;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(remeasure, 80);
    }).observe(grid);
    /* 字体换入后行高会变，补量一次 */
    document.fonts?.ready.then(remeasure).catch(() => undefined);
  }

  const tags = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-sg-notes-tag]'));
  const sorts = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-sg-notes-sort]'));
  const empty = root.querySelector<HTMLElement>('[data-sg-notes-empty]');

  let activeTag = '';
  let dir: 'desc' | 'asc' = 'desc';

  const apply = (): void => {
    let shown = 0;

    items.forEach((el) => {
      const hit = activeTag === '' || (el.dataset.tag ?? '') === activeTag;
      el.classList.toggle(HIDDEN, !hit);
      if (hit) shown += 1;
    });

    months.forEach((month) => {
      const visible = month.items.some((el) => !el.classList.contains(HIDDEN));
      month.section.classList.toggle('is-empty', !visible);
    });

    if (empty) empty.hidden = shown > 0;

    /* 显隐变化后跨度要重算：刚露出来的卡片此前没量过高 */
    remeasure();
  };

  /* 排序：先排每个月的条目，再按「该月最新的那条」重排月份块 */
  const sort = (): void => {
    const sign = dir === 'asc' ? 1 : -1;

    months.forEach((month) => {
      const list = month.section.querySelector<HTMLElement>('[data-sg-tl-items]');
      if (!list) return;
      month.items
        .slice()
        .sort((a, b) => sign * (Number(a.dataset.ts ?? 0) - Number(b.dataset.ts ?? 0)))
        .forEach((el) => list.appendChild(el));
    });

    const anchor = (month: Month): number =>
      Math.max(...month.items.map((el) => Number(el.dataset.ts ?? 0)));

    const wrap = months[0]?.section.parentElement;
    if (wrap) {
      months
        .slice()
        .sort((a, b) => sign * (anchor(a) - anchor(b)))
        .forEach((month) => wrap.appendChild(month.section));
    }
  };

  tags.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTag = btn.dataset.sgNotesTag ?? '';
      tags.forEach((other) => other.classList.toggle('is-active', other === btn));
      apply();
    });
  });

  sorts.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.sgNotesSort === 'asc' ? 'asc' : 'desc';
      if (next === dir) return;
      dir = next;
      sorts.forEach((other) => {
        const on = other === btn;
        other.classList.toggle('is-active', on);
        other.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      sort();
      apply();
    });
  });

  /* 长文：超过 10 行才显示展开按钮，点一下展开，不跳转 */
  root.querySelectorAll<HTMLElement>('.sg-moment-bubble').forEach((el) => {
    const expandable = (): boolean => el.scrollHeight - el.clientHeight > 4;
    if (expandable()) {
      el.classList.add('is-clampable');
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('title', '展开全文');
    }
    const toggle = (): void => {
      if (!el.classList.contains('is-clampable')) return;
      const open = el.classList.toggle('is-expanded');
      el.setAttribute('title', open ? '收起' : '展开全文');
      /* 展开/收起会改变卡片高度，跨度不跟着改就会被下一张压住 */
      remeasure();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggle();
      }
    });
  });
}
