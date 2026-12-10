/**
 * Typed client for the shared pass routes of even-proxy (/pass/*).
 *
 * - The device token lives only in local storage (bridge by default) and is
 *   sent only in the Authorization header, never in a URL.
 * - Checkout is bound to this device: a random verifier stays in storage, the
 *   server only gets its SHA-256 (claim_challenge) and needs the verifier to
 *   claim the paid session.
 */
import { challengeFor, newVerifier } from './pkce.js';
import { bridgePassStorage } from './storage.js';
import { PassError, type PassClientOptions, type PassPlan, type PassStatus, type PassStorage } from './types.js';

/** Staging server (Stripe test mode). Not the default: pass it explicitly. */
export const PASS_STAGING_URL = 'https://g2hub-staging.f3tch.net';

/** Query parameters Stripe appends to the return URL (set by even-proxy). */
export const PASS_SESSION_PARAM = 'pass_session';
export const PASS_CANCEL_PARAM = 'pass_cancel';

/** Does this URL (default: the current one) come back from Checkout? */
export function hasCheckoutReturn(url?: string): boolean {
  const href = url ?? (typeof location !== 'undefined' ? location.href : '');
  try {
    const u = new URL(href);
    return u.searchParams.has(PASS_SESSION_PARAM) || u.searchParams.has(PASS_CANCEL_PARAM);
  } catch {
    return false;
  }
}

const SESSION_RE = /^cs_(test|live)_[A-Za-z0-9_]{6,250}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

function errorFromResponse(status: number, code: unknown): PassError {
  if (status === 401) return new PassError(code === 'invalid_code' ? 'invalid_code' : 'unauthorized', status);
  if (status === 409) return new PassError('device_limit', status);
  if (status === 429) return new PassError('rate_limited', status);
  if (status === 400) return new PassError(code === 'claim_failed' ? 'claim_failed' : 'invalid_input', status);
  if (status === 404) return new PassError('disabled', status);
  return new PassError('unavailable', status);
}

/** A Checkout started on this device and not claimed yet. */
export interface PendingCheckout {
  sessionId: string;
  createdAt: number;
}

/** Pending checkouts older than this are dropped (the server accepts claims for 48 h). */
const PENDING_TTL_MS = 48 * 60 * 60 * 1000;

export interface PassClient {
  readonly enabled: boolean;
  /** Is a device token stored? (Says nothing about the pass being active.) */
  hasToken(): Promise<boolean>;
  /**
   * Create a Checkout Session, remember it (session id + PKCE verifier) and
   * return the Stripe URL. Stripe returns to the worker's static page unless
   * a returnTo is given (web apps), so the app claims with claimPending().
   */
  startCheckout(plan: PassPlan, opts?: { returnTo?: string; turnstileToken?: string }): Promise<string>;
  /** The checkout waiting to be claimed on this device, if any. */
  pendingCheckout(): Promise<PendingCheckout | null>;
  /**
   * Try to claim the pending checkout once. 'claimed': token stored.
   * 'waiting': not paid yet, or a temporary error (try again later).
   * 'none': nothing pending. Throws PassError('device_limit').
   */
  claimPending(): Promise<'claimed' | 'waiting' | 'none'>;
  /** Forget the pending checkout (session id and verifier). */
  cancelCheckout(): Promise<void>;
  /**
   * After Stripe returns: if `url` carries pass_session, strip it from the
   * address bar and claim it. Returns 'claimed', 'canceled' or 'none'.
   */
  completeCheckout(url?: string): Promise<'claimed' | 'canceled' | 'none'>;
  /** Claim a paid Checkout Session with the stored verifier (web return flow). */
  claim(checkoutSessionId: string): Promise<void>;
  /** Ask for a code by email. Always resolves the same way whether or not the email has a pass. */
  linkStart(email: string, opts?: { turnstileToken?: string }): Promise<void>;
  /** Exchange the emailed code for a device token. */
  linkVerify(email: string, code: string): Promise<void>;
  /** Current status, or null when this device has no (valid) token. */
  status(): Promise<PassStatus | null>;
  /** Stripe Customer Portal URL (cancel, card, invoices). */
  portal(returnTo?: string): Promise<string>;
  /** Revoke this device on the server and forget the token. */
  logout(): Promise<void>;
}

