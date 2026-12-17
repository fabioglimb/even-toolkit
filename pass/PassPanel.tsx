import * as React from 'react';
import { Badge } from '../web/components/badge.js';
import { Button } from '../web/components/button.js';
import { Card } from '../web/components/card.js';
import { Input } from '../web/components/input.js';
import { Loading } from '../web/components/loading.js';
import { Progress } from '../web/components/progress.js';
import { cn } from '../web/utils/cn.js';
import { IcNavCrown, IcStatusAlert, IcStatusNetworkError } from '../web/icons/svg-icons.js';
import type { PassClient } from './client.js';
import type { PassErrorCode, PassStatus } from './types.js';
import { usePass, type UsePass, type UsePassOptions } from './usePass.js';

export interface PassPanelLabels {
  /** Pitch under the title; gets the pass name and the brand from props. */
  pitch: (name: string, brand: string) => string;
  haveAPass: string;
  emailPlaceholder: string;
  sendCode: string;
  codeSentTo: (email: string) => string;
  codePlaceholder: string;
  linkDevice: string;
  useAnotherEmail: string;
  buyMonthly: string;
  buyCredits: string;
  newHere: string;
  confirming: string;
  awaitingHint: string;
  checkPayment: string;
  cancelPayment: string;
  terms: string;
  privacy: string;
  active: string;
  renewsOn: (date: string) => string;
  usage: (used: number, limit: number) => string;
  credits: (n: number) => string;
  devices: (count: number, max: number) => string;
  devicesFull: string;
  manage: string;
  signOut: string;
  expired: string;
  paymentIssue: string;
  disputed: string;
  inactiveHint: string;
  renew: string;
  deviceLimitTitle: string;
  deviceLimitHint: string;
  offlineTitle: string;
  offlineHint: string;
  retry: string;
  errors: Partial<Record<PassErrorCode, string>>;
}

export const defaultPassLabels: PassPanelLabels = {
  pitch: (name, brand) => `One ${name} unlocks the AI features in every ${brand ? `${brand} ` : ''}app. The apps stay free.`,
  haveAPass: 'I already have a pass',
  emailPlaceholder: 'Email used to pay',
  sendCode: 'Send code',
  codeSentTo: (email) => `If ${email || 'that email'} has a pass, a 6-digit code is on its way.`,
  codePlaceholder: '6-digit code',
  linkDevice: 'Link this device',
  useAnotherEmail: 'Use another email',
  buyMonthly: 'Get the pass (monthly)',
  buyCredits: 'Buy credits',
  newHere: 'New here?',
  confirming: 'Waiting for your payment...',
  awaitingHint: 'Finish paying on the Stripe page, then come back here. This updates by itself.',
  checkPayment: "I've paid, check now",
  cancelPayment: 'Cancel',
  terms: 'Terms',
  privacy: 'Privacy',
  active: 'Active',
  renewsOn: (date) => `Renews on ${date}`,
  usage: (used, limit) => `${used} of ${limit} used this period`,
  credits: (n) => `${n} credits left`,
  devices: (count, max) => `${count} of ${max} devices`,
  devicesFull: 'Device limit reached: sign out on a device to add a new one.',
  manage: 'Manage billing',
  signOut: 'Sign out on this device',
  expired: 'Expired',
  paymentIssue: 'Payment issue',
  disputed: 'On hold',
  inactiveHint: 'AI features are paused until the pass is active again.',
  renew: 'Renew the pass',
  deviceLimitTitle: 'Too many devices',
  deviceLimitHint: 'This pass is already on the maximum number of devices. Sign out on one of them, then try again.',
  offlineTitle: 'Cannot reach the server',
  offlineHint: 'Check the connection and try again.',
  retry: 'Try again',
  errors: {
    invalid_code: 'That code did not work. Check it, or ask for a new one.',
    rate_limited: 'Too many tries. Wait a minute and try again.',
    claim_failed: 'This payment could not be linked here. Use "I already have a pass".',
    network: 'No connection. Try again.',
    invalid_input: 'Check what you typed.',
    unavailable: 'Something went wrong. Try again later.',
  },
};

export interface PassPanelProps extends UsePassOptions {
  client: PassClient;
  /** Product name shown as the title (default "Pass"). */
  name?: string;
  /** Brand in the pitch, e.g. the developer name (default none). */
  brand?: string;
  /** All texts (English by default): pass the app's own translations. */
  labels?: Partial<PassPanelLabels>;
  /** Price and period shown on the buy buttons before going to Stripe, e.g. "4,99 € / month". */
  priceLabels?: { monthly?: string; credits?: string };
  termsUrl?: string;
  privacyUrl?: string;
  /** Show the credits option (default true). */
  showCredits?: boolean;
  /** Format a period end date (seconds since epoch). */
  formatDate?: (epochSeconds: number) => string;
  className?: string;
  /** For previews and tests: render this state instead of calling usePass. */
  state?: UsePass;
}

