import { onPageDispose, pageOn } from './lifecycle';
import { isDark } from './theme';

function paintSprig(ink: CanvasRenderingContext2D, season: number, dark: boolean): void {
  ink.clearRect(0, 0, ink.canvas.width, ink.canvas.height);
  ink.save();
  ink.scale(2, 2);
  ink.lineCap = 'round';
  ink.strokeStyle = dark ? '#aaaa91' : '#777465';
  ink.globalAlpha = .88;

  function branch(width: number, curve: string): void {
    ink.lineWidth = width;
    ink.stroke(new Path2D(curve));
  }
  function leaf(left: number, top: number, angle: number, length: number, tone: string): void {
    ink.save();
    ink.translate(left, top);
    ink.rotate(angle);
    ink.scale(length / 31, length / 31);
    ink.fillStyle = tone;
    ink.fill(new Path2D('M0 0Q10 -10 31 -1Q15 9 0 0'));
    ink.strokeStyle = '#f9e8ad88';
    branch(.65, 'M1 0Q14 -2 24 -1');
    ink.restore();
  }
  function bloom(left: number, top: number, size: number, turn: number): void {
    ink.save();
    ink.translate(left, top);
    ink.rotate(turn);
    const petals = season === 2 ? 4 : 5;
    ink.fillStyle = ['#ed9eab', '#b7caa0', '#e4a844', '#c05952'][season];
    for (let petal = 0; petal < petals; petal++) {
      ink.beginPath();
      ink.ellipse(0, -size * .57, size * .39, size * .59, 0, 0, Math.PI * 2);
      ink.fill();
      ink.rotate(Math.PI * 2 / petals);
    }
    ink.fillStyle = '#f8da8b';
    ink.beginPath();
    ink.arc(0, 0, size * .32, 0, Math.PI * 2);
    ink.fill();
    ink.restore();
  }

  branch(1.9, 'M116 88Q90 72 65 42Q48 30 15 28');
  branch(1.1, 'M95 72Q68 62 49 65L26 59M79 58Q73 40 75 27L68 14M61 39L48 21M38 30L25 18');
  if (season !== 3) {
    const green = season === 1 ? '#42887c' : '#708372';
    for (const [left, top, turn, length] of [
      [93, 70, -1.45, 39], [73, 48, -.55, 32], [68, 65, 2.6, 40], [55, 35, 3.1, 38],
      [49, 65, -2.8, 29], [76, 34, -.92, 30], [48, 28, -2.12, 21], [88, 68, 2.18, 19],
    ]) leaf(left, top, turn, length, turn > 0 ? '#8a9d78' : green);
  }
  const groups = [[16, 28], [49, 22], [68, 39], [33, 62], [75, 65], [77, 24]];
  if (season === 2) {
    for (const [left, top] of groups) {
      for (let index = 0; index < 4; index++) {
        const turn = index * 2.4 + left;
        bloom(left + Math.cos(turn) * index * 2.7, top + Math.sin(turn) * index * 2.8, 3.7 - index * .28, turn);
      }
    }
  } else if (season === 1) {
    for (let index = 0; index < 7; index++) leaf(13 + index * 7, 27 + index, 1.28 + index * .08, 16 + index * 1.3, '#569279');
  } else {
    groups.forEach(([left, top], index) => {
      bloom(left, top, 7 + index % 3, top / 4);
      bloom(left + 7, top - 9, index % 2 + 3, left);
    });
  }
  ink.restore();
}

