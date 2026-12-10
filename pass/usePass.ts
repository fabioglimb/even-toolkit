import { useCallback, useEffect, useRef, useState } from 'react';
import { hasCheckoutReturn, type PassClient } from './client.js';
import { PassError, type PassErrorCode, type PassPlan, type PassStatus } from './types.js';

export type PassPhase =
  | 'disabled'          // no server configured
  | 'loading'           // first status read
  | 'signed_out'        // no token on this device
  | 'awaiting_payment'  // Checkout opened or returning from it, claim in progress
  | 'active'
  | 'inactive'          // linked, but expired / payment issue / disputed
  | 'error';

export type LinkStep = 'idle' | 'code_sent';

export interface UsePassOptions {
  /** Open the Checkout / Portal URL. Default: same-window navigation. */
  openUrl?: (url: string) => void;
  /** Handle a pass_session in the current URL on mount (default true). */
  completeOnMount?: boolean;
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

export function usePass(client: PassClient, options: UsePassOptions = {}): UsePass {
  const [phase, setPhase] = useState<PassPhase>(client.enabled ? 'loading' : 'disabled');
  const [status, setStatus] = useState<PassStatus | null>(null);
  const [error, setError] = useState<PassErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [linkStep, setLinkStep] = useState<LinkStep>('idle');
  const mounted = useRef(true);
  const open = options.openUrl ?? ((url: string) => { window.location.assign(url); });

  useEffect(() => () => { mounted.current = false; }, []);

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

  useEffect(() => {
    if (!client.enabled) return;
    let canceled = false;
    (async () => {
      if (options.completeOnMount !== false && hasCheckoutReturn()) {
        try {
          setPhase('awaiting_payment');
          await client.completeCheckout();
        } catch (e) {
          if (!canceled) setError(codeOf(e));
        }
      }
      if (!canceled) await load();
    })();
    return () => { canceled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  const refresh = useCallback(() => run(load), [run, load]);

  const buy = useCallback((plan: PassPlan) => run(async () => {
    setPhase('awaiting_payment');
    try {
      open(await client.startCheckout(plan));
    } catch (e) {
      setPhase(phaseFor(status));
      throw e;
    }
  }), [run, client, status, open]);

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

  return { phase, status, error, busy, linkStep, refresh, buy, sendCode, verifyCode, resetLink, openPortal, logout };
}
