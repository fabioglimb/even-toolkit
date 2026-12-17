/**
 * Types for Even Hub Widgets (Even Realities App 2.5.0+, min_sdk_version 0.0.16+).
 *
 * A Widget is a glanceable Card on the glasses Dashboard with an Expanded view.
 * The phone app fetches your endpoint, maps the JSON response through
 * `responseMap` + `bindings`, and pushes the text/images to the glasses.
 * Files live in `public/widget/` (Vite) → `dist/widget/` after build.
 */

export interface WidgetTextContainer {
  containerID: number;
  containerName: string;
  xPosition: number;
  yPosition: number;
  width: number;
  height: number;
  /** Initial text — at most 32 UTF-8 bytes. Live values may be up to 512 bytes. */
  content?: string;
}

export interface WidgetImageContainer {
  containerID: number;
  containerName: string;
  xPosition: number;
  yPosition: number;
  /** 20–100 px. */
  width: number;
  /** 20–100 px. */
  height: number;
}

export interface WidgetView {
  /** Must equal textObject.length + imageObject.length. */
  containerTotalNum: number;
  /** Max 8. */
  textObject?: WidgetTextContainer[];
  /** Max 4. */
  imageObject?: WidgetImageContainer[];
}

/** `layout.json` */
export interface WidgetLayout {
  /** Dashboard card, 352×288. */
  card: WidgetView;
  /** Expanded view, 576×288. */
  expanded: WidgetView;
}

export interface WidgetConfigField {
  type: 'string' | 'number' | 'boolean';
  /** Read from the plugin's local storage (`bridge.setLocalStorage(key, …)`). */
  source: { localStorage: string };
  /** Missing/invalid required settings put the widget in "needs setup". */
  required?: boolean;
  enum?: Array<string | number>;
}

/** A value mapped into the request, e.g. `{ from: 'config.scope' }`. */
export interface WidgetValueRef {
  from: string;
}

export interface WidgetRequest {
  /** Default GET. POST sends mapped `body` instead of `query`; POST doesn't follow redirects. */
  method?: 'GET' | 'POST';
  url: string;
  query?: Record<string, WidgetValueRef>;
  body?: Record<string, WidgetValueRef>;
}

export interface WidgetData {
  /** Seconds, integer ≥ 60. */
  interval: number;
  /** HTTPS for release packages. */
  endpoint: string;
  request: WidgetRequest;
  /** Response field → JSON path, e.g. `{ title: '$.title' }`. */
  responseMap: Record<string, string>;
}

export interface WidgetNotify {
  /** Seconds, integer ≥ 60. */
  interval: number;
  /** Full HTTPS URL, different from `data.endpoint` (or routed by method). */
  endpoint: string;
}

/** `manifest.json` */
export interface WidgetManifest {
  layout: string;
  config?: Record<string, WidgetConfigField>;
  interval?: { seconds: number };
  data: WidgetData;
  /** Shown while live data loads; invalid sample images invalidate the manifest. */
  defaultData?: {
    config?: Record<string, unknown>;
    response?: Record<string, unknown>;
  };
  /** Layout container name → `{ from: 'data.<responseMap key>' }`. */
  bindings: Record<string, WidgetValueRef>;
  /** File name inside `widget/`, 24×24 px. */
  icon?: string;
  /** Enables Even Hub notifications polling. */
  notify?: WidgetNotify;
}

export const WIDGET_CARD = { width: 352, height: 288 } as const;
export const WIDGET_EXPANDED = { width: 576, height: 288 } as const;
export const WIDGET_MAX_TEXT = 8;
export const WIDGET_MAX_IMAGES = 4;
export const WIDGET_IMAGE_MIN = 20;
export const WIDGET_IMAGE_MAX = 100;
export const WIDGET_MIN_INTERVAL = 60;
/** Widget text: fixed font size 20 px, 28 px line height, top-left aligned. */
export const WIDGET_LINE_HEIGHT = 28;
export const WIDGET_INITIAL_TEXT_BYTES = 32;
export const WIDGET_LIVE_TEXT_BYTES = 512;
/** Max response size, including base64 images. */
export const WIDGET_MAX_RESPONSE_BYTES = 256 * 1024;
