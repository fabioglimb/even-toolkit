import type { WidgetLayout, WidgetManifest } from './types.js';
import { WIDGET_LINE_HEIGHT, WIDGET_LIVE_TEXT_BYTES } from './types.js';
import { type WidgetIssue, validateWidgetLayout, validateWidgetManifest } from './validate.js';
import { utf8Bytes } from '../glasses/menu.js';

export interface WidgetDefinition {
  manifest: WidgetManifest;
  layout: WidgetLayout;
  /** Optional sample shown on the "Add Widget" card. */
  fixture?: Record<string, unknown>;
}

export interface DefinedWidget extends WidgetDefinition {
  issues: WidgetIssue[];
  /** File name → JSON text, ready to write into `public/widget/`. */
  files: Record<string, string>;
}

/**
 * Validate a widget and produce the JSON files for `public/widget/`.
 * Throws when there are errors, so a build script fails before `evenhub pack`.
 */
export function defineWidget(def: WidgetDefinition): DefinedWidget {
  const issues = [
    ...validateWidgetLayout(def.layout).issues,
    ...validateWidgetManifest(def.manifest, def.layout).issues,
  ];
  const errors = issues.filter((i) => i.level === 'error');
  if (errors.length > 0) {
    throw new Error(`Invalid widget:\n${errors.map((e) => `  ${e.path}: ${e.message}`).join('\n')}`);
  }
  const files: Record<string, string> = {
    'manifest.json': JSON.stringify(def.manifest, null, 2) + '\n',
    [def.manifest.layout]: JSON.stringify(def.layout, null, 2) + '\n',
  };
  if (def.fixture) files['fixture.json'] = JSON.stringify(def.fixture, null, 2) + '\n';
  return { ...def, issues, files };
}

/** Lines of 28 px that fit in a widget text container of this height. */
export function widgetLines(height: number): number {
  return Math.max(0, Math.floor(height / WIDGET_LINE_HEIGHT));
}

/**
 * Cut a string to a UTF-8 byte budget without splitting a character —
 * for backend responses (512 bytes per container on refresh by default).
 */
export function fitWidgetText(text: string, maxBytes = WIDGET_LIVE_TEXT_BYTES, ellipsis = '…'): string {
  if (utf8Bytes(text) <= maxBytes) return text;
  const budget = maxBytes - utf8Bytes(ellipsis);
  let out = '';
  for (const ch of text) {
    if (utf8Bytes(out + ch) > budget) break;
    out += ch;
  }
  return out + ellipsis;
}
