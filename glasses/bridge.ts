import { GlassesSdk, type GlassesPage, type GlassesTextElement } from './sdk-wrapper.js';
import {
  RebuildPageContainer,
  ImageContainerProperty,
  ImageRawDataUpdate,
  TextContainerProperty,
  TextContainerUpgrade,
  ImuReportPace,
  type EvenAppBridge,
  type EvenHubEvent,
} from '@evenrealities/even_hub_sdk';
import { DISPLAY_W, DISPLAY_H, CHART_TEXT, CHART_SCROLL, IMAGE_TILES, SPLIT_HEADER, SPLIT_LEFT, SPLIT_RIGHT } from './layout.js';
import type { PageMode, SplitLayout, StackBlock } from './types.js';
import { notifyTextUpdate } from './gestures.js';
import { type GlassMenuItem, toMenuObject } from './menu.js';

/** Text blocks per stack page (plus the input overlay). */
const MAX_STACK_BLOCKS = 6;

function noBorder(el: GlassesTextElement): GlassesTextElement {
  return el.setBorder(b => b.setWidth(0).setColor('0').setRadius(0));
}

export interface ColumnConfig {
  x: number;
  w: number;
}

export class EvenHubBridge {
  private sdk: GlassesSdk;
  /** Raw EvenHub SDK bridge — exposed for STT audio control */
  rawBridge: EvenAppBridge | null = null;
  private _currentMode: PageMode | null = null;
  private lastStackKey = '';
  private _pageReady = false;

  // ── SDK-managed pages ──

  // Single text page (settings, simple screens)
  private textPage!: GlassesPage;
  private textContent!: GlassesTextElement;

  // Column page (watchlist, tables)
  private columnPage!: GlassesPage;
  private columnElements: GlassesTextElement[] = [];

  // Split page (header + two lower panes)
  private splitPage!: GlassesPage;
  private splitHeader!: GlassesTextElement;
  private splitLeft!: GlassesTextElement;
  private splitRight!: GlassesTextElement;
  private lastSplitLayoutKey: string | null = null;
  private _lastMainText: string | null = null;
  private _lastChartText: string | null = null;

  // Chart dummy (for SDK state tracking before raw bridge chart/home)
  private chartDummyPage!: GlassesPage;

  constructor(columns?: ColumnConfig[]) {
    this.sdk = new GlassesSdk();
    const cols = columns ?? [
      { x: 0, w: 192 },
      { x: 192, w: 192 },
      { x: 384, w: DISPLAY_W - 384 },
    ];
    this.createPages(cols);
  }

  get pageReady(): boolean { return this._pageReady; }
  get currentMode(): PageMode | null { return this._currentMode; }
  /** Alias matching even-market naming convention */
  get currentLayout(): PageMode | null { return this._currentMode; }

  private createPages(cols: ColumnConfig[]): void {
    // ── Text page: empty overlay (event capture, no bounce) + visible content ──
    this.textPage = this.sdk.createPage('text');
    const textOverlay = noBorder(this.textPage.addTextElement(''));
    textOverlay
      .setPosition(p => p.setX(0).setY(0))
      .setSize(s => s.setWidth(DISPLAY_W).setHeight(DISPLAY_H));
    textOverlay.markAsEventCaptureElement();

    this.textContent = noBorder(this.textPage.addTextElement(''));
    this.textContent
      .setPosition(p => p.setX(0).setY(0))
      .setSize(s => s.setWidth(DISPLAY_W).setHeight(DISPLAY_H));

    // ── Column page: overlay + N column text elements ──
    this.columnPage = this.sdk.createPage('columns');
    const colOverlay = noBorder(this.columnPage.addTextElement(''));
    colOverlay
      .setPosition(p => p.setX(0).setY(0))
      .setSize(s => s.setWidth(DISPLAY_W).setHeight(DISPLAY_H));
    colOverlay.markAsEventCaptureElement();

    this.columnElements = cols.map((col) => {
      const el = noBorder(this.columnPage.addTextElement(''));
      el.setPosition(p => p.setX(col.x).setY(0))
        .setSize(s => s.setWidth(col.w).setHeight(DISPLAY_H));
      return el;
    });

    // ── Split page: empty overlay + full-width header + two bottom panes ──
    this.splitPage = this.sdk.createPage('split');
    const splitOverlay = noBorder(this.splitPage.addTextElement(''));
    splitOverlay
      .setPosition(p => p.setX(0).setY(0))
      .setSize(s => s.setWidth(DISPLAY_W).setHeight(DISPLAY_H));
    splitOverlay.markAsEventCaptureElement();

    this.splitHeader = noBorder(this.splitPage.addTextElement(''));
    this.splitHeader
      .setPosition(p => p.setX(SPLIT_HEADER.x).setY(SPLIT_HEADER.y))
      .setSize(s => s.setWidth(SPLIT_HEADER.w).setHeight(SPLIT_HEADER.h));

    this.splitLeft = noBorder(this.splitPage.addTextElement(''));
    this.splitLeft
      .setPosition(p => p.setX(SPLIT_LEFT.x).setY(SPLIT_LEFT.y))
      .setSize(s => s.setWidth(SPLIT_LEFT.w).setHeight(SPLIT_LEFT.h));

    this.splitRight = noBorder(this.splitPage.addTextElement(''));
    this.splitRight
      .setPosition(p => p.setX(SPLIT_RIGHT.x).setY(SPLIT_RIGHT.y))
      .setSize(s => s.setWidth(SPLIT_RIGHT.w).setHeight(SPLIT_RIGHT.h));

    // ── Chart dummy page (for SDK state tracking) ──
    this.chartDummyPage = this.sdk.createPage('chart-dummy');
    const dummyText = noBorder(this.chartDummyPage.addTextElement(''));
    dummyText
      .setPosition(p => p.setX(0).setY(0))
      .setSize(s => s.setWidth(1).setHeight(1));
    dummyText.markAsEventCaptureElement();
  }