const text = {
  title: 'text-[20px] tracking-[-0.2px] font-normal text-text',
  body: 'text-[15px] tracking-[-0.15px] text-text',
  dim: 'text-[13px] tracking-[-0.13px] text-text-dim',
  error: 'text-[13px] tracking-[-0.13px] text-negative',
};

function Header({ title, badge }: { title: string; badge?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <IcNavCrown className="h-6 w-6 text-accent" aria-hidden />
      <span className={text.title}>{title}</span>
      {badge && <span className="ml-auto">{badge}</span>}
    </div>
  );
}

function Notice({ icon, title, hint, action }: { icon: React.ReactNode; title: string; hint: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex items-center gap-2 text-text-dim">
        {icon}
        <span className={text.body}>{title}</span>
      </div>
      <p className={text.dim}>{hint}</p>
      {action}
    </div>
  );
}

interface SignedOutProps {
  s: UsePass; L: PassPanelLabels; showCredits: boolean; err: string | null;
  name: string; brand: string; prices: PassPanelProps['priceLabels']; termsUrl?: string; privacyUrl?: string;
}

function BuyLabel({ label, price }: { label: string; price?: string }) {
  return (
    <>
      <span>{label}</span>
      {price && <span className="text-[13px] tracking-[-0.13px] opacity-70">{price}</span>}
    </>
  );
}

function SignedOut({ s, L, showCredits, err, name, brand, prices, termsUrl, privacyUrl }: SignedOutProps) {
  const [open, setOpen] = React.useState(s.linkStep === 'code_sent');
  const [email, setEmail] = React.useState('');
  const [code, setCode] = React.useState('');
  return (
    <>
      <p className={text.dim}>{L.pitch(name, brand)}</p>
      {!open ? (
        <Button variant="secondary" className="w-full" onClick={() => setOpen(true)} disabled={s.busy}>
          {L.haveAPass}
        </Button>
      ) : s.linkStep === 'idle' ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void s.sendCode(email); }}>
          <Input type="email" inputMode="email" autoComplete="email" placeholder={L.emailPlaceholder} value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" variant="secondary" className="w-full" disabled={s.busy || !email.includes('@')}>
            {L.sendCode}
          </Button>
        </form>
      ) : (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void s.verifyCode(email, code); }}>
          <p className={text.dim}>{L.codeSentTo(email)}</p>
          <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder={L.codePlaceholder} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          <Button type="submit" variant="secondary" className="w-full" disabled={s.busy || code.length !== 6}>
            {L.linkDevice}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => { setCode(''); s.resetLink(); }}>
            {L.useAnotherEmail}
          </Button>
        </form>
      )}
      {err && <p role="alert" className={text.error}>{err}</p>}
      <div className="flex flex-col gap-2 pt-2">
        <span className={text.dim}>{L.newHere}</span>
        <Button className="w-full" onClick={() => void s.buy('monthly')} disabled={s.busy}>
          <BuyLabel label={L.buyMonthly} price={prices?.monthly} />
        </Button>
        {showCredits && (
          <Button variant="secondary" className="w-full" onClick={() => void s.buy('credits')} disabled={s.busy}>
            <BuyLabel label={L.buyCredits} price={prices?.credits} />
          </Button>
        )}
      </div>
      {(termsUrl || privacyUrl) && (
        <div className="flex gap-4">
          {termsUrl && <a className={`${text.dim} underline`} href={termsUrl} target="_blank" rel="noopener noreferrer">{L.terms}</a>}
          {privacyUrl && <a className={`${text.dim} underline`} href={privacyUrl} target="_blank" rel="noopener noreferrer">{L.privacy}</a>}
        </div>
      )}
    </>
  );
}

