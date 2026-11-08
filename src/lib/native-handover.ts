import type { AkilioAnalyticsFacts } from '../types';
import { parseAnalyticsFacts } from './website-analytics';

/** Secure native handover transport. UI rendering is intentionally separate. */
export interface NativeHandoverState {
  analytics_facts?: AkilioAnalyticsFacts;
  handling_state: 'akilio' | 'waiting_for_human' | 'human';
  resolution: 'unresolved' | 'resolved' | 'escalated';
  episode_id: string | null;
  revision: number;
  staff_label: string | null;
  customer_name_known?: boolean;
}
export interface NativeHandoverContact {
  name: string;
  email?: string;
}
export interface NativeConversationMessage {
  analytics_facts?: AkilioAnalyticsFacts;
  id: string;
  role: 'user' | 'assistant' | 'agent';
  content: string;
  format: 'plain_text';
  author_label: string | null;
  native_handoff_offer?: boolean;
  created_at: string;
}
export interface NativeHistoryPage {
  messages: NativeConversationMessage[];
  has_more: boolean;
  next_cursor: string | null;
  replay_cursor: string | null;
  state: NativeHandoverState;
  reset?: boolean;
  history_cursor?: string;
}
export type NativeConnectionStatus =
  'connecting' | 'live' | 'reconnecting' | 'access_lost' | 'closed';
export interface NativeSubscriptionOptions {
  cursor?: string;
  signal?: AbortSignal;
  onMessage: (message: NativeConversationMessage) => void | Promise<void>;
  onState?: (state: NativeHandoverState) => void | Promise<void>;
  onLiveMessage?: (message: NativeConversationMessage) => void | Promise<void>;
  onLiveState?: (state: NativeHandoverState) => void | Promise<void>;
  onCursor?: (cursor: string) => void | Promise<void>;
  onHistoryInfo?: (info: {
    olderCursor: string | null;
    hasMore: boolean;
  }) => void | Promise<void>;
  onStatus?: (status: NativeConnectionStatus) => void;
}
export interface NativeSubscription {
  close: () => void;
  done: Promise<void>;
}
interface Transport {
  history: (
    cursor: string | undefined,
    signal: AbortSignal
  ) => Promise<NativeHistoryPage>;
  events: (cursor: string, signal: AbortSignal) => Promise<Response>;
  wait?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
}
export class NativeProtocolError extends Error {
  readonly code = 'native_protocol_error';
}
class HandlerError extends Error {}
class Reconnect extends Error {}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new NativeProtocolError('Invalid native event');
  return value as Record<string, unknown>;
}
function message(value: unknown): NativeConversationMessage {
  const m = object(value);
  if (
    typeof m.id !== 'string' ||
    !['user', 'assistant', 'agent'].includes(String(m.role)) ||
    typeof m.content !== 'string' ||
    typeof m.created_at !== 'string' ||
    m.format !== 'plain_text'
  )
    throw new NativeProtocolError('Invalid native message');
  const facts = parseAnalyticsFacts(m.analytics_facts);
  return {
    id: m.id,
    ...(facts ? { analytics_facts: facts } : {}),
    role: m.role as NativeConversationMessage['role'],
    content: m.content,
    format: 'plain_text',
    created_at: m.created_at,
    ...(m.native_handoff_offer === true ? { native_handoff_offer: true } : {}),
    author_label: typeof m.author_label === 'string' ? m.author_label : null,
  };
}
function state(value: unknown): NativeHandoverState {
  const s = object(value);
  if (
    !['akilio', 'waiting_for_human', 'human'].includes(
      String(s.handling_state)
    ) ||
    !['unresolved', 'resolved', 'escalated'].includes(String(s.resolution)) ||
    !Number.isSafeInteger(s.revision)
  )
    throw new NativeProtocolError('Invalid native state');
  const facts = parseAnalyticsFacts(s.analytics_facts);
  return {
    ...(facts ? { analytics_facts: facts } : {}),
    handling_state: s.handling_state as NativeHandoverState['handling_state'],
    resolution: s.resolution as NativeHandoverState['resolution'],
    revision: s.revision as number,
    episode_id: typeof s.episode_id === 'string' ? s.episode_id : null,
    staff_label: typeof s.staff_label === 'string' ? s.staff_label : null,
    ...(typeof s.customer_name_known === 'boolean'
      ? { customer_name_known: s.customer_name_known }
      : {}),
  };
}
function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, milliseconds);
    signal.addEventListener('abort', finish, { once: true });
  });
}

