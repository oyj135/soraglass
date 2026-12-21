import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';
import { onPageDispose, pageFrame, pageOn } from './lifecycle';

echarts.use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

type TopMode = 'period' | 'cumulative';
type Post = { title: string; views: number; url: string };
type NamedValue = { name: string; value: number };
type OverviewData = {
  days?: number;
  labels?: string[];
  publishedLabels?: string[];
  pv?: Array<number | null>;
  uv?: Array<number | null>;
  stay?: Array<number | null>;
  published?: number[];
  categories?: Array<{ name: string; count: number }>;
  sources?: NamedValue[];
  devices?: NamedValue[];
  topPosts?: { period?: Post[]; cumulative?: Post[] };
  initialTopMode?: TopMode;
};
type TooltipDatum = { dataIndex?: number; name?: string; value?: unknown; data?: unknown };
type ChartEntry = { chart: echarts.ECharts; option: () => EChartsCoreOption };

const token = (name: string, fallback: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
const numeric = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const seriesValues = (value: unknown): Array<number | null> => Array.isArray(value) ? value.map(numeric) : [];
const hasSamples = (values: Array<number | null>): boolean => values.some(value => value !== null);
const number = (value: unknown): string => numeric(value) === null ? '—' : Number(value).toLocaleString('zh-CN');
const tooltipItem = (value: unknown): TooltipDatum => {
  const item: unknown = Array.isArray(value) ? value[0] : value;
  return item && typeof item === 'object' ? item as TooltipDatum : {};
};
const namedValues = (values: unknown): NamedValue[] => !Array.isArray(values) ? [] : values.flatMap(item =>
  item && typeof item.name === 'string' && numeric(item.value) !== null && item.value > 0 ? [{ name: item.name, value: item.value as number }] : []);
const posts = (values: unknown): Post[] => !Array.isArray(values) ? [] : values.flatMap(item =>
  item && typeof item.title === 'string' && numeric(item.views) !== null ? [{ title: item.title, views: item.views as number, url: typeof item.url === 'string' ? item.url : '' }] : []);
const safePostUrl = (value: string): string | null => {
  try {
    const url = new URL(value, window.location.href);
    return value !== '' && ['http:', 'https:'].includes(url.protocol) && url.origin === window.location.origin && !url.username && !url.password ? url.href : null;
  } catch { return null; }
};

export function initOverviewCharts(): void {
  const root = document.querySelector<HTMLElement>('[data-sg-page="overview"]');
  const payload = root?.querySelector<HTMLScriptElement>('[data-sg-overview-data]');
  if (!root || !payload || root.dataset.sgCharted === 'true') return;

  // This enhancement is optional: the native GET form and submit button always work.
  const period = root.querySelector<HTMLSelectElement>('[data-sg-overview-period]');
  if (period?.form) pageOn(period, 'change', () => period.form?.requestSubmit());
  let data: OverviewData;
  try {
    const parsed: unknown = JSON.parse(payload.textContent || '{}');
    if (!parsed || typeof parsed !== 'object') return;
    data = parsed as OverviewData;
  } catch { return; }
  root.dataset.sgCharted = 'true';

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const charts: ChartEntry[] = [];
  let disposed = false;
  let resizeScheduled = false;
  const resizeCharts = (): void => {
    if (resizeScheduled || disposed) return;
    resizeScheduled = true;
    pageFrame(() => { resizeScheduled = false; if (!disposed) charts.forEach(({ chart }) => chart.resize()); });
  };
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resizeCharts);
  let dark = document.documentElement.classList.contains('dark');
  const repaint = (): void => charts.forEach(({ chart, option }) => chart.setOption(option(), { notMerge: true }));
  const theme = new MutationObserver(() => {
    const next = document.documentElement.classList.contains('dark');
    if (next !== dark) { dark = next; repaint(); }
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  pageOn(motion, 'change', repaint);
  pageOn(window, 'resize', resizeCharts, { passive: true });
  onPageDispose(() => {
    disposed = true;
    resize?.disconnect();
    theme.disconnect();
    charts.forEach(({ chart }) => chart.dispose());
    delete root.dataset.sgCharted;
  });
  const colors = (): string[] => [token('--sg-accent-deep', '#5f6563'), token('--sg-warm', '#a76455'), token('--sg-accent-2', '#8e8aa3'), '#829b81', '#b8a074', '#7f99ac'];
  const trafficColors = (): string[] => [token('--sg-accent-2', '#919795'), token('--sg-warm', '#9d3b2f')];
  const common = (): EChartsCoreOption => ({
    animation: !motion.matches,
    animationDuration: 350,
    animationDurationUpdate: motion.matches ? 0 : 220,
    textStyle: { fontFamily: 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif', color: token('--sg-text', '#3b3b40') },
    tooltip: { renderMode: 'richText', confine: true, backgroundColor: token('--sg-card-strong', '#fff'), borderColor: token('--sg-line', '#ddd'), textStyle: { color: token('--sg-text', '#3b3b40'), fontSize: 12, width: 260, overflow: 'break' } },
  });
  const axisColor = (): string => token('--sg-muted', '#777');
  const gridLine = (): string => token('--sg-line', '#ddd');
  const barFill = (): echarts.graphic.LinearGradient => new echarts.graphic.LinearGradient(0, 0, 1, 0, [
    { offset: 0, color: token('--sg-accent-deep', '#5f6563') },
    { offset: 1, color: token('--sg-accent-2', '#919795') },
  ]);
  const closeDetails = (card: HTMLElement): void => card.querySelectorAll<HTMLDetailsElement>('.sg-overview-details').forEach(details => { details.open = false; });
  const make = (host: HTMLElement, option: () => EChartsCoreOption): echarts.ECharts | null => {
    host.hidden = false;
    host.dataset.sgChartReady = 'true';
    let chart: echarts.ECharts | null = null;
    try {
      chart = echarts.init(host, undefined, { renderer: 'canvas' });
      chart.setOption(option());
      charts.push({ chart, option });
      resize?.observe(host);
      const card = host.closest<HTMLElement>('.sg-overview-card');
      if (card) closeDetails(card);
      return chart;
    } catch (error) {
      chart?.dispose();
      host.replaceChildren();
      host.textContent = '图表暂不可用，请查看下方数据明细。';
      host.classList.add('sg-overview-chart-empty');
      host.setAttribute('role', 'status');
      delete host.dataset.sgChartReady;
      if (window.console) window.console.warn('[soraglass] overview chart unavailable:', error);
      return null;
    }
  };
  const hostFor = (name: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-sg-overview-chart="${name}"] .sg-overview-chart`);
  const labels = Array.isArray(data.labels) ? data.labels.map(String) : [];
  const pv = seriesValues(data.pv), uv = seriesValues(data.uv), stay = seriesValues(data.stay), published = seriesValues(data.published);
  const zeroMarkers = (values: Array<number | null>, color: string) => ({
    symbol: 'circle',
    symbolSize: 7,
    tooltip: { show: false },
    label: { show: false },
    itemStyle: { color: token('--sg-card-strong', '#fff'), borderColor: color, borderWidth: 2 },
    data: values.flatMap((value, index) => value === 0 ? [{ coord: [labels[index], 0] }] : []),
  });
  const sparks: Record<string, Array<number | null>> = { pv, uv, stay, published };
  root.querySelectorAll<HTMLElement>('[data-sg-overview-spark]').forEach(host => {
    const values = sparks[host.dataset.sgOverviewSpark ?? ''] ?? [];
    if (!hasSamples(values)) {
      host.textContent = '暂无趋势样本';
      host.classList.add('is-empty');
      host.removeAttribute('role');
      host.removeAttribute('aria-label');
      host.hidden = false;
      return;
    }
    const metric = host.dataset.sgOverviewSpark ?? '';
    const sparkColor = metric === 'pv' ? trafficColors()[0]
      : metric === 'uv' ? trafficColors()[1]
        : metric === 'published' ? '#829b81'
          : token('--sg-accent-2', '#919795');
    make(host, () => ({
      ...common(), animation: false,
      grid: { left: 1, right: 1, top: 5, bottom: 1 },
      tooltip: { show: false },
      xAxis: { type: 'category', show: false, boundaryGap: false, data: values.map((_, index) => index) },
      yAxis: { type: 'value', show: false, min: 0 },
      series: [{ type: 'line', data: values, symbol: 'circle', symbolSize: 4, showSymbol: true, connectNulls: false, lineStyle: { width: 1.8, color: sparkColor }, areaStyle: { color: sparkColor, opacity: .09 }, emphasis: { disabled: true } }],
    }));
  });

  const trafficHost = hostFor('traffic');
  if (trafficHost && labels.length && (hasSamples(pv) || hasSamples(uv))) make(trafficHost, () => ({
    ...common(),
    grid: [
      { left: 48, right: 18, top: 36, height: '31%' },
      { left: 48, right: 18, top: '56%', height: '27%' },
    ],
    legend: { data: ['访问量 PV', '访客量 UV'], left: 'center', top: 0, icon: 'roundRect', itemWidth: 12, itemHeight: 5, itemGap: 24, textStyle: { color: axisColor(), fontSize: 11 } },
    tooltip: { ...(common().tooltip as object), trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (items: unknown) => {
      const index = tooltipItem(items).dataIndex ?? 0;
      const pvText = pv[index] === null ? '未采集' : number(pv[index]);
      const uvText = uv[index] === null ? '未采集' : number(uv[index]);
      return `${labels[index] ?? ''}\n访问量 PV：${pvText}\n访客量 UV：${uvText}`;
    } },
    xAxis: [
      { type: 'category', gridIndex: 0, data: labels, boundaryGap: true, axisTick: { show: false }, axisLabel: { show: false }, axisLine: { lineStyle: { color: gridLine() } } },
      { type: 'category', gridIndex: 1, data: labels, boundaryGap: true, axisTick: { show: false }, axisLabel: { color: axisColor(), hideOverlap: true, interval: Math.max(0, Math.ceil(labels.length / 7) - 1), fontSize: 11, margin: 12 }, axisLine: { lineStyle: { color: gridLine() } } },
    ],
    yAxis: [
      { type: 'value', gridIndex: 0, min: 0, minInterval: 1, splitNumber: 2, axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: axisColor(), fontSize: 10, margin: 10 }, splitLine: { lineStyle: { color: gridLine(), type: 'dashed' } } },
      { type: 'value', gridIndex: 1, min: 0, minInterval: 1, splitNumber: 2, axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: axisColor(), fontSize: 10, margin: 10 }, splitLine: { lineStyle: { color: gridLine(), type: 'dashed' } } },
    ],
    series: [
      { name: '访问量 PV', type: 'bar', xAxisIndex: 0, yAxisIndex: 0, data: pv, barMaxWidth: 14, itemStyle: { color: trafficColors()[0], borderRadius: [3, 3, 0, 0] }, markPoint: zeroMarkers(pv, trafficColors()[0]), emphasis: { focus: 'series' } },
      { name: '访客量 UV', type: 'bar', xAxisIndex: 1, yAxisIndex: 1, data: uv, barMaxWidth: 14, itemStyle: { color: trafficColors()[1], borderRadius: [3, 3, 0, 0] }, markPoint: zeroMarkers(uv, trafficColors()[1]), emphasis: { focus: 'series' } },
    ],
  }));

  const donut = (name: string, values: NamedValue[]): void => {
    const host = hostFor(name);
    if (!host || !values.length) return;
    const chart = make(host, () => ({
      ...common(), color: colors(),
      tooltip: { ...(common().tooltip as object), trigger: 'item', formatter: (item: unknown) => {
        const index = tooltipItem(item).dataIndex ?? 0, point = values[index];
        const total = values.reduce((sum, entry) => sum + entry.value, 0);
        return point ? `${point.name}\n${number(point.value)} 次 · ${(point.value / total * 100).toFixed(1)}%` : '';
      } },
      legend: { show: false },
      series: [{ type: 'pie', radius: ['62%', '82%'], center: ['50%', '50%'], avoidLabelOverlap: true, minAngle: 3,
        itemStyle: { borderWidth: 2, borderColor: token('--sg-card-strong', '#fff'), borderRadius: 3 },
        label: { show: false }, labelLine: { show: false }, data: values,
      }],
    }));
    if (chart) host.closest<HTMLElement>('.sg-overview-distribution')?.classList.add('is-charted');
  };
  donut('sources', namedValues(data.sources));
  donut('devices', namedValues(data.devices));

  const categoryHost = hostFor('categories');
  const categories = Array.isArray(data.categories) ? data.categories.filter(item => item && typeof item.name === 'string' && numeric(item.count) !== null && item.count > 0).sort((a, b) => b.count - a.count) : [];
  if (categoryHost && categories.length) {
    categoryHost.style.height = `${Math.max(240, categories.length * 31 + 48)}px`;
    make(categoryHost, () => ({
      ...common(),
      grid: { left: 6, right: 42, top: 12, bottom: 8, containLabel: true },
      tooltip: { ...(common().tooltip as object), trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (items: unknown) => {
        const item = categories[tooltipItem(items).dataIndex ?? 0];
        return item ? `${item.name}\n${number(item.count)} 篇文章` : '';
      } },
      xAxis: { type: 'value', minInterval: 1, splitNumber: 4, axisLabel: { color: axisColor(), fontSize: 12 }, splitLine: { lineStyle: { color: gridLine(), type: 'dashed' } } },
      yAxis: { type: 'category', inverse: true, data: categories.map(item => item.name), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: axisColor(), fontSize: 12, width: 100, overflow: 'truncate' } },
      series: [{ type: 'bar', data: categories.map(item => item.count), barMaxWidth: 14, barBorderRadius: [0, 8, 8, 0], showBackground: true, backgroundStyle: { color: gridLine(), opacity: .32, borderRadius: 8 }, itemStyle: { color: barFill() }, label: { show: true, position: 'right', color: axisColor(), fontSize: 12 } }],
    }));
  }

  const topCard = root.querySelector<HTMLElement>('[data-sg-overview-chart="top-posts"]');
  const ranking = topCard?.querySelector<HTMLOListElement>('[data-sg-overview-ranking]');
  const allPosts: Record<TopMode, Post[]> = { period: posts(data.topPosts?.period), cumulative: posts(data.topPosts?.cumulative) };
  let topMode: TopMode = data.initialTopMode === 'period' ? 'period' : 'cumulative';
  const renderTop = (): void => {
    if (!ranking || !topCard) return;
    const values = allPosts[topMode];
    const hasViews = values.some(post => post.views > 0);
    let empty = topCard.querySelector<HTMLElement>('[data-sg-top-empty]');
    if (!empty) { empty = document.createElement('p'); empty.className = 'sg-overview-chart-empty'; empty.dataset.sgTopEmpty = ''; ranking.after(empty); }
    empty.hidden = hasViews;
    empty.textContent = topMode === 'period' ? '当前周期暂无文章阅读样本。' : '暂无累计阅读记录。';
    ranking.hidden = !hasViews;
    ranking.replaceChildren();
    const maxViews = Math.max(1, ...values.map(post => post.views));
    values.forEach((post, index) => {
      const item = document.createElement('li');
      const position = document.createElement('span');
      position.className = 'sg-overview-rank-position';
      position.textContent = String(index + 1);

      const content = document.createElement('div');
      content.className = 'sg-overview-rank-content';
      const url = safePostUrl(post.url);
      const title = url ? document.createElement('a') : document.createElement('span');
      title.className = 'sg-overview-rank-title';
      title.textContent = post.title;
      if (url) (title as HTMLAnchorElement).href = url;
      content.append(title);

      const track = document.createElement('span');
      track.className = 'sg-overview-rank-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('i');
      fill.style.setProperty('--sg-overview-rank-share', `${post.views / maxViews * 100}%`);
      track.append(fill);
      content.append(track);

      const count = document.createElement('strong');
      count.className = 'sg-overview-rank-count';
      count.textContent = number(post.views);
      item.append(position, content, count);
      ranking.append(item);
    });
    if (hasViews) closeDetails(topCard);
    topCard.dataset.topMode = topMode;
    topCard.querySelectorAll<HTMLButtonElement>('[data-sg-top-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.sgTopMode === topMode)));
  };
  if (ranking && topCard) {
    topCard.querySelectorAll<HTMLButtonElement>('[data-sg-top-mode]').forEach(button => pageOn(button, 'click', () => { topMode = button.dataset.sgTopMode === 'period' ? 'period' : 'cumulative'; renderTop(); }));
    const controls = topCard.querySelector<HTMLElement>('.sg-overview-switch');
    if (controls) controls.hidden = false;
    renderTop();
  }
}
