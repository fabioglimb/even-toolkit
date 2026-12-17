export type DisplayMode = 'chat' | 'text' | 'list' | 'table' | 'detail' | 'chart' | 'dashboard' | 'canvas' | 'image'

export interface GlassDisplayState {
  mode: DisplayMode
  title?: string
  body?: string
  items?: { label: string; detail?: string }[]
  columns?: { header: string; values: string[]; align?: 'left' | 'right'; width?: number }[]
  header?: string
  panes?: { content: string; width?: number }[]
  chart?: {
    type: 'bar' | 'line' | 'sparkline' | 'progress'
    data: { label: string; value: number }[]
    caption?: string
    currency?: string
    unit?: string
  }
  metrics?: { label: string; value: string }[]
  canvasInstructions?: CanvasInstruction[]
  imageUrl?: string
  imageQuery?: string
  imageLayout?: 'full' | 'top' | 'bottom' | 'left' | 'right'
}

export interface CanvasInstruction {
  type: 'rect' | 'line' | 'text' | 'circle'
  x: number
  y: number
  w?: number
  h?: number
  x2?: number
  y2?: number
  r?: number
  text?: string
  fill?: string
  stroke?: string
  fontSize?: number
}

export interface DisplayInstruction {
  layout: unknown
  textContents: Record<string, string>
  chart?: { type: string; data: { label: string; value: number }[]; width: number; height: number }
  canvasInstructions?: CanvasInstruction[]
}

export const DEFAULT_DISPLAY_STATE: GlassDisplayState = {
  mode: 'chat',
}

/** A tool call as returned by any LLM provider, after its JSON arguments are parsed. */
export interface DisplayToolCall {
  id: string
  name: string
  arguments: Record<string, unknown>
}

/** Minimal chat message shape used by the chat fallback renderer. */
export interface DisplayChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
  toolCalls?: { name: string }[]
}

export type DisplayToolName =
  | 'display_text'
  | 'display_list'
  | 'display_table'
  | 'display_detail'
  | 'display_chart'
  | 'display_dashboard'
  | 'display_canvas'
  | 'display_image'
