import { useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { DisplayData, GlassAction, GlassNavState, ColumnData, SplitData, StackData } from './types.js';
import { renderTextPageLines, GLASSES_TEXT_PREFIX } from './types.js';
import { getTextWidth } from './pretext.js';

/**
 * Effective right edge (px) for the header clock. The G2 header renders in a
 * larger font than pretext's body-font metrics measure, so the usable header
 * width is well under the full 576px container — using 576 pushed the clock
 * onto a second line. This is the tuning knob: lower = clock further left.
 */
const HEADER_CLOCK_WIDTH = 555;

/** Current wall-clock time as HH:MM (24h) for the glasses header. */
function currentClock(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Append a pixel-right-aligned clock to a full header line.
 *
 * Uses LVGL font metrics (pretext) to push the clock to the true right edge of
 * the 576px container. Returns `null` when there isn't room after the existing
 * content + a one-space gap — in that case the caller leaves the header
 * untouched, so a dense header (e.g. exercise + action buttons) keeps its text
 * rather than getting truncated.
 */
function appendClock(line: string, clock: string): string | null {
  const spacePx = getTextWidth(' ') || 1;
  const linePx = getTextWidth(line);
  const clockPx = getTextWidth(clock);
  if (linePx + spacePx + clockPx > HEADER_CLOCK_WIDTH) return null;
  const padPx = HEADER_CLOCK_WIDTH - linePx - clockPx;
  // floor (not round) so the line never exceeds the container and wraps.
  const spaces = Math.max(1, Math.floor(padPx / spacePx));
  return line + ' '.repeat(spaces) + clock;
}

/** Inject a right-aligned clock into the first non-separator line of a text page. */
function injectClockText(data: DisplayData, clock: string): DisplayData {
  const idx = data.lines.findIndex((l) => l.style !== 'separator');
  if (idx < 0) return data;
  // The renderer prepends GLASSES_TEXT_PREFIX, so measure the prefixed line.
  const aligned = appendClock(GLASSES_TEXT_PREFIX + data.lines[idx].text, clock);
  if (aligned == null) return data;
  const lines = data.lines.slice();
  lines[idx] = { ...lines[idx], text: aligned.slice(GLASSES_TEXT_PREFIX.length) };
  return { ...data, lines };
}

/** Inject a right-aligned clock into the first line of a (pre-rendered) split header. */
function injectClockSplit(header: string, clock: string): string {
  const lines = header.split('\n');
  if (!lines.length || !lines[0]) return header;
  const aligned = appendClock(lines[0], clock);
  if (aligned == null) return header;
  lines[0] = aligned;
  return lines.join('\n');
}
import { EvenHubBridge, type ColumnConfig } from './bridge.js';
import { mapGlassEvent } from './action-map.js';
import { GlassesSdk } from './sdk-wrapper.js';
import {
  getForegroundChange,
  getLongPress,
  getMenuItemClick,
  type GlassLongPress,
  type GlassMenuItem,
  type GlassImuSample,
  getImuData,
} from './menu.js';
import { onLaunchSource as subscribeLaunchSource } from './device.js';
import type { EvenHubEvent } from '@evenrealities/even_hub_sdk';
import { bindKeyboard } from './keyboard.js';
import { activateKeepAlive, deactivateKeepAlive } from './keep-alive.js';
import type { SplashHandle } from './splash.js';
import type { VoiceRoute, VoiceAction, VoiceDisplayState, VoiceLayerState } from '../voice/types.js';
import type { VoiceLayer as VoiceLayerType } from '../voice/voice-layer.js';

/** Debug overlay — only shows if window.__glassesDebug is true */
function showDebugOverlay(msg: string): void {
  if (!(window as any).__glassesDebug) return;
  // visible via __glassesDebug flag — no console output in production
}

export interface UseGlassesConfig<S> {
  getSnapshot: () => S;
  /** Convert snapshot to single text display (for 'text' mode) */
  toDisplayData: (snapshot: S, nav: GlassNavState) => DisplayData;
  /** Convert snapshot to column data (for 'columns' mode) — optional */
  toColumns?: (snapshot: S, nav: GlassNavState) => ColumnData;
  /** Convert snapshot to split-pane data (for 'split' mode) — optional */
  toSplit?: (snapshot: S, nav: GlassNavState) => SplitData;
  /**
   * Convert snapshot to stacked full-width blocks (for 'stack' mode) — optional.
   * Each block can set its own text brightness (SDK 0.0.14+): e.g. a dim status
   * line above bright main data. Older Even apps show every block at full brightness.
   */
  toStack?: (snapshot: S, nav: GlassNavState) => StackData;
  onGlassAction: (action: GlassAction, nav: GlassNavState, snapshot: S) => GlassNavState;
  /** Called whenever the internal glasses nav state changes. */
  onNavChange?: (nav: GlassNavState) => void;
  deriveScreen: (path: string) => string;
  appName: string;
  /** Page mode per screen — return 'text', 'columns', 'split', or 'main'. Default: 'text' */
  getPageMode?: (screen: string) => 'text' | 'columns' | 'split' | 'stack' | 'main' | 'home';
  /**
   * When true (default), a double click on a home/root glasses screen ('main' or 'stack' page)
   * opens the native Even Hub shutdown container instead of routing GO_BACK
   * through app-specific screen handlers.
   */
  shutdownOnHomeBack?: boolean;
  /** Native shutdown mode. 1 = show foreground exit layer, 0 = exit immediately. Default: 1 */
  shutdownMode?: 0 | 1;
  /**
   * Glasses contextual menu (tap + long press opens it; SDK 0.0.14+, Even App 2.2.9+).
   * A static list, or a function of the current screen/snapshot for per-screen menus.
   * Max 10 items, labels max 32 UTF-8 bytes. The OS always adds Display off,
   * Brightness and Close — don't add your own exit item.
   */
  menu?: GlassMenuItem[] | ((screen: string, snapshot: S) => GlassMenuItem[] | null);
  /** Called when the user picks one of your contextual menu items. Return a new nav state to change it. */
  onMenuItem?: (itemId: number, nav: GlassNavState, snapshot: S) => GlassNavState | void;
  /**
   * Called on long press start and release (SDK 0.0.14+), with the input source
   * (right/left temple or R1 ring, SDK 0.0.15+). Return a new nav state to change it.
   */
  onLongPress?: (press: GlassLongPress, nav: GlassNavState, snapshot: S) => GlassNavState | void;
  /**
   * Called on foreground enter/exit. Since SDK 0.0.14 'exit' also fires when the
   * contextual menu opens over your page, so treat it as "covered", not "closed".
   */
  onForegroundChange?: (state: 'enter' | 'exit') => void;
  /**
   * The contextual menu opens with a tap followed by a long press, so that first
   * tap also arrives as SELECT_HIGHLIGHTED. Set a delay in ms (e.g. 350) to hold
   * taps briefly and drop them when a long press follows. Default 0 (off):
   * taps are handled immediately, as before.
   */
  menuTapGuardMs?: number;
  /** Called once with how the app was opened: from the phone ('appMenu') or the glasses ('glassesMenu'). */
  onLaunchSource?: (source: 'appMenu' | 'glassesMenu') => void;
  /** IMU samples, delivered while IMU is enabled (`hub.imuEnable(pace)` or `startImu()`). */
  onImu?: (sample: GlassImuSample) => void;
  /** When true, shows the current time (HH:MM) right-aligned in every glass-screen header. */
  headerClock?: boolean;
  /** Column layout config — default: 3 equal columns across 576px */
  columns?: ColumnConfig[];
  /** Main page image tiles — sent when getPageMode returns 'main'. Create with createSplash().getTiles() */
  mainImageTiles?: { id: number; name: string; bytes: Uint8Array; x: number; y: number; w: number; h: number }[];
  /** @deprecated Renamed to `mainImageTiles` (kept for apps written against 1.7.7 and earlier). */
  homeImageTiles?: { id: number; name: string; bytes: Uint8Array; x: number; y: number; w: number; h: number }[];
  /**
   * Optional image-based splash screen.
   * When provided, shows the splash image instead of the default text splash,
   * then waits minTimeMs before switching to app content.
   * Create with `createSplash()` from 'even-toolkit/splash'.
   */
  splash?: SplashHandle;
  /**
   * Optional voice interaction configuration.
   * When provided, enables STT-driven navigation and/or content rendering.
   * The VoiceLayer is created lazily after the bridge initializes.
   */
  voice?: {
    /** STT engine config */
    stt: { provider: string; apiKey: string; language?: string; source?: 'microphone' | 'glass-bridge' };
    /** Voice-navigable routes (omit to disable voice navigation) */
    routes?: VoiceRoute[];
    /** Voice actions — functions callable by voice without navigation */
    actions?: VoiceAction[];
    /** LLM config for voice-render and/or LLM intent fallback */
    llm?: { provider: string; model: string; apiKey: string; systemContext?: string };
    /** Callback when voice render produces a display state */
    onVoiceDisplay?(state: VoiceDisplayState): void;
    /** Callback for voice layer state changes */
    onVoiceStateChange?(state: VoiceLayerState): void;
    /** Callback for interim transcripts */
    onVoiceTranscript?(text: string, isFinal: boolean): void;
    /** How to activate voice: 'manual' (default) = app calls startVoice explicitly */
    activation?: 'manual';
  };
}

/** 'home' is the pre-1.8 name of 'main'; both behave the same. */
function resolvePageMode<S>(config: UseGlassesConfig<S>, screen: string): 'text' | 'columns' | 'split' | 'stack' | 'main' {
  const mode = config.getPageMode ? config.getPageMode(screen) : 'text';
  return mode === 'home' ? 'main' : mode;
}

function mainTiles<S>(config: UseGlassesConfig<S>) {
  return config.mainImageTiles ?? config.homeImageTiles;
}

export function useGlasses<S>(config: UseGlassesConfig<S>): void {
  const location = useLocation();
  const navigate = useNavigate();

  const hubRef = useRef<EvenHubBridge | null>(null);
  const navRef = useRef<GlassNavState>({ highlightedIndex: 0, screen: '' });
  const lastSnapshotRef = useRef<S | null>(null);
  const lastClockRef = useRef('');
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const configRef = useRef(config);
  configRef.current = config;
  const lastHadImagesRef = useRef(false);
  const voiceLayerRef = useRef<VoiceLayerType | null>(null);

  // ── Separate busy flags for text and image pipelines ──
  // Text updates (lightweight) never block on image sends (heavy/can stall when backgrounded)
  const textBusyRef = useRef(false);
  const textPendingRef = useRef(false);
  const imgBusyRef = useRef(false);

  const setNav = useCallback((nav: GlassNavState) => {
    navRef.current = nav;
    configRef.current.onNavChange?.(nav);
  }, []);

  // ── Text pipeline: layout setup + text content ──
  const sendText = useCallback(async () => {
    if (textBusyRef.current || !hubRef.current) {
      textPendingRef.current = true;
      return;
    }
    textBusyRef.current = true;
    textPendingRef.current = false;
    try {
      const hub = hubRef.current;
      const snapshot = configRef.current.getSnapshot();
      const nav = navRef.current;
      const mode = resolvePageMode(configRef.current, nav.screen);
      const clock = configRef.current.headerClock ? currentClock() : '';

      // Contextual menu: carried on every rebuild; a change forces one.
      const menuCfg = configRef.current.menu;
      if (menuCfg !== undefined) {
        const items = typeof menuCfg === 'function' ? menuCfg(nav.screen, snapshot) : menuCfg;
        GlassesSdk.setMenu(items && items.length > 0 ? items : null);
      }

      if (mode === 'columns' && configRef.current.toColumns) {
        const cols = configRef.current.toColumns(snapshot, nav);
        if (hub.currentMode === 'columns') {
          await hub.updateColumns(cols.columns);
        } else {
          await hub.showColumnPage(cols.columns);
        }
      } else if (mode === 'stack' && configRef.current.toStack) {
        const stack = configRef.current.toStack(snapshot, nav);
        const blocks = clock && stack.blocks.length > 0
          ? [{ ...stack.blocks[0]!, text: injectClockSplit(stack.blocks[0]!.text, clock) }, ...stack.blocks.slice(1)]
          : stack.blocks;
        if (hub.currentMode === 'stack') {
          await hub.updateStackPage(blocks);
        } else {
          await hub.showStackPage(blocks);
        }
      } else if (mode === 'split' && configRef.current.toSplit) {
        const split = configRef.current.toSplit(snapshot, nav);
        const header = clock ? injectClockSplit(split.header, clock) : split.header;
        if (hub.currentMode === 'split') {
          await hub.updateSplitPage(header, split.panes, split.layout);
        } else {
          await hub.showSplitPage(header, split.panes, split.layout);
        }
      } else {
        const rawData = configRef.current.toDisplayData(snapshot, nav);
        const data = clock ? injectClockText(rawData, clock) : rawData;
        const text = renderTextPageLines(data.lines);

        const tiles = mode === 'main' ? mainTiles(configRef.current) : undefined;
        const imageTiles = tiles?.map(t => ({ id: t.id, name: t.name, x: t.x, y: t.y, w: t.w, h: t.h }));
        const hasImages = !!imageTiles?.length;
        const needsRebuild = hub.currentMode !== 'main' || hasImages !== lastHadImagesRef.current;

        if (!needsRebuild) {
          await hub.updateMainText(text);
        } else {
          await hub.showMainPage(text, imageTiles);
          // Send images in a SEPARATE pipeline — don't block text
          if (tiles) {
            sendImages(tiles);
          }
        }
        lastHadImagesRef.current = hasImages;
      }
    } catch {
      // SDK unavailable — glasses panel won't update, web still works
    } finally {
      textBusyRef.current = false;
      if (textPendingRef.current) {
        textPendingRef.current = false;
        sendText();
      }
    }
  }, []);

  // ── Image pipeline: independent, non-blocking ──
  const sendImages = useCallback((tiles: { id: number; name: string; bytes: Uint8Array }[]) => {
    if (imgBusyRef.current || !hubRef.current) return;
    imgBusyRef.current = true;

    const hub = hubRef.current;
    (async () => {
      try {
        for (const tile of tiles) {
          if (!hubRef.current) break;
          await hub.sendImage(tile.id, tile.name, tile.bytes);
        }
      } catch {
        // Image send failed (backgrounded, bridge stalled) — ignore, text still works
      } finally {
        imgBusyRef.current = false;
      }
    })();
  }, []);

  const flushDisplay = useCallback(() => {
    sendText();
  }, [sendText]);

  const maybeHandleHomeShutdown = useCallback(async (action: GlassAction): Promise<boolean> => {
    if (action.type !== 'GO_BACK') return false;
    if (configRef.current.shutdownOnHomeBack === false) return false;

    const nav = navRef.current;
    // The home screen is a 'main' page, or a 'stack' page since 1.8.0.
    const mode = resolvePageMode(configRef.current, nav.screen);
    if (mode !== 'main' && mode !== 'stack') return false;

    const hub = hubRef.current;
    if (!hub) return false;

    return hub.showShutdownContainer(configRef.current.shutdownMode ?? 1);
  }, []);

  const handleAction = useCallback((action: GlassAction) => {
    void (async () => {
      if (await maybeHandleHomeShutdown(action)) return;
      const snapshot = configRef.current.getSnapshot();
      const newNav = configRef.current.onGlassAction(action, navRef.current, snapshot);
      setNav(newNav);
      flushDisplay();
    })();
  }, [flushDisplay, maybeHandleHomeShutdown, setNav]);

  /** Routes SDK 0.0.14+ events (menu, long press, foreground); returns true when consumed. */
  const handleExtendedEvent = useCallback((event: EvenHubEvent): boolean => {
    const cfg = configRef.current;
    const applyNav = (next: GlassNavState | void) => {
      if (next) setNav(next);
      flushDisplay();
    };

    const menuId = getMenuItemClick(event);
    if (menuId !== null) {
      if (cfg.onMenuItem) applyNav(cfg.onMenuItem(menuId, navRef.current, cfg.getSnapshot()));
      return true;
    }
    const press = getLongPress(event);
    if (press) {
      if (cfg.onLongPress) applyNav(cfg.onLongPress(press, navRef.current, cfg.getSnapshot()));
      return true;
    }
    const imu = getImuData(event);
    if (imu) {
      cfg.onImu?.(imu);
      return true;
    }
    const fg = getForegroundChange(event);
    if (fg) cfg.onForegroundChange?.(fg);
    return false;
  }, [flushDisplay, setNav]);

  const heldTapRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onBridgeEvent = useCallback((event: EvenHubEvent) => {
    const press = getLongPress(event);
    if (press?.phase === 'start' && heldTapRef.current) {
      // Tap + long press = menu gesture: the held tap was not a selection.
      clearTimeout(heldTapRef.current);
      heldTapRef.current = null;
    }
    if (handleExtendedEvent(event)) return;
    const action = mapGlassEvent(event);
    if (!action) return;
    const guard = configRef.current.menuTapGuardMs ?? 0;
    if (action.type === 'SELECT_HIGHLIGHTED' && guard > 0) {
      if (heldTapRef.current) clearTimeout(heldTapRef.current);
      heldTapRef.current = setTimeout(() => {
        heldTapRef.current = null;
        handleAction(action);
      }, guard);
      return;
    }
    handleAction(action);
  }, [handleAction, handleExtendedEvent]);

  // Update screen from URL changes
  useEffect(() => {
    const newScreen = configRef.current.deriveScreen(location.pathname);
    if (newScreen !== navRef.current.screen) {
      setNav({ highlightedIndex: 0, screen: newScreen });
      flushDisplay();
    }
  }, [location.pathname, flushDisplay, setNav]);

  // Initialize bridge, keyboard, keep-alive, and polling
  useEffect(() => {
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let disposed = false;

    const hub = new EvenHubBridge(configRef.current.columns);
    hubRef.current = hub;

    // The launch source is sent once right after launch: subscribe before the bridge init.
    let unsubscribeLaunch: () => void = () => {};
    try {
      unsubscribeLaunch = subscribeLaunchSource((source) => configRef.current.onLaunchSource?.(source));
    } catch { /* SDK not available (browser dev) */ }

    setNav({
      highlightedIndex: 0,
      screen: configRef.current.deriveScreen(location.pathname),
    });

    async function initBridge() {
      showDebugOverlay('initBridge: starting...');
      try {
        await hub.init();
        showDebugOverlay('initBridge: bridge ready');
        // Expose bridge globally for STT GlassBridgeSource
        (window as any).__evenBridge = hub;
        if (disposed) return;

        const splash = configRef.current.splash;

        if (splash) {
          showDebugOverlay('initBridge: showing splash...');
          await splash.show(hub);
          showDebugOverlay('initBridge: splash shown');
          if (disposed) return;

          hub.onEvent(onBridgeEvent);

          await splash.waitMinTime();
          if (disposed) return;

          // Clear extra splash tiles (e.g. "Loading..." tile) with black — no rebuild
          await splash.clearExtras(hub);

          // Splash already set up the home layout — mark it so first render
          // uses updateMainText instead of rebuilding (avoids blink)
          lastHadImagesRef.current = !!mainTiles(configRef.current)?.length;
        } else {
          showDebugOverlay('initBridge: no splash, showing text...');
          await hub.showTextPage(`\n\n      ${configRef.current.appName}`);
          if (disposed) return;

          hub.onEvent(onBridgeEvent);
        }
      } catch (err) {
        // SDK not available — app continues without glasses
        showDebugOverlay('Bridge init failed: ' + (err instanceof Error ? err.message : String(err)));
      }

      // Start polling for state changes
      if (!disposed) {
        flushDisplay();
        pollTimer = setInterval(() => {
          const snapshot = configRef.current.getSnapshot();
          // Re-render on state change, or when the header clock's minute rolls over.
          const clockChanged = !!configRef.current.headerClock && currentClock() !== lastClockRef.current;
          if (snapshot !== lastSnapshotRef.current || clockChanged) {
            lastSnapshotRef.current = snapshot;
            if (configRef.current.headerClock) lastClockRef.current = currentClock();
            flushDisplay();
          }
        }, 100);

        // Initialize voice layer (lazy import to keep tree-shakeable)
        if (configRef.current.voice && !voiceLayerRef.current) {
          const voiceCfg = configRef.current.voice;
          import('../voice/voice-layer.js').then(({ VoiceLayer }) => {
            if (disposed || voiceLayerRef.current) return;
            voiceLayerRef.current = new VoiceLayer({
              stt: voiceCfg.stt,
              nav: voiceCfg.routes ? {
                routes: voiceCfg.routes,
                navigate: (path: string) => navigateRef.current(path),
              } : undefined,
              actions: voiceCfg.actions,
              render: voiceCfg.llm ? {
                llmProvider: voiceCfg.llm.provider,
                llmModel: voiceCfg.llm.model,
                llmApiKey: voiceCfg.llm.apiKey,
                systemContext: voiceCfg.llm.systemContext,
                onDisplayState: (state) => voiceCfg.onVoiceDisplay?.(state),
              } : undefined,
              onTranscript: (text, isFinal) => {
                voiceCfg.onVoiceTranscript?.(text, isFinal);
                flushDisplay();
              },
              onStateChange: (state) => {
                voiceCfg.onVoiceStateChange?.(state);
                flushDisplay();
              },
            });
          }).catch(() => {
            // Voice module not available — app continues without voice
          });
        }
      }
    }

    initBridge();

    const unbindKeyboard = bindKeyboard(handleAction);
    activateKeepAlive(`${configRef.current.appName}_keep_alive`);

    return () => {
      disposed = true;
      if (pollTimer) clearInterval(pollTimer);
      if (heldTapRef.current) clearTimeout(heldTapRef.current);
      unsubscribeLaunch();
      unbindKeyboard();
      if (voiceLayerRef.current) {
        voiceLayerRef.current.dispose();
        voiceLayerRef.current = null;
      }
      hub.dispose();
      hubRef.current = null;
      (window as any).__evenBridge = null;
      deactivateKeepAlive();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