/** At-least-once recovery with stable message IDs; consumers upsert by id. */
export function subscribeNativeConversation(
  transport: Transport,
  options: NativeSubscriptionOptions
): NativeSubscription {
  const controller = new AbortController();
  const signal = controller.signal;
  const abort = () => controller.abort();
  if (options.signal?.aborted) abort();
  else options.signal?.addEventListener('abort', abort, { once: true });
  let cursor = options.cursor;
  let revision = -1;
  let failures = 0;
  let resets = 0;
  const seen = new Map<string, string>();
  const status = (value: NativeConnectionStatus) => {
    try {
      options.onStatus?.(value);
    } catch (error) {
      throw new HandlerError(String(error));
    }
  };
  const invoke = async (callback: (() => void | Promise<void>) | undefined) => {
    if (signal.aborted || !callback) return;
    try {
      await callback();
    } catch (error) {
      throw new HandlerError(String(error));
    }
  };
  const applyMessage = async (value: unknown, live = false) => {
    const m = message(value);
    const signature = JSON.stringify(m);
    if (seen.get(m.id) === signature) return;
    const fresh = !seen.has(m.id);
    await invoke(() => options.onMessage(m));
    if (live && fresh && options.onLiveMessage)
      await invoke(() => options.onLiveMessage!(m));
    if (signal.aborted) return;
    seen.delete(m.id);
    seen.set(m.id, signature);
    if (seen.size > 2000) seen.delete(seen.keys().next().value as string);
  };
  const applyState = async (value: unknown, live = false) => {
    const s = state(value);
    if (s.revision < revision) return;
    const fresh = s.revision > revision;
    await invoke(options.onState ? () => options.onState!(s) : undefined);
    if (live && fresh && options.onLiveState)
      await invoke(() => options.onLiveState!(s));
    revision = s.revision;
  };
  const advance = async (value: unknown) => {
    if (
      typeof value !== 'string' ||
      value.length > 512 ||
      /[\r\n\0]/.test(value)
    )
      throw new NativeProtocolError('Invalid native cursor');
    await invoke(options.onCursor ? () => options.onCursor!(value) : undefined);
    if (!signal.aborted) cursor = value;
  };
  const snapshot = async (recoveryCursor?: string) => {
    let page = await transport.history(recoveryCursor, signal);
    if (page.reset) page = await transport.history(page.history_cursor, signal);
    if (page.reset || !Array.isArray(page.messages) || !page.replay_cursor)
      throw new NativeProtocolError('History recovery did not complete');
    // Only the newest bounded window is loaded. Older pages are an explicit UI action.
    for (const m of page.messages) await applyMessage(m);
    await applyState(page.state);
    await invoke(
      options.onHistoryInfo
        ? () =>
            options.onHistoryInfo!({
              olderCursor: page.next_cursor,
              hasMore: page.has_more,
            })
        : undefined
    );
    await advance(page.replay_cursor);
  };
  const consume = async (response: Response) => {
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw Object.assign(new Error('Native stream request failed'), {
        status: response.status,
        retryAfterSeconds:
          Number(response.headers.get('Retry-After')) || undefined,
      });
    }
    if (!response.body)
      throw new NativeProtocolError('Native stream body is unavailable');
    if (!response.headers.get('content-type')?.includes('text/event-stream'))
      throw new NativeProtocolError('Native stream content type is invalid');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const cancel = () => {
      void reader.cancel().catch(() => undefined);
    };
    signal.addEventListener('abort', cancel, { once: true });
    const dispatch = async (block: string) => {
      if (signal.aborted) return;
      let event = 'message';
      let id: string | undefined;
      const lines: string[] = [];
      for (const line of block.split(/\r\n|\r|\n/)) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('id:')) id = line.slice(3).trimStart();
        else if (line.startsWith('data:'))
          lines.push(line.slice(5).trimStart());
      }
      if (!lines.length) return;
      let data: Record<string, unknown>;
      try {
        data = object(JSON.parse(lines.join('\n')));
      } catch {
        throw new NativeProtocolError('Invalid native event JSON');
      }
      if (['message', 'handover', 'checkpoint'].includes(event) && !id)
        throw new NativeProtocolError('Native event cursor is missing');
      if (event === 'message') {
        await applyMessage(data.message, true);
        if (data.state) await applyState(data.state, true);
        failures = resets = 0;
      } else if (event === 'handover') {
        await applyState(data.state, true);
        failures = resets = 0;
      } else if (event === 'reset') {
        if (++resets > 2)
          throw new NativeProtocolError('Repeated history resets');
        await snapshot(
          typeof data.history_cursor === 'string'
            ? data.history_cursor
            : undefined
        );
        throw new Reconnect();
      } else if (
        ['access_revoked', 'unavailable', 'reconnect'].includes(event)
      ) {
        // A reconnect first renews an expired bearer through the existing client.
        // A revoked continuation fails 401 and terminates, never changes identity.
        throw new Reconnect();
      } else if (event === 'ready') status('live');
      else if (event === 'checkpoint') {
        failures = 0;
      } else throw new NativeProtocolError('Unsupported native event');
      if (id !== undefined) await advance(id);
    };
    try {
      while (!signal.aborted) {
        const chunk = await reader.read();
        if (signal.aborted) break;
        buffer += decoder.decode(chunk.value, { stream: !chunk.done });
        let boundary: RegExpExecArray | null;
        while ((boundary = /\r\n\r\n|\n\n|\r\r/.exec(buffer))) {
          if (boundary.index > 131072)
            throw new NativeProtocolError('Native event exceeds size limit');
          const block = buffer.slice(0, boundary.index);
          buffer = buffer.slice(boundary.index + boundary[0].length);
          await dispatch(block);
        }
        if (buffer.length > 131072)
          throw new NativeProtocolError('Native event exceeds size limit');
        // Never acknowledge a truncated frame at EOF.
        if (chunk.done) break;
      }
    } finally {
      signal.removeEventListener('abort', cancel);
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
    if (!signal.aborted) throw new Reconnect();
  };
  const run = async () => {
    try {
      status('connecting');
      while (!signal.aborted) {
        try {
          if (!cursor) await snapshot();
          await consume(await transport.events(cursor!, signal));
        } catch (error) {
          if (signal.aborted) break;
          const httpStatus = Number((error as { status?: number })?.status);
          if ([401, 403, 404].includes(httpStatus)) {
            status('access_lost');
            throw error;
          }
          if (
            httpStatus >= 400 &&
            httpStatus < 500 &&
            ![408, 429].includes(httpStatus)
          )
            throw error;
          if (
            error instanceof NativeProtocolError ||
            error instanceof HandlerError
          )
            throw error;
          status('reconnecting');
          const retryAfter = Number(
            (error as { retryAfterSeconds?: number })?.retryAfterSeconds
          );
          const delay = Math.max(
            Number.isFinite(retryAfter) ? Math.min(300, retryAfter) * 1000 : 0,
            Math.min(30000, 500 * 2 ** Math.min(failures++, 6)) *
              (1 + Math.random() * 0.2)
          );
          await (transport.wait || wait)(delay, signal);
        }
      }
    } finally {
      options.signal?.removeEventListener('abort', abort);
      status('closed');
    }
  };
  const done = run();
  // Callers can await done; a forgotten observer must not cause a global rejection.
  void done.catch(() => undefined);
  return { close: abort, done };
}
