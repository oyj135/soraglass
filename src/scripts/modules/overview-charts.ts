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
  const make = (host: HTMLElement, option: () => EChartsCoreOption): void => {
    const chart = echarts.init(host, undefined, { renderer: 'canvas' });
    chart.setOption(option());
    charts.push({ chart, option });
  };
  const trendHost = root.querySelector<HTMLElement>('[data-sg-overview-chart="published"] .sg-overview-chart');
  if (trendHost && data.labels.length) {
    trendHost.setAttribute('aria-hidden', 'true');
    make(trendHost, () => ({
      animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      grid: { left: 12, right: 14, top: 20, bottom: 4, containLabel: true },
      tooltip: { trigger: 'axis', formatter: '{b}<br/>发布 {c} 篇' },
      xAxis: { type: 'category', data: data.labels, axisTick: { show: false }, axisLabel: { color: token('--sg-muted', '#666'), hideOverlap: true }, axisLine: { lineStyle: { color: token('--sg-line', '#ddd') } } },
      yAxis: { type: 'value', minInterval: 1, axisLabel: { color: token('--sg-muted', '#666') }, splitLine: { lineStyle: { color: token('--sg-line', '#ddd'), type: 'dashed' } } },
      series: [{ type: 'bar', data: data.published, barMaxWidth: 26, itemStyle: { color: token('--sg-warm', '#9d3b2f'), borderRadius: [5, 5, 0, 0] } }],
    }));
  }
  const categoryHost = root.querySelector<HTMLElement>('[data-sg-overview-chart="categories"] .sg-overview-chart');
  if (categoryHost && data.categories.length) {
    categoryHost.setAttribute('aria-hidden', 'true');
    make(categoryHost, () => ({
      animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      color: [token('--sg-warm', '#9d3b2f'), token('--sg-accent', '#796b88'), '#82908a', '#c89b68', '#7892a8', '#b27d7c'],
      tooltip: { trigger: 'item', formatter: '{b}: {c} 篇 ({d}%)' },
      legend: { show: false },
      series: [{ type: 'pie', radius: ['48%', '76%'], center: ['50%', '50%'], avoidLabelOverlap: true, label: { show: false }, data: data.categories.map(item => ({ name: item.name, value: item.count })) }],
    }));
  }
  if (!charts.length) return;
  root.dataset.sgCharted = 'true';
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
