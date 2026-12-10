/**
 * Dynamic display for Even Realities G2.
 *
 * The model picks one display tool per answer; the engine turns that tool call
 * into a display state; the renderer turns the state into a G2 page, and the
 * image pipeline sends charts, drawings and photos as image tiles.
 */
export * from './types.js'
export * from './tools.js'
export * from './prompt.js'
export { processToolCall, getPageModeForDisplay } from './engine.js'
export { renderDisplayState, renderChatDisplay, renderChartImage } from './renderer.js'
export {
  needsImageTiles,
  sendDisplayImages,
  clearTileHashes,
  getImageLayout,
  CHART_TILE_DEFS,
  IMAGE_TOP,
} from './image-pipeline.js'
export type { ImageLayoutConfig, ImageLayoutType } from './image-pipeline.js'
export { IMAGE_LAYOUTS } from './image-layouts.js'
export {
  renderChart,
  renderBarChart,
  renderLineChart,
  renderSparkline,
  renderProgressBars,
} from './chart-renderer.js'
export { renderCanvasInstructions } from './canvas-renderer.js'
export { fetchImageToCanvas, abortPendingFetch } from './image-fetcher.js'
export type { ImageFetchOptions } from './image-fetcher.js'
