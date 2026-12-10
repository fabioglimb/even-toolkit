import type { DisplayToolCall } from './types.js'
import type { GlassDisplayState, DisplayMode } from './types.js'

export function processToolCall(toolCall: DisplayToolCall): GlassDisplayState {
  const args = toolCall.arguments

  switch (toolCall.name) {
    case 'display_text':
      return {
        mode: 'text',
        title: asStr(args.title),
        body: asStr(args.body) ?? '',
      }

    case 'display_list':
      return {
        mode: 'list',
        title: asStr(args.title) ?? 'List',
        items: asArr(args.items).map((item: any, i: number) => ({
          label: (args.numbered ? `${i + 1}. ` : '') + (item?.label ?? ''),
          detail: item?.detail,
        })),
      }

    case 'display_table':
      return {
        mode: 'table',
        title: asStr(args.title),
        columns: asArr(args.columns).map((c: any) => ({
          header: c?.header ?? '',
          values: asArr(c?.values).map(String),
          align: c?.align,
        })),
      }

    case 'display_detail':
      return {
        mode: 'detail',
        header: asStr(args.header) ?? 'Detail',
        panes: asArr(args.panes).map((p: any) => ({
          content: p?.content ?? '',
          width: p?.width,
        })),
      }

    case 'display_chart':
      return {
        mode: 'chart',
        title: asStr(args.title),
        chart: {
          type: (args.chartType ?? 'bar') as 'bar' | 'line' | 'sparkline' | 'progress',
          data: asArr(args.data).map((d: any) => ({
            label: String(d?.label ?? ''),
            value: Number(d?.value) || 0,
          })),
          caption: asStr(args.caption),
          currency: asStr(args.currency),
          unit: asStr(args.unit),
        },
      }

    case 'display_dashboard':
      return {
        mode: 'dashboard',
        title: asStr(args.title) ?? 'Dashboard',
        metrics: asArr(args.metrics).map((m: any) => ({
          label: m?.label ?? '',
          value: String(m?.value ?? ''),
        })),
        chart: (args.visual as any)?.type === 'chart'
          ? {
              type: ((args.visual as any).chartType ?? 'bar') as 'bar' | 'line' | 'sparkline',
              data: asArr((args.visual as any).data).map((d: any) => ({
                label: String(d?.label ?? ''),
                value: Number(d?.value) || 0,
              })),
              currency: asStr((args.visual as any).currency),
              unit: asStr((args.visual as any).unit),
            }
          : (args.visual as any)?.type === 'progress'
            ? {
                type: 'progress' as const,
                data: [{ label: '', value: Number((args.visual as any).progressPercent) || 0 }],
                unit: '%',
              }
            : undefined,
      }

    case 'display_canvas':
      return {
        mode: 'canvas',
        canvasInstructions: asArr(args.tiles).flatMap((tile: any) =>
          asArr(tile?.instructions).map((inst: any) => ({
            ...inst,
            x: (Number(inst?.x) || 0) + (Number(tile?.x) || 0),
            y: (Number(inst?.y) || 0) + (Number(tile?.y) || 0),
          })),
        ),
        body: asStr(args.caption),
      }

    case 'display_image': {
      const caption = asStr(args.caption)
      const layout = asStr(args.layout) ?? (caption?.trim() ? 'left' : 'full')
      const validLayouts = ['full', 'top', 'bottom', 'left', 'right']
      return {
        mode: 'image',
        imageUrl: asStr(args.url) ?? '',
        imageQuery: asStr(args.query),
        title: asStr(args.title),
        body: caption,
        imageLayout: validLayouts.includes(layout) ? layout as GlassDisplayState['imageLayout'] : 'full',
      }
    }

    default:
      return { mode: 'chat' }
  }
}

function asStr(v: unknown): string | undefined {
  return typeof v === 'string' ? v : v != null ? String(v) : undefined
}

function asArr(v: unknown): any[] {
  return Array.isArray(v) ? v : []
}

export function getPageModeForDisplay(
  displayMode: DisplayMode,
): 'main' | 'text' | 'split' | 'columns' {
  switch (displayMode) {
    case 'detail':
      return 'split'
    case 'table':
      return 'split'
    default:
      return 'text'
  }
}
