/**
 * Contextual menu, long press, input source and text brightness helpers
 * for Even Hub SDK 0.0.14+ features.
 *
 * Everything here uses plain objects and numeric protocol values instead of
 * SDK runtime symbols, so apps that still install an older SDK keep working:
 * the extra fields are simply ignored by older hosts.
 */
import type { EvenHubEvent } from '@evenrealities/even_hub_sdk';

// ── Contextual menu ──

/** One entry of the glasses contextual menu (opened with tap + long press). */
export interface GlassMenuItem {
  /** Non-zero uint32, unique within the menu. */
  id: number;
  /** Label shown by the glasses OS — max 32 UTF-8 bytes. Prefer short verbs. */
  label: string;
}

export const MAX_MENU_ITEMS = 10;
export const MAX_MENU_LABEL_BYTES = 32;

export function utf8Bytes(value: string): number {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(value).length;
  return unescape(encodeURIComponent(value)).length;
}

export type MenuValidationResult = { valid: true } | { valid: false; message: string };

/** Mirrors the SDK's own checks so errors surface before the page is rejected. */
export function validateGlassMenu(items: readonly GlassMenuItem[]): MenuValidationResult {
  if (items.length > MAX_MENU_ITEMS) {
    return { valid: false, message: `Menu has ${items.length} items; the glasses accept at most ${MAX_MENU_ITEMS}.` };
  }
  const seen = new Set<number>();
  for (const item of items) {
    if (!Number.isInteger(item.id) || item.id <= 0 || item.id > 0xffffffff) {
      return { valid: false, message: `Menu item "${item.label}" has invalid id ${item.id}; use a non-zero uint32.` };
    }
    if (seen.has(item.id)) {
      return { valid: false, message: `Menu item id ${item.id} is used twice.` };
    }
    seen.add(item.id);
    if (utf8Bytes(item.label) > MAX_MENU_LABEL_BYTES) {
      return { valid: false, message: `Menu label "${item.label}" is ${utf8Bytes(item.label)} bytes; max is ${MAX_MENU_LABEL_BYTES}.` };
    }
  }
  return { valid: true };
}

/** Convert toolkit menu items to the SDK `menuObject` payload. */
export function toMenuObject(items: readonly GlassMenuItem[]): { menuItems: { itemID: number; itemName: string }[] } {
  return { menuItems: items.map((i) => ({ itemID: i.id, itemName: i.label })) };
}

/** Returns the selected menu item id, or null when the event is not a menu click. */
export function getMenuItemClick(event: EvenHubEvent | null | undefined): number | null {
  const raw = (event as any)?.menuItemClickEvent;
  if (!raw) return null;
  const id = Number(raw.itemID ?? raw.itemId ?? raw.item_id);
  return Number.isFinite(id) && id > 0 ? id : null;
}

// ── Input source ──

/** Where an input event came from. */
export type GlassInputSource = 'right' | 'ring' | 'left' | 'unknown';

export function toInputSource(raw: unknown): GlassInputSource {
  switch (Number(raw)) {
    case 1: return 'right';
    case 2: return 'ring';
    case 3: return 'left';
    default: return 'unknown';
  }
}

// ── Long press ──

/** Protocol values of OsEventTypeList (kept numeric for older SDK installs). */
export const LONG_PRESS_EVENT = 9;
export const LONG_PRESS_RELEASE_EVENT = 10;
export const FOREGROUND_ENTER_EVENT = 4;
export const FOREGROUND_EXIT_EVENT = 5;

export interface GlassLongPress {
  phase: 'start' | 'end';
  source: GlassInputSource;
}

function anyEvent(event: EvenHubEvent | null | undefined): any {
  if (!event) return null;
  return (event as any).sysEvent ?? (event as any).listEvent ?? (event as any).textEvent ?? null;
}

/** Returns long press start/release info, or null for any other event. */
export function getLongPress(event: EvenHubEvent | null | undefined): GlassLongPress | null {
  const ev = anyEvent(event);
  if (!ev) return null;
  const et = Number(ev.eventType);
  if (et === LONG_PRESS_EVENT) return { phase: 'start', source: toInputSource(ev.eventSource) };
  if (et === LONG_PRESS_RELEASE_EVENT) return { phase: 'end', source: toInputSource(ev.eventSource) };
  return null;
}

/**
 * Returns 'enter' / 'exit' for foreground events, else null.
 * Since SDK 0.0.14 these also fire when the contextual menu opens and closes:
 * treat 'exit' as "an overlay covered the page", not "the app was closed".
 */
export function getForegroundChange(event: EvenHubEvent | null | undefined): 'enter' | 'exit' | null {
  const ev = (event as any)?.sysEvent;
  if (!ev) return null;
  const et = Number(ev.eventType);
  if (et === FOREGROUND_ENTER_EVENT) return 'enter';
  if (et === FOREGROUND_EXIT_EVENT) return 'exit';
  return null;
}

// ── Text brightness ──

export const MIN_TEXT_BRIGHTNESS = 0;
export const MAX_TEXT_BRIGHTNESS = 4;

/** Text brightness level for text containers (0 = dimmest, 4 = device default). */
export type TextBrightness = 0 | 1 | 2 | 3 | 4;

export function isTextBrightness(value: unknown): value is TextBrightness {
  return Number.isInteger(value) && (value as number) >= MIN_TEXT_BRIGHTNESS && (value as number) <= MAX_TEXT_BRIGHTNESS;
}

// ── IMU ──

/** One IMU sample (`sysEvent.imuData`, SDK 0.0.8+) after `imuControl(true, pace)`. */
export interface GlassImuSample {
  x: number;
  y: number;
  z: number;
}

export const IMU_DATA_REPORT = 8;

/** Returns the IMU sample carried by this event, or null. */
export function getImuData(event: EvenHubEvent | null | undefined): GlassImuSample | null {
  const ev = (event as any)?.sysEvent;
  if (!ev || Number(ev.eventType) !== IMU_DATA_REPORT || !ev.imuData) return null;
  const { x, y, z } = ev.imuData;
  return { x: Number(x ?? 0), y: Number(y ?? 0), z: Number(z ?? 0) };
}
