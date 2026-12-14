import { onPageDispose, pageOn } from './lifecycle';
import { isDark } from './theme';

export type RiverPainting = {
  capture: () => HTMLCanvasElement;
  preview: (before: HTMLCanvasElement, phase: number, year: number, amount: number) => void;
  transition: (phase: number, year: number, duration?: number) => Promise<void>;
  paint: (phase: number, year: number) => void;
  cancel: () => void;
};

type Paint = string | CanvasGradient;
type Brush = CanvasRenderingContext2D;
type Random = () => number;
const paintings = new WeakMap<HTMLElement, RiverPainting>();
const turn = Math.PI * 2;
const clamp = (amount: number): number => Math.max(0, Math.min(1, amount));
const blend = (from: number, to: number, amount: number): number => from + (to - from) * amount;
const quarterOf = (phase: number): number => Math.floor(((phase % 24 + 24) % 24) / 6);
const sheet = (width: number, height: number): HTMLCanvasElement => {
  const drawing = document.createElement('canvas');
  drawing.width = Math.round(width);
  drawing.height = Math.round(height);
  return drawing;
};
function randomFrom(seed: number): Random {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function mix(first: string, second: string, amount: number): string {
  const shade = (offset: number): string => Math.round(blend(parseInt(first.slice(offset, offset + 2), 16), parseInt(second.slice(offset, offset + 2), 16), amount)).toString(16).padStart(2, '0');
  return `#${shade(1)}${shade(3)}${shade(5)}`;
}
function tools(brush: Brush) {
  const route = (points: number[][]): void => {
    brush.beginPath();
    brush.moveTo(points[0][0], points[0][1]);
    for (const vertex of points.slice(1)) {
      if (vertex.length === 2) brush.lineTo(vertex[0], vertex[1]);
      if (vertex.length === 4) brush.quadraticCurveTo(vertex[0], vertex[1], vertex[2], vertex[3]);
      if (vertex.length === 6) brush.bezierCurveTo(vertex[0], vertex[1], vertex[2], vertex[3], vertex[4], vertex[5]);
    }
  };
  const shape = (color: Paint, ...points: number[][]): void => {
    route(points); brush.fillStyle = color; brush.fill();
  };
  const line = (color: Paint, thick: number, ...points: number[][]): void => {
    route(points); brush.strokeStyle = color; brush.lineWidth = thick; brush.stroke();
  };
  const spot = (color: Paint, across: number, down: number, horizontal: number, vertical = horizontal, angle = 0): void => {
    brush.beginPath(); brush.ellipse(across, down, Math.max(0, horizontal), Math.max(0, vertical), angle, 0, turn);
    brush.fillStyle = color; brush.fill();
  };
  const rect = (color: Paint, across: number, down: number, width: number, height: number): void => {
    brush.fillStyle = color; brush.fillRect(across, down, width, height);
  };
  const gradient = (top: number, bottom: number, ...colors: string[]): CanvasGradient => {
    const paint = brush.createLinearGradient(0, top, 0, bottom);
    colors.forEach((color, index) => paint.addColorStop(index / (colors.length - 1), color));
    return paint;
  };
  const halo = (across: number, down: number, radius: number, inner: string, outer: string): void => {
    const paint = brush.createRadialGradient(across, down, 0, across, down, radius);
    paint.addColorStop(0, inner); paint.addColorStop(1, outer);
    rect(paint, across - radius, down - radius, radius * 2, radius * 2);
  };
  return { shape, line, spot, rect, gradient, halo };
}
const schemes = [
  ['#b1cfc6', '#ffe3cb', '#fff1d5', '#95b8a4', '#417b78', '#205951', '#f7aa9c', '#fff0da', '#bd6d69', '#784242'],
  ['#689fb3', '#fbdca7', '#fff7c5', '#7cb2a1', '#256e67', '#12434e', '#9bbc57', '#cce781', '#597f43', '#29594a'],
  ['#97b8b0', '#ffcb98', '#fff2bf', '#8aa59a', '#28696a', '#174550', '#e68537', '#ffd274', '#bc4c24', '#8d2a1f'],
  ['#9ab2c7', '#f7d6bf', '#fcf4df', '#93adb6', '#3e677e', '#243e52', '#bd5338', '#fff5eb', '#942d1d', '#4e3838'],
];

function paperGrain(target: HTMLCanvasElement): void {
  const brush = target.getContext('2d')!;
  const random = randomFrom(315);
  const image = brush.createImageData(target.width, target.height);
  for (let cursor = 0; cursor < image.data.length; cursor += 4) {
    const value = random() * 255;
    image.data[cursor] = value;
    image.data[cursor + 1] = value * .98;
    image.data[cursor + 2] = value * .91;
    image.data[cursor + 3] = 10;
  }
  brush.putImageData(image, 0, 0);
}
function heron(brush: Brush, across: number, down: number, scale: number, turnBack = false): void {
  const { line, spot, shape } = tools(brush);
  brush.save(); brush.translate(across, down); brush.scale(turnBack ? -scale : scale, scale);
  line('#423831', 1.2, [-2, -17], [-2, -8], [-1, 0]); line('#584236', 1.1, [0, -17], [3, -11], [1.8, 0]);
  shape('#f4f4e6', [-10, -17], [-4, -25, 7, -24, 7, -20], [9, -16, 2, -13, -4, -16]);
  shape('#c3cac0', [-9, -17], [-4, -21, 1, -22, 4, -19], [3, -17, -3, -16, -9, -17]);
  line('#fff8e7', 2.9, [5, -18], [9, -22, 2, -29, 8, -31], [9, -32, 10, -31, 11, -31]);
  spot('#fffbed', 10, -31, 3.6, 1.95, -.08);
  line('#fffbed', .63, [9, -32], [6, -33, 5, -32]); spot('#251c16', 11, -31.4, .55);
  shape('#d98834', [12, -31.8], [20, -31.2], [12.5, -30.2]); brush.restore();
}
function lotus(brush: Brush, across: number, down: number, size: number, random: Random): void {
  const { line, spot, shape } = tools(brush);
  brush.save(); brush.translate(across, down); brush.scale(size, size);
  line('#427458', 2, [0, 4], [0, -14, -3, -19, -1, -41]);
  for (let step = 0; step < 13; step++) {
    const angle = (random() - .5) * (1.5 + step * .1);
    const length = 17 + random() * 6;
    brush.save(); brush.translate(-1, -36); brush.rotate(angle);
    shape(['#f6a698', '#f69b97', '#ffd2bc', '#ffe2cd', '#ed807e'][step % 5], [0, 1], [-8, -6, -3, -12, 0, -length], [5, -13, 7, -7, 0, 1]);
    line('#fff4e3a6', .65, [0, 0], [-3, -9, 0, -length]); brush.restore();
  }
  spot('#e9d365', -2, -36, 2, 1); brush.restore();
}
function blossom(brush: Brush, across: number, down: number, size: number, tint: string, angle: number): void {
  const { spot } = tools(brush);
  for (let petal = 0; petal < 5; petal++) {
    const phase = angle + petal * turn / 5;
    spot(tint, across + Math.cos(phase) * size * .66, down + Math.sin(phase) * size * .66, size * .78, size * .57, phase);
  }
  spot('#daa24e', across, down, size * .34);
}
function reedBed(brush: Brush, across: number, down: number, scale: number, count: number, random: Random, tones: string[], winter = false): void {
  const { line, shape } = tools(brush);
  brush.save(); brush.translate(across, down); brush.scale(scale, scale);
  for (let stalk = 0; stalk < count; stalk++) {
    const base = random() * 156 - 78, tall = 24 + random() * 74, wind = -8 - random() * 32;
    const end = base + wind, tone = tones[Math.floor(random() * tones.length)];
    const tuft = winter ? '#f4e3cc' : random() < .5 ? '#f6dca6' : '#faeccd';
    line(tone, .45 + random() * .8, [base, 12], [base + 2, -tall * .66, end, -tall]);
    if (random() < .46) {
      const slope = .54 + random() * .69;
      for (let strand = 0; strand < 21; strand++) {
        const distance = random() * 20, flank = random() * 6 - 3;
        line(tuft + 'a6', random() + .5, [end - distance * .74, -tall - distance * slope * .72], [end - distance - 4, -tall - distance * slope + flank - 3]);
      }
    }
    for (let leaf = 0; leaf < 3; leaf++) {
      const reach = (random() - .7) * 60, midpoint = base + wind * .17, level = -random() * tall * .46;
      shape(tone, [base, 0], [midpoint, level - 20, base + reach, level - 24], [midpoint + 3, level - 17, base, 4]);
    }
  }
  brush.restore();
}

export function seasonRiver(stage: HTMLElement): RiverPainting | null {
  const prior = paintings.get(stage);
  if (prior) return prior;
  const painting = stage.querySelector<HTMLCanvasElement>('.sg-season-painting');
  const canvas = painting?.getContext('2d');
  if (!painting || !canvas) return null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const height = 600, horizon = 370;
  let width = 1000, ratio = 1, compact = 1, dark = isDark(), disposed = false;
  let grain = sheet(1, 1), frame = 0, finish: (() => void) | undefined;
  let targetPhase = Number(stage.dataset.phase) || 0, targetYear = Number(stage.dataset.year) || 2026;
  const cache = new Map<string, HTMLCanvasElement>();
  const palette = (phase: number, year: number): string[] => {
    const season = quarterOf(phase), fields = schemes[season];
    const evening = ['#0a253b', '#426776', '#d9e1c3', '#416078', '#21465a', '#0a2032'];
    return fields.map((color, step) => {
      if (step > 5) return dark ? mix(color, '#111827', .34) : color;
      const hue = mix(color, schemes[(season + 1) % 4][step], (phase % 6) * .048);
      return dark ? mix(hue, evening[step], .89) : mix(hue, ['#b28c93', '#fbac74', '#fbd992', '#958f89', '#476372', '#182f48'][step], (year % 7) * .009);
    });
  };
  const cancel = (): void => {
    cancelAnimationFrame(frame); frame = 0;
    const resolve = finish; finish = undefined; resolve?.();
  };
  const paperBoat = (): void => {
    const boat = stage.querySelector<HTMLCanvasElement>('.sg-river-boat canvas');
    const brush = boat?.getContext('2d');
    if (!boat || !brush) return;
    boat.width = 660; boat.height = 330; brush.scale(3, 3);
    const { line, spot, shape, gradient } = tools(brush);
    spot('#12363445', 110, 89, 76, 4.7);
    for (let wave = 0; wave < 4; wave++) {
      const spread = wave * 12;
      line('#ffefd0b5', 1, [46 - spread, 90 + wave], [64, 96 + wave * 4, 128, 95 + wave * 3, 163 + spread, 87 + wave], [167 + spread, 86 + wave, 152 + spread, 86 + wave]);
    }
    shape('#956447', [14, 40], [106, 50], [207, 34], [147, 85], [71, 84]);
    shape('#ab7650', [57, 68], [122, 9], [170, 66]);
    shape(gradient(4, 74, '#fffcde', '#fcdda3'), [57, 67], [111, 4], [120, 66]);
    shape('#c6925d', [111, 4], [153, 66], [117, 65]);
    shape('#f7e4ba', [111, 4], [139, 64], [164, 64]);
    shape(gradient(30, 83, '#fffbe0', '#f1c98a'), [12, 39], [146, 73], [150, 84], [64, 85]);
    shape('#d3a172', [12, 39], [80, 84], [64, 85]);
    shape('#ab6c4b', [93, 85], [108, 62], [209, 34], [146, 85]);
    shape(gradient(26, 92, '#fffef0', '#fff3d3', '#f9daa0'), [209, 33], [151, 85], [70, 85]);
    line('#fff7dc', 1.5, [12, 39], [96, 60]); line('#fffdec', 1.4, [76, 83], [209, 33]);
    line('#7e512d99', .95, [64, 85], [150, 85]);
    brush.save(); brush.translate(141, 68); brush.rotate(-.13);
    brush.fillStyle = '#b63d24'; brush.fillRect(-7, -7, 14, 14);
    line('#fae1bb', 1.2, [-3, 2], [0, -4], [3, 2]); line('#fae1bb', 1, [-4, 4], [4, 4]); brush.restore();
    if (dark) { brush.globalCompositeOperation = 'source-atop'; brush.fillStyle = '#78859738'; brush.fillRect(0, 0, 220, 110); }
  };
  const mountains = (brush: Brush, phase: number, tones: string[]): void => {
    const [sky, , sun, hill, water, ink] = tones;
    const { line, shape, spot, gradient } = tools(brush);
    const winter = quarterOf(phase) === 3, pale = mix(sun, sky, dark ? .74 : .24);
    const ridges = [
      [[0, 243], [.13, 262], [.25, 225], [.38, 158], [.432, 197], [.48, 181], [.57, 260], [.64, 241], [.706, 163], [.76, 237], [.89, 165], [1, 221]],
      [[0, 242], [.12, 294], [.22, 266], [.28, 271], [.365, 224], [.448, 240], [.513, 295], [.56, 277], [.64, 284], [.75, 222], [.82, 266], [.92, 209], [1, 164]],
      [[0, 218], [.08, 269], [.2, 315], [.26, 299], [.33, 304], [.46, 267], [.55, 326], [.625, 311], [.72, 274], [.778, 290], [.88, 244], [1, 213]],
      [[0, 254], [.08, 290], [.22, 344], [.29, 318], [.35, 333], [.44, 323], [.56, 359], [.688, 321], [.72, 326], [.83, 287], [.92, 302], [1, 261]],
      [[0, 291], [.12, 336], [.26, 359], [.42, 348], [.52, 371], [.62, 366], [.73, 346], [.8, 337], [.9, 318], [1, 293]],
    ];
    const colors = [mix(hill, tones[1], .33), hill, mix(hill, water, .47), water, mix(ink, water, .45)];
    ridges.forEach((pins, level) => {
      const random = randomFrom(43529 + level * 509), snow = randomFrom(2380 + level * 17);
      const edge: number[][] = [], shade = colors[level], phases = [0, 1, 2, 3, 4, 5].map(() => random() * turn);
      let route = 1;
      for (let pixel = 0; pixel <= Math.ceil(width) + 1; pixel++) {
        const across = pixel / width;
        if (route < pins.length - 1 && across > pins[route][0]) route++;
        const [left, initial] = pins[route - 1], [right, final] = pins[route];
        let elevation = blend(initial, final, (across - left) / (right - left));
        for (let octave = 0; octave < 6; octave++) elevation += Math.sin(across * (43 * Math.pow(2.13, octave)) + phases[octave]) * (11 - level * 1.58) * Math.pow(.56, octave);
        elevation += (random() - .5) * 2.4;
        if (width < 800) elevation += 42 * clamp((.44 - across) * 5);
        edge.push([pixel, elevation]);
      }
      const foot = level < 2 ? 331 : level === 2 ? 355 : level === 3 ? 373 : 389;
      brush.save();
      shape(gradient(foot - (155 - level * 22), foot, shade, mix(shade, pale, .11), mix(shade, pale, level === 4 ? .24 : .79)), ...edge, [width, 395], [0, 395]);
      brush.clip();
      for (let fold = 0; fold < 110; fold++) {
        const [across, down] = edge[Math.floor(random() * edge.length)];
        const slope = (across / width > .565 ? 1 : -1) * (14 + random() * 83), tint = random() > .45 ? ink : pale, end = down + random() * 107 + 14;
        line(tint + '0e', random() * 18 + 2, [across, down - 10], [across + slope * .25, down + 30, across + slope, end]);
        for (let mark = 0; mark < 6; mark++) {
          const offset = 18 * random();
          line(tint + '19', .28 + random() * .8, [across + offset, down], [across + slope * .27 + offset, down + 24, across + slope + offset, end]);
        }
      }
      if (winter && level < 3) {
        const waves = [snow() * turn, snow() * turn, snow() * turn];
        for (let path = 0; path < 3; path++) line(sun + '65', 2, ...edge.map(([across, down]) => {
          const position = across / width;
          return [across, down + path * 3 + Math.sin(position * turn * (3.5 + path * .8) + waves[path]) * (4 + path * 1.7) + Math.sin(position * turn * (8 + path) + waves[(path + 1) % 3]) * (.8 + path * .6)];
        }));
      }
      brush.restore();
      if (level > 1) {
        for (let tree = 0; tree < width * .7; tree++) {
          const [across, down] = edge[Math.floor(random() * edge.length)], size = (random() + .3) * (level - 1) * 1.55;
          if (down <= 355) spot(shade + '8c', across, down - size * .45, size * .45, size * 1.19);
        }
      }
      if (level < 4) {
        for (let wisp = 0; wisp < 25; wisp++) spot(pale + '24', random() * width, 257 + level * 26 + random() * 32, random() * 142, random() * 4.3 + .5, -.017);
      }
    });
  };
  const village = (brush: Brush, phase: number, tones: string[]): void => {
    const [, , sun, hill, , ink, ...leaves] = tones;
    const { line, rect, shape, spot, gradient } = tools(brush), random = randomFrom(512);
    const nightInk = mix(ink, '#212525', .62), wall = mix(sun, hill, dark ? .61 : .25), season = quarterOf(phase);
    brush.save(); brush.translate(width * .204, horizon); brush.scale(compact, compact);
    const house = (across: number, down: number, size: number): void => {
      brush.save(); brush.translate(across, down); brush.scale(size, size);
      rect(wall, -12, -15, 23, 15); rect(hill, 11, -15, 9, 15);
      shape(nightInk, [-18, -16], [-11, -16, -8, -23, -7, -25], [13, -25], [17, -16, 25, -15], [16, -13], [-12, -13]);
      line(season === 3 ? '#fff9e9' : wall, .95, [-18, -16], [-9, -16, -7, -25], [13, -25], [17, -16, 24, -15]);
      rect(ink, -5, -9, 5, 9); rect(dark ? '#ffd489' : nightInk, 4, -9, 3.3, 4.3); brush.restore();
    };
    const tree = (across: number, down: number, size: number): void => {
      line(nightInk, 1.5, [across, down], [across - 2, down - size]);
      for (let mark = 0; mark < 48; mark++) {
        const angle = random() * turn, radius = Math.sqrt(random()) * size * .43, shade = random() > .5 ? leaves[mark % 4] : ink;
        spot(mix(shade, ink, .25) + 'd3', across + Math.cos(angle) * radius, down - size * .88 + Math.sin(angle) * radius * 1.24, random() * 4 + 1, random() * 3 + 1);
      }
    };
    for (let count = 0; count < 10; count++) { tree(-236 + count * 18, -7, 13 + random() * 49); if (count % 2) house(-216 + count * 15, -7, .84 + random() * .63); }
    for (let count = 0; count < 4; count++) tree(97 + count * 14, -4, 14 + random() * 13);
    shape(gradient(-61, 0, nightInk, ink), [-133, 0], [-130, -14], [-76, -14, -54, -62, 2, -62], [54, -61, 76, -12, 132, -12], [135, 0], [54, 0], [42, -59, -41, -59, -55, 0]);
    line(wall, 1.9, [-130, -15], [-76, -15, -54, -63, 2, -63], [54, -62, 76, -13, 132, -13]);
    line(mix(wall, ink, .25), 1.4, [-58, -1], [-46, -64, 45, -64, 58, -1]);
    for (let post = -11; post <= 11; post++) {
      const across = post * 10, down = -62 + 48 * (1 - Math.cos(Math.min(Math.abs(post) / 12, 1) * Math.PI)) * .5;
      line(nightInk, 2.7, [across, down + 1], [across, down - 6]); spot(nightInk, across, down - 6, 1.8);
    }
    line(nightInk, 1.65, [-129, -21], [-76, -21, -54, -69, 2, -69], [54, -68, 76, -19, 130, -19]);
    for (let block = 0; block < 102; block++) {
      const across = (block % 2 ? -1 : 1) * (60 + random() * 57), down = -random() * 14;
      line(wall + '42', 1, [across, down], [across + 3, down]);
    }
    spot(ink, -185, -2, 108, 10); spot(ink, 133, -2, 57, 5); brush.restore();
  };
  const branch = (brush: Brush, phase: number, tones: string[]): void => {
    const season = quarterOf(phase), leaves = tones.slice(6), wood = dark ? '#121e28' : season === 1 ? '#183e36' : '#462c27';
    const { shape, spot, line } = tools(brush), random = randomFrom(713), foliageRandom = randomFrom(952), scale = Math.min(1.23, width / 900);
    brush.save(); brush.translate(width, 0); brush.scale(scale, scale);
    shape(wood, [8, -19], [-2, 12, -44, 31, -81, 36], [-121, 40, -134, 56, -189, 44], [-214, 41, -238, 54, -286, 44], [-245, 49, -208, 28, -175, 37], [-133, 44, -104, 22, -85, 19], [-43, 8, -35, -5, -24, -19]);
    line('#f6b46c64', 1.8, [5, 5], [-46, 36, -99, 29, -126, 41], [-144, 47, -154, 41, -174, 44]);
    if (season === 3) line('#e8eeee', 6, [-30, 0], [-90, 24, -138, 42, -177, 35], [-207, 32, -245, 47, -264, 41]);
    const foliage = (across: number, down: number, radius: number, angle: number, hue: string): void => {
      brush.save(); brush.translate(across, down); brush.rotate(angle);
      if (season === 2) {
        brush.scale(radius / 12, radius / 12);
        shape(hue, [0, 1], [-12, -1], [-6, -4], [-13, -10], [-4, -8], [0, -19], [3, -9], [11, -13], [8, -5], [13, -5], [4, 0]);
        line('#ffda8975', .45, [0, 5], [0, -14]); line('#ffe19273', .45, [-10, -9], [0, 1], [9, -10]);
      } else if (season === 1) {
        shape(hue, [0, 0], [-radius, -radius, 0, -radius * 2.8], [radius, -radius, 0, 0]);
        line('#d1f78a87', .52, [0, 0], [-1, -radius, 0, -radius * 2]);
      } else blossom(brush, 0, 0, radius * .64, hue, angle);
      brush.restore();
    };
    const stems = [[-42, 20, -158, -27], [-103, 31, -99, 85], [-168, 43, -258, -10], [-224, 45, -325, 62], [-276, 45, -391, 29], [-25, 12, -29, 124], [-58, 22, -161, 106], [-196, 42, -264, 98], [-62, 22, -21, 164], [-15, 7, -61, 120], [-248, 46, -363, 5]];
    for (const [base, level, left, top] of stems) {
      const bend = random() * 47 - 24;
      line(wood, 2.3, [base, level], [(base + left) / 2 + bend, (level + top) / 2 - bend, left, top]);
      for (let twig = 0; twig < 7; twig++) {
        const rate = random(), across = blend(base, left, rate) + 2 * bend * rate * (1 - rate), down = blend(level, top, rate) - 2 * bend * rate * (1 - rate);
        const tip = across + random() * 71 - 49, depth = down + random() * 62 - 26;
        line(wood + 'e0', random() + .62, [across, down], [(across + tip) / 2, depth, tip, depth]);
        if (season === 3 && foliageRandom() < .48) continue;
        const count = season === 3 ? 4 : season === 2 ? 7 : 9;
        for (let leaf = 0; leaf < count; leaf++) {
          const angle = foliageRandom() * turn, reach = foliageRandom() * 21, tone = leaves[Math.floor(foliageRandom() * 4)], color = mix(tone, leaves[0], foliageRandom() * .34);
          foliage(tip + Math.cos(angle) * reach, depth + Math.sin(angle) * reach * .74, 3 + foliageRandom() * 8, angle + 1, color + (foliageRandom() < .3 ? 'ac' : 'ed'));
        }
      }
    }
    brush.restore();
    for (let fall = 0; fall < (season === 3 ? 62 : 11); fall++) {
      const across = width * (.37 + random() * .64), down = 62 + random() * 313;
      if (season === 3) spot('#fffcf1a2', across, down, random() * 2.2 + .5);
      else if (across > width * .64 || down < 165) foliage(across, down, compact * random() * 5 + 1, random() * turn, leaves[fall % 3] + 'ce');
    }
  };
  const river = (brush: Brush, phase: number, tones: string[], light: number): void => {
    const [sky, , sun, hill, water, ink, ...leaves] = tones, random = randomFrom(9795 + phase * 102);
    const { rect, spot, gradient, line, halo } = tools(brush), season = quarterOf(phase);
    const stream = dark ? mix(water, ink, .63) : mix(water, sky, .27), sheen = mix(sun, hill, dark ? .82 : .24);
    const surface = brush.createLinearGradient(0, horizon - 38, 0, height);
    surface.addColorStop(0, sheen + '00'); surface.addColorStop(.035, sheen + '10');
    surface.addColorStop(.075, sheen + '20'); surface.addColorStop(.12, mix(sheen, stream, .08) + '48');
    surface.addColorStop(.18, mix(sheen, stream, .2) + 'b0'); surface.addColorStop(.25, mix(sheen, stream, .33));
    surface.addColorStop(.5, mix(sheen, stream, .52)); surface.addColorStop(1, ink);
    rect(surface, 0, horizon - 38, width, height - horizon + 38);
    const reflection = sheet(brush.canvas.width, horizon * ratio);
    reflection.getContext('2d')!.drawImage(brush.canvas, 0, 0);
    for (let flow = 0; flow < height - horizon; flow += 1.4) {
      const displacement = (Math.sin(flow * 1.6) * .47 + random() - .5) * (2.3 + flow * .18);
      brush.globalAlpha = .69 * (1 - flow / 234) * Math.pow(clamp(flow / 38), 1.35);
      brush.drawImage(reflection, 0, (horizon - 2 - flow * 1.23) * ratio, reflection.width, 2.1 * ratio, displacement, horizon + flow, width, 1.7);
    }
    brush.globalAlpha = 1;
    halo(light, 410, 195, sun + (dark ? '49' : 'b2'), sun + '00');
    for (let mark = 0; mark < 820; mark++) {
      const across = random() * width, flow = Math.pow(random(), 1.5) * 232, tint = [sun, water, sun, sheen, ink][mark % 5];
      spot(tint + (random() > .75 ? '50' : '2c'), across, horizon + flow, random() * (7 + flow * .16) + .5, .18 + random() * (.15 + flow * .005));
    }
    for (let ripple = 0; ripple < 365; ripple++) {
      const flow = 230 * random(), across = light + (random() + random() - 1) * (59 + flow * .4) * compact;
      spot((dark ? '#f0f3e7' : '#ffffe1') + (random() < .42 ? 'a4' : '58'), across, horizon + flow, random() * 14 + .33, .22 + random() * .88);
    }
    const cliff = width * .185, footing = 459;
    spot(ink + '87', cliff * .58, footing - 1, cliff * .95, 5.8);
    for (let mark = 0; mark < 110; mark++) {
      const across = random() * cliff * 1.34, down = footing - random() * (1 - across / cliff / 1.35) * 25;
      spot(mix(ink, leaves[3], random() * .68), across, down, random() * 15, random() * 5 + .8, -.15);
    }
    const reeds = [ink, mix(water, ink, .52), mix(ink, leaves[1], .35), mix(ink, leaves[0], .43)];
    if (season === 2 || season === 3) {
      reedBed(brush, cliff * .38, footing - 9, .75 * compact, 64, random, reeds, season === 3);
      reedBed(brush, cliff * .89, footing - 4, .41 * compact, 26, random, reeds, season === 3);
    }
    if (phase === 14) {
      const flock: [number, number, number, boolean][] = [[.228, 458, 1.47, false], [.305, 466, 1.16, true]];
      for (const [place, down, size, flip] of flock) {
        brush.save(); brush.translate(place * width, down); brush.scale(1, -.65); brush.globalAlpha = .33;
        heron(brush, 0, 0, size * Math.sqrt(compact), flip); brush.restore();
        spot(sun + 'cc', place * width, down, 20 * compact, 1.3); heron(brush, place * width, down, size * Math.sqrt(compact), flip);
      }
    }
    if (season === 1) {
      for (let count = 0; count < 35; count++) {
        const side = count % 2 ? random() * .29 : .91 + random() * .13, down = 481 + random() * 124, radius = (random() * 58 + 10) * compact;
        spot(mix(water, leaves[0], random() * .65), side * width, down, radius, radius * .23, random() * .36 - .18);
      }
      lotus(brush, .094 * width, 532, 1.31 * compact, random); lotus(brush, .22 * width, 569, 1.05 * compact, random); lotus(brush, .966 * width, 552, 1.43 * compact, random);
    } else {
      reedBed(brush, width * .03, 624, 1.56 * compact, 48, random, reeds, season === 3);
      reedBed(brush, width * 1.012, 640, 1.35 * compact, 52, random, reeds, season === 3);
    }
    if (season === 0 || season === 2) {
      for (let petal = 0; petal < 42; petal++) {
        const across = random() * width, down = 490 + random() * 112, radius = random() * 4.5;
        spot(leaves[petal % 3] + 'da', across, down, radius * 1.23, radius * .45, random() * .62 - .31);
        line(sun + '65', .65, [across, down + 2], [across + 3 + radius * 3, down + 2.3]);
      }
    }
  };
  const art = (phase: number, year: number): HTMLCanvasElement => {
    phase = (phase % 24 + 24) % 24;
    const key = `${year}:${phase}`, cached = cache.get(key);
    if (cached) return cached;
    const drawing = sheet(painting.width, painting.height), brush = drawing.getContext('2d')!;
    brush.setTransform(ratio, 0, 0, ratio, 0, 0); brush.lineJoin = 'round'; brush.lineCap = 'round';
    const tones = palette(phase, year), [sky, mist, sun, , , ink] = tones;
    const light = width * .584, altitude = 153, random = randomFrom(73341);
    const { rect, halo, gradient, shape, spot, line } = tools(brush);
    rect(gradient(0, 348, sky, mix(mist, sky, .18), mist, sun), 0, 0, width, height);
    halo(light, altitude, 316 * compact, sun + (dark ? '65' : 'ef'), sun + '00');
    halo(width * .12, 162, 290, dark ? '#0b213796' : '#fff6dbb8', dark ? '#16314700' : '#fff2d400');
    const disc = Math.sqrt(compact) * (dark ? 33 : 48);
    spot(dark ? '#fffae2' : '#fffee6', light, altitude, disc); halo(light, altitude, disc * 1.62, sun + 'af', sun + '00');
    for (let cloud = 0; cloud < 16; cloud++) {
      const across = width * random(), down = 74 + random() * 165, run = (42 + random() * 207) * compact, tone = random() > .6 ? mist : sun;
      shape(tone + '45', [across - run, down + 4], [across - run / 3, down - 6, across - run / 7, down + 1, across, down - 6], [across + run / 3, down - 3, across + run, down - 4], [across + .18 * run, down + 3, across - run, down + 4]);
      line(tone + '59', .5 + random() * 2, [across - run, down + 9], [across + run * .61, down + 4]);
    }
    mountains(brush, phase, tones); halo(light, altitude + 31, 158 * compact, sun + (dark ? '35' : '6e'), sun + '00');
    for (const [across, down, size, roll] of [[.33, 91, 14, .39], [.38, 115, 10, -.39], [.417, 99, 8, -.16], [.431, 124, 6, .45], [.467, 132, 4, -.37]]) {
      brush.save(); brush.translate((width < 720 ? across + .058 : across) * width, down); brush.rotate(roll);
      const reach = size * Math.sqrt(compact), color = dark ? '#101f2e' : mix(ink, '#4e3628', .42);
      shape(color, [-reach, -reach * .56], [-reach * .42, -reach * .53, 0, 0], [reach * .5, -reach * .5, reach, -reach * .42], [reach * .33, -reach * .19, 0, reach * .22], [-reach * .65, -reach * .47, -reach, -reach * .56]); brush.restore();
    }
    village(brush, phase, tones); river(brush, phase, tones, light); branch(brush, phase, tones);
    if ([1, 4, 5, 7, 10, 13].includes(phase)) {
      for (let drop = 0; drop < 530; drop++) {
        const across = random() * width, down = random() * height;
        line('#f8fff745', .62, [across, down], [across - 4, down + random() * 24]);
      }
    }
    brush.drawImage(grain, 0, 0, width, height);
    if (cache.size >= 5) cache.delete(cache.keys().next().value!);
    cache.set(key, drawing); return drawing;
  };
  const capture = (): HTMLCanvasElement => {
    const drawing = sheet(painting.width, painting.height); drawing.getContext('2d')!.drawImage(painting, 0, 0); return drawing;
  };
  const preview = (before: HTMLCanvasElement, phase: number, year: number, amount: number): void => {
    if (disposed) return;
    canvas.save(); canvas.globalAlpha = 1; canvas.drawImage(before, 0, 0, painting.width, painting.height);
    canvas.globalAlpha = clamp(amount); canvas.drawImage(art(phase, year), 0, 0); canvas.restore();
  };
  const paint = (phase: number, year: number): void => {
    cancel(); targetPhase = phase; targetYear = year;
    if (!disposed) canvas.drawImage(art(phase, year), 0, 0);
  };
  const transition = (phase: number, year: number, duration = 640): Promise<void> => {
    cancel(); targetPhase = phase; targetYear = year;
    if (disposed) return Promise.resolve();
    if (reduce.matches || document.hidden || duration <= 0) { paint(phase, year); return Promise.resolve(); }
    const before = capture(), after = art(phase, year), start = performance.now();
    return new Promise(resolve => {
      finish = resolve;
      const advance = (now: number): void => {
        if (disposed || !stage.isConnected) { cancel(); return; }
        const elapsed = clamp((now - start) / duration), amount = 1 - Math.pow(1 - elapsed, 2.5);
        preview(before, phase, year, amount);
        if (elapsed < 1) frame = requestAnimationFrame(advance);
        else { canvas.drawImage(after, 0, 0); cancel(); }
      };
      frame = requestAnimationFrame(advance);
    });
  };
  const refresh = (): void => {
    if (disposed || !stage.clientWidth || !stage.clientHeight) return;
    cancel(); dark = isDark();
    const phase = Number(stage.dataset.phase), year = Number(stage.dataset.year);
    if (Number.isFinite(phase)) targetPhase = phase;
    if (Number.isFinite(year) && year > 0) targetYear = year;
    width = stage.clientWidth / stage.clientHeight * height; compact = Math.min(1, width / 900);
    ratio = stage.clientHeight * Math.min(2, window.devicePixelRatio || 1) / height;
    painting.width = Math.round(width * ratio); painting.height = Math.round(height * ratio);
    grain = sheet(painting.width, painting.height); paperGrain(grain); cache.clear(); paperBoat();
    stage.style.setProperty('--sg-river-ink', dark ? '#f8edcf' : '#243a35');
    stage.style.setProperty('--sg-river-haze', dark ? '#102739' : '#fff6d8');
    paint(targetPhase, targetYear);
  };
  const controller = { capture, preview, transition, paint, cancel };
  paintings.set(stage, controller);
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(refresh) : null;
  resize?.observe(stage);
  if (!resize) pageOn(window, 'resize', refresh);
  const theme = new MutationObserver(() => { if (dark !== isDark()) refresh(); });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  const settle = (): void => { if (reduce.matches || document.hidden) paint(targetPhase, targetYear); };
  pageOn(reduce, 'change', settle); pageOn(document, 'visibilitychange', settle);
  onPageDispose(() => { disposed = true; cancel(); resize?.disconnect(); theme.disconnect(); cache.clear(); paintings.delete(stage); });
  refresh(); return controller;
}

export function initSeasonSky(): void {
  const stage = document.querySelector<HTMLElement>('[data-sg-stage]');
  if (stage) seasonRiver(stage);
}
