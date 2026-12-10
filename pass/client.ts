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

export interface PassClient {
  readonly enabled: boolean;
  /** Is a device token stored? (Says nothing about the pass being active.) */
  hasToken(): Promise<boolean>;
  /** Create a Checkout Session and return its URL (open it in the same webview). */
  startCheckout(plan: PassPlan, opts?: { returnTo?: string; turnstileToken?: string }): Promise<string>;
  /**
   * After Stripe returns: if `url` carries pass_session, strip it from the
   * address bar and claim it. Returns 'claimed', 'canceled' or 'none'.
   */
  completeCheckout(url?: string): Promise<'claimed' | 'canceled' | 'none'>;
  /** Claim a paid Checkout Session with the stored verifier. */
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
  const verifierKey = `${prefix}:verifier`;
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

  function returnToOr(value?: string): string {
    const r = value ?? options.returnTo ?? (typeof location !== 'undefined' ? location.href.split('#')[0] : '');
    if (!r) throw new PassError('invalid_input');
    return r;
  }

  const client: PassClient = {
    enabled: !!baseUrl,

    async hasToken() {
      return (await storedToken()) !== null;
    },

    async startCheckout(plan, opts = {}) {
      const verifier = newVerifier();
      const claim_challenge = await challengeFor(verifier);
      // Store before leaving: the page is replaced by Stripe and comes back later.
      await storage.set(verifierKey, verifier);
      const r = await request<{ url: string }>('POST', '/pass/checkout', {
        plan,
        app: options.app,
        return_to: returnToOr(opts.returnTo),
        claim_challenge,
        turnstile_token: opts.turnstileToken,
      });
      if (typeof r?.url !== 'string' || !r.url.startsWith('https://')) throw new PassError('unavailable');
      return r.url;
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
      const verifier = await storage.get(verifierKey);
      if (!verifier) throw new PassError('claim_failed');
      const r = await request<{ token: string }>('POST', '/pass/claim', {
        checkout_session_id: checkoutSessionId,
        claim_verifier: verifier,
        device_name: deviceName,
      });
      await saveToken(r?.token);
      await storage.remove(verifierKey);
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
      const r = await authed<{ url: string }>('POST', '/pass/portal', { return_to: returnToOr(returnTo) });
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