  async init(): Promise<void> {
    try {
      this.rawBridge = await GlassesSdk.getRawBridge();
      this._pageReady = true;
    } catch (err) {
      throw err;
    }
  }

  // ── Setup (required before chart/home layout switch) ──

  async setupTextPage(): Promise<boolean> {
    if (!this._pageReady) return false;
    try {
      this.textContent.setContent('');
      await this.sdk.renderPage(this.textPage);
      this._currentMode = 'text';
      return true;
    } catch { return false; }
  }

  // ── Text page (single full-screen text, no bounce) ──

  async showTextPage(content: string): Promise<void> {
    if (!this._pageReady) return;
    this.textContent.setContent(content);
    notifyTextUpdate();
    await this.sdk.renderPage(this.textPage);
    this._currentMode = 'text';
  }

  async updateText(content: string): Promise<void> {
    if (!this._pageReady) return;
    this.textContent.setContent(content);
    notifyTextUpdate();
    await this.sdk.renderPage(this.textPage);
  }

  // ── Column page (multi-column text, no bounce) ──

  async showColumnPage(columns: string[]): Promise<void> {
    if (!this._pageReady) return;
    for (let i = 0; i < this.columnElements.length && i < columns.length; i++) {
      this.columnElements[i]!.setContent(columns[i]!);
    }
    notifyTextUpdate();
    await this.sdk.renderPage(this.columnPage);
    this._currentMode = 'columns';
  }

  async updateColumns(columns: string[]): Promise<void> {
    if (!this._pageReady) return;
    for (let i = 0; i < this.columnElements.length && i < columns.length; i++) {
      this.columnElements[i]!.setContent(columns[i]!);
    }
    notifyTextUpdate();
    await this.sdk.renderPage(this.columnPage);
  }

  // ── Split page (header + two-pane layout) ──

  private resolveSplitLayout(layout?: SplitLayout, paneCount = 2): {
    headerHeight: number;
    paneY: number;
    paneWidths: number[];
    key: string;
  } {
    const headerHeight = Math.max(40, Math.min(DISPLAY_H - 80, layout?.headerHeight ?? SPLIT_HEADER.h));
    const paneY = Math.max(40, Math.min(DISPLAY_H - 40, layout?.paneY ?? headerHeight));

    if (layout?.paneWidths && layout.paneWidths.length > 0) {
      return { headerHeight, paneY, paneWidths: layout.paneWidths, key: `${headerHeight}:${paneY}:${layout.paneWidths.join(',')}` };
    }

    // N-pane auto-divide: split evenly when no explicit widths
    if (paneCount > 2) {
      const w = Math.floor(DISPLAY_W / paneCount);
      const widths = Array.from({ length: paneCount }, (_, i) =>
        i === paneCount - 1 ? DISPLAY_W - w * (paneCount - 1) : w
      );
      return { headerHeight, paneY, paneWidths: widths, key: `${headerHeight}:${paneY}:auto${paneCount}` };
    }

    // Legacy 2-pane mode
    const requestedLeft = layout?.leftWidth ?? (layout?.rightWidth ? DISPLAY_W - layout.rightWidth : SPLIT_LEFT.w);
    const leftWidth = Math.max(100, Math.min(DISPLAY_W - 100, requestedLeft));
    const rightWidth = DISPLAY_W - leftWidth;
    return { headerHeight, paneY, paneWidths: [leftWidth, rightWidth], key: `${headerHeight}:${paneY}:${leftWidth}` };
  }

