import type { DisplayData, SplitData } from '../glasses/types.js'
import { GLASSES_TEXT_MAX_CHARS, line, glassHeader } from '../glasses/types.js'
import {
  buildImageTileTextDisplay,
  buildScrollableContent,
  buildScrollableList,
  buildScrollableSplitPanes,
  buildSplitTable,
  DEFAULT_CONTENT_SLOTS,
} from '../glasses/glass-display-builders.js'
import { buildChatDisplay } from '../glasses/glass-chat-display.js'
import type { ChatLine } from '../glasses/glass-chat-display.js'
import { wordWrap } from '../glasses/paginate-text.js'
import { kvLine, progressBar, fieldJoin } from '../glasses/glass-format.js'
import { truncate } from '../glasses/text-utils.js'
import type { GlassDisplayState, DisplayChatMessage } from './types.js'
import { renderChart as renderChartToCanvas } from './chart-renderer.js'

const MAX_CHARS = GLASSES_TEXT_MAX_CHARS
const SPLIT_HEADER_H = 72
const TABLE_PANE_Y = 60
const TABLE_BODY_ROWS = 5
const TABLE_VISIBLE_ROWS = 4
const DETAIL_BODY_ROWS = 7
const DETAIL_VISIBLE_ROWS = 6
const IMAGE_TILE_TEXT_BODY_ROWS = 4
const IMAGE_TILE_TEXT_VISIBLE_ROWS = 3

export function renderChatDisplay(
  messages: DisplayChatMessage[],
  streamingContent: string | null,
  title: string,
  actionBar: string,
  scrollOffset: number,
): DisplayData {
  const chatLines: ChatLine[] = []

  for (const msg of messages) {
    if (msg.role === 'user') {
      chatLines.push({ type: 'prompt', text: msg.content })
    } else if (msg.role === 'assistant') {
      chatLines.push({ type: 'text', text: msg.content })
      if (msg.toolCalls) {
        for (const tc of msg.toolCalls) {
          chatLines.push({ type: 'tool', text: tc.name })
        }
      }
    }
  }

  if (streamingContent) {
    chatLines.push({ type: 'text', text: streamingContent })
  }

  return buildChatDisplay({ title, actionBar, chatLines, scrollOffset })
}

export function renderDisplayState(
  state: GlassDisplayState,
  title: string,
  actionBar: string,
  scrollPos: number,
): DisplayData | SplitData {
  switch (state.mode) {
    case 'text':
      return renderText(state, title, actionBar, scrollPos)
    case 'list':
      return renderList(state, title, actionBar, scrollPos)
    case 'table':
      return renderTable(state, title, actionBar, scrollPos)
    case 'detail':
      return renderDetail(state, title, actionBar, scrollPos)
    case 'chart':
      return renderChart(state, title, actionBar, scrollPos)
    case 'dashboard':
      return renderDashboard(state, title, actionBar, scrollPos)
    default:
      return { lines: [...glassHeader(title, actionBar), line('No display data', 'meta')] }
  }
}

function renderText(
  state: GlassDisplayState,
  title: string,
  actionBar: string,
  scrollPos: number,
): DisplayData {
  const heading = state.title ?? title
  const contentLines = wordWrap(state.body ?? '', MAX_CHARS)
  return buildScrollableContent({ title: heading, actionBar, contentLines, scrollPos })
}

function renderList(
  state: GlassDisplayState,
  title: string,
  actionBar: string,
  scrollPos: number,
): DisplayData {
  const heading = state.title ?? title
  const items = state.items ?? []
  const lines = [...glassHeader(heading, actionBar)]

  const listLines = buildScrollableList({
    items,
    highlightedIndex: scrollPos,
    maxVisible: DEFAULT_CONTENT_SLOTS,
    formatter: (item) => {
      const label = truncate(item.label, item.detail ? MAX_CHARS - item.detail.length - 3 : MAX_CHARS)
      return item.detail ? fieldJoin(label, item.detail) : label
    },
  })

  lines.push(...listLines)
  return { lines }
}