function weather(stage: HTMLElement, brush: CanvasRenderingContext2D, season: number, phase: number): void {
  const maple = new Path2D('M0 7L-6 8L-5 5L-11 1L-7 0L-8 -5L-3 -3L0 -12L3 -3L8 -6L7 0L11 1L5 5L6 8Z');
  const cherry = new Path2D('M0 8Q-10 -1 -3 -9L0 -6L3 -9Q10 -1 0 8');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const born = performance.now();
  let frame = 0;
  let settled = false;

  function refresh(): void {
    cancelAnimationFrame(frame);
    if (document.hidden || !stage.isConnected) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 2);
    brush.canvas.width = Math.round(width * ratio);
    brush.canvas.height = Math.round(height * ratio);
    brush.scale(ratio, ratio);
    const count = Math.round([19, 31, 13, 62][season] * Math.min(1, width / 535));

    function paint(now: number): void {
      const progress = settled || reduce.matches ? 1 : Math.min(1, Math.max(0, (now - born) / 5000));
      const elapsed = 5 * progress * (1 - .5 * progress);
      brush.clearRect(0, 0, width, height);
      for (let index = 0; index < count; index++) {
        const angle = (index * 3.874 + phase * .69) % 6.28;
        const size = .44 + (index * 17 % 29) * .017;
        const drift = elapsed * (season === 1 ? -12 : 23) * size;
        const top = 20 + ((index * 93 + 54 + angle * 9 + drift + height) % height);
        const left = width * ((index * .618 + angle * .08 + .3) % 1) + Math.sin(angle + elapsed) * 15 - drift * .51;
        const density = left < width * .48 && top < height * .64 ? .12 : 1;
        const fade = Math.min(1, (height * .76 - top) / 65, (top - 39) / 30);
        if (fade <= 0) continue;
        brush.save();
        brush.globalAlpha = density * .86 * fade;
        brush.translate(left, top);
        brush.rotate(angle + elapsed * .52);
        brush.scale(size * (.85 + .24 * Math.sin(angle + elapsed)), size);
        if (season === 0 || season === 2) {
          brush.fillStyle = season === 0 ? '#ffc2d6' : ['#eb905a', '#ffce71', '#cf6644'][index % 3];
          brush.fill(season === 0 ? cherry : maple);
          if (season === 2) {
            brush.strokeStyle = '#86402a';
            brush.lineWidth = .75;
            brush.beginPath();
            brush.moveTo(0, -6);
            brush.quadraticCurveTo(0, 5, 1.5, 12);
            brush.stroke();
          }
        } else {
          if (season === 1) {
            brush.shadowBlur = 11;
            brush.shadowColor = '#f3ff86';
            brush.globalAlpha *= .64 + .36 * Math.sin(angle + elapsed * 2);
          }
          brush.fillStyle = season === 1 ? '#fbffab' : '#fffafa';
          brush.beginPath();
          brush.arc(0, 0, index % 4 === 0 ? 3.3 : 1.9, 0, Math.PI * 2);
          brush.fill();
        }
        brush.restore();
      }
      settled = progress === 1;
      if (!settled && stage.isConnected) frame = requestAnimationFrame(paint);
    }
    paint(performance.now());
  }

  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(refresh) : null;
  if (resize) resize.observe(stage);
  else pageOn(window, 'resize', refresh);
  pageOn(document, 'visibilitychange', refresh);
  pageOn(reduce, 'change', refresh);
  onPageDispose(() => {
    resize?.disconnect();
    cancelAnimationFrame(frame);
  });
  refresh();
}

export function initSeasonSky(): void {
  const stage = document.querySelector<HTMLElement>('[data-sg-stage]');
  if (!stage || typeof Path2D !== 'function') return;
  const season = Number(stage.dataset.quarter);
  const phase = Number(stage.dataset.phase);
  if (!Number.isInteger(season) || season < 0 || season > 3 || !Number.isInteger(phase)) return;
  const ink = document.querySelector<HTMLCanvasElement>('.sg-season-sprig')?.getContext('2d');
  if (ink) {
    let dark = isDark();
    paintSprig(ink, season, dark);
    const theme = new MutationObserver(() => {
      const next = isDark();
      if (next === dark) return;
      dark = next;
      paintSprig(ink, season, dark);
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    onPageDispose(() => theme.disconnect());
  }
  if (window.SG?.effects === false) return;
  const brush = stage.querySelector<HTMLCanvasElement>('.sg-season-fall')?.getContext('2d');
  if (brush) weather(stage, brush, season, phase);
}