  /**
   * Show a split page with a header + N panes.
   * Backwards-compatible: (header, left, right, layout?) still works.
   * N-pane: (header, panes[], layout?) where layout.paneWidths defines widths.
   */
  async showSplitPage(header: string, leftOrPanes: string | string[], rightOrLayout?: string | SplitLayout, layout?: SplitLayout): Promise<void> {
    if (!this._pageReady) return;

    let panes: string[];
    let resolvedLayout: SplitLayout | undefined;
    if (Array.isArray(leftOrPanes)) {
      panes = leftOrPanes;
      resolvedLayout = rightOrLayout as SplitLayout | undefined;
    } else {
      panes = [leftOrPanes, rightOrLayout as string];
      resolvedLayout = layout;
    }

    const resolved = this.resolveSplitLayout(resolvedLayout, panes.length);

    if (this.rawBridge) {
      await this.sdk.renderPage(this.chartDummyPage);

      const textObjects: TextContainerProperty[] = [
        new TextContainerProperty({
          containerID: 1, containerName: 'overlay',
          xPosition: 0, yPosition: 0, width: DISPLAY_W, height: DISPLAY_H,
          borderWidth: 0, borderColor: 0, paddingLength: 0,
          content: '', isEventCapture: 1,
        }),
        new TextContainerProperty({
          containerID: 6, containerName: 'split-header',
          xPosition: 0, yPosition: 0, width: DISPLAY_W, height: resolved.headerHeight,
          borderWidth: 0, borderColor: 0, paddingLength: 6,
          content: header, isEventCapture: 0,
        }),
      ];

      let xOffset = 0;
      for (let i = 0; i < panes.length; i++) {
        const w = resolved.paneWidths[i] ?? Math.floor(DISPLAY_W / panes.length);
        textObjects.push(new TextContainerProperty({
          containerID: 7 + i, containerName: `split-pane-${i}`,
          xPosition: xOffset, yPosition: resolved.paneY,
          width: w, height: DISPLAY_H - resolved.paneY,
          borderWidth: 0, borderColor: 0, paddingLength: 6,
          content: panes[i] ?? '', isEventCapture: 0,
        }));
        xOffset += w;
      }

      await this.rawRebuild(
        new RebuildPageContainer({
          containerTotalNum: textObjects.length,
          textObject: textObjects,
          imageObject: [],
        }),
      );
      this.lastSplitLayoutKey = resolved.key;
      this._currentMode = 'split';
      return;
    }

    // Fallback SDK mode (2-pane only)
    this.splitHeader.setPosition((p) => p.setX(0).setY(0));
    this.splitHeader.setSize((s) => s.setWidth(DISPLAY_W).setHeight(resolved.headerHeight));
    this.splitHeader.setBorder((b) => b.setWidth(0).setColor('0').setRadius(0));
    this.splitLeft.setPosition((p) => p.setX(0).setY(resolved.paneY));
    this.splitLeft.setSize((s) => s.setWidth(resolved.paneWidths[0] ?? SPLIT_LEFT.w).setHeight(DISPLAY_H - resolved.paneY));
    this.splitLeft.setBorder((b) => b.setWidth(0).setColor('0').setRadius(0));
    this.splitRight.setPosition((p) => p.setX(resolved.paneWidths[0] ?? SPLIT_LEFT.w).setY(resolved.paneY));
    this.splitRight.setSize((s) => s.setWidth(resolved.paneWidths[1] ?? SPLIT_RIGHT.w).setHeight(DISPLAY_H - resolved.paneY));
    this.splitRight.setBorder((b) => b.setWidth(0).setColor('0').setRadius(0));
    this.splitHeader.setContent(header);
    this.splitLeft.setContent(panes[0] ?? '');
    this.splitRight.setContent(panes[1] ?? '');
    notifyTextUpdate();
    await this.sdk.renderPage(this.splitPage);
    this._currentMode = 'split';
  }

