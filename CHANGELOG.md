# Changelog

## Unreleased (not part of 1.8.0)

### Added

- `even-toolkit/pass` (preview, staging only): typed client for the shared paid pass on even-proxy (`/pass/*`). Checkout bound to the device with a PKCE S256 verifier kept in bridge local storage, claim by polling with backoff (no dependency on Stripe returning into the webview) or on return for web apps, link by email code, status, Customer Portal, logout. The device token stays in local storage and travels only in the `Authorization` header. Disabled unless `baseUrl` is given.
- `even-toolkit/pass/react`: `usePass` hook and `PassPanel` (built only from `even-toolkit/web` components and design tokens).
- `npm test`: builds, then runs `node --test test/*.test.mjs`.

## 1.8.0

Released: unreleased

The Even Hub SDK 0.0.16 release. No breaking changes: built and tested against `@evenrealities/even_hub_sdk` 0.0.16, the peer dependency stays `>=0.0.11`, and every new feature is opt-in. Also ships the 1.7.8 changes below, which never reached npm.

### Added

- Contextual menu support (SDK 0.0.14+): `menu`, `onMenuItem` in `useGlasses`, `EvenHubBridge.setMenu()`, `GlassesSdk.setMenu()`, `GlassesPage.setMenu()`. The menu is re-sent on every rebuild, because the glasses clear it when a rebuild omits it.
- `menuTapGuardMs` in `useGlasses`: optionally holds taps so the tap that starts the menu gesture (tap + long press) doesn't also select.
- Long press and release (SDK 0.0.14+) with input source right temple / R1 ring / left temple (SDK 0.0.15+): `onLongPress` in `useGlasses`, `getLongPress(event)`.
- `onForegroundChange` in `useGlasses`; foreground exit also fires when the contextual menu opens.
- Text brightness 0–4: `GlassesTextElement.setBrightness()`, kept across partial updates.
- `stack` page mode: `toStack` in `useGlasses` and `EvenHubBridge.showStackPage()/updateStackPage()` render up to 6 full-width text blocks top to bottom, each with its own brightness (dim status lines, bright main data). Older Even apps ignore the brightness. A double click on a `stack` page opens the exit layer, like on a `main` page, so it can be the home screen.
- Container z-order: `GlassesElement.setZOrder()`; invalid combinations are dropped with a warning instead of making the page fail.
- `GlassesSdk.onRenderFailure()` to observe create/rebuild calls the SDK or host rejected.
- `GlassBridgeSource` options: `micSource` (`glasses` | `phone`), `speakers` (`all` | `self` | `others`) and `onFrameInfo` for the per-frame audio direction and speaker role (SDK 0.0.14+); `getAudioFrameInfo(event)` reads them from a raw event.
- `even-toolkit/menu` entry with validation and event helpers.
- Glasses charts (`even-toolkit/glass-charts`): `drawGlassBarChart`, `drawGlassLineChart`, `drawGlassSparkline`, `drawGlassRing` (progress or donut) and `chartToTiles()` for the image-tile pipeline. Series differ by dash pattern, marker and fill pattern, not by brightness alone; values and labels are always drawn.
- `onLaunchSource` in `useGlasses` and `onLaunchSource()` in `even-toolkit/device` (app opened from phone or glasses menu, SDK 0.0.8+).
- `onImu` in `useGlasses` and `getImuData(event)` for IMU samples.
- `G2_IMAGE_CONTAINER_MAX_W/H` (288×144) and `G2_IMAGE_CONTAINER_MIN` (20) layout constants for SDK 0.0.16 image containers.
- Development warnings for documented page limits: more than 8 text/list containers, text over 1,000 characters on create/rebuild, lists over 20 items or 64 characters per item.
- `even-toolkit/widget`: types for Even Hub Widget `manifest.json` / `layout.json` (Even App 2.5.0+), `validateWidgetLayout()`, `validateWidgetManifest()`, `defineWidget()` (validates and returns the files for `public/widget/`), `widgetLines()`, `fitWidgetText()`.
- `even-toolkit/widget/notify`: `createNotificationQueue()`, a framework-agnostic backend for widget notifications with idempotent acknowledgements, expiry and a pluggable store.
- `even-toolkit/dynamic-display`: let an AI model choose how to show its answer on the glasses. Eight display tools to pass to any LLM (`display_text`, `display_list`, `display_table`, `display_detail`, `display_chart`, `display_dashboard`, `display_canvas`, `display_image`) with `selectDisplayTools()` and `toAnthropicTools()`; `buildDisplaySystemPrompt()`; `processToolCall()` to turn a tool call into a display state; `renderDisplayState()` to turn the state into a page; and `sendDisplayImages()` for charts, drawings and real photos as image tiles in five image/text layouts.

