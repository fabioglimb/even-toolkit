/** Shared pass: types shared by the client, the hook and the panel. */

export type PassPlan = 'monthly' | 'credits';

/** Answer of GET /pass/status (even-proxy). */
export interface PassStatus {
  active: boolean;
  plan: 'monthly' | 'credits' | 'none';
  /** Stripe-derived status: active, past_due, canceled, none. */
  status: 'active' | 'past_due' | 'canceled' | 'none';
  /** Seconds since epoch, or null. */
  current_period_end: number | null;
  credits: number;
  disputed: boolean;
  usage: { used: number; limit: number };
  devices: { count: number; max: number; full: boolean };
}

export type PassErrorCode =
  | 'disabled'
  | 'network'
  | 'unauthorized'
  | 'invalid_code'
  | 'claim_failed'
  | 'device_limit'
  | 'rate_limited'
  | 'invalid_input'
  | 'unavailable';

export class PassError extends Error {
  readonly code: PassErrorCode;
  readonly status: number;
  constructor(code: PassErrorCode, status = 0) {
    super(code);
    this.name = 'PassError';
    this.code = code;
    this.status = status;
  }
}

/** Key/value storage for the device token and the checkout verifier. */
export interface PassStorage {
  get(key: string): Promise<string>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface PassClientOptions {
  /**
   * Server base URL, e.g. PASS_STAGING_URL. Without it the client is
   * disabled and every call throws PassError('disabled').
   */
  baseUrl?: string;
  /** X-Proxy-Key of the worker (not a secret: it ships in the app bundle). */
  proxyKey?: string;
  /** App id sent to checkout (lowercase letters, digits, dashes). */
  app: string;
  /** Where Stripe returns after Checkout / the Customer Portal. Must be allowlisted on the server. */
  returnTo?: string;
  /** Defaults to the Even bridge local storage. */
  storage?: PassStorage;
  /** Defaults to globalThis.fetch. */
  fetch?: typeof fetch;
  /** Request timeout, default 15 s. */
  timeoutMs?: number;
  /** Storage key prefix, default "even-pass". */
  storageKey?: string;
  /** Shown to the user in the device list on the server, max 40 chars. */
  deviceName?: string;
}
