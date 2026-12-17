/**
 * Backend helper for Even Hub widget notifications (`notify.endpoint`).
 *
 * The Even Realities App POSTs `{ receivedIds: string[] }` with an
 * `X-EvenHub-Recipient-Id` header. Your backend acknowledges those IDs
 * idempotently and returns the head of the recipient's queue *without*
 * removing it — it leaves the queue only once acknowledged or expired.
 *
 * Framework-agnostic: call `handle()` from Express, Hono, a Worker, etc.
 */

export interface WidgetNotification {
  /** Stable per event; reuse it when retrying the same event. Max 256 UTF-16 units. */
  id: string;
  /** Optional; truncated to 100 characters on the glasses. */
  title?: string;
  /** Required; truncated to 1,000 characters on the glasses. */
  description: string;
}

/** Storage behind the queue. The default is in-memory (single process, lost on restart). */
export interface NotificationStore {
  list(recipientId: string): Promise<StoredNotification[]>;
  put(recipientId: string, item: StoredNotification): Promise<void>;
  remove(recipientId: string, ids: string[]): Promise<void>;
}

export interface StoredNotification extends WidgetNotification {
  /** Epoch ms; expired items are dropped and never returned. */
  expiresAt: number;
}

export function memoryNotificationStore(): NotificationStore {
  const queues = new Map<string, StoredNotification[]>();
  return {
    async list(r) { return [...(queues.get(r) ?? [])]; },
    async put(r, item) {
      const q = queues.get(r) ?? [];
      const i = q.findIndex((n) => n.id === item.id);
      if (i >= 0) q[i] = item; else q.push(item);
      queues.set(r, q);
    },
    async remove(r, ids) {
      const q = queues.get(r);
      if (q) queues.set(r, q.filter((n) => !ids.includes(n.id)));
    },
  };
}

export interface NotificationQueueOptions {
  store?: NotificationStore;
  /** Default 24 h. Expire abandoned queues: recipient IDs change on reinstall or new glasses. */
  ttlMs?: number;
  /** Max pending items per recipient; oldest are dropped. Default 50. */
  maxPerRecipient?: number;
  now?: () => number;
}

export interface NotifyHttpResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export const RECIPIENT_HEADER = 'x-evenhub-recipient-id';
/** Sent by some Even App 2.5.0 test builds; prefer the recipient ID when both exist. */
export const LEGACY_DEVICE_HEADER = 'x-evenhub-device-sn';

export function createNotificationQueue(options: NotificationQueueOptions = {}) {
  const store = options.store ?? memoryNotificationStore();
  const ttl = options.ttlMs ?? 24 * 60 * 60 * 1000;
  const max = options.maxPerRecipient ?? 50;
  const now = options.now ?? Date.now;

  async function pending(recipientId: string): Promise<StoredNotification[]> {
    const items = await store.list(recipientId);
    const expired = items.filter((n) => n.expiresAt <= now()).map((n) => n.id);
    if (expired.length) await store.remove(recipientId, expired);
    return items.filter((n) => n.expiresAt > now());
  }

  return {
    /** Queue an event for one recipient. Re-enqueueing the same id replaces it. */
    async enqueue(recipientId: string, notification: WidgetNotification, ttlMs = ttl): Promise<void> {
      if (!notification.id?.trim() || !notification.description?.trim()) {
        throw new Error('Notification needs a non-blank id and description.');
      }
      if (notification.id.length > 256) throw new Error('Notification id is limited to 256 characters.');
      await store.put(recipientId, { ...notification, expiresAt: now() + ttlMs });
      const items = await pending(recipientId);
      if (items.length > max) await store.remove(recipientId, items.slice(0, items.length - max).map((n) => n.id));
    },

    /**
     * Handle one poll from the Even Realities App. Pass the request headers
     * (any casing) and the parsed JSON body.
     */
    async handle(headers: Record<string, string | string[] | undefined>, body: unknown): Promise<NotifyHttpResponse> {
      const h = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), Array.isArray(v) ? v[0] : v]));
      const recipientId = h[RECIPIENT_HEADER] ?? h[LEGACY_DEVICE_HEADER];
      const json = (status: number, payload: unknown): NotifyHttpResponse => ({
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
        body: JSON.stringify(payload),
      });
      if (!recipientId) return json(400, { error: 'missing recipient id' });

      const received = (body as { receivedIds?: unknown })?.receivedIds;
      const ids = Array.isArray(received) ? received.filter((x): x is string => typeof x === 'string') : [];
      if (ids.length) await store.remove(recipientId, ids); // idempotent: repeats are normal

      const head = (await pending(recipientId))[0];
      if (!head) return json(200, { notification: { available: false } });
      const { expiresAt: _e, ...n } = head;
      return json(200, { notification: { available: true, ...n } });
    },
  };
}