### Compatibility

- Apps written for 1.7.7 and earlier keep compiling: `getPageMode` may still return `'home'` (treated as `'main'`), `homeImageTiles` is accepted as an alias of `mainImageTiles`, and `EvenHubBridge.showHomePage()` / `switchToHomeLayout()` / `updateHomeText()` remain as deprecated aliases. The rename to `main` happened in the unpublished 1.7.8.

### Fixed

- Soniox speech-to-text keeps working after Soniox's two cut-offs. The default model is now `stt-rt-v6` (`stt-rt-v5` and its `stt-rt-v4` alias are removed on 2026-12-15; older ids passed as `modelId` are mapped to v6). The API key now travels with the WebSocket connection (`Sec-WebSocket-Protocol: soniox-api-key, <key>`) instead of inside the start message, which Soniox refuses from 2027-01-15. A keepalive is sent during silent pauses so the connection isn't closed as idle after 40 s. Legacy `temp:` keys still use the old path until the cut-off; use `snx_temp_` temporary keys instead.
- The package now loads in plain Node ESM (SSR, tests, scripts) without a bundler: compiled relative imports carry `.js` extensions (build switched to `moduleResolution: NodeNext`).
- Create/rebuild results were ignored; rejected pages are now reported through `GlassesSdk.onRenderFailure()` and logged at `warn` level (hidden at the default log level, so browser development stays quiet).
- `EvenHubBridge.sendImage()` checks the `updateImageRawData` result and reports failures (`imageSizeInvalid`, `imageToGray4Failed`, `sendFailed`, …) through `GlassesSdk.onRenderFailure()`.
- `GlassBridgeSource` reopens the microphone when the app returns to the foreground, since capture can stop while the phone is locked.
- `EvenHubBridge.imuEnable()` uses the SDK's `imuControl` with a report pace instead of a raw call.
- STT no longer crashes on odd-length or odd-offset PCM chunks: `uint8ToPcm16` copies unaligned data, and `GlassBridgeSource` carries a trailing byte into the next chunk.
- `stt` can be imported outside the browser (SSR, Node, tests): `stt/debug` no longer touches `window` at load time.
- `upng-js` is now a declared dependency; `png-utils` imported it without declaring it.

## 1.7.8

Released: 2026-07-06

No breaking changes. This release keeps the current `main` glasses page mode and adds optional helpers for richer G2 apps.

### Added

- New glasses canvas helpers and image-tile text builders for main/chart-like displays.
- Optional device and location helpers exposed from `even-toolkit/device`, `even-toolkit/useDeviceInfo`, and `even-toolkit/useLocation`.
- Optional voice routing/action layer exposed from `even-toolkit/voice` and `even-toolkit/voice/types`.
- Split table, split pane, and image-tile scroll helpers in the glasses display builders.

### Changed

- `useGlasses` supports `mainImageTiles` and lazy optional voice integration while preserving apps that only use text/columns/split modes.
- G2 image tile encoding now skips unchanged tile payloads to reduce repeated bridge traffic.

## 1.7.7

Released: 2026-06-16

No breaking changes. All additions are backward-compatible (new optional props default to existing behavior).

### Added