function Linked({ st, s, L, formatDate }: { st: PassStatus; s: UsePass; L: PassPanelLabels; formatDate: (n: number) => string }) {
  const monthly = st.active && st.status === 'active' && st.usage.limit > 0;
  const pct = monthly ? (st.usage.used / st.usage.limit) * 100 : 0;
  return (
    <>
      {!st.active && <p className={text.dim}>{L.inactiveHint}</p>}
      {monthly && (
        <div className="flex flex-col gap-2">
          <Progress value={pct} />
          <span className={text.dim}>{L.usage(st.usage.used, st.usage.limit)}</span>
        </div>
      )}
      {st.active && st.current_period_end && st.status === 'active' && <span className={text.body}>{L.renewsOn(formatDate(st.current_period_end))}</span>}
      {st.credits > 0 && <span className={text.body}>{L.credits(st.credits)}</span>}
      <span className={text.dim}>{L.devices(st.devices.count, st.devices.max)}</span>
      {st.devices.full && <p className={text.dim}>{L.devicesFull}</p>}
      <div className="flex flex-col gap-2 pt-2">
        {!st.active && !st.disputed && <Button className="w-full" onClick={() => void s.buy('monthly')} disabled={s.busy}>{L.renew}</Button>}
        <Button variant="secondary" className="w-full" onClick={() => void s.openPortal()} disabled={s.busy}>{L.manage}</Button>
        <Button variant="ghost" className="w-full" onClick={() => void s.logout()} disabled={s.busy}>{L.signOut}</Button>
      </div>
    </>
  );
}

function badgeFor(st: PassStatus | null, L: PassPanelLabels) {
  if (!st) return null;
  if (st.active) return <Badge variant="positive">{L.active}</Badge>;
  if (st.disputed) return <Badge variant="negative">{L.disputed}</Badge>;
  if (st.status === 'past_due') return <Badge variant="negative">{L.paymentIssue}</Badge>;
  return <Badge variant="neutral">{L.expired}</Badge>;
}

const defaultFormatDate = (sec: number) => new Date(sec * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Settings panel for the shared pass. Renders nothing when the client is disabled. */
export function PassPanel(props: PassPanelProps) {
  const {
    client, name = 'Pass', brand = '', labels, priceLabels, termsUrl, privacyUrl,
    showCredits = true, formatDate = defaultFormatDate, className, state, ...hookOptions
  } = props;
  const live = usePass(client, { ...hookOptions, completeOnMount: state ? false : hookOptions.completeOnMount });
  const s = state ?? live;
  const L = { ...defaultPassLabels, ...labels, errors: { ...defaultPassLabels.errors, ...labels?.errors } };
  if (s.phase === 'disabled') return null;

  let body: React.ReactNode;
  if (s.phase === 'loading') {
    body = <div className="py-2"><Loading size={20} /></div>;
  } else if (s.phase === 'awaiting_payment' && s.error !== 'device_limit') {
    body = (
      <>
        <div className="flex items-center gap-3 py-2">
          <Loading size={20} />
          <span className={text.body}>{L.confirming}</span>
        </div>
        <p className={text.dim}>{L.awaitingHint}</p>
        <div className="flex flex-col gap-2 pt-2">
          <Button variant="secondary" className="w-full" onClick={() => void s.checkPayment()} disabled={s.busy}>{L.checkPayment}</Button>
          <Button variant="ghost" className="w-full" onClick={() => void s.cancelPayment()} disabled={s.busy}>{L.cancelPayment}</Button>
        </div>
      </>
    );
  } else if (s.error === 'device_limit') {
    body = (
      <Notice
        icon={<IcStatusAlert className="h-5 w-5" aria-hidden />}
        title={L.deviceLimitTitle}
        hint={L.deviceLimitHint}
        action={<Button variant="secondary" size="sm" onClick={() => void s.refresh()}>{L.retry}</Button>}
      />
    );
  } else if (s.phase === 'error') {
    body = (
      <Notice
        icon={<IcStatusNetworkError className="h-5 w-5" aria-hidden />}
        title={L.offlineTitle}
        hint={L.offlineHint}
        action={<Button variant="secondary" size="sm" onClick={() => void s.refresh()} disabled={s.busy}>{L.retry}</Button>}
      />
    );
  } else if (s.status) {
    body = <Linked st={s.status} s={s} L={L} formatDate={formatDate} />;
  } else {
    body = null;
  }

  const err = (s.error && s.error !== 'device_limit' && s.phase !== 'error' ? L.errors[s.error] : null) ?? null;
  const signedOut = body === null;
  if (body === null) {
    body = <SignedOut s={s} L={L} showCredits={showCredits} err={err} name={name} brand={brand} prices={priceLabels} termsUrl={termsUrl} privacyUrl={privacyUrl} />;
  }
  return (
    <Card className={cn('flex flex-col gap-3', className)}>
      <Header title={name} badge={badgeFor(s.status, L)} />
      {body}
      {err && !signedOut && <p role="alert" className={text.error}>{err}</p>}
    </Card>
  );
}