function renderTable(
  state: GlassDisplayState,
  title: string,
  actionBar: string,
  scrollPos: number,
): SplitData {
  return buildSplitTable({
    title: state.title ?? title,
    actionBar,
    columns: state.columns ?? [],
    scrollPos,
    headerHeight: SPLIT_HEADER_H,
    paneY: TABLE_PANE_Y,
    bodyRows: TABLE_BODY_ROWS,
    visibleRows: TABLE_VISIBLE_ROWS,
  })
}

function renderDetail(
  state: GlassDisplayState,
  title: string,
  actionBar: string,
  scrollPos: number,
): SplitData {
  return buildScrollableSplitPanes({
    title: state.header ?? title,
    actionBar,
    panes: state.panes ?? [],
    scrollPos,
    headerHeight: SPLIT_HEADER_H,
    bodyRows: DETAIL_BODY_ROWS,
    visibleRows: DETAIL_VISIBLE_ROWS,
  })
}

function renderChart(
  state: GlassDisplayState,
  title: string,
  actionBar: string,
  scrollPos: number,
): DisplayData {
  const heading = state.title ?? title
  const chart = state.chart

  if (!chart) {
    return renderImageTileText(heading, actionBar, ['No chart data'], scrollPos)
  }

  const chartLines = renderChartAsText(chart)
  if (chart.caption) chartLines.push(...wordWrap(chart.caption, MAX_CHARS))

  return renderImageTileText(heading, actionBar, chartLines, scrollPos)
}

function renderDashboard(
  state: GlassDisplayState,
  title: string,
  actionBar: string,
  scrollPos: number,
): DisplayData {
  const heading = state.title ?? title
  const contentLines: string[] = []

  for (const m of state.metrics ?? []) {
    contentLines.push(kvLine(m.label, m.value))
  }

  if (state.chart) {
    const chartLines = renderChartAsText(state.chart)
    contentLines.push(...chartLines)
  }

  const lines = contentLines.length ? contentLines : ['No dashboard data']
  return state.chart?.data?.length
    ? renderImageTileText(heading, actionBar, lines, scrollPos)
    : buildScrollableContent({ title: heading, actionBar, contentLines: lines, scrollPos })
}

function renderImageTileText(
  title: string,
  actionBar: string,
  contentLines: string[],
  scrollPos: number,
): DisplayData {
  return buildImageTileTextDisplay({
    title,
    actionBar,
    contentLines,
    scrollPos,
    bodyRows: IMAGE_TILE_TEXT_BODY_ROWS,
    visibleRows: IMAGE_TILE_TEXT_VISIBLE_ROWS,
  })
}

function renderChartAsText(
  chart: NonNullable<GlassDisplayState['chart']>,
): string[] {
  const data = chart.data
  if (!data.length) return ['(empty)']

  switch (chart.type) {
    case 'bar': {
      const max = Math.max(...data.map((d) => d.value))
      return data.map((d) => {
        const barLen = max > 0 ? Math.round((d.value / max) * 20) : 0
        const bar = '█'.repeat(barLen) + '░'.repeat(20 - barLen)
        return `${truncate(d.label, 8).padEnd(8)} ${bar} ${d.value}`
      })
    }
    case 'line': {
      const max = Math.max(...data.map((d) => d.value))
      const min = Math.min(...data.map((d) => d.value))
      const range = max - min || 1
      const height = 5
      const rows: string[] = []
      for (let row = height - 1; row >= 0; row--) {
        const threshold = min + (range * row) / (height - 1)
        let r = ''
        for (const d of data) {
          r += d.value >= threshold ? '●' : ' '
        }
        rows.push(r)
      }
      return rows
    }
    case 'sparkline': {
      const max = Math.max(...data.map((d) => d.value))
      const blocks = '▁▂▃▄▅▆▇█'
      let spark = ''
      for (const d of data) {
        const idx = max > 0 ? Math.round((d.value / max) * 7) : 0
        spark += blocks[idx]
      }
      return [spark]
    }
    case 'progress': {
      return data.map((d) => {
        const pct = Math.round(d.value)
        return `${d.label ? truncate(d.label, 10).padEnd(10) + ' ' : ''}${progressBar(pct, 20)} ${pct}%`
      })
    }
    default:
      return ['(unsupported chart)']
  }
}

export function renderChartImage(
  chart: NonNullable<GlassDisplayState['chart']>,
): HTMLCanvasElement | null {
  if (!chart.data.length) return null
  return renderChartToCanvas(chart)
}
