import * as echarts from 'echarts/core';
import { BarChart, HeatmapChart, LineChart, PieChart } from 'echarts/charts';
import { CalendarComponent, GridComponent, LegendComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';
import { onPageDispose, pageFrame, pageOn } from './lifecycle';

echarts.use([BarChart, HeatmapChart, LineChart, PieChart, CalendarComponent, GridComponent, LegendComponent, TooltipComponent, VisualMapComponent, CanvasRenderer]);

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
  calendar?: { range?: string[]; values?: Array<[string, number]> };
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
const compactTitle = (title: string, max: number): string => {
  const chars = Array.from(title);
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : title;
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
  const colors = (): string[] => [token('--sg-accent', '#648e85'), token('--sg-warm', '#a76455'), token('--sg-accent-2', '#8e8aa3'), '#829b81', '#b8a074', '#7f99ac'];
  const common = (): EChartsCoreOption => ({
    animation: !motion.matches,
    animationDuration: 350,
    animationDurationUpdate: motion.matches ? 0 : 220,
    textStyle: { fontFamily: 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif', color: token('--sg-text', '#3b3b40') },
    tooltip: { renderMode: 'richText', confine: true, backgroundColor: token('--sg-card-strong', '#fff'), borderColor: token('--sg-line', '#ddd'), textStyle: { color: token('--sg-text', '#3b3b40'), fontSize: 12, width: 260, overflow: 'break' } },
  });
  const axisColor = (): string => token('--sg-muted', '#777');
  const gridLine = (): string => token('--sg-line', '#ddd');
  const closeDetails = (host: HTMLElement): void => host.closest('.sg-overview-card')?.querySelectorAll<HTMLDetailsElement>('.sg-overview-details').forEach(details => { details.open = false; });
  const make = (host: HTMLElement, option: () => EChartsCoreOption): echarts.ECharts | null => {
    host.hidden = false;
    host.dataset.sgChartReady = 'true';
    let chart: echarts.ECharts | null = null;
    try {
      chart = echarts.init(host, undefined, { renderer: 'canvas' });
      chart.setOption(option());
      charts.push({ chart, option });
      resize?.observe(host);
      closeDetails(host);
      return chart;
    } catch (error) {
      chart?.dispose();
      host.replaceChildren();
      host.textContent = '图表暂不可用，请查看下方数据明细。';
      host.classList.add('sg-overview-chart-empty');
      host.setAttribute('role', 'status');
      if (window.console) window.console.warn('[soraglass] overview chart unavailable:', error);
      return null;
    }
  };
  const hostFor = (name: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-sg-overview-chart="${name}"] .sg-overview-chart`);
  const labels = Array.isArray(data.labels) ? data.labels.map(String) : [];
  const pv = seriesValues(data.pv), uv = seriesValues(data.uv), stay = seriesValues(data.stay), published = seriesValues(data.published);
  const sparks: Record<string, Array<number | null>> = { pv, uv, stay, published };
  root.querySelectorAll<HTMLElement>('[data-sg-overview-spark]').forEach(host => {
    const values = sparks[host.dataset.sgOverviewSpark ?? ''] ?? [];
    if (!hasSamples(values)) {
      host.textContent = '暂无趋势样本';
      host.classList.add('is-empty');
      host.removeAttribute('role');
      host.removeAttribute('aria-label');
      return;
    }
    make(host, () => ({
      ...common(), animation: false,
      grid: { left: 1, right: 1, top: 5, bottom: 1 },
      tooltip: { show: false },
      xAxis: { type: 'category', show: false, boundaryGap: false, data: values.map((_, index) => index) },
      yAxis: { type: 'value', show: false, min: 0 },
      series: [{ type: 'line', data: values, symbol: 'circle', symbolSize: 4, showSymbol: true, connectNulls: false, lineStyle: { width: 1.8, color: colors()[0] }, areaStyle: { color: colors()[0], opacity: .09 }, emphasis: { disabled: true } }],
    }));
  });

  const trafficHost = hostFor('traffic');
  if (trafficHost && labels.length && (hasSamples(pv) || hasSamples(uv))) make(trafficHost, () => ({
    ...common(),
    grid: { left: 8, right: 14, top: 45, bottom: 10, containLabel: true },
    legend: { data: ['访问量 PV', '访客量 UV'], right: 4, top: 6, icon: 'roundRect', itemWidth: 13, itemHeight: 4, textStyle: { color: axisColor(), fontSize: 11 } },
    tooltip: { ...(common().tooltip as object), trigger: 'axis', formatter: (items: unknown) => {
      const index = tooltipItem(items).dataIndex ?? 0;
      return `${labels[index] ?? ''}\n访问量 PV：${pv[index] === null ? '未采集' : number(pv[index])}\n访客量 UV：${uv[index] === null ? '未采集' : number(uv[index])}`;
    } },
    xAxis: { type: 'category', data: labels, boundaryGap: false, axisTick: { show: false }, axisLabel: { color: axisColor(), hideOverlap: true, interval: Math.max(0, Math.ceil(labels.length / 7) - 1), fontSize: 11 }, axisLine: { lineStyle: { color: gridLine() } } },
    yAxis: { type: 'value', minInterval: 1, axisLabel: { color: axisColor(), fontSize: 11 }, splitLine: { lineStyle: { color: gridLine(), type: 'dashed' } } },
    series: [
      { name: '访问量 PV', type: 'line', data: pv, symbol: 'circle', symbolSize: 5, showSymbol: true, connectNulls: false, lineStyle: { color: colors()[0], width: 2.5 }, areaStyle: { color: colors()[0], opacity: .1 }, itemStyle: { color: colors()[0] } },
      { name: '访客量 UV', type: 'line', data: uv, symbol: 'circle', symbolSize: 5, showSymbol: true, connectNulls: false, lineStyle: { color: colors()[1], width: 2, type: 'dashed' }, itemStyle: { color: colors()[1] } },
    ],
  }));

  const donut = (name: string, values: NamedValue[]): void => {
    const host = hostFor(name);
    if (!host || !values.length) return;
    make(host, () => ({
      ...common(), color: colors(),
      tooltip: { ...(common().tooltip as object), trigger: 'item', formatter: (item: unknown) => {
        const index = tooltipItem(item).dataIndex ?? 0, point = values[index];
        const total = values.reduce((sum, entry) => sum + entry.value, 0);
        return point ? `${point.name}\n${number(point.value)} 次 · ${(point.value / total * 100).toFixed(1)}%` : '';
      } },
      legend: { bottom: 0, left: 'center', type: 'scroll', itemWidth: 8, itemHeight: 8, icon: 'circle', textStyle: { color: axisColor(), fontSize: 11 }, pageTextStyle: { color: axisColor() } },
      series: [{ type: 'pie', radius: ['49%', '70%'], center: ['50%', '44%'], avoidLabelOverlap: true, minAngle: 3,
        itemStyle: { borderWidth: 2, borderColor: token('--sg-card-strong', '#fff'), borderRadius: 3 },
        label: { show: true, color: axisColor(), fontSize: 10, formatter: '{b}\n{d}%', width: 78, overflow: 'truncate' }, labelLine: { length: 8, length2: 5 }, data: values,
      }],
    }));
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
      xAxis: { type: 'value', minInterval: 1, axisLabel: { color: axisColor(), fontSize: 10 }, splitLine: { lineStyle: { color: gridLine(), type: 'dashed' } } },
      yAxis: { type: 'category', inverse: true, data: categories.map(item => item.name), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: axisColor(), fontSize: 11, width: 100, overflow: 'truncate' } },
      series: [{ type: 'bar', data: categories.map(item => item.count), barMaxWidth: 14, showBackground: true, backgroundStyle: { color: gridLine(), opacity: .35, borderRadius: 7 }, itemStyle: { color: colors()[0], borderRadius: [0, 7, 7, 0] }, label: { show: true, position: 'right', color: axisColor(), fontSize: 11 } }],
    }));
  }

  const calendarHost = hostFor('calendar');
  const calendarValues: Array<[string, number]> = Array.isArray(data.calendar?.values) ? data.calendar.values.filter(item => Array.isArray(item) && /^\d{4}-\d{2}-\d{2}$/.test(item[0]) && numeric(item[1]) !== null) : [];
  const calendarRange = Array.isArray(data.calendar?.range) ? data.calendar.range.filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value)) : [];
  if (calendarHost && calendarRange.length === 2 && calendarValues.length) make(calendarHost, () => ({
    ...common(),
    tooltip: { ...(common().tooltip as object), position: 'top', formatter: (item: unknown) => {
      const point = calendarValues[tooltipItem(item).dataIndex ?? 0];
      return point ? `${point[0]}\n发布与最近更新：${number(point[1])} 篇` : '';
    } },
    visualMap: { min: 0, max: Math.max(1, ...calendarValues.map(item => item[1])), calculable: false, orient: 'horizontal', left: 30, bottom: 2, itemWidth: 8, itemHeight: 85, text: ['多', '少'], textStyle: { color: axisColor(), fontSize: 10 }, inRange: { color: [token('--sg-line', '#e9e9e7'), colors()[0]] } },
    calendar: { range: calendarRange, cellSize: ['auto', 15], top: 34, left: 30, right: 12, bottom: 43,
      dayLabel: { nameMap: ['日', '一', '二', '三', '四', '五', '六'], firstDay: 1, color: axisColor(), fontSize: 10 },
      monthLabel: { nameMap: 'cn', color: axisColor(), fontSize: 10 }, yearLabel: { show: false }, splitLine: { show: false }, itemStyle: { borderWidth: 2, borderColor: token('--sg-card-strong', '#fff') } },
    series: [{ type: 'heatmap', coordinateSystem: 'calendar', data: calendarValues, emphasis: { itemStyle: { borderColor: colors()[1], borderWidth: 1 } } }],
  }));

  const topHost = hostFor('top-posts');
  const topCard = root.querySelector<HTMLElement>('[data-sg-overview-chart="top-posts"]');
  const allPosts: Record<TopMode, Post[]> = { period: posts(data.topPosts?.period), cumulative: posts(data.topPosts?.cumulative) };
  let topMode: TopMode = data.initialTopMode === 'period' ? 'period' : 'cumulative';
  let topChart: echarts.ECharts | null = null;
  const topOption = (): EChartsCoreOption => {
    const values = allPosts[topMode];
    return {
      ...common(),
      grid: { left: 6, right: 48, top: 10, bottom: 8, containLabel: true },
      tooltip: { ...(common().tooltip as object), trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (items: unknown) => {
        const post = values[tooltipItem(items).dataIndex ?? 0];
        return post ? `${post.title}\n${topMode === 'period' ? '周期访问' : '累计阅读'}：${number(post.views)}` : '';
      } },
      xAxis: { type: 'value', minInterval: 1, axisLabel: { color: axisColor(), fontSize: 10 }, splitLine: { lineStyle: { color: gridLine(), type: 'dashed' } } },
      yAxis: { type: 'category', inverse: true, data: values.map(post => compactTitle(post.title, 15)), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: axisColor(), width: 160, overflow: 'truncate', fontSize: 11 } },
      series: [{ type: 'bar', data: values.map(post => post.views), barMaxWidth: 15, itemStyle: { color: colors()[0], borderRadius: [0, 7, 7, 0] }, label: { show: true, position: 'right', color: axisColor(), fontSize: 11 }, emphasis: { itemStyle: { color: colors()[1] } } }],
    };
  };
  const renderTop = (): void => {
    if (!topHost || !topCard) return;
    const values = allPosts[topMode];
    const hasViews = values.some(post => post.views > 0);
    let empty = topCard.querySelector<HTMLElement>('[data-sg-top-empty]');
    if (!empty) { empty = document.createElement('p'); empty.className = 'sg-overview-chart-empty'; empty.dataset.sgTopEmpty = ''; topHost.after(empty); }
    empty.hidden = hasViews;
    empty.textContent = topMode === 'period' ? '当前周期暂无文章阅读样本。' : '暂无累计阅读记录。';
    topHost.hidden = !hasViews;
    if (hasViews) {
      topHost.style.height = `${Math.max(240, values.length * 34 + 48)}px`;
      if (!topChart) {
        topChart = make(topHost, topOption);
        topChart?.on('click', event => {
          const index = Number((event as { dataIndex?: number }).dataIndex);
          const url = safePostUrl(allPosts[topMode][index]?.url ?? '');
          if (url) window.location.assign(url);
        });
      } else { topChart.resize(); topChart.setOption(topOption(), { notMerge: true }); }
    }
    topCard.dataset.topMode = topMode;
    topCard.querySelectorAll<HTMLButtonElement>('[data-sg-top-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.sgTopMode === topMode)));
  };
  if (topHost && topCard) {
    topCard.querySelectorAll<HTMLButtonElement>('[data-sg-top-mode]').forEach(button => pageOn(button, 'click', () => { topMode = button.dataset.sgTopMode === 'period' ? 'period' : 'cumulative'; renderTop(); }));
    const controls = topCard.querySelector<HTMLElement>('.sg-overview-switch');
    if (controls) controls.hidden = false;
    renderTop();
  }
}
