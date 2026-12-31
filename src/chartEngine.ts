import * as engine from 'echarts/core'
import { BarChart, LineChart, PieChart, ScatterChart, SankeyChart } from 'echarts/charts'
import {
  TooltipComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  GraphicComponent,
} from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { formats, dataFor, parsed, parseGrid } from './creative'
import { type Card } from './model'
engine.use([
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  SankeyChart,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  GraphicComponent,
  SVGRenderer,
])
export function options(c: Card, inputs: Card[], width: number, height: number) {
  const { data, paint } = dataFor(c, inputs),
    m = c.meta || {}
  const str = (key: string) => (typeof m[key] === 'string' ? String(m[key]).slice(0, 160) : '')
  const kind = formats.includes(str('chartType')) ? str('chartType') : 'Bar'
  const rows = parseGrid(data.body),
    items = parsed(rows, kind)
  const fontSize =
    Math.max(9, Math.min(22, Number(m.fontSize) || 11)) *
    Math.max(1, Math.min(width / 500, height / 300))
  const unit = str('unit'),
    legend = m.legend === true,
    stroke = '#64748b'
  const zh = m.language === '中文'
  const local = (s: string) => s.split(' / ')[zh ? 1 : 0] || s.split(' / ')[0]
  const clean = (s: string) => local(s).replace(/[{}]/g, '').slice(0, 100)
  const num = (n: number) =>
    n.toLocaleString(zh ? 'zh-CN' : 'en-SG', { maximumFractionDigits: m.round ? 0 : 6 }) +
    (unit ? ' ' + unit : '')
  const top = fontSize * (legend ? 7 : 5.2)
  const common = {
    animation: false,
    color: paint,
    backgroundColor: 'transparent',
    textStyle: { fontSize },
    title: {
      text: clean(c.title || rows[0][1]),
      subtext: clean(str('subtitle') || (data.meta?.example ? (zh ? '示例数据' : 'Sample data') : unit)),
      left: 8,
      top: 5,
      textStyle: { fontSize: fontSize * 1.45, width: width - 35, overflow: 'truncate' },
      subtextStyle: { fontSize, width: width - 35, overflow: 'truncate' },
    },
    tooltip: {
      trigger: 'item',
      renderMode: 'richText',
      confine: true,
      valueFormatter: (value: unknown) => (typeof value === 'number' ? num(value) : String(value)),
    },
    legend: { show: legend, top: fontSize * 4, type: 'scroll', textStyle: { fontSize } },
  }
  if (kind === 'Big number')
    return {
      ...common,
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: '45%',
          style: {
            text: num(items[0].value),
            fontSize: Math.min((width / num(items[0].value).length) * 1.3, height * 0.23),
            fontWeight: 700,
            fill: paint[0],
          },
        },
        {
          type: 'text',
          left: 'center',
          top: '74%',
          style: { text: clean(items[0].name), fontSize: fontSize * 1.2, fill: stroke },
        },
      ],
    }
  if (kind === 'Sankey')
    return {
      ...common,
      series: [
        {
          type: 'sankey',
          top,
          left: 12,
          right: '25%',
          bottom: 22,
          draggable: false,
          lineStyle: { color: 'gradient' },
          data: [...new Set(items.flatMap((i) => [i.name, i.to]))].map((name) => ({ name })),
          links: items.map((i) => ({ source: i.name, target: i.to, value: i.value })),
        },
      ],
    }
  if (kind === 'Pie' || kind === 'Donut')
    return {
      ...common,
      series: [
        {
          type: 'pie',
          top,
          bottom: 8,
          radius: [kind === 'Pie' ? 0 : '37%', '66%'],
          data: items.map((i) => ({ name: clean(i.name), value: i.value })),
          label: { show: m.labels !== false, formatter: '{b}\n{d}%' },
        },
      ],
    }
  const horizontal = kind === 'Ranking',
    scatter = kind === 'Scatter'
  if (horizontal) items.sort((a, b) => a.value - b.value)
  const axis = {
    type: 'value',
    splitLine: { show: m.grid !== false, lineStyle: { color: '#aab7c344' } },
    axisLabel: { color: stroke, fontSize },
    name: clean(str('yAxis')),
    nameGap: 6,
  }
  const cat = {
    type: scatter ? 'value' : 'category',
    name: clean(str('xAxis')),
    axisLabel: { color: stroke, fontSize, width: Math.max(55, width / 5), overflow: 'truncate' },
    data: scatter ? undefined : items.map((i) => clean(i.name)),
  }
  return {
    ...common,
    grid: { left: 15, right: str('xAxis') ? 55 : 25, top, bottom: 16, containLabel: true },
    xAxis: horizontal ? axis : cat,
    yAxis: horizontal ? cat : axis,
    series: items[0].values.map((_, i) => ({
      name: clean(rows[0][i + 1]),
      type: scatter ? 'scatter' : ['Line', 'Area', 'Timeline'].includes(kind) ? 'line' : 'bar',
      step: kind === 'Timeline' ? 'end' : undefined,
      areaStyle: kind === 'Area' ? {} : undefined,
      stack: kind === 'Stacked bar' ? 'total' : undefined,
      colorBy: kind === 'Bar' || horizontal ? 'data' : 'series',
      symbolSize: kind === 'Timeline' ? 12 : 8,
      barMaxWidth: 54,
      itemStyle: { borderRadius: 4 },
      label: {
        show: m.labels === true,
        position: horizontal ? 'insideRight' : 'top',
        fontSize,
        formatter: (p: { dataIndex: number }) => num(items[p.dataIndex].values[i]),
      },
      data: items.map((item) => (scatter ? [Number(item.name), item.value] : item.values[i])),
    })),
  }
}
export function draw(
  el: HTMLDivElement,
  c: Card,
  inputs: Card[],
  w = el.clientWidth,
  h = el.clientHeight,
) {
  const opts = options(c, inputs, w, h)
  const chart = engine.init(el, undefined, { renderer: 'svg', width: w, height: h })
  try {
    chart.setOption(opts)
  } catch (e) {
    chart.dispose()
    throw e
  }
  return chart
}