export function createPassClient(options: PassClientOptions): PassClient {
  const baseUrl = options.baseUrl?.replace(/\/+$/, '');
  const storage: PassStorage = options.storage ?? bridgePassStorage;
  const doFetch = options.fetch ?? ((...a: Parameters<typeof fetch>) => globalThis.fetch(...a));
  const timeoutMs = options.timeoutMs ?? 15_000;
  const prefix = options.storageKey ?? 'even-pass';
  const tokenKey = `${prefix}:token`;
  const pendingKey = `${prefix}:pending`;
  const deviceName = (options.deviceName ?? '').slice(0, 40) || undefined;

  if (baseUrl && !/^https:\/\/|^http:\/\/localhost(:\d+)?$/.test(baseUrl)) {
    throw new PassError('invalid_input');
  }

  async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown, token?: string): Promise<T> {
    if (!baseUrl) throw new PassError('disabled');
    const headers: Record<string, string> = {};
    if (options.proxyKey) headers['X-Proxy-Key'] = options.proxyKey;
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await doFetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'error',
        cache: 'no-store',
        credentials: 'omit',
        signal: controller.signal,
      });
    } catch {
      throw new PassError('network');
    } finally {
      clearTimeout(timer);
    }
    let data: any = null;
    try { data = await res.json(); } catch { /* not json */ }
    if (!res.ok) throw errorFromResponse(res.status, data?.error);
    return data as T;
  }

  async function storedToken(): Promise<string | null> {
    const t = await storage.get(tokenKey);
    return TOKEN_RE.test(t) ? t : null;
  }

  async function saveToken(t: unknown): Promise<void> {
    if (typeof t !== 'string' || !TOKEN_RE.test(t)) throw new PassError('unavailable');
    await storage.set(tokenKey, t);
  }

  /** Bearer call; a 401 means the token is gone server-side, so forget it. */
  async function authed<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const token = await storedToken();
    if (!token) throw new PassError('unauthorized');
    try {
      return await request<T>(method, path, body, token);
    } catch (e) {
      if (e instanceof PassError && e.code === 'unauthorized') await storage.remove(tokenKey);
      throw e;
    }
  }

  interface StoredPending extends PendingCheckout { verifier: string }

  async function readPending(): Promise<StoredPending | null> {
    const raw = await storage.get(pendingKey);
    if (!raw) return null;
    try {
      const p = JSON.parse(raw) as Partial<StoredPending>;
      if (typeof p.verifier !== 'string' || typeof p.createdAt !== 'number' || typeof p.sessionId !== 'string') throw new Error('bad');
      if (Date.now() - p.createdAt > PENDING_TTL_MS) throw new Error('expired');
      return p as StoredPending;
    } catch {
      await storage.remove(pendingKey);
      return null;
    }
  }

  const client: PassClient = {
    enabled: !!baseUrl,

    async hasToken() {
      return (await storedToken()) !== null;
    },

    async startCheckout(plan, opts = {}) {
      const verifier = newVerifier();
      const claim_challenge = await challengeFor(verifier);
      const r = await request<{ url: string; session_id: string }>('POST', '/pass/checkout', {
        plan,
        app: options.app,
        return_to: opts.returnTo ?? options.returnTo,
        claim_challenge,
        turnstile_token: opts.turnstileToken,
      });
      if (typeof r?.url !== 'string' || !r.url.startsWith('https://') || !SESSION_RE.test(r.session_id)) throw new PassError('unavailable');
      // Stored before the app leaves for Stripe; a new checkout replaces an older one.
      const pending: StoredPending = { sessionId: r.session_id, verifier, createdAt: Date.now() };
      await storage.set(pendingKey, JSON.stringify(pending));
      return r.url;
    },

    async pendingCheckout() {
      const p = await readPending();
      return p ? { sessionId: p.sessionId, createdAt: p.createdAt } : null;
    },

    async claimPending() {
      const p = await readPending();
      if (!p) return 'none';
      try {
        await client.claim(p.sessionId);
        return 'claimed';
      } catch (e) {
        const code = e instanceof PassError ? e.code : 'unavailable';
        if (code === 'claim_failed' || code === 'rate_limited' || code === 'network' || code === 'unavailable') return 'waiting';
        throw e;
      }
    },

    async cancelCheckout() {
      await storage.remove(pendingKey);
    },

    async completeCheckout(url) {
      const href = url ?? (typeof location !== 'undefined' ? location.href : '');
      if (!href) return 'none';
      let u: URL;
      try { u = new URL(href); } catch { return 'none'; }
      const sessionId = u.searchParams.get(PASS_SESSION_PARAM);
      const canceled = u.searchParams.has(PASS_CANCEL_PARAM);
      if (!sessionId && !canceled) return 'none';
      // Remove the parameters from the address bar and history at once.
      u.searchParams.delete(PASS_SESSION_PARAM);
      u.searchParams.delete(PASS_CANCEL_PARAM);
      if (!url && typeof history !== 'undefined' && typeof history.replaceState === 'function') {
        history.replaceState(history.state, '', u.toString());
      }
      if (canceled && !sessionId) return 'canceled';
      await client.claim(sessionId!);
      return 'claimed';
    },

    async claim(checkoutSessionId) {
      if (!SESSION_RE.test(checkoutSessionId)) throw new PassError('claim_failed');
      const p = await readPending();
      if (!p || p.sessionId !== checkoutSessionId) throw new PassError('claim_failed');
      const verifier = p.verifier;
      const r = await request<{ token: string }>('POST', '/pass/claim', {
        checkout_session_id: checkoutSessionId,
        claim_verifier: verifier,
        device_name: deviceName,
      });
      await saveToken(r?.token);
      await storage.remove(pendingKey);
    },

    async linkStart(email, opts = {}) {
      const e = email.trim();
      if (!e.includes('@') || e.length > 254) throw new PassError('invalid_input');
      await request('POST', '/pass/link/start', { email: e, turnstile_token: opts.turnstileToken });
    },

    async linkVerify(email, code) {
      const c = code.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(c)) throw new PassError('invalid_code');
      const r = await request<{ token: string }>('POST', '/pass/link/verify', { email: email.trim(), code: c, device_name: deviceName });
      await saveToken(r?.token);
    },

    async status() {
      if (!(await storedToken())) return null;
      try {
        return await authed<PassStatus>('GET', '/pass/status');
      } catch (e) {
        if (e instanceof PassError && e.code === 'unauthorized') return null;
        throw e;
      }
    },

    async portal(returnTo) {
      const r = await authed<{ url: string }>('POST', '/pass/portal', { return_to: returnTo ?? options.returnTo });
      if (typeof r?.url !== 'string' || !r.url.startsWith('https://')) throw new PassError('unavailable');
      return r.url;
    },

    async logout() {
      try {
        await authed('POST', '/pass/logout', {});
      } catch (e) {
        // Forget locally even if the server cannot be reached.
        if (!(e instanceof PassError) || (e.code !== 'unauthorized' && e.code !== 'network')) throw e;
      } finally {
        await storage.remove(tokenKey);
      }
    },
  };
  return client;
}