- `SwipeToDelete` — wrapper component that reveals a red trash/delete affordance on left-swipe for **arbitrary children** (touch swipe, direction lock, vertical-scroll passthrough, async/loading delete). Use it for rich list cards that can't fit `ListItem`'s title/subtitle model.
- `Calendar`:
  - **Drag-to-move events in week view** (previously day-view only), with column→day / offset→time mapping. New `onEventDrop` / `onEventMove` callbacks fire on drop in both day and week views.
  - `swipeToNavigate` (default `true`) — swipe the calendar body left/right to change the visible month/week/day. Automatically suppressed while an event is being dragged.
  - Per-render split-pane width overrides via the split `layout` (`leftWidth` / `rightWidth` / `paneWidths`) so consumers can widen a pane without changing the shared defaults.
  - Full-width Month/Week/Day view switcher; capitalized localized month label (e.g. "Giugno 2026"); centered week-view day header.
  - Event blocks use `touch-action: pan-y` (a swipe scrolls; drag only on press-and-hold) and native scrolling is blocked during an active drag so vertical drags aren't hijacked. Text selection is disabled across the calendar.

### Fixed

- `SegmentedControl` now grows to contain wrapped labels (min-height instead of a fixed height), so long options (e.g. "In Waiting Room") no longer overflow the control.
- `ListItem` swipe-to-delete background now uses `rounded-[6px]` to match the rounded row (was square-cornered behind it).

## 1.7.6

Released: 2026-06-15

No breaking changes.

### Added

- `useGlasses({ headerClock: true })` — shows the current time (HH:MM) right-aligned in the header of every glass screen (text + split modes), refreshed each minute. Centralizes the on-glasses clock so apps don't render their own.
- `ImageViewer` now supports touch-swipe navigation (drag left/right) in addition to the arrow buttons and keyboard.

## 1.7.5

Unreleased.

No breaking changes.

### Fixed

- `Checkbox` could not be deselected by clicking the box itself (only the label text worked). The box `<button>` was nested inside a `<label>`, so a direct click dispatched twice. The component is now a single `<button>`, so one click toggles once.

## 1.7.4

Unreleased.

No breaking changes.

### Added

- `error?: boolean | string` prop on `Input`, `Select`, and `Textarea` — renders a red inset ring (and `aria-invalid`) when truthy, plus an inline error message below the field when a string is passed. Enables consistent form-validation feedback across apps.

## 1.7.3

Unreleased.

No breaking changes.

### Added

- `even-toolkit/pretext` deep export for pixel-accurate G2 text measurement, truncation, and wrapped-height prediction via `@evenrealities/pretext`
- `DrawerShell` `defaultRight` prop — always-visible header right-slot content (e.g. a clock) rendered alongside any per-screen `useDrawerHeader` `right` override

## 1.6.3

Released: 2026-04-03

No breaking changes.

### Added

- shared bridge-only storage now uses the official `waitForEvenAppBridge()` flow for app persistence helpers

### Changed

- `NavHeader` string titles are now strictly centered even when only the left slot is populated
- shared storage no longer mirrors to browser `localStorage`

### Notes

- this release is intended for current Even Hub / QR bridge persistence behavior

## 1.6.2

Released: 2026-04-02

No breaking changes.

### Added

- `DrawerShell` header overrides now accept full React node titles cleanly for embedded controls like browser URL bars

### Changed

- `NavHeader` no longer reserves empty left or right spacing when those slots are unused
- header layout handling is more reliable for screens that need full-width interactive content in the title area

### Notes

- This release is backward compatible with existing 1.6.x consumers.

## 1.5.0

Released: 2026-03-31

No breaking changes.

### Added

- new glasses helpers `glass-format` and `glass-chat-display`
- new web `MultiSelect` component export
- README refresh to reflect the current published surface area

### Changed

- action bar hover/active triangle semantics now match the latest glasses UX
- glasses gesture handling is more reliable for settings editing and immediate scroll changes
- Deepgram STT shutdown noise is suppressed during intentional close
- dialog background scroll locking is stronger on web/touch devices
- swipe-to-delete rows now support loading feedback through the shared list item
- SVG navigate icon now inherits current color correctly for dark buttons

### Notes

- This release is backward compatible with existing 1.4.x imports.
- Consumers can upgrade without code changes unless they were depending on old visual bugs.
