/**
 * Chart renderer — draws charts on HTMLCanvasElement for G2 image tiles.
 * Uses actual Canvas 2D API (greyscale on black) matching even-market's pattern.
 * Output is fed to encodeTilesBatch() for PNG encoding.
 */
import { CHART_CANVAS_W, CHART_CANVAS_H } from '../glasses/layout.js'

let canvas: HTMLCanvasElement | null = null
let ctx: CanvasRenderingContext2D | null = null

type ChartDatum = { label: string; value: number }
type ChartSpec = {
  type: string
  data: ChartDatum[]
  title?: string
  caption?: string
  currency?: string
  unit?: string
  context?: string
}
type ValueFormat = { prefix: string; suffix: string }

function ensureCanvas(): CanvasRenderingContext2D {
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.width = CHART_CANVAS_W
    canvas.height = CHART_CANVAS_H
  }
  if (!ctx) {
    ctx = canvas.getContext('2d')!
    ctx.imageSmoothingEnabled = false
  }
  return ctx
}

export function getChartCanvas(): HTMLCanvasElement {
  ensureCanvas()
  return canvas!
}

function formatChartValue(value: number, valueFormat: ValueFormat = { prefix: '', suffix: '' }): string {
  const abs = Math.abs(value)
  const compact = abs >= 1_000_000
    ? `${formatShortNumber(value / 1_000_000)}M`
    : abs >= 1_000
      ? `${formatShortNumber(value / 1_000)}K`
      : formatShortNumber(value)
  return `${valueFormat.prefix}${compact}${valueFormat.suffix}`
}

function formatShortNumber(value: number): string {
  if (Number.isInteger(value)) return String(value)
  const rounded = Math.abs(value) >= 10 ? value.toFixed(0) : value.toFixed(1)
  return rounded.replace(/\.0$/, '')
}

function setupChartText(c: CanvasRenderingContext2D): void {
  c.font = '10px monospace'
  c.textBaseline = 'top'
  c.textAlign = 'left'
}

function drawCenteredText(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, fill = '#ffffff'): void {
  setupChartText(c)
  const metrics = c.measureText(text)
  const width = Math.min(maxW, metrics.width)
  const tx = Math.round(x - width / 2)
  c.fillStyle = fill
  c.fillText(text, tx, Math.round(y), maxW)
}

function drawRightText(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, fill = '#ffffff'): void {
  setupChartText(c)
  c.fillStyle = fill
  c.fillText(text, Math.round(x - Math.min(maxW, c.measureText(text).width)), Math.round(y), maxW)
}

function symbolForCurrency(value?: string): string {
  const raw = (value ?? '').trim()
  const key = raw.toLowerCase()
  if (!key) return ''
  if (raw === '$' || key === 'usd' || key === 'dollar' || key === 'dollars' || key === 'us dollar' || key === 'us dollars') return '$'
  if (raw === '€' || key === 'eur' || key === 'euro' || key === 'euros') return '€'
  if (raw === '£' || key === 'gbp' || key === 'pound' || key === 'pounds') return '£'
  if (raw === '¥' || key === 'jpy' || key === 'yen' || key === 'yuan') return '¥'
  if (raw === '₿' || key === 'btc' || key === 'bitcoin') return '₿'
  return raw.length <= 3 ? raw.toUpperCase() + ' ' : raw
}

function inferCurrencyFromContext(context: string): string {
  const c = context.toLowerCase()
  if (/[€]/.test(context) || /\b(eur|euro|euros)\b/.test(c)) return '€'
  if (/[$]/.test(context) || /\b(usd|dollar|dollars)\b/.test(c)) return '$'
  if (/[£]/.test(context) || /\b(gbp|pound|pounds)\b/.test(c)) return '£'
  if (/[¥]/.test(context) || /\b(jpy|yen|yuan)\b/.test(c)) return '¥'
  if (/[₿]/.test(context) || /\b(btc|bitcoin)\b/.test(c)) return '₿'
  return ''
}

function inferUnitFromContext(context: string): string {
  const c = context.toLowerCase()
  if (/%|\b(percent|percentage)\b/.test(c)) return '%'
  if (/\b(ms|milliseconds|latency)\b/.test(c)) return 'ms'
  if (/\b(celsius|temperature|temp)\b/.test(c)) return 'C'
  return ''
}

