import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClaimPoller, hasCheckoutReturn, type PassClient } from './client.js';
import { PassError, type PassErrorCode, type PassPlan, type PassStatus } from './types.js';

export type PassPhase =
  | 'disabled'          // no server configured
  | 'loading'           // first status read
  | 'signed_out'        // no token on this device
  | 'awaiting_payment'  // a checkout is pending on this device; claiming with backoff
  | 'active'
  | 'inactive'          // linked, but expired / payment issue / disputed
  | 'error';

export type LinkStep = 'idle' | 'code_sent';

export interface UsePassOptions {
  /** Open the Checkout / Portal URL. Default: window.open, falling back to same-window navigation. */
  openUrl?: (url: string) => void;
  /** Handle a pass_session in the current URL on mount (web return flow, default true). */
  completeOnMount?: boolean;
  /** Claim backoff, default 5, 10, 20, then every 30 s. */
  claimDelaysMs?: number[];
}

export interface UsePass {
  phase: PassPhase;
  status: PassStatus | null;
  /** Last error code (network, device_limit, invalid_code, ...), cleared by the next action. */
  error: PassErrorCode | null;
  busy: boolean;
  linkStep: LinkStep;
  refresh(): Promise<void>;
  buy(plan: PassPlan): Promise<void>;
  /** "I've paid, check now": claim the pending checkout at once. */
  checkPayment(): Promise<void>;
  /** Forget the pending checkout on this device. */
  cancelPayment(): Promise<void>;
  sendCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
  resetLink(): void;
  openPortal(): Promise<void>;
  logout(): Promise<void>;
}

const codeOf = (e: unknown): PassErrorCode => (e instanceof PassError ? e.code : 'unavailable');

function phaseFor(status: PassStatus | null): PassPhase {
  if (!status) return 'signed_out';
  return status.active ? 'active' : 'inactive';
}

function defaultOpen(url: string) {
  if (typeof window === 'undefined') return;
  // A new tab/window when the host allows it (the app stays open and polls),
  // otherwise same-window navigation (the app resumes the pending checkout on reload).
  const w = window.open(url, '_blank');
  if (w) { try { w.opener = null; } catch { /* cross-origin */ } } else window.location.assign(url);
}

export function usePass(client: PassClient, options: UsePassOptions = {}): UsePass {
  const [phase, setPhase] = useState<PassPhase>(client.enabled ? 'loading' : 'disabled');
  const [status, setStatus] = useState<PassStatus | null>(null);
  const [error, setError] = useState<PassErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [linkStep, setLinkStep] = useState<LinkStep>('idle');
  const mounted = useRef(true);
  const open = options.openUrl ?? defaultOpen;

  const load = useCallback(async () => {
    try {
      const s = await client.status();
      if (!mounted.current) return;
      setStatus(s);
      setPhase(phaseFor(s));
    } catch (e) {
      if (!mounted.current) return;
      setError(codeOf(e));
      setPhase('error');
    }
  }, [client]);

  const poller = useMemo(() => createClaimPoller(client, {
    delaysMs: options.claimDelaysMs,
    onClaimed: () => { void load(); },
    onNone: () => { void load(); },
    onError: (e) => { if (mounted.current) { setError(e.code); void load(); } },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [client, load]);

  useEffect(() => () => { mounted.current = false; poller.stop(); }, [poller]);

  const run = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if (mounted.current) setError(codeOf(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, []);

  // Mount: web return flow, then a pending checkout (poll), else the status.
  useEffect(() => {
    if (!client.enabled) return;
    let canceled = false;
    (async () => {
      if (options.completeOnMount !== false && hasCheckoutReturn()) {
        try { await client.completeCheckout(); } catch (e) { if (!canceled) setError(codeOf(e)); }
      }
      if (canceled) return;
      if ((await client.pendingCheckout()) && !(await client.hasToken())) {
        setPhase('awaiting_payment');
        poller.start();
        return;
      }
      await load();
    })();
    return () => { canceled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, poller]);

  // Back in the foreground (returning from Stripe): check at once.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisible = () => {
      if (document.visibilityState === 'visible' && poller.running) void poller.checkNow();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [poller]);

  const refresh = useCallback(() => run(load), [run, load]);

  const buy = useCallback((plan: PassPlan) => run(async () => {
    const url = await client.startCheckout(plan);
    setPhase('awaiting_payment');
    poller.start();
    open(url);
  }), [run, client, poller, open]);

  const checkPayment = useCallback(() => run(async () => { await poller.checkNow(); }), [run, poller]);

  const cancelPayment = useCallback(() => run(async () => {
    poller.stop();
    await client.cancelCheckout();
    await load();
  }), [run, poller, client, load]);

  const sendCode = useCallback((email: string) => run(async () => {
    await client.linkStart(email);
    setLinkStep('code_sent');
  }), [run, client]);

  const verifyCode = useCallback((email: string, code: string) => run(async () => {
    await client.linkVerify(email, code);
    setLinkStep('idle');
    await load();
  }), [run, client, load]);

  const resetLink = useCallback(() => { setLinkStep('idle'); setError(null); }, []);

  const openPortal = useCallback(() => run(async () => { open(await client.portal()); }), [run, client, open]);

  const logout = useCallback(() => run(async () => {
    await client.logout();
    setStatus(null);
    setPhase('signed_out');
  }), [run, client]);

  return { phase, status, error, busy, linkStep, refresh, buy, checkPayment, cancelPayment, sendCode, verifyCode, resetLink, openPortal, logout };
}
