import type { TileSlot } from '../glasses/layout.js'
import { DISPLAY_W, DISPLAY_H, G2_IMAGE_MAX_H } from '../glasses/layout.js'

export type ImageLayoutType = 'full' | 'top' | 'bottom' | 'left' | 'right'

export interface ImageLayoutConfig {
  canvasW: number
  canvasH: number
  tiles: TileSlot[]
  headerH: number
  textContainer: { x: number; y: number; w: number; h: number } | null
  textRows?: number
}

const HEADER_H = 72
const CONTENT_Y = 60
const HALF_W = Math.floor(DISPLAY_W / 2)
const IMG_AREA_H = DISPLAY_H - CONTENT_Y
const TILE_H = Math.floor(IMG_AREA_H / 2)
const FULL_IMAGE_X = Math.floor((DISPLAY_W - HALF_W) / 2)
const STACKED_GAP = 8
const STACKED_IMAGE_H = G2_IMAGE_MAX_H - STACKED_GAP
const STACKED_TEXT_H = IMG_AREA_H - STACKED_IMAGE_H - STACKED_GAP
const FULL_IMAGE_TILES: TileSlot[] = [
  { id: 2, name: 'img-t', x: FULL_IMAGE_X, y: CONTENT_Y,         w: HALF_W, h: TILE_H, crop: { sx: 0, sy: 0,      sw: HALF_W, sh: TILE_H } },
  { id: 3, name: 'img-b', x: FULL_IMAGE_X, y: CONTENT_Y + TILE_H, w: HALF_W, h: TILE_H, crop: { sx: 0, sy: TILE_H, sw: HALF_W, sh: TILE_H } },
]
const STACKED_TILE_W = HALF_W
const STACKED_TOP_IMAGE_TILES: TileSlot[] = [
  { id: 2, name: 'img-l', x: 0,              y: CONTENT_Y, w: STACKED_TILE_W, h: STACKED_IMAGE_H, crop: { sx: 0,              sy: 0, sw: STACKED_TILE_W, sh: STACKED_IMAGE_H } },
  { id: 3, name: 'img-r', x: STACKED_TILE_W, y: CONTENT_Y, w: STACKED_TILE_W, h: STACKED_IMAGE_H, crop: { sx: STACKED_TILE_W, sy: 0, sw: STACKED_TILE_W, sh: STACKED_IMAGE_H } },
]
const STACKED_BOTTOM_Y = CONTENT_Y + STACKED_TEXT_H + STACKED_GAP
const STACKED_BOTTOM_IMAGE_TILES: TileSlot[] = [
  { id: 2, name: 'img-l', x: 0,              y: STACKED_BOTTOM_Y, w: STACKED_TILE_W, h: STACKED_IMAGE_H, crop: { sx: 0,              sy: 0, sw: STACKED_TILE_W, sh: STACKED_IMAGE_H } },
  { id: 3, name: 'img-r', x: STACKED_TILE_W, y: STACKED_BOTTOM_Y, w: STACKED_TILE_W, h: STACKED_IMAGE_H, crop: { sx: STACKED_TILE_W, sy: 0, sw: STACKED_TILE_W, sh: STACKED_IMAGE_H } },
]

export const IMAGE_LAYOUTS: Record<ImageLayoutType, ImageLayoutConfig> = {
  full: {
    canvasW: HALF_W,
    canvasH: IMG_AREA_H,
    headerH: HEADER_H,
    textContainer: null,
    tiles: FULL_IMAGE_TILES,
  },
  top: {
    canvasW: DISPLAY_W,
    canvasH: STACKED_IMAGE_H,
    headerH: HEADER_H,
    textContainer: { x: 0, y: CONTENT_Y + STACKED_IMAGE_H + STACKED_GAP, w: DISPLAY_W, h: STACKED_TEXT_H },
    textRows: 3,
    tiles: STACKED_TOP_IMAGE_TILES,
  },
  bottom: {
    canvasW: DISPLAY_W,
    canvasH: STACKED_IMAGE_H,
    headerH: HEADER_H,
    textContainer: { x: 0, y: CONTENT_Y, w: DISPLAY_W, h: STACKED_TEXT_H },
    textRows: 3,
    tiles: STACKED_BOTTOM_IMAGE_TILES,
  },
  left: {
    canvasW: HALF_W,
    canvasH: IMG_AREA_H,
    headerH: HEADER_H,
    textContainer: { x: HALF_W, y: CONTENT_Y, w: HALF_W, h: IMG_AREA_H },
    tiles: [
      { id: 2, name: 'img-t', x: 0, y: CONTENT_Y,          w: HALF_W, h: TILE_H, crop: { sx: 0, sy: 0,      sw: HALF_W, sh: TILE_H } },
      { id: 3, name: 'img-b', x: 0, y: CONTENT_Y + TILE_H,  w: HALF_W, h: TILE_H, crop: { sx: 0, sy: TILE_H, sw: HALF_W, sh: TILE_H } },
    ],
  },
  right: {
    canvasW: HALF_W,
    canvasH: IMG_AREA_H,
    headerH: HEADER_H,
    textContainer: { x: 0, y: CONTENT_Y, w: HALF_W, h: IMG_AREA_H },
    tiles: [
      { id: 2, name: 'img-t', x: HALF_W, y: CONTENT_Y,          w: HALF_W, h: TILE_H, crop: { sx: 0, sy: 0,      sw: HALF_W, sh: TILE_H } },
      { id: 3, name: 'img-b', x: HALF_W, y: CONTENT_Y + TILE_H,  w: HALF_W, h: TILE_H, crop: { sx: 0, sy: TILE_H, sw: HALF_W, sh: TILE_H } },
    ],
  },
}

export function getImageLayout(layout?: string): ImageLayoutConfig {
  if (layout && layout in IMAGE_LAYOUTS) return IMAGE_LAYOUTS[layout as ImageLayoutType]
  return IMAGE_LAYOUTS.full
}