function valueFormatForChart(chart: Pick<ChartSpec, 'title' | 'caption' | 'currency' | 'unit' | 'context' | 'data'>): ValueFormat {
  const context = [
    chart.currency,
    chart.unit,
    chart.title,
    chart.caption,
    chart.context,
    chart.data.map((d) => d.label).join(' '),
  ].filter(Boolean).join(' ')

  const currency = symbolForCurrency(chart.currency) || inferCurrencyFromContext(context)
  if (currency) return { prefix: currency, suffix: '' }

  const unit = (chart.unit ?? '').trim() || inferUnitFromContext(context)
  if (!unit) return { prefix: '', suffix: '' }
  if (unit === '%' || unit === '°' || unit.startsWith('/')) return { prefix: '', suffix: unit }
  if (/^[a-zA-Z]+$/.test(unit)) return { prefix: '', suffix: unit }
  return { prefix: '', suffix: unit }
}

export function renderBarChart(data: ChartDatum[], valueFormat?: ValueFormat): HTMLCanvasElement {
  const c = ensureCanvas()
  c.fillStyle = '#000000'
  c.fillRect(0, 0, CHART_CANVAS_W, CHART_CANVAS_H)
  if (!data.length) return canvas!

  const padX = 4
  const padTop = 14
  const padBottom = 4
  const w = CHART_CANVAS_W - padX * 2
  const h = CHART_CANVAS_H - padTop - padBottom
  const max = Math.max(...data.map((d) => d.value), 1)
  const count = Math.min(data.length, 12)
  const gap = 2
  const barW = Math.max(3, Math.floor((w - gap * (count - 1)) / count))

  // Baseline
  c.strokeStyle = '#404040'
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(padX, padTop + h)
  c.lineTo(padX + w, padTop + h)
  c.stroke()

  for (let i = 0; i < count; i++) {
    const d = data[i]!
    const barH = Math.max(1, Math.round((d.value / max) * h))
    const x = padX + i * (barW + gap)
    const y = padTop + h - barH

    c.fillStyle = '#d0d0d0'
    c.fillRect(x, y, barW, barH)

    // Highlight edge
    if (barW > 4 && barH > 4) {
      c.fillStyle = '#e8e8e8'
      c.fillRect(x, y, barW, 1)
      c.fillRect(x, y, 1, barH)
    }

    const value = formatChartValue(d.value, valueFormat)
    if (barH >= 14) {
      drawCenteredText(c, value, x + barW / 2, y + 2, barW - 2, '#000000')
    } else {
      drawCenteredText(c, value, x + barW / 2, Math.max(0, y - 12), barW + gap, '#ffffff')
    }
  }

  return canvas!
}

export function renderLineChart(data: ChartDatum[], valueFormat?: ValueFormat): HTMLCanvasElement {
  const c = ensureCanvas()
  c.fillStyle = '#000000'
  c.fillRect(0, 0, CHART_CANVAS_W, CHART_CANVAS_H)
  if (data.length < 2) return canvas!

  const padX = 12
  const padTop = 14
  const padBottom = 14
  const w = CHART_CANVAS_W - padX * 2
  const h = CHART_CANVAS_H - padTop - padBottom
  const max = Math.max(...data.map((d) => d.value))
  const min = Math.min(...data.map((d) => d.value))
  const range = max - min || 1
  const points = data.map((d, i) => ({
    ...d,
    x: padX + (i / (data.length - 1)) * w,
    y: padTop + h - ((d.value - min) / range) * h,
  }))

  // Fill area under curve
  c.beginPath()
  c.moveTo(padX, padTop + h)
  for (const p of points) {
    c.lineTo(p.x, p.y)
  }
  c.lineTo(padX + w, padTop + h)
  c.closePath()
  c.fillStyle = 'rgba(255,255,255,0.06)'
  c.fill()

  // Line
  c.beginPath()
  points.forEach((p, i) => {
    if (i === 0) c.moveTo(p.x, p.y)
    else c.lineTo(p.x, p.y)
  })
  c.strokeStyle = '#e0e0e0'
  c.lineWidth = 2
  c.stroke()

  // Data points and values
  points.forEach((p, i) => {
    c.beginPath()
    c.arc(p.x, p.y, 2, 0, Math.PI * 2)
    c.fillStyle = '#ffffff'
    c.fill()

    const value = formatChartValue(p.value, valueFormat)
    const labelY = p.y < CHART_CANVAS_H / 2 ? p.y + 5 : p.y - 13
    const labelX = i === 0 ? p.x + 14 : i === points.length - 1 ? p.x - 14 : p.x
    drawCenteredText(c, value, labelX, labelY, 42, '#ffffff')
  })

  return canvas!
}