/**
 * Poll claimPending() with backoff while a checkout is pending: 5, 10, 20,
 * then every 30 s (well under the server's 10 claims/min per IP). A failed
 * claim does not use up the session. checkNow() tries at once (e.g. when the
 * app returns to the foreground) and restarts the backoff.
 */
export interface ClaimPoller {
  start(): void;
  checkNow(): Promise<void>;
  stop(): void;
  readonly running: boolean;
}

export interface ClaimPollerOptions {
  delaysMs?: number[];
  onClaimed: () => void;
  /** Nothing pending any more (canceled elsewhere or expired). */
  onNone?: () => void;
  onError?: (e: PassError) => void;
  setTimer?: (fn: () => unknown, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export const DEFAULT_CLAIM_DELAYS_MS = [5_000, 10_000, 20_000, 30_000];

export function createClaimPoller(client: Pick<PassClient, 'claimPending'>, o: ClaimPollerOptions): ClaimPoller {
  const delays = o.delaysMs?.length ? o.delaysMs : DEFAULT_CLAIM_DELAYS_MS;
  const setT = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearT = o.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let attempt = 0;
  let timer: unknown = null;
  let running = false;
  let inFlight = false;

  const schedule = () => {
    if (!running) return;
    const ms = delays[Math.min(attempt, delays.length - 1)];
    attempt += 1;
    timer = setT(() => { timer = null; return tick(); }, ms);
  };

  async function tick() {
    if (!running || inFlight) return;
    inFlight = true;
    try {
      const r = await client.claimPending();
      if (!running) return;
      if (r === 'claimed') { poller.stop(); o.onClaimed(); return; }
      if (r === 'none') { poller.stop(); o.onNone?.(); return; }
      schedule();
    } catch (e) {
      poller.stop();
      o.onError?.(e instanceof PassError ? e : new PassError('unavailable'));
    } finally {
      inFlight = false;
    }
  }

  const poller: ClaimPoller = {
    get running() { return running; },
    start() {
      if (running) return;
      running = true;
      attempt = 0;
      schedule();
    },
    async checkNow() {
      if (timer !== null) { clearT(timer); timer = null; }
      running = true;
      attempt = 0;
      await tick();
    },
    stop() {
      running = false;
      if (timer !== null) { clearT(timer); timer = null; }
    },
  };
  return poller;
}
