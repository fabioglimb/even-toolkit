/**
 * Canvas instruction renderer — interprets AI-generated drawing instructions
 * and renders them on an HTMLCanvasElement for G2 image tiles.
 * Handles rect, line, circle, text primitives in greyscale.
 */
import { CHART_CANVAS_W, CHART_CANVAS_H } from '../glasses/layout.js'
import type { CanvasInstruction } from './types.js'

let canvas: HTMLCanvasElement | null = null
let ctx: CanvasRenderingContext2D | null = null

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

/** Convert a fill/stroke value to a CSS color string. */
function toColor(v: string | number | undefined, fallback: string): string {
  if (v == null) return fallback
  if (typeof v === 'number') {
    const g = Math.max(0, Math.min(255, Math.round(v)))
    return `rgb(${g},${g},${g})`
  }
  const s = String(v).trim()
  if (/^\d+$/.test(s)) {
    const g = Math.max(0, Math.min(255, Number(s)))
    return `rgb(${g},${g},${g})`
  }
  if (s.startsWith('#') || s.startsWith('rgb')) return s
  return fallback
}

/** Scale instructions to fit the 576×100 canvas, preserving aspect ratio. */
function computeScale(instructions: CanvasInstruction[]): { sx: number; sy: number; ox: number; oy: number } {
  if (instructions.length === 0) return { sx: 1, sy: 1, ox: 0, oy: 0 }

  let maxX = 0, maxY = 0
  for (const inst of instructions) {
    const x = inst.x + (inst.w ?? inst.r ?? 0)
    const y = inst.y + (inst.h ?? inst.r ?? 0)
    if (inst.x2 != null) { maxX = Math.max(maxX, inst.x2); maxY = Math.max(maxY, inst.y2 ?? y) }
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }

  if (maxX === 0 || maxY === 0) return { sx: 1, sy: 1, ox: 0, oy: 0 }

  const sx = CHART_CANVAS_W / maxX
  const sy = CHART_CANVAS_H / maxY
  const scale = Math.min(sx, sy)
  const ox = Math.floor((CHART_CANVAS_W - maxX * scale) / 2)
  const oy = Math.floor((CHART_CANVAS_H - maxY * scale) / 2)
  return { sx: scale, sy: scale, ox, oy }
}

export function renderCanvasInstructions(instructions: CanvasInstruction[]): HTMLCanvasElement {
  const c = ensureCanvas()
  c.fillStyle = '#000000'
  c.fillRect(0, 0, CHART_CANVAS_W, CHART_CANVAS_H)
  if (!instructions.length) return canvas!

  const { sx, sy, ox, oy } = computeScale(instructions)

  for (const inst of instructions) {
    const x = inst.x * sx + ox
    const y = inst.y * sy + oy

    switch (inst.type) {
      case 'rect': {
        const w = (inst.w ?? 10) * sx
        const h = (inst.h ?? 10) * sy
        if (inst.fill != null) {
          c.fillStyle = toColor(inst.fill, '#808080')
          c.fillRect(x, y, w, h)
        }
        if (inst.stroke != null) {
          c.strokeStyle = toColor(inst.stroke, '#c0c0c0')
          c.lineWidth = 1
          c.strokeRect(x, y, w, h)
        }
        if (inst.fill == null && inst.stroke == null) {
          c.fillStyle = '#808080'
          c.fillRect(x, y, w, h)
        }
        break
      }

      case 'line': {
        const x2 = (inst.x2 ?? inst.x + 50) * sx + ox
        const y2 = (inst.y2 ?? inst.y) * sy + oy
        c.strokeStyle = toColor(inst.stroke ?? inst.fill, '#c0c0c0')
        c.lineWidth = 1
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x2, y2)
        c.stroke()
        break
      }

      case 'circle': {
        const r = (inst.r ?? 10) * Math.min(sx, sy)
        c.beginPath()
        c.arc(x, y, r, 0, Math.PI * 2)
        if (inst.fill != null) {
          c.fillStyle = toColor(inst.fill, '#808080')
          c.fill()
        }
        if (inst.stroke != null) {
          c.strokeStyle = toColor(inst.stroke, '#c0c0c0')
          c.lineWidth = 1
          c.stroke()
        }
        if (inst.fill == null && inst.stroke == null) {
          c.fillStyle = '#808080'
          c.fill()
        }
        break
      }

      case 'text': {
        if (!inst.text) break
        const fontSize = Math.max(8, Math.round((inst.fontSize ?? 12) * Math.min(sx, sy)))
        c.font = `${fontSize}px sans-serif`
        c.fillStyle = toColor(inst.fill, '#e0e0e0')
        c.textBaseline = 'top'
        c.fillText(inst.text, x, y)
        break
      }
    }
  }

  return canvas!
}