export function renderSparkline(data: ChartDatum[], valueFormat?: ValueFormat): HTMLCanvasElement {
  const c = ensureCanvas()
  c.fillStyle = '#000000'
  c.fillRect(0, 0, CHART_CANVAS_W, CHART_CANVAS_H)
  if (data.length < 2) return canvas!

  const padX = 10
  const padTop = 14
  const padBottom = 14
  const w = CHART_CANVAS_W - padX * 2
  const h = CHART_CANVAS_H - padTop - padBottom
  const max = Math.max(...data.map((d) => d.value))
  const min = Math.min(...data.map((d) => d.value))
  const range = max - min || 1
  const points = data.map((d, i) => ({
    ...d,
    x: padX + (i / (data.length - 1)) * w,
    y: padTop + h - ((d.value - min) / range) * h,
  }))

  c.beginPath()
  points.forEach((p, i) => {
    if (i === 0) c.moveTo(p.x, p.y)
    else c.lineTo(p.x, p.y)
  })
  c.strokeStyle = '#c0c0c0'
  c.lineWidth = 1.5
  c.stroke()

  const first = points[0]!
  const last = points[points.length - 1]!
  c.fillStyle = '#ffffff'
  c.beginPath()
  c.arc(first.x, first.y, 2, 0, Math.PI * 2)
  c.fill()
  c.beginPath()
  c.arc(last.x, last.y, 2, 0, Math.PI * 2)
  c.fill()

  drawCenteredText(c, formatChartValue(first.value, valueFormat), first.x + 18, first.y < CHART_CANVAS_H / 2 ? first.y + 5 : first.y - 13, 50)
  drawCenteredText(c, formatChartValue(last.value, valueFormat), last.x - 18, last.y < CHART_CANVAS_H / 2 ? last.y + 5 : last.y - 13, 50)

  return canvas!
}

export function renderProgressBars(data: ChartDatum[]): HTMLCanvasElement {
  const c = ensureCanvas()
  c.fillStyle = '#000000'
  c.fillRect(0, 0, CHART_CANVAS_W, CHART_CANVAS_H)
  if (!data.length) return canvas!

  const pad = 6
  const labelW = 76
  const valueW = 36
  const trackX = pad + labelW
  const trackW = CHART_CANVAS_W - trackX - valueW - pad
  const count = Math.min(data.length, 6)
  const barH = Math.max(6, Math.floor((CHART_CANVAS_H - pad * 2) / count) - 4)

  for (let i = 0; i < count; i++) {
    const d = data[i]!
    const y = pad + i * (barH + 4)
    const pct = Math.max(0, Math.min(100, d.value))
    const filledW = Math.round((pct / 100) * trackW)

    setupChartText(c)
    c.fillStyle = '#d8d8d8'
    c.fillText(d.label.slice(0, 10), pad, y - 1, labelW - 4)

    // Background track
    c.fillStyle = '#303030'
    c.fillRect(trackX, y, trackW, barH)

    // Filled portion
    if (filledW > 0) {
      c.fillStyle = '#d0d0d0'
      c.fillRect(trackX, y, filledW, barH)
    }

    drawRightText(c, `${Math.round(pct)}%`, CHART_CANVAS_W - pad, y - 1, valueW)
  }

  return canvas!
}

/** Render any chart type and return the canvas. */
export function renderChart(chart: ChartSpec): HTMLCanvasElement {
  const valueFormat = valueFormatForChart(chart)
  switch (chart.type) {
    case 'bar':
      return renderBarChart(chart.data, valueFormat)
    case 'line':
      return renderLineChart(chart.data, valueFormat)
    case 'sparkline':
      return renderSparkline(chart.data, valueFormat)
    case 'progress':
      return renderProgressBars(chart.data)
    default:
      return renderBarChart(chart.data, valueFormat)
  }
}
