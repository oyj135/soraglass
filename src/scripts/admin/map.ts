import { selected, type Field } from './fields';

// 首页示意图只同步可见文案和壁纸缩略图，不另外请求用户输入的图片地址。
export function initMap(root: HTMLElement, fieldFor: (key: string) => Field) {
  const value = (key: string) => selected(fieldFor(key).controls)?.value.trim() ?? '';
  const model = root.querySelector<HTMLElement>('.model')!;
  const background = model.querySelector<HTMLButtonElement>('.background')!;
  const image = background.querySelector('img')!;
  const day = root.querySelector<HTMLButtonElement>('#sg-day')!;
  const night = root.querySelector<HTMLButtonElement>('#sg-night')!;
  const daylight = image.src;
  const moonlight = image.dataset.night!;
  const lightThumb = fieldFor('sgBgLight').block.querySelector('img');
  const darkThumb = fieldFor('sgBgDark').block.querySelector('img');
  const subtitle = model.dataset.description?.split(/\r?\n/).map(line => line.trim()).find(Boolean);
  const posterNames: Record<string, string> = { album: '光影画廊', post: '最新文章', custom: '自定义宽幅卡' };
  model.style.setProperty('--sg-night', `url(${JSON.stringify(moonlight)})`);

  function refreshWallpaper() {
    const dark = background.dataset.jump === 'sgBgDark';
    const thumb = dark ? darkThumb : lightThumb;
    const src = thumb?.complete && thumb.naturalWidth ? thumb.src : (dark ? moonlight : daylight);
    if (image.src !== src) image.src = src;
  }

  function setMode(dark: boolean) {
    day.setAttribute('aria-pressed', String(!dark));
    night.setAttribute('aria-pressed', String(dark));
    background.dataset.jump = dark ? 'sgBgDark' : 'sgBgLight';
    background.setAttribute('aria-label', dark ? '设置夜间壁纸' : '设置日间壁纸');
    refreshWallpaper();
  }
  day.onclick = () => setMode(false);
  night.onclick = () => setMode(true);
  for (const thumb of [lightThumb, darkThumb]) {
    thumb?.addEventListener('load', refreshWallpaper);
    thumb?.addEventListener('error', refreshWallpaper);
  }

  function render(line: string) {
    const prefix = value('sgNavTitle') || model.dataset.title || '站点名称';
    const suffix = value('sgNavAfter') || '空璃';
    model.querySelector('.mini-nav b')!.textContent = `${prefix} ${value('sgNavSuffix') || 'の'} ${suffix}`;
    model.querySelector('.hero-title')!.textContent = value('sgFrontTitle') || `${prefix} · ${suffix}`;
    model.querySelector('.hero-type')!.textContent = line || subtitle || '站点副标题';
    model.querySelector('.mini-author span')!.textContent = value('sgAuthorName') || '博主';
    model.querySelector('.mini-author small')!.textContent = value('sgAuthorStatus');
    model.querySelector('.mini-album')!.textContent = posterNames[value('sgPosterMode')] || '宽幅卡';
  }

  function focus(key: string) {
    if (key === 'sgBgDark' || key === 'sgBgLight') setMode(key === 'sgBgDark');
    for (const button of model.querySelectorAll<HTMLButtonElement>('[data-jump]')) {
      button.classList.toggle('current', button.dataset.jump === key);
    }
  }

  setMode(false);
  render('');
  return { focus, render, refreshWallpaper };
}
