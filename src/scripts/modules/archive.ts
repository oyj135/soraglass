import { pageOn } from './lifecycle';

export function initArchive(): void {
  const years = document.querySelector<HTMLElement>('.sg-archives-years');
  const selected = years?.querySelector<HTMLElement>('[aria-current]');
  if (!years || !selected) return;

  const revealYear = (): void => {
    years.scrollLeft = selected.offsetLeft - (years.clientWidth - selected.offsetWidth) / 2;
    years.scrollTop = selected.offsetTop - (years.clientHeight - selected.offsetHeight) / 2;
  };
  revealYear();
  pageOn(window, 'resize', revealYear);
}
