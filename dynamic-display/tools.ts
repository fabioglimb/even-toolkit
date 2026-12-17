import type { DisplayToolName } from './types.js'

export const DISPLAY_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'display_text',
      description: 'Show full-screen scrollable text on G2 glasses (576x288px, ~10 lines visible, ~44 chars/line). Best for explanations, answers, instructions.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Header title (max 40 chars)' },
          body: { type: 'string', description: 'Text content. Will be word-wrapped.' },
        },
        required: ['body'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'display_list',
      description: 'Show scrollable list on G2 glasses. Best for search results, options, numbered steps.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Header above list' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                detail: { type: 'string', description: 'Optional secondary text' },
              },
              required: ['label'],
            },
            maxItems: 50,
          },
          numbered: { type: 'boolean', description: 'Prefix items with numbers' },
        },
        required: ['title', 'items'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'display_table',
      description: 'Show tabular data in columns on G2 glasses. Best for comparisons, structured data. Up to 4 columns.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          columns: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                header: { type: 'string' },
                values: { type: 'array', items: { type: 'string' } },
                align: { type: 'string', enum: ['left', 'right'] },
                width: { type: 'number', description: 'Relative width (1-4). Default 1.' },
              },
              required: ['header', 'values'],
            },
            minItems: 2,
            maxItems: 4,
          },
        },
        required: ['columns'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'display_detail',
      description: 'Show split-pane detail view on G2 glasses. Header + 2-3 content panes. Best for item cards, contact details.',
      parameters: {
        type: 'object',
        properties: {
          header: { type: 'string', description: 'Full-width header text' },
          panes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                content: { type: 'string' },
                width: { type: 'number', description: 'Relative width (1-3). Default 1.' },
              },
              required: ['content'],
            },
            minItems: 2,
            maxItems: 3,
          },
        },
        required: ['header', 'panes'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'display_chart',
      description: 'Show data visualization chart on G2 glasses with optional caption. Best for trends, comparisons, progress. Uses image tiles (greyscale).',
      parameters: {
        type: 'object',
        properties: {
          chartType: { type: 'string', enum: ['bar', 'line', 'sparkline', 'progress'] },
          data: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                value: { type: 'number' },
              },
              required: ['label', 'value'],
            },
            maxItems: 40,
          },
          caption: { type: 'string', description: 'Text below chart' },
          title: { type: 'string' },
          currency: {
            type: 'string',
            description: 'Currency code or symbol for monetary values, e.g. USD, EUR, $, €. Use when data is prices, revenue, sales, cost, profit, or other money.',
          },
          unit: {
            type: 'string',
            description: 'Non-currency unit suffix for values, e.g. %, ms, C, kg. Do not use for money; use currency instead.',
          },
        },
        required: ['chartType', 'data'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'display_dashboard',
      description: 'Show dashboard with metrics and optional mini chart on G2 glasses. Best for status overviews.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          metrics: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                value: { type: 'string' },
              },
              required: ['label', 'value'],
            },
            maxItems: 8,
          },
          visual: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['chart', 'progress', 'none'] },
              chartType: { type: 'string', enum: ['bar', 'line', 'sparkline'] },
              data: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { label: { type: 'string' }, value: { type: 'number' } },
                  required: ['value'],
                },
              },
              progressPercent: { type: 'number' },
              currency: {
                type: 'string',
                description: 'Currency code or symbol for chart values, e.g. USD, EUR, $, €.',
              },
              unit: {
                type: 'string',
                description: 'Non-currency unit suffix for chart values, e.g. %, ms, C.',
              },
            },
            required: ['type'],
          },
        },
        required: ['title', 'metrics'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'display_canvas',
      description: 'Draw arbitrary content on G2 glasses using canvas instructions. For diagrams, custom layouts, pixel-level control. Greyscale only (16 levels). Max 4 image tiles of 288x144 each.',
      parameters: {
        type: 'object',
        properties: {
          tiles: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                x: { type: 'number', description: 'X position on 576x288 display' },
                y: { type: 'number', description: 'Y position on 576x288 display' },
                w: { type: 'number', description: 'Tile width (max 288)' },
                h: { type: 'number', description: 'Tile height (max 144)' },
                instructions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      type: { type: 'string', enum: ['rect', 'line', 'text', 'circle'] },
                      x: { type: 'number' },
                      y: { type: 'number' },
                      w: { type: 'number' },
                      h: { type: 'number' },
                      x2: { type: 'number' },
                      y2: { type: 'number' },
                      r: { type: 'number' },
                      text: { type: 'string' },
                      fill: { type: 'string', description: 'Grey value 0-255 or hex' },
                      stroke: { type: 'string' },
                      fontSize: { type: 'number' },
                    },
                    required: ['type', 'x', 'y'],
                  },
                },
              },
              required: ['x', 'y', 'w', 'h', 'instructions'],
            },
            maxItems: 4,
          },
          caption: { type: 'string', description: 'Optional text below canvas' },
        },
        required: ['tiles'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'display_image',
      description: 'Show a real image on G2 glasses. Use a direct image URL when known, and always include a visual search query fallback. Multiple layouts available.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Direct image URL (jpg, png, webp, gif). Prefer upload.wikimedia.org file URLs. Omit if you only know the subject, not a direct image URL.' },
          query: { type: 'string', description: 'Visual subject to resolve if URL is missing or fails, e.g. "Mona Lisa Leonardo da Vinci". Always include this.' },
          title: { type: 'string', description: 'Title shown in the header bar' },
          caption: { type: 'string', description: 'Text shown alongside the image (for split layouts). Omit for image-only.' },
          layout: {
            type: 'string',
            enum: ['full', 'top', 'bottom', 'left', 'right'],
            description: 'Layout: "full" = image only (max size under header, no caption), "top" = image top / text bottom, "bottom" = text top / image bottom, "left" = image left / text right, "right" = text left / image right. Default: full without caption, left when caption/description is present.',
          },
        },
        required: ['query'],
      },
    },
  },
]

export type DisplayTool = (typeof DISPLAY_TOOLS)[number]

/** Names of every built-in display tool, in declaration order. */
export const DISPLAY_TOOL_NAMES = DISPLAY_TOOLS.map((t) => t.function.name) as DisplayToolName[]

/** True when a tool call coming back from the model is one of the display tools. */
export function isDisplayTool(name: string): name is DisplayToolName {
  return (DISPLAY_TOOL_NAMES as string[]).includes(name)
}

/**
 * Pick a subset of the display tools (OpenAI / OpenRouter function format).
 * An app that has no use for images or free drawing passes only what it needs,
 * and can append its own domain tools to the returned array.
 */
export function selectDisplayTools(names?: readonly DisplayToolName[]): DisplayTool[] {
  if (!names) return [...DISPLAY_TOOLS]
  return DISPLAY_TOOLS.filter((t) => (names as readonly string[]).includes(t.function.name))
}

/** The same tools in Anthropic Messages API format. */
export function toAnthropicTools(tools: readonly DisplayTool[] = DISPLAY_TOOLS) {
  return tools.map((t) => ({
    name: t.function.name,
    description: t.function.description,
    input_schema: t.function.parameters,
  }))
}
