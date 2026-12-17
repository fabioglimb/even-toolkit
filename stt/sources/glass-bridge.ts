import type { AudioSource } from '../types.js';
import { sttLog } from '../debug.js';

const GLASS_SAMPLE_RATE = 16000;

/**
 * AudioSource for G2 smart glasses.
 *
 * Automatically opens/closes the glasses microphone via the EvenHub SDK bridge
 * and listens for PCM audio chunks from `audioEvent.audioPcm`.
 *
 * Usage:
 *   const source = new GlassBridgeSource();
 *   // It auto-detects the bridge from window.__evenBridge
 */
export interface GlassBridgeSourceOptions {
  /** Microphone to open (SDK 0.0.11+): G2 four-mic array (default) or the phone. */
  micSource?: 'glasses' | 'phone';
  /**
   * Keep only frames the Even App classifies as the wearer ('self') or other
   * people ('others') — SDK 0.0.14+, glasses mic only. Frames with an unknown
   * role (older hosts, phone mic) are always kept. Default: 'all'.
   */
  speakers?: 'all' | 'self' | 'others';
  /**
   * Called for every PCM frame that passes the `speakers` filter, with the
   * metadata the Even App attaches (SDK 0.0.14+): the raw glasses direction
   * tag and the speaker role. Older hosts and the phone mic report
   * `direction: null` and `speakerRole: 'unknown'`.
   */
  onFrameInfo?: (info: GlassAudioFrameInfo) => void;
}

/** Metadata of one processed PCM frame from the glasses (SDK 0.0.14+). */
export interface GlassAudioFrameInfo {
  /** Raw glasses direction tag for this frame, or null when unavailable. */
  direction: number | null;
  /** Who the Even App thinks is speaking. */
  speakerRole: 'self' | 'other' | 'unknown';
  /** PCM bytes in the frame (16-bit little-endian, 16 kHz mono). */
  bytes: number;
}

/** Read direction and speaker role from an SDK audio event. */
export function getAudioFrameInfo(event: any): GlassAudioFrameInfo | null {
  const audio = event?.audioEvent;
  if (!audio?.audioPcm) return null;
  const dir = audio.direction;
  const role = audio.speakerRole;
  return {
    direction: typeof dir === 'number' && Number.isFinite(dir) ? dir : null,
    speakerRole: role === 'self' || role === 'other' ? role : 'unknown',
    bytes: audio.audioPcm.length ?? 0,
  };
}

export class GlassBridgeSource implements AudioSource {
  private listeners: Array<(pcm: Float32Array, sampleRate: number) => void> = [];
  private listening = false;
  private bridge: any = null;
  private readonly options: GlassBridgeSourceOptions;
  /** Odd trailing byte carried to the next chunk so samples stay aligned. */
  private carry: number | null = null;

  constructor(options: GlassBridgeSourceOptions = {}) {
    this.options = options;
  }

  async start(): Promise<void> {
    if (this.listening) return;

    // Get bridge from global (set by useGlasses)
    this.bridge = (window as any).__evenBridge ?? null;
    sttLog('GlassBridgeSource.start()', 'bridge found:', !!this.bridge);

    if (!this.bridge) {
      throw new Error(
        'Glasses bridge not available. Make sure useGlasses is mounted and __evenBridge is set.'
      );
    }

    this.listening = true;

    // Open the glasses microphone
    try {
      if (this.bridge.rawBridge?.audioControl) {
        sttLog('GlassBridgeSource', 'calling audioControl(true)');
        // Older SDKs ignore the second argument.
        await this.bridge.rawBridge.audioControl(true, this.options.micSource ?? 'glasses');
        sttLog('GlassBridgeSource', 'audioControl(true) succeeded');
      } else if (this.bridge.rawBridge?.callEvenApp) {
        sttLog('GlassBridgeSource', 'calling callEvenApp("audioControl", {isOpen: true})');
        await this.bridge.rawBridge.callEvenApp('audioControl', { isOpen: true });
        sttLog('GlassBridgeSource', 'callEvenApp audioControl succeeded');
      } else {
        sttLog('GlassBridgeSource', 'WARNING: no audioControl method found on bridge');
      }
    } catch (err) {
      sttLog('GlassBridgeSource', 'audioControl(true) error:', err);
    }

    // Listen for audio PCM events
    this.bridge.onEvent((event: any) => {
      if (!this.listening) return;
      // Capture can be interrupted while the phone is locked or backgrounded:
      // reopen the mic with the same source when the app comes back.
      if (Number(event?.sysEvent?.eventType) === 4) {
        try { void this.bridge.rawBridge?.audioControl?.(true, this.options.micSource ?? 'glasses'); } catch { /* ignore */ }
      }
      const audioPcm = event?.audioEvent?.audioPcm;
      if (!audioPcm || audioPcm.length === 0) return;
      if (!speakerAllowed(event.audioEvent.speakerRole, this.options.speakers)) return;
      if (this.options.onFrameInfo) {
        const info = getAudioFrameInfo(event);
        if (info) {
          try { this.options.onFrameInfo(info); } catch (err) { sttLog('GlassBridgeSource', 'onFrameInfo error:', err); }
        }
      }

      sttLog('GlassBridgeSource', 'got audioPcm chunk, bytes:', audioPcm.length);

      // Re-attach a byte left over from the previous odd-length chunk.
      let bytes: Uint8Array = audioPcm;
      if (this.carry !== null) {
        bytes = new Uint8Array(audioPcm.length + 1);
        bytes[0] = this.carry;
        bytes.set(audioPcm, 1);
        this.carry = null;
      }
      if (bytes.length % 2 === 1) {
        this.carry = bytes[bytes.length - 1]!;
        bytes = bytes.subarray(0, bytes.length - 1);
      }
      if (bytes.length === 0) return;

      // Convert Uint8Array (16-bit PCM little-endian) to Float32Array
      const float32 = pcm16ToFloat32(bytes);

      for (const cb of this.listeners) {
        cb(float32, GLASS_SAMPLE_RATE);
      }
    });
  }

  stop(): void {
    sttLog('GlassBridgeSource.stop()');
    this.listening = false;
    this.carry = null;

    // Close the glasses microphone
    if (this.bridge) {
      try {
        if (this.bridge.rawBridge?.audioControl) {
          this.bridge.rawBridge.audioControl(false);
        } else if (this.bridge.rawBridge?.callEvenApp) {
          this.bridge.rawBridge.callEvenApp('audioControl', { isOpen: false });
        }
      } catch (err) {
        sttLog('GlassBridgeSource', 'audioControl(false) error:', err);
      }
    }
  }

  onAudioData(cb: (pcm: Float32Array, sampleRate: number) => void): () => void {
    this.listeners.push(cb);
    return () => {
      const idx = this.listeners.indexOf(cb);
      if (idx >= 0) this.listeners.splice(idx, 1);
    };
  }

  dispose(): void {
    this.stop();
    this.listeners.length = 0;
  }
}

function speakerAllowed(role: unknown, filter: GlassBridgeSourceOptions['speakers']): boolean {
  if (!filter || filter === 'all') return true;
  if (role === 'self') return filter === 'self';
  if (role === 'other') return filter === 'others';
  return true;
}

/** Convert raw bytes (16-bit PCM little-endian) to Float32Array */
function pcm16ToFloat32(bytes: Uint8Array): Float32Array {
  const samples = Math.floor(bytes.length / 2);
  const float32 = new Float32Array(samples);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < samples; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}
