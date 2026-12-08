import {
  type WidgetLayout,
  type WidgetManifest,
  type WidgetView,
  WIDGET_CARD,
  WIDGET_EXPANDED,
  WIDGET_IMAGE_MAX,
  WIDGET_IMAGE_MIN,
  WIDGET_INITIAL_TEXT_BYTES,
  WIDGET_MAX_IMAGES,
  WIDGET_MAX_TEXT,
  WIDGET_MIN_INTERVAL,
} from './types.js';
import { utf8Bytes } from '../glasses/menu.js';

export interface WidgetIssue {
  /** 'error' blocks packaging or makes the widget invalid; 'warning' is advice. */
  level: 'error' | 'warning';
  path: string;
  message: string;
}

export interface WidgetValidation {
  valid: boolean;
  issues: WidgetIssue[];
}

function viewIssues(view: WidgetView | undefined, name: 'card' | 'expanded'): WidgetIssue[] {
  const issues: WidgetIssue[] = [];
  const err = (path: string, message: string) => issues.push({ level: 'error', path: `${name}${path}`, message });
  if (!view) {
    err('', `"${name}" view is required.`);
    return issues;
  }
  const canvas = name === 'card' ? WIDGET_CARD : WIDGET_EXPANDED;
  const texts = view.textObject ?? [];
  const images = view.imageObject ?? [];
  if (texts.length + images.length === 0) err('', 'Each view needs at least one container.');
  if (view.containerTotalNum !== texts.length + images.length) {
    err('.containerTotalNum', `Is ${view.containerTotalNum}, but the view has ${texts.length + images.length} containers.`);
  }
  if (texts.length > WIDGET_MAX_TEXT) err('.textObject', `Max ${WIDGET_MAX_TEXT} text containers per view.`);
  if (images.length > WIDGET_MAX_IMAGES) err('.imageObject', `Max ${WIDGET_MAX_IMAGES} image containers per view.`);

  const ids = new Set<number>();
  const names = new Set<string>();
  const all = [
    ...texts.map((c, i) => ({ c, path: `.textObject[${i}]` })),
    ...images.map((c, i) => ({ c, path: `.imageObject[${i}]` })),
  ];
  for (const { c, path } of all) {
    if (ids.has(c.containerID)) err(path, `containerID ${c.containerID} is used twice in this view.`);
    ids.add(c.containerID);
    if (!c.containerName) err(path, 'containerName is required.');
    if (names.has(c.containerName)) err(path, `containerName "${c.containerName}" is used twice in this view.`);
    names.add(c.containerName);
    if (c.xPosition < 0 || c.yPosition < 0 || c.xPosition + c.width > canvas.width || c.yPosition + c.height > canvas.height) {
      err(path, `Container falls outside the ${canvas.width}×${canvas.height} ${name} canvas.`);
    }
  }
  texts.forEach((t, i) => {
    if (t.content && utf8Bytes(t.content) > WIDGET_INITIAL_TEXT_BYTES) {
      err(`.textObject[${i}].content`, `Initial text is ${utf8Bytes(t.content)} bytes; max ${WIDGET_INITIAL_TEXT_BYTES}.`);
    }
  });
  images.forEach((img, i) => {
    for (const dim of ['width', 'height'] as const) {
      if (img[dim] < WIDGET_IMAGE_MIN || img[dim] > WIDGET_IMAGE_MAX) {
        err(`.imageObject[${i}].${dim}`, `Image ${dim} must be ${WIDGET_IMAGE_MIN}–${WIDGET_IMAGE_MAX} px.`);
      }
    }
  });
  return issues;
}

/** Validate `layout.json` against the documented Widget limits. */
export function validateWidgetLayout(layout: WidgetLayout): WidgetValidation {
  const issues = [...viewIssues(layout?.card, 'card'), ...viewIssues(layout?.expanded, 'expanded')];
  return { valid: !issues.some((i) => i.level === 'error'), issues };
}

function urlIssues(url: string, path: string, issues: WidgetIssue[]): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    issues.push({ level: 'error', path, message: 'Must be a full URL with hostname.' });
    return;
  }
  if (parsed.protocol !== 'https:') {
    issues.push({ level: 'warning', path, message: 'Use HTTPS for release packages.' });
  }
}

function intervalIssues(value: unknown, path: string, issues: WidgetIssue[]): void {
  if (!Number.isInteger(value) || (value as number) < WIDGET_MIN_INTERVAL) {
    issues.push({ level: 'error', path, message: `Must be an integer ≥ ${WIDGET_MIN_INTERVAL} seconds.` });
  }
}

/**
 * Validate `manifest.json`. Pass the layout to also check that every binding
 * targets a container that exists in at least one view.
 */
export function validateWidgetManifest(manifest: WidgetManifest, layout?: WidgetLayout): WidgetValidation {
  const issues: WidgetIssue[] = [];
  const err = (path: string, message: string) => issues.push({ level: 'error', path, message });
  if (!manifest?.layout) err('layout', 'Layout file name is required.');
  if (!manifest?.data) {
    err('data', 'Data request is required.');
  } else {
    intervalIssues(manifest.data.interval, 'data.interval', issues);
    urlIssues(manifest.data.endpoint, 'data.endpoint', issues);
    if (!manifest.data.request?.url) err('data.request.url', 'Request URL is required.');
    const method = manifest.data.request?.method ?? 'GET';
    if (method === 'GET' && manifest.data.request?.body) err('data.request.body', 'GET requests use `query`, not `body`.');
    if (method === 'POST' && manifest.data.request?.query) {
      issues.push({ level: 'warning', path: 'data.request.query', message: 'POST requests send mapped `body` parameters.' });
    }
    if (manifest.interval && manifest.interval.seconds !== manifest.data.interval) {
      issues.push({ level: 'warning', path: 'interval.seconds', message: 'Keep interval.seconds equal to data.interval.' });
    }
  }
  if (manifest?.notify) {
    intervalIssues(manifest.notify.interval, 'notify.interval', issues);
    urlIssues(manifest.notify.endpoint, 'notify.endpoint', issues);
    if (manifest.data && manifest.notify.endpoint === manifest.data.endpoint && (manifest.data.request?.method ?? 'GET') === 'POST') {
      err('notify.endpoint', 'Use a different endpoint from data.endpoint, or route by method (data GET, notify POST).');
    }
  }
  if (manifest?.icon && /[\\/]|\.\./.test(manifest.icon)) err('icon', 'Icon must be a file name inside widget/, without path separators.');

  const keys = new Set(Object.keys(manifest?.data?.responseMap ?? {}));
  const containerNames = new Set<string>();
  for (const view of [layout?.card, layout?.expanded]) {
    for (const c of [...(view?.textObject ?? []), ...(view?.imageObject ?? [])]) containerNames.add(c.containerName);
  }
  for (const [name, ref] of Object.entries(manifest?.bindings ?? {})) {
    if (layout && !containerNames.has(name)) err(`bindings.${name}`, `No container named "${name}" in the layout.`);
    const m = /^data\.(.+)$/.exec(ref?.from ?? '');
    if (m && keys.size > 0 && !keys.has(m[1]!)) {
      issues.push({ level: 'warning', path: `bindings.${name}`, message: `"${ref.from}" has no matching responseMap key.` });
    }
  }
  for (const [key, field] of Object.entries(manifest?.config ?? {})) {
    if (!field?.source?.localStorage) err(`config.${key}.source`, 'Config fields read from `source.localStorage`.');
  }
  return { valid: !issues.some((i) => i.level === 'error'), issues };
}