  // ── Stack page (full-width blocks top to bottom, per-block brightness) ──

  private resolveStack(blocks: StackBlock[]): { blocks: StackBlock[]; heights: number[]; key: string } {
    const list = blocks.slice(0, MAX_STACK_BLOCKS);
    if (blocks.length > MAX_STACK_BLOCKS) {
      console.warn(`[EvenHubBridge] stack page: ${blocks.length} blocks, only the first ${MAX_STACK_BLOCKS} are shown.`);
    }
    const heights: number[] = [];
    let used = 0;
    list.forEach((b, i) => {
      const last = i === list.length - 1;
      const natural = b.height ?? b.text.split('\n').length * 27 + 4;
      const h = last ? Math.max(28, DISPLAY_H - used) : Math.max(28, Math.min(natural, DISPLAY_H - used - 28 * (list.length - 1 - i)));
      heights.push(h);
      used += h;
    });
    const key = list.map((b, i) => `${heights[i]}:${b.brightness ?? '-'}`).join('|');
    return { blocks: list, heights, key };
  }

  /**
   * Show a page of full-width text blocks stacked top to bottom. Each block is
   * its own container, so it can have its own brightness (dim status lines,
   * bright main data). An invisible full-screen container captures input.
   */
  async showStackPage(blocks: StackBlock[]): Promise<void> {
    if (!this._pageReady) return;
    const resolved = this.resolveStack(blocks);

    if (this.rawBridge) {
      await this.sdk.renderPage(this.chartDummyPage);
      const textObjects: TextContainerProperty[] = [
        new TextContainerProperty({
          containerID: 1, containerName: 'overlay',
          xPosition: 0, yPosition: 0, width: DISPLAY_W, height: DISPLAY_H,
          borderWidth: 0, borderColor: 0, paddingLength: 0,
          content: '', isEventCapture: 1,
        }),
      ];
      let y = 0;
      resolved.blocks.forEach((b, i) => {
        textObjects.push(TextContainerProperty.fromJson({
          containerID: 6 + i, containerName: `stack-${i}`,
          xPosition: 0, yPosition: y, width: DISPLAY_W, height: resolved.heights[i],
          borderWidth: 0, borderColor: 0, paddingLength: 0,
          content: b.text, isEventCapture: 0,
          ...(b.brightness !== undefined ? { textColor: b.brightness } : {}),
        }));
        y += resolved.heights[i]!;
      });
      await this.rawRebuild(
        new RebuildPageContainer({ containerTotalNum: textObjects.length, textObject: textObjects, imageObject: [] }),
      );
      this.lastStackKey = resolved.key;
      this._currentMode = 'stack';
      return;
    }

    // No raw bridge (very old SDK): one text page, no brightness.
    await this.showTextPage(resolved.blocks.map((b) => b.text).join('\n'));
    this._currentMode = 'stack';
  }

  async updateStackPage(blocks: StackBlock[]): Promise<void> {
    if (!this._pageReady) return;
    if (!this.rawBridge) {
      await this.updateText(blocks.slice(0, MAX_STACK_BLOCKS).map((b) => b.text).join('\n'));
      return;
    }
    const resolved = this.resolveStack(blocks);
    if (this._currentMode !== 'stack' || this.lastStackKey !== resolved.key || this.rawMenuStale()) {
      await this.showStackPage(blocks);
      return;
    }
    notifyTextUpdate();
    await Promise.all(resolved.blocks.map((b, i) =>
      this.rawBridge!.textContainerUpgrade(
        new TextContainerUpgrade({
          containerID: 6 + i, containerName: `stack-${i}`,
          contentOffset: 0, contentLength: 2000, content: b.text,
        }),
      ),
    ));
  }

