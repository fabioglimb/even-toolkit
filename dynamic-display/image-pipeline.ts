import { encodeTilesBatch } from '../glasses/png-utils.js'
import { IMAGE_TILES } from '../glasses/layout.js'
import type { GlassDisplayState } from './types.js'
import { renderChart } from './chart-renderer.js'
import { renderCanvasInstructions } from './canvas-renderer.js'
import { fetchImageToCanvas, abortPendingFetch } from './image-fetcher.js'
import { getImageLayout, type ImageLayoutConfig } from './image-layouts.js'
import { ImageRawDataUpdate } from '@evenrealities/even_hub_sdk'

export { getImageLayout, type ImageLayoutConfig }
export type { ImageLayoutType } from './image-layouts.js'

export const IMAGE_TOP = 188

export const CHART_TILE_DEFS = IMAGE_TILES.map((t) => ({
  id: t.id, name: t.name, bytes: new Uint8Array(0),
  x: t.x, y: t.y, w: t.w, h: t.h,
}))

const tileHashes = new Map<string, number>()
let renderVersion = 0

export function needsImageTiles(mode: string, state?: GlassDisplayState): boolean {
  if (mode === 'chart' || mode === 'canvas' || mode === 'image') return true
  if (mode === 'dashboard') return !!(state?.chart?.data?.length)
  return false
}

function renderToCanvas(state: GlassDisplayState): HTMLCanvasElement | null {
  switch (state.mode) {
    case 'chart':
    case 'dashboard': {
      const chart = state.chart
      if (!chart || !chart.data.length) return null
      const context = [
        state.title,
        state.body,
        ...(state.metrics ?? []).flatMap((m) => [m.label, m.value]),
      ].filter(Boolean).join(' ')
      return renderChart({ ...chart, title: state.title, context })
    }
    case 'canvas': {
      const instructions = state.canvasInstructions
      if (!instructions?.length) return null
      return renderCanvasInstructions(instructions)
    }
    default:
      return null
  }
}

export async function sendDisplayImages(state: GlassDisplayState): Promise<void> {
  const bridge = (window as any).__evenBridge
  if (!bridge || typeof bridge.sendImage !== 'function') return

  const version = ++renderVersion

  if (state.mode === 'image') {
    abortPendingFetch()
    const layout = getImageLayout(state.imageLayout)
    try {
      const fallbackQuery = [state.imageQuery, state.title, state.body].filter(Boolean).join(' ')
      const canvas = await fetchImageToCanvas(state.imageUrl ?? '', layout.canvasW, layout.canvasH, { fallbackQuery })
      if (renderVersion !== version) return
      await sendLayoutTiles(canvas, layout, bridge)
    } catch (e) {
      console.warn('Image render failed:', e)
    }
    return
  }

  const canvas = renderToCanvas(state)
  if (!canvas) return
  if (renderVersion !== version) return

  await sendChartTiles(canvas, bridge)
}

async function sendLayoutTiles(canvas: HTMLCanvasElement, layout: ImageLayoutConfig, bridge: any): Promise<void> {
  for (const tile of layout.tiles) {
    const enc = encodeTilesBatch(canvas, [tile], tile.w, tile.h)[0]!
    if (tileHashes.get(tile.name) === enc.hash) continue
    tileHashes.set(tile.name, enc.hash)
    await sendTileImage(bridge, tile.id, tile.name, enc.bytes)
  }
}

async function sendChartTiles(canvas: HTMLCanvasElement, bridge: any): Promise<void> {
  for (const tile of IMAGE_TILES) {
    const enc = encodeTilesBatch(canvas, [tile], tile.w, tile.h)[0]!
    if (tileHashes.get(tile.name) === enc.hash) continue
    tileHashes.set(tile.name, enc.hash)
    await sendTileImage(bridge, tile.id, tile.name, enc.bytes)
  }
}

async function sendTileImage(bridge: any, containerID: number, containerName: string, imageData: Uint8Array): Promise<void> {
  if (!imageData.length) return
  try {
    if (bridge?.rawBridge?.updateImageRawData) {
      await bridge.rawBridge.updateImageRawData(new ImageRawDataUpdate({ containerID, containerName, imageData }))
      return
    }
    await bridge.sendImage(containerID, containerName, imageData)
  } catch (e) {
    console.warn('Image tile update failed:', containerName, e)
  }
}

export function clearTileHashes(): void {
  tileHashes.clear()
  abortPendingFetch()
}
