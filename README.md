# even-toolkit

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20A%20Coffee-support-yellow?style=flat&logo=buy-me-a-coffee)](https://buymeacoffee.com/f3tch)

Design system & component library for **Even Realities G2** smart glasses apps.

55+ web components, 191 pixel-art icons, glasses SDK bridge with per-screen architecture, pixel-accurate G2 text measurement, speech-to-text module, light/dark themes, and design tokens — all following the Even Realities 2025 UIUX Design Guidelines.

**[Live Demo → even-demo.vercel.app](https://even-demo.vercel.app)**

## Install

```bash
npm install even-toolkit
```

Scaffold a new app instantly:

```bash
npx @even-toolkit/create-even-app my-app
# or
npx even-toolkit my-app
```

Choose from 6 templates: minimal, dashboard, notes, chat, tracker, media.

## What's Inside

### `/web` — Web Component Library

55+ React components with Tailwind CSS, designed for mobile-first companion apps.

```tsx
import { Button, Card, NavBar, ListItem, Toggle, AppShell } from 'even-toolkit/web';
```

**Primitives:** Button, Card, Badge, Input, Textarea, Select, MultiSelect, Checkbox, RadioGroup, Slider, InputGroup, Skeleton, Progress, StatusDot, Pill, Toggle, SegmentedControl, Table, Kbd, Divider

**Layout:** AppShell, Page, NavBar, NavHeader, SideDrawer, DrawerShell, DrawerTrigger, ScreenHeader, SectionHeader, SettingsGroup, CategoryFilter, ListItem (swipe-to-delete), SwipeToDelete, SearchBar, Tag, TagCarousel, TagCard, PagedCarousel, CardCarousel, SliderIndicator, PageIndicator, StepIndicator, Timeline, StatGrid, StatusProgress

**Feedback:** TimerRing, Dialog, ConfirmDialog, Toast, EmptyState, Loading, BottomSheet, CTAGroup, ScrollPicker, DatePicker, TimePicker, SelectionPicker

**Charts (recharts):** Sparkline, LineChart, BarChart, PieChart, StatCard

**Media:** ChatContainer, ChatInput, Calendar, FileUpload, VoiceInput, ImageGrid, ImageViewer, AudioPlayer

### `/web/icons` — 191 Pixel-Art Icons

Official Even Realities icon set: 32x32 grid, 2x2px units, 6 categories.

```tsx
import { IcChevronBack, IcTrash, IcSettings } from 'even-toolkit/web/icons/svg-icons';

<IcChevronBack width={20} height={20} />
```

**Categories:** Edit & Settings (32), Feature & Function (50), Guide System (20), Menu Bar (8), Navigate (23), Status (54), Health (12)

---

## Glasses SDK

Everything needed to build G2 glasses apps with a clean, per-screen architecture.

### Per-Screen Architecture (v1.4)

Each glasses screen lives in its own file with co-located display + action logic:

```
src/glass/
  shared.ts              — Snapshot type + actions interface
  selectors.ts           — Screen router (3 lines of wiring)
  splash.ts              — Splash image + loading text
  AppGlasses.tsx         — useGlasses hook setup
  screens/
    home.ts              — { display, action }
    detail.ts            — { display, action }
    active.ts            — { display, action }
```

#### Define a screen

```ts
import type { GlassScreen } from 'even-toolkit/glass-screen-router';
import { buildScrollableList } from 'even-toolkit/glass-display-builders';
import { moveHighlight } from 'even-toolkit/glass-nav';

export const homeScreen: GlassScreen<MySnapshot, MyActions> = {
  display(snapshot, nav) {
    return {
      lines: buildScrollableList({
        items: snapshot.items,
        highlightedIndex: nav.highlightedIndex,
        maxVisible: 5,
        formatter: (item) => item.title,
      }),
    };
  },

  action(action, nav, snapshot, ctx) {
    if (action.type === 'HIGHLIGHT_MOVE') {
      return { ...nav, highlightedIndex: moveHighlight(nav.highlightedIndex, action.direction, snapshot.items.length - 1) };
    }
    if (action.type === 'SELECT_HIGHLIGHTED') {
      ctx.navigate(`/item/${snapshot.items[nav.highlightedIndex].id}`);
      return nav;
    }
    return nav;
  },
};
```

#### Wire screens together

```ts
import { createGlassScreenRouter } from 'even-toolkit/glass-screen-router';
import { homeScreen } from './screens/home';
import { detailScreen } from './screens/detail';

export const { toDisplayData, onGlassAction } = createGlassScreenRouter({
  'home': homeScreen,
  'detail': detailScreen,
}, 'home');
```

### Navigation Helpers (`glass-nav`)

```ts
import { moveHighlight, clampIndex, calcMaxScroll, wrapIndex } from 'even-toolkit/glass-nav';

// Clamped movement (0 to max)
moveHighlight(current, 'up', max)    // Math.max(0, Math.min(max, current - 1))
moveHighlight(current, 'down', max)  // Math.max(0, Math.min(max, current + 1))

// Clamp index to button count
clampIndex(index, buttonCount)       // Math.min(Math.max(0, index), count - 1)

// Max scroll offset
calcMaxScroll(totalLines, slots)     // Math.max(0, totalLines - slots)

// Wrapping movement (loops around)
wrapIndex(current, 'down', count)    // (current + 1) % count
```

### Display Builders (`glass-display-builders`)

```ts
import {
  buildScrollableList,
  buildScrollableContent,
  buildSplitTable,
  buildScrollableSplitPanes,
  buildImageTileTextDisplay,
  calcSplitTableMaxScroll,
  calcScrollableSplitPanesMaxScroll,
  calcImageTileTextMaxScroll,
  slidingWindowStart,
  G2_TEXT_LINES,          // 10
  DEFAULT_CONTENT_SLOTS,  // 7 (below glassHeader)
} from 'even-toolkit/glass-display-builders';

// Scrollable highlighted list with scroll indicators
const lines = buildScrollableList({
  items: recipes,
  highlightedIndex: nav.highlightedIndex,
  maxVisible: 5,
  formatter: (r) => r.title,
});

// Header + scrollable content with indicators
const display = buildScrollableContent({
  title: 'Recipe Detail',
  actionBar: buildStaticActionBar(['Start'], 0),
  contentLines: ['Line 1', 'Line 2', ...],
  scrollPos: nav.highlightedIndex,
});

// G2-aligned split table: fixed header container, body starts at y=60,
// bottom scroll indicator gets its own row.
const table = buildSplitTable({
  title: 'WEATHER WEEK',
  actionBar: buildStaticActionBar(['Ask', 'Scroll'], 1),
  columns: [
    { header: 'Day', values: ['Mon 24', 'Tue 25'] },
    { header: 'Hi', values: ['28', '30'], align: 'right' },
    { header: 'Lo', values: ['18', '20'], align: 'right' },
    { header: 'Sky', values: ['Sun', 'Sun'] },
  ],
  scrollPos,
});

// Multi-pane detail pages and image/chart text pages share the same windowing
// rules, so scroll bounds can be calculated with the matching helper.
const detailMaxScroll = calcScrollableSplitPanesMaxScroll(detailPanes);
const chartText = buildImageTileTextDisplay({ title: 'SALES Q4', actionBar, contentLines, scrollPos });
```

### Mode Encoding (`glass-mode`)

Pack multiple navigation modes into a single `highlightedIndex`:

```ts
import { createModeEncoder } from 'even-toolkit/glass-mode';

const mode = createModeEncoder({
  buttons: 0,    // 0-99: button selection
  scroll: 100,   // 100+: scroll mode (offset = index - 100)
  links: 200,    // 200+: link navigation
});

mode.getMode(150)    // 'scroll'
mode.getOffset(150)  // 50
mode.encode('scroll', 25)  // 125
```

### Route Mapping (`glass-router`)

```ts
import { createScreenMapper, createIdExtractor, getHomeTiles } from 'even-toolkit/glass-router';

const deriveScreen = createScreenMapper([
  { pattern: '/', screen: 'home' },
  { pattern: /^\/item\/[^/]+$/, screen: 'detail' },
], 'home');

const extractId = createIdExtractor(/^\/item\/([^/]+)/);
const homeTiles = getHomeTiles(appSplash);
```

### Core Glasses Modules

```ts
import { useGlasses } from 'even-toolkit/useGlasses';
import { useFlashPhase } from 'even-toolkit/useFlashPhase';
import { EvenHubBridge } from 'even-toolkit/bridge';
import { line, separator, glassHeader } from 'even-toolkit/types';
import { buildActionBar, buildStaticActionBar } from 'even-toolkit/action-bar';
import { truncate, applyScrollIndicators } from 'even-toolkit/text-utils';
import { measureGlassText, truncateGlassText } from 'even-toolkit/pretext';
import { renderTimerLines } from 'even-toolkit/timer-display';
import { formatGlassHeader, formatGlassListRow } from 'even-toolkit/glass-format';
import { renderChatBlocks, renderChatReadMode } from 'even-toolkit/glass-chat-display';
import { createSplash, TILE_PRESETS } from 'even-toolkit/splash';
```

**Display:** 576x288px, 10 text lines, text/columns/chart/home page modes, image tiles (max 288x144)

**Input:** action-map (tap/double-tap/scroll events), gestures (debounce + post-tap scroll suppression), keyboard bindings

**Utilities:** pixel-accurate text measurement, splash screens, PNG encoding, text cleaning, pagination, keep-alive, chat block formatters, reusable glass text formatting helpers

### Pixel-Accurate Text Measurement (`pretext`)

Use `even-toolkit/pretext` when character-count wrapping is not precise enough. It wraps `@evenrealities/pretext` and uses the same LVGL font metrics as Even Hub for G2 text width, truncation, and wrapped-height prediction.

```ts
import {
  getTextWidth,
  measureGlassText,
  truncateGlassText,
  G2_TEXT_MAX_WIDTH,
} from 'even-toolkit/pretext';

const title = truncateGlassText('A long glasses title', { width: G2_TEXT_MAX_WIDTH, paddingX: 12 });

const measured = measureGlassText('The quick brown fox jumps over the lazy dog', {
  width: 300,
  paddingX: 8,
  borderWidth: 2,
});

console.log(measured.lineCount, measured.height, measured.maxLineWidth);
console.log(getTextWidth(title));
```

The lower-level exports `measureTextWrap`, `pxTruncate`, and `getAdvW` are also available from the same module. Existing `paginate-text` and `text-utils` helpers remain character-based for backward compatibility.

---

## Speech-to-Text (STT)

Provider-agnostic speech-to-text module for voice input in G2 glasses apps.

### Providers

| Provider | Type | Streaming | Requires |
|----------|------|-----------|----------|
| `soniox` | Cloud (Soniox, model `stt-rt-v6`) | Yes (real-time) | API key |

### Quick Start

```tsx
import { useSTT } from 'even-toolkit/stt/react';

function VoiceInput() {
  const { transcript, isListening, start, stop } = useSTT({
    provider: 'soniox',
    language: 'en-US',
    apiKey: 'your-soniox-key',
  });

  return (
    <div>
      <button onClick={isListening ? stop : start}>
        {isListening ? 'Stop' : 'Record'}
      </button>
      <p>{transcript}</p>
    </div>
  );
}
```

### Configuration

```tsx
useSTT({
  provider: 'soniox',
  language: 'en-US',        // BCP-47 language tag
  apiKey: 'your-key',       // Required
  vad: { silenceMs: 2500 }, // Auto-stop after silence
  chunkIntervalMs: 4000,    // Progressive transcription interval
  continuous: false,         // Don't auto-stop on silence
})
```

### Soniox keys

The key is sent with the WebSocket connection (protocols list), as Soniox requires from 15 January 2027. Soniox advises against shipping a long-lived key inside a browser or phone app: in production, have your backend mint a temporary key (`snx_temp_…`) and pass that as `apiKey`. Old `temp:` keys only work until 15 January 2027.

### Audio Sources

Automatically detects the best audio source:
- **Glasses mic** — via G2 bridge (`audioControl`)
- **Browser mic** — via `getUserMedia` (desktop)
- Custom `AudioSource` — pass your own

---

## SDK 0.0.12 – 0.0.16 Features (toolkit 1.8)

Everything below is opt-in. Apps on older SDK or Even App versions keep working: the extra fields are ignored by older hosts. The toolkit's peer dependency stays `>=0.0.11`, so to get the SDK-side improvements (LZ4 image transfer, the timer fix) install SDK 0.0.16 in your app.

| even_hub_sdk | Min Even App | What it adds |
| --- | --- | --- |
| 0.0.11 | — | Location, album/camera, mic source |
| 0.0.12 | — | `zOrderIndex`, LZ4 image transfer |
| 0.0.13 | 2.2.6 | Min app version stamped at pack time |
| 0.0.14 | 2.2.9 | Contextual menu, long press, text brightness, audio direction/speaker role |
| 0.0.15 | 2.2.10 | Long press keeps its input source |
| 0.0.16 | 2.2.10 (Widgets/Notifications: 2.5.0) | Timer callback fix; required for Widgets |

| Feature | Needs | Toolkit API |
| --- | --- | --- |
| Contextual menu | SDK 0.0.14, Even App 2.2.9 | `menu`, `onMenuItem` in `useGlasses`; `bridge.setMenu()`; `GlassesSdk.setMenu()` |
| Long press + release | SDK 0.0.14 (source: 0.0.15) | `onLongPress` in `useGlasses`; `getLongPress(event)` |
| Text brightness 0–4 | SDK 0.0.14 | `textElement.setBrightness(level)` |
| Container z-order | SDK 0.0.12 | `element.setZOrder(n)` (all elements of a page, unique values) |
| Mic source + speaker role | SDK 0.0.11 / 0.0.14 | `new GlassBridgeSource({ micSource, speakers })` |
| Audio direction + speaker role per frame | SDK 0.0.14 | `new GlassBridgeSource({ onFrameInfo })`, `getAudioFrameInfo(event)` |
| Faster image updates (LZ4) | SDK 0.0.12 | Automatic: install `@evenrealities/even_hub_sdk` 0.0.12 or newer in your app |
| Rejected renders | SDK 0.0.12 validation | `GlassesSdk.onRenderFailure(cb)` |
| Launch source | SDK 0.0.8 | `onLaunchSource` in `useGlasses` |
| IMU samples | SDK 0.0.8 | `onImu` in `useGlasses`, `getImuData(event)` |

```tsx
useGlasses({
  // ...
  menu: (screen) => screen === 'step'
    ? [{ id: 1, label: 'Pause timer' }, { id: 2, label: 'Next step' }]
    : null,
  onMenuItem: (id, nav) => { if (id === 2) nextStep(); return nav; },
  onLongPress: ({ phase, source }) => { if (phase === 'start' && source === 'ring') startVoice(); },
  onForegroundChange: (state) => { /* 'exit' also fires when the menu opens */ },
});
```

The glasses clear custom menu items on every page rebuild that omits them, so the toolkit re-sends the current menu on every rebuild for you. Menus hold at most 10 items, labels at most 32 UTF-8 bytes; the OS always adds Display off, Brightness and Close, so don't add your own exit item. Users open the menu with a tap followed by a long press.

## Glasses Charts (`even-toolkit/glass-charts`)

Bar, line, sparkline and ring charts drawn for the 16-level G2 display, then cut into image tiles.

```ts
import { drawGlassBarChart, chartToTiles } from 'even-toolkit/glass-charts';

const canvas = drawGlassBarChart(
  [{ label: 'Mon', value: 12 }, { label: 'Tue', value: 30 }, { label: 'Wed', value: 22 }],
  { title: 'Workout (min)', highlight: 1 },
);
const tiles = chartToTiles(canvas); // 3 tiles, 576×100 strip → mainImageTiles or hub.sendImage()
```

Series are told apart by dash pattern, point marker and fill pattern as well as brightness, so charts stay readable on a monochrome display and for colour-blind users. Values and labels are always drawn as text.

## AI Dynamic Display (`even-toolkit/dynamic-display`)

Let an AI model decide how its answer looks on the glasses. Instead of plain text, the model calls one of eight display tools and the toolkit lays the answer out as scrollable text, a list, a table, a split detail card, a chart, a dashboard, a drawing or a real photo.

```ts
import {
  selectDisplayTools, buildDisplaySystemPrompt, isDisplayTool,
  processToolCall, renderDisplayState, needsImageTiles, sendDisplayImages,
} from 'even-toolkit/dynamic-display'

// 1. Give the model the tools (OpenAI / OpenRouter format; toAnthropicTools() for Anthropic)
const tools = [...selectDisplayTools(['display_text', 'display_list', 'display_chart']), ...myTools]
const system = buildDisplaySystemPrompt({
  intro: 'You are a market assistant on G2 glasses.',
  additionalContext: 'Watchlist: NVDA, AAPL, MSFT',
})

// 2. When the model answers with a tool call, turn it into a page
if (isDisplayTool(call.name)) {
  const state = processToolCall(call)                       // { mode: 'chart', ... }
  const page = renderDisplayState(state, 'Market', actionBar, scrollPos)
  if (needsImageTiles(state.mode, state)) await sendDisplayImages(state)
}
```

| Tool | Shows |
|---|---|
| `display_text` | Scrollable text |
| `display_list` | Scrollable list, optional numbering and detail |
| `display_table` | 2–4 columns |
| `display_detail` | Header + 2–3 panes |
| `display_chart` | Bar, line, sparkline or progress, drawn as image tiles |
| `display_dashboard` | Metrics + optional chart |
| `display_canvas` | Free drawing from rect / line / circle / text primitives |
| `display_image` | A real photo, dithered to greyscale, in 5 image/text layouts |

The module is provider-agnostic: it never calls a model itself. Bring your own LLM client and pass tool calls in as `{ id, name, arguments }`.

## Widgets & Notifications (`even-toolkit/widget`, toolkit 1.8)

Even Hub Widgets put a glanceable Card (352×288) and an Expanded view (576×288) of your app on the glasses Dashboard. They need Even Realities App 2.5.0+ and `min_sdk_version` 0.0.16+ in `app.json`. The phone app polls your HTTPS endpoint and binds the JSON response to the layout's text and image containers.

```ts
// scripts/widget.ts: run before `vite build`
import { writeFileSync, mkdirSync } from 'node:fs';
import { defineWidget } from 'even-toolkit/widget';

const widget = defineWidget({
  layout: { card: { containerTotalNum: 1, textObject: [{ containerID: 1, containerName: 'status', xPosition: 16, yPosition: 16, width: 320, height: 84 }] },
            expanded: { containerTotalNum: 1, textObject: [{ containerID: 1, containerName: 'status', xPosition: 24, yPosition: 16, width: 528, height: 252 }] } },
  manifest: {
    layout: 'layout.json',
    data: { interval: 120, endpoint: 'https://api.example.com/status',
            request: { method: 'GET', url: 'https://api.example.com/status' },
            responseMap: { status: '$.status' } },
    bindings: { status: { from: 'data.status' } },
    notify: { interval: 60, endpoint: 'https://api.example.com/notify' },
  },
}); // throws with every error (canvas bounds, container counts, intervals, bindings…)

mkdirSync('public/widget', { recursive: true });
for (const [name, json] of Object.entries(widget.files)) writeFileSync(`public/widget/${name}`, json);
```

On your backend, `createNotificationQueue()` from `even-toolkit/widget/notify` implements the notification poll: idempotent acknowledgement of `receivedIds`, one pending event per response, expiry, and the `X-EvenHub-Recipient-Id` header. Use `fitWidgetText()` to keep live text within the 512-byte budget.

## Shared Pass (`even-toolkit/pass`, preview)

Client for the shared paid pass served by even-proxy (`/pass/*`). Preview: the server runs on staging with Stripe in test mode only. Without `baseUrl` the client is disabled and `PassPanel` renders nothing.

```tsx
import { createPassClient, PASS_STAGING_URL } from 'even-toolkit/pass';
import { PassPanel } from 'even-toolkit/pass/react';

const pass = createPassClient({
  baseUrl: PASS_STAGING_URL,          // opt in explicitly; no default server
  proxyKey: import.meta.env.VITE_PROXY_KEY,
  app: 'market',
});

<PassPanel
  client={pass}
  name="Pass"
  brand="F3TCH"
  labels={italianLabels}                       // every string; English by default
  priceLabels={{ monthly: '4,99 € / mese' }}   // shown before going to Stripe
  termsUrl="https://example.com/terms"
  privacyUrl="https://example.com/privacy"
/>;
```

- Checkout: a random verifier and the Checkout Session id stay in bridge local storage; the server only sees the verifier's SHA-256 and needs the verifier to claim. Stripe returns to a static page of the server ("go back to the app"), so nothing depends on Stripe returning into the Even webview and no session id appears in a URL. While a checkout is pending the panel shows "I've paid, check now" / "Cancel" and claims with backoff (5, 10, 20, then every 30 s, and at once when the app returns to the foreground): `createClaimPoller(client, ...)` does the same outside React.
- Web apps can pass an allowlisted `returnTo`; then `client.completeCheckout()` (run by the panel on mount) strips `pass_session` from the address bar and claims it.
- Another phone or app: "I already have a pass" sends a 6-digit code to the email used to pay.
- The device token is kept in local storage and sent only as `Authorization: Bearer`; a 401 forgets it.
- Labels are English by default; pass `labels` to translate. `usePass(client)` gives the same state for a custom layout.

## SDK 0.0.9 Support

- Max image size: 288x144
- IMU control: `bridge.imuEnable()` / `bridge.imuDisable()`
- Launch source detection: `LaunchSource` type
- Fixed `borderRadius` spelling

## Design Tokens

Light theme following Even Realities 2025 guidelines:

```css
@import "even-toolkit/web/theme-light.css";
@import "even-toolkit/web/typography.css";
@import "even-toolkit/web/utilities.css";
```

| Token | Value | Usage |
|-------|-------|-------|
| `--color-text` | #232323 | Primary text (TC-1st) |
| `--color-text-dim` | #7B7B7B | Secondary text (TC-2nd) |
| `--color-bg` | #EEEEEE | Page background (BC-3rd) |
| `--color-surface` | #FFFFFF | Card/component background (BC-1st) |
| `--color-accent` | #232323 | Accent/highlight (BC-Highlight) |
| `--color-positive` | #4BB956 | Success/connected (TC-Green) |
| `--color-negative` | #FF453A | Error/warning (TC-Red) |
| `--color-accent-warning` | #FEF991 | Active/toast (BC-Accent) |
| `--radius-default` | 6px | Default border radius |
| `--font-display` | FK Grotesk Neue | Display & body font |

## Typography

| Style | Size | Weight | Tracking |
|-------|------|--------|----------|
| Very Large Title | 24px | 400 | -0.72px |
| Large Title | 20px | 400 | -0.6px |
| Medium Title | 17px | 400 | -0.17px |
| Medium Body | 17px | 300 | -0.17px |
| Normal Title | 15px | 400 | -0.15px |
| Normal Body | 15px | 300 | -0.15px |
| Normal Subtitle | 13px | 400 | -0.13px |
| Normal Detail | 11px | 400 | -0.11px |

## Navigation Patterns

### DrawerShell (recommended)

Side drawer navigation with automatic hamburger/back-button detection, header context for nested screens, and `bottomItems` for pinned items like Settings.

```tsx
import { DrawerShell, useDrawerHeader } from 'even-toolkit/web';
import type { SideDrawerItem } from 'even-toolkit/web';

// In your shell/layout:
const MENU_ITEMS: SideDrawerItem[] = [
  { id: '/', label: 'Home', section: 'App' },
];
const BOTTOM_ITEMS: SideDrawerItem[] = [
  { id: '/settings', label: 'Settings', section: 'App' },
];

function Shell() {
  return (
    <DrawerShell
      items={MENU_ITEMS}
      bottomItems={BOTTOM_ITEMS}
      title="MyApp"
      getPageTitle={(p) => p === '/' ? 'MyApp' : 'Page'}
      deriveActiveId={(p) => p}
    />
  );
}

// In nested screens — customize the header:
function DetailScreen() {
  useDrawerHeader({
    title: 'Detail',
    backTo: '/',                        // shows back button instead of hamburger
    right: <Button size="sm">Save</Button>,
    below: <Progress value={50} />,     // below header (progress bars)
    footer: <StepIndicator ... />,      // fixed bottom area
    hidden: true,                       // hide header entirely
  });
  return <div>...</div>;
}
```

### NavBar + AppShell (tab bar)

Horizontal tab bar for simpler apps.

```tsx
import { AppShell, NavBar, ScreenHeader, Button, Card } from 'even-toolkit/web';
import type { NavItem } from 'even-toolkit/web';

const tabs: NavItem[] = [
  { id: 'home', label: 'Home' },
  { id: 'settings', label: 'Settings' },
];

export function App() {
  const [tab, setTab] = useState('home');
  return (
    <AppShell header={<NavBar items={tabs} activeId={tab} onNavigate={setTab} />}>
      <div className="px-3 pt-4 pb-8">
        <ScreenHeader title="My App" />
        <Card>Hello from Even Toolkit</Card>
      </div>
    </AppShell>
  );
}
```

```css
@import "tailwindcss";
@import "even-toolkit/web/theme-light.css";
@import "even-toolkit/web/typography.css";
@import "even-toolkit/web/utilities.css";
```

## Apps Built With Even Toolkit

| App | Description | Live |
|-----|-------------|------|
| **EvenDemo** | Component showcase & design system reference | [even-demo.vercel.app](https://even-demo.vercel.app) |
| **EvenMarket** | Real-time stock market data on G2 glasses | [even-market.vercel.app](https://even-market.vercel.app) |
| **EvenKitchen** | Recipe management & step-by-step cooking | [even-kitchen.vercel.app](https://even-kitchen.vercel.app) |
| **EvenWorkout** | Workout tracking with rest timers | [even-workout.vercel.app](https://even-workout.vercel.app) |
| **EvenBrowser** | Text-based web browsing on G2 glasses | [even-browser.vercel.app](https://even-browser.vercel.app) |

## Support

If you find this useful, consider supporting the project:

[![Buy Me A Coffee](https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png)](https://buymeacoffee.com/f3tch)

## License

MIT