  async updateSplitPage(header: string, leftOrPanes: string | string[], rightOrLayout?: string | SplitLayout, layout?: SplitLayout): Promise<void> {
    if (!this._pageReady) return;

    let panes: string[];
    let resolvedLayout: SplitLayout | undefined;
    if (Array.isArray(leftOrPanes)) {
      panes = leftOrPanes;
      resolvedLayout = rightOrLayout as SplitLayout | undefined;
    } else {
      panes = [leftOrPanes, rightOrLayout as string];
      resolvedLayout = layout;
    }

    if (this.rawBridge) {
      const resolved = this.resolveSplitLayout(resolvedLayout, panes.length);
      if (this._currentMode !== 'split' || this.lastSplitLayoutKey !== resolved.key || this.rawMenuStale()) {
        await this.showSplitPage(header, leftOrPanes, rightOrLayout, layout);
        return;
      }
      notifyTextUpdate();
      const upgrades: Promise<boolean>[] = [
        this.rawBridge.textContainerUpgrade(
          new TextContainerUpgrade({
            containerID: 6, containerName: 'split-header',
            contentOffset: 0, contentLength: 2000, content: header,
          }),
        ),
      ];
      for (let i = 0; i < panes.length; i++) {
        upgrades.push(
          this.rawBridge.textContainerUpgrade(
            new TextContainerUpgrade({
              containerID: 7 + i, containerName: `split-pane-${i}`,
              contentOffset: 0, contentLength: 2000, content: panes[i] ?? '',
            }),
          ),
        );
      }
      await Promise.all(upgrades);
      return;
    }

    // Fallback SDK mode (2-pane only)
    this.splitHeader.setContent(header);
    this.splitLeft.setContent(panes[0] ?? '');
    this.splitRight.setContent(panes[1] ?? '');
    notifyTextUpdate();
    await this.sdk.renderPage(this.splitPage);
  }

  // ── Convenience: Watchlist (3-column layout) ──

  async switchToWatchlist(colSym: string, colPrice: string, colPct: string): Promise<boolean> {
    if (!this._pageReady) return false;
    try {
      await this.showColumnPage([colSym, colPrice, colPct]);
      return true;
    } catch { return false; }
  }

  async updateWatchlist(colSym: string, colPrice: string, colPct: string): Promise<void> {
    await this.updateColumns([colSym, colPrice, colPct]);
  }

  // ── Convenience: Settings (full-screen text) ──

  async switchToSettings(text: string): Promise<boolean> {
    if (!this._pageReady) return false;
    try {
      await this.showTextPage(text);
      return true;
    } catch { return false; }
  }

  async updateSettings(text: string): Promise<void> {
    await this.updateText(text);
  }

  // ── Main page (N images + empty overlay + menu text containers, no bounce) ──

  async switchToMainLayout(menuText: string, imageTiles?: { id: number; name: string; x: number; y: number; w: number; h: number }[]): Promise<boolean> {
    if (!this.rawBridge || !this._pageReady) return false;
    try {
      await this.showMainPage(menuText, imageTiles);
      return true;
    } catch { return false; }
  }

  async showMainPage(menuText: string, imageTiles?: { id: number; name: string; x: number; y: number; w: number; h: number }[]): Promise<void> {
    if (!this.rawBridge || !this._pageReady) return;
    await this.sdk.renderPage(this.chartDummyPage);

    const tiles = imageTiles && imageTiles.length > 0 ? imageTiles : [];

    // Text starts below the first image tile (persistent logo tile).
    // Extra tiles (e.g. splash "Loading...") overlap with text area — cleared with black on transition.
    const textY = tiles.length > 0 ? tiles[0]!.y + tiles[0]!.h : 0;

    await this.rawRebuild(
      new RebuildPageContainer({
        containerTotalNum: 2 + tiles.length,
        textObject: [
          new TextContainerProperty({
            containerID: 1, containerName: 'overlay',
            xPosition: 0, yPosition: 0, width: DISPLAY_W, height: DISPLAY_H,
            borderWidth: 0, borderColor: 0, paddingLength: 0,
            content: '', isEventCapture: 1,
          }),
          new TextContainerProperty({
            containerID: 5, containerName: 'menu',
            xPosition: 0, yPosition: textY, width: DISPLAY_W, height: DISPLAY_H - textY,
            borderWidth: 0, borderColor: 0, paddingLength: 6,
            content: menuText, isEventCapture: 0,
          }),
        ],
        imageObject: tiles.map(t =>
          new ImageContainerProperty({
            containerID: t.id, containerName: t.name,
            xPosition: t.x, yPosition: t.y, width: t.w, height: t.h,
          }),
        ),
      }),
    );
    this._currentMode = 'main';
    this._lastMainText = menuText;
  }

  /** @deprecated Renamed to `switchToMainLayout` in 1.8. */
  switchToHomeLayout(menuText: string, imageTiles?: { id: number; name: string; x: number; y: number; w: number; h: number }[]): Promise<boolean> {
    return this.switchToMainLayout(menuText, imageTiles);
  }

