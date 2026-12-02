import * as echarts from 'echarts/core';
import { BarChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';
import { onPageDispose, pageOn } from './lifecycle';

echarts.use([BarChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

type OverviewData = {
  labels: string[];
  published: number[];
  categories: Array<{ name: string; count: number }>;
  topPosts?: Array<{ title: string; views: number; url: string }>;
};

const token = (name: string, fallback: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

export function initOverviewCharts(): void {
  const root = document.querySelector<HTMLElement>('[data-sg-page="overview"]');
  const payload = document.querySelector<HTMLScriptElement>('[data-sg-overview-data]');
  if (!root || !payload || root.dataset.sgCharted === 'true') return;
  let data: OverviewData;
  try { data = JSON.parse(payload.textContent || '{}') as OverviewData; } catch { return; }

  const period = root.querySelector<HTMLSelectElement>('[data-sg-overview-period]');
  const form = period?.form;
  if (period && form) pageOn(period, 'change', () => form.requestSubmit());
  const charts: Array<{ chart: echarts.ECharts; option: () => EChartsCoreOption }> = [];
  const make = (host: HTMLElement, option: () => EChartsCoreOption): echarts.ECharts => {
    const chart = echarts.init(host, undefined, { renderer: 'canvas' });
    chart.setOption(option());
    charts.push({ chart, option });
    return chart;
  };
  const trendHost = root.querySelector<HTMLElement>('[data-sg-overview-chart="published"] .sg-overview-chart');
  if (trendHost && data.labels.length) {
    make(trendHost, () => ({
      animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      grid: { left: 12, right: 14, top: 22, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis', formatter: '{b}<br/>发布 {c} 篇' },
      xAxis: { type: 'category', data: data.labels, axisTick: { show: false }, axisLabel: { color: token('--sg-muted', '#666'), hideOverlap: true, interval: data.labels.length > 45 ? 6 : data.labels.length > 20 ? 2 : 0 }, axisLine: { lineStyle: { color: token('--sg-line', '#ddd') } } },
      yAxis: { type: 'value', minInterval: 1, axisLabel: { color: token('--sg-muted', '#666') }, splitLine: { lineStyle: { color: token('--sg-line', '#ddd'), type: 'dashed' } } },
      series: [{ type: 'bar', data: data.published, barMaxWidth: 26, itemStyle: { color: token('--sg-warm', '#9d3b2f'), borderRadius: [5, 5, 0, 0] } }],
    }));
  }
  const categoryHost = root.querySelector<HTMLElement>('[data-sg-overview-chart="categories"] .sg-overview-chart');
  if (categoryHost && data.categories.length) {
    make(categoryHost, () => ({
      animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      color: [token('--sg-warm', '#9d3b2f'), token('--sg-accent', '#796b88'), '#82908a', '#c89b68', '#7892a8', '#b27d7c'],
      tooltip: { trigger: 'item', formatter: '{b}: {c} 篇 ({d}%)' },
      legend: { show: false },
      series: [{ type: 'pie', radius: ['46%', '72%'], center: ['50%', '50%'], avoidLabelOverlap: true, label: { show: true, color: token('--sg-muted', '#666'), formatter: '{b}  {d}%', fontSize: 11 }, labelLine: { length: 9, length2: 6 }, data: data.categories.map(item => ({ name: item.name, value: item.count })) }],
    }));
  }
  const topPosts = data.topPosts ?? [];
  const postsHost = root.querySelector<HTMLElement>('[data-sg-overview-chart="top-posts"] .sg-overview-chart');
  if (postsHost && topPosts.length) {
    const labels = topPosts.map(post => post.title.length > 16 ? `${post.title.slice(0, 16)}…` : post.title);
    const chart = make(postsHost, () => ({
      animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      grid: { left: 10, right: 42, top: 8, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (items: unknown) => {
        const item = Array.isArray(items) ? items[0] as { dataIndex?: number; value?: number } : {};
        const post = topPosts[item.dataIndex ?? 0];
        return `${post?.title ?? ''}<br/>累计阅读 ${item.value ?? 0}`;
      } },
      xAxis: { type: 'value', min: 0, axisLabel: { color: token('--sg-muted', '#666') }, splitLine: { lineStyle: { color: token('--sg-line', '#ddd'), type: 'dashed' } } },
      yAxis: { type: 'category', inverse: true, data: labels, axisTick: { show: false }, axisLabel: { color: token('--sg-muted', '#666'), width: 170, overflow: 'truncate' }, axisLine: { show: false } },
      series: [{ type: 'bar', data: topPosts.map(post => post.views), barMaxWidth: 22, label: { show: true, position: 'right', color: token('--sg-muted', '#666'), fontSize: 11 }, itemStyle: { color: token('--sg-accent', '#796b88'), borderRadius: [0, 5, 5, 0] } }],
    }));
    chart.getDom().setAttribute('role', 'img');
    chart.getDom().setAttribute('aria-label', '热门文章累计阅读量排名图，完整文章标题见下方可展开明细');
    chart.on('click', event => {
      const index = Number((event as { dataIndex?: number }).dataIndex);
      const url = topPosts[index]?.url;
      if (url) window.location.assign(url);
    });
  }
  if (!charts.length) return;
  root.dataset.sgCharted = 'true';
  root.querySelectorAll<HTMLDetailsElement>('.sg-overview-details').forEach(details => { details.open = false; });
  const resize = new ResizeObserver(() => charts.forEach(({ chart }) => chart.resize()));
  charts.forEach(({ chart }) => { const el = chart.getDom(); if (el) resize.observe(el); });
  let dark = document.documentElement.classList.contains('dark');
  const theme = new MutationObserver(() => {
    const next = document.documentElement.classList.contains('dark');
    if (next === dark) return;
    dark = next;
    charts.forEach(({ chart, option }) => chart.setOption(option(), true));
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  onPageDispose(() => { resize.disconnect(); theme.disconnect(); charts.forEach(({ chart }) => chart.dispose()); });
}