  /** @deprecated Renamed to `showMainPage` in 1.8. */
  showHomePage(menuText: string, imageTiles?: { id: number; name: string; x: number; y: number; w: number; h: number }[]): Promise<void> {
    return this.showMainPage(menuText, imageTiles);
  }

  /** @deprecated Renamed to `updateMainText` in 1.8. */
  updateHomeText(content: string): Promise<void> {
    return this.updateMainText(content);
  }

  async updateMainText(content: string): Promise<void> {
    if (!this.rawBridge || !this._pageReady || this._currentMode !== 'main') return;
    await this.applyPendingRawMenu();
    if (content === this._lastMainText) return;
    this._lastMainText = content;
    notifyTextUpdate();
    await this.rawBridge.textContainerUpgrade(
      new TextContainerUpgrade({
        containerID: 5, containerName: 'menu',
        contentOffset: 0, contentLength: 2000, content,
      }),
    );
  }

  // ── Chart page (scroll-capture + chart-text + 3 image tiles = 5 containers) ──

  async switchToChartLayout(topText: string): Promise<boolean> {
    if (!this.rawBridge || !this._pageReady) return false;
    if (this._currentMode === 'chart') return true;
    try {
      await this.showChartPage(topText);
      return true;
    } catch { return false; }
  }

  async showChartPage(topText: string): Promise<void> {
    if (!this.rawBridge || !this._pageReady) return;
    if (this._currentMode === 'chart') return;
    await this.sdk.renderPage(this.chartDummyPage);
    await this.rawRebuild(
      new RebuildPageContainer({
        containerTotalNum: 2 + IMAGE_TILES.length,
        textObject: [
          new TextContainerProperty({
            containerID: CHART_SCROLL.id, containerName: CHART_SCROLL.name,
            xPosition: CHART_SCROLL.x, yPosition: CHART_SCROLL.y,
            width: CHART_SCROLL.w, height: CHART_SCROLL.h,
            borderWidth: 0, borderColor: 0, paddingLength: 0,
            content: '', isEventCapture: 1,
          }),
          new TextContainerProperty({
            containerID: CHART_TEXT.id, containerName: CHART_TEXT.name,
            xPosition: CHART_TEXT.x, yPosition: CHART_TEXT.y,
            width: CHART_TEXT.w, height: CHART_TEXT.h,
            borderWidth: 0, borderColor: 0, paddingLength: 6,
            content: topText, isEventCapture: 0,
          }),
        ],
        imageObject: IMAGE_TILES.map((t) =>
          new ImageContainerProperty({
            containerID: t.id, containerName: t.name,
            xPosition: t.x, yPosition: t.y, width: t.w, height: t.h,
          }),
        ),
      }),
    );
    this._currentMode = 'chart';
    this._lastChartText = topText;
  }

  async updateChartText(content: string): Promise<void> {
    if (!this.rawBridge || !this._pageReady || this._currentMode !== 'chart') return;
    await this.applyPendingRawMenu();
    if (content === this._lastChartText) return;
    this._lastChartText = content;
    notifyTextUpdate();
    await this.rawBridge.textContainerUpgrade(
      new TextContainerUpgrade({
        containerID: CHART_TEXT.id, containerName: CHART_TEXT.name,
        contentOffset: 0, contentLength: 2000, content,
      }),
    );
  }

  // ── Image sending (for home + chart modes) ──

  async sendImage(containerID: number, containerName: string, pngBytes: Uint8Array): Promise<void> {
    if (!this.rawBridge || !this._pageReady || this._currentMode === 'text' || this._currentMode === 'columns' || this._currentMode === 'split' || pngBytes.length === 0) return;
    const result = await this.rawBridge.updateImageRawData(
      new ImageRawDataUpdate({ containerID, containerName, imageData: pngBytes }),
    );
    // 'success' only means accepted; anything else (size, gray4 conversion, send) is a real failure.
    if (typeof result === 'string' && result !== 'success') {
      GlassesSdk.reportRenderFailure({ pageId: `image:${containerName}`, operation: 'image', result });
    }
  }

  // ── Raw rebuilds (split / main / chart) ──

  private lastRawPage: RebuildPageContainer | null = null;
  private rawMenuKey = 'null';

  private isRawMode(): boolean {
    const mode = this._currentMode;
    return !!this.rawBridge && !!this.lastRawPage && (mode === 'main' || mode === 'chart' || mode === 'split' || mode === 'stack');
  }

  /** True when a raw page is on screen with an outdated contextual menu. */
  private rawMenuStale(): boolean {
    return this.isRawMode() && JSON.stringify(GlassesSdk.menu) !== this.rawMenuKey;
  }

  private async applyPendingRawMenu(): Promise<void> {
    if (this.rawMenuStale()) await this.rawRebuild(this.lastRawPage!);
  }

  /** Rebuild with the current contextual menu attached, and report rejections. */
  private async rawRebuild(page: RebuildPageContainer): Promise<boolean> {
    if (!this.rawBridge) return false;
    this.lastRawPage = page;
    const menu = GlassesSdk.menu;
    this.rawMenuKey = JSON.stringify(menu);
    const payload = menu && menu.length > 0
      ? RebuildPageContainer.fromJson({ ...page, menuObject: toMenuObject(menu) })
      : page;
    const result = await this.rawBridge.rebuildPageContainer(payload);
    if (result === false) {
      GlassesSdk.reportRenderFailure({ pageId: `raw:${this._currentMode ?? 'unknown'}`, operation: 'rebuild', result });
    }
    return result;
  }

  // ── Contextual menu (SDK 0.0.14+, Even App 2.2.9+) ──

  /**
   * Set the glasses contextual menu (opened with tap + long press) and apply it
   * to the page on screen. Selections arrive as `menuItemClickEvent`; use
   * `getMenuItemClick(event)` from 'even-toolkit/menu' or `onMenuItem` in useGlasses.
   * Pass null to keep only the system items. Returns false if the menu is invalid.
   */
  async setMenu(items: GlassMenuItem[] | null): Promise<boolean> {
    const prev = JSON.stringify(GlassesSdk.menu);
    if (!GlassesSdk.setMenu(items)) return false;
    if (!this._pageReady || prev === JSON.stringify(items)) return true;
    const mode = this._currentMode;
    if (this.isRawMode()) {
      await this.applyPendingRawMenu();
    } else if (mode === 'text') {
      await this.sdk.renderPage(this.textPage);
    } else if (mode === 'columns') {
      await this.sdk.renderPage(this.columnPage);
    } else if (mode === 'split') {
      await this.sdk.renderPage(this.splitPage);
    }
    return true;
  }

  // ── IMU ──

  async imuEnable(pace: ImuReportPace = ImuReportPace.P100): Promise<void> {
    if (!this.rawBridge) return;
    try {
      if (typeof this.rawBridge.imuControl === 'function') {
        await this.rawBridge.imuControl(true, pace);
      } else {
        await (this.rawBridge as any).callEvenApp('imuControl', { isOpen: true, reportFrq: pace });
      }
    } catch { /* IMU might not be supported */ }
  }

  async imuDisable(): Promise<void> {
    if (!this.rawBridge) return;
    try {
      if (typeof this.rawBridge.imuControl === 'function') {
        await this.rawBridge.imuControl(false);
      } else {
        await (this.rawBridge as any).callEvenApp('imuControl', { isOpen: false });
      }
    } catch { /* IMU might not be supported */ }
  }

  // ── Shutdown ──

  async showShutdownContainer(exitMode: 0 | 1 = 1): Promise<boolean> {
    if (!this.rawBridge || !this._pageReady) return false;
    try {
      if (typeof this.rawBridge.shutDownPageContainer === 'function') {
        return await this.rawBridge.shutDownPageContainer(exitMode);
      }
      return await (this.rawBridge as any).callEvenApp('shutDownPageContainer', { exitMode });
    } catch {
      return false;
    }
  }

  // ── Events ──

  onEvent(handler: (event: EvenHubEvent) => void): void {
    this.sdk.addEventListener(handler);
  }

  // ── Persistent storage (survives WebView restarts) ──

  async setLocalStorage(key: string, value: string): Promise<boolean> {
    if (!this.rawBridge) return false;
    try {
      return await (this.rawBridge as any).setLocalStorage(key, value);
    } catch {
      return false;
    }
  }

  async getLocalStorage(key: string): Promise<string> {
    if (!this.rawBridge) return '';
    try {
      return await (this.rawBridge as any).getLocalStorage(key);
    } catch {
      return '';
    }
  }

  dispose(): void {
    this.rawBridge = null;
  }
}
