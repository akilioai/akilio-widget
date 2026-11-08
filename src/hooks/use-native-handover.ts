import type { Dispatch, SetStateAction } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AkilioClient, AkilioHttpError } from '../lib/client';
import type {
  NativeConnectionStatus,
  NativeConversationMessage,
  NativeHandoverContact,
  NativeHandoverState,
} from '../lib/native-handover';
import type {
  AkilioChatMessage,
  AkilioChatRequest,
  AkilioChatResponse,
} from '../types';
import { readLocalValue, writeLocalValue } from './storage';

export function mergeNativeMessage(
  current: AkilioChatMessage[],
  message: NativeConversationMessage,
  conversation: string
): AkilioChatMessage[] {
  const index = current.findIndex(
    (m) =>
      m.id === message.id ||
      m.backendMessageId === message.id ||
      (message.role === 'user' &&
        m.role === 'user' &&
        !m.backendMessageId &&
        m.content === message.content &&
        Math.abs(Date.parse(m.createdAt) - Date.parse(message.created_at)) <
          5000)
  );
  const old = index >= 0 ? current[index] : undefined;
  const next: AkilioChatMessage = {
    ...old,
    id: old?.id || message.id,
    backendMessageId: message.id,
    role: message.role === 'agent' ? 'assistant' : message.role,
    authorKind: message.role === 'agent' ? 'human' : undefined,
    authorLabel: message.author_label || undefined,
    nativeHandoffOffer: old?.nativeHandoffOffer || message.native_handoff_offer,
    content: old?.content || message.content,
    conversationId: conversation,
    createdAt: message.created_at,
  };
  const rows = [...current];
  if (index >= 0) rows[index] = next;
  else rows.push(next);
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
export function useNativeHandover({
  client,
  project,
  conversation,
  protocol,
  persist,
  setMessages,
  onHumanReply,
  onAnalyticsFacts,
}: {
  onHumanReply?: (message: NativeConversationMessage) => void;
  onAnalyticsFacts?: (facts: unknown, conversation: string) => void;
  client: AkilioClient;
  project: string;
  conversation: string | null;
  protocol: boolean;
  persist: boolean;
  setMessages: Dispatch<SetStateAction<AkilioChatMessage[]>>;
}) {
  const [state, setState] = useState<NativeHandoverState | null>(null);
  const [status, setStatus] = useState<NativeConnectionStatus>('connecting');
  const [verified, setVerified] = useState(false);
  const [proof, setProof] = useState<{
    client: AkilioClient;
    project: string;
    conversation: string | null;
  } | null>(null);
  const proofMatches =
    proof?.client === client &&
    proof.project === project &&
    proof.conversation === conversation;
  const [unsupported, setUnsupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [older, setOlder] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const humanCallback = useRef(onHumanReply);
  const analyticsCallback = useRef(onAnalyticsFacts);
  useEffect(() => {
    analyticsCallback.current = onAnalyticsFacts;
  }, [onAnalyticsFacts]);
  useEffect(() => {
    humanCallback.current = onHumanReply;
  }, [onHumanReply]);
  const [retry, setRetry] = useState(0);
  const revision = useRef(-1);
  const generation = useRef(0);
  const lock = useRef(false);
  const sendAttempt = useRef<{ content: string; key: string } | null>(null);
  const requestAttempt = useRef<{ payload: string; key: string } | null>(null);
  const withdrawal = useRef<{
    episode: string;
    revision: number;
    key: string;
  } | null>(null);
  const stateRef = useRef(state);
  const acceptState = useCallback(
    (next: NativeHandoverState) => {
      if (next.revision < revision.current) return;
      revision.current = next.revision;
      stateRef.current = next;
      setState(next);
      setVerified(true);
      setProof({ client, project, conversation });
    },
    [client, project, conversation]
  );
  useEffect(() => {
    const version = ++generation.current;
    let active = true;
    revision.current = -1;
    stateRef.current = null;
    setState(null);
    setStatus('connecting');
    setVerified(false);
    setUnsupported(false);
    setFailed(false);
    setOlder(null);
    setBusy(false);
    lock.current = false;
    requestAttempt.current = null;
    withdrawal.current = null;
    sendAttempt.current = null;
    if (!protocol || !conversation)
      return () => {
        active = false;
        generation.current++;
      };
    let seeded = false;
    const seen = new Set<string>();
    const subscription = client.watchNativeConversation(project, conversation, {
      onLiveMessage: (message) => {
        if (active && message.role !== 'agent')
          analyticsCallback.current?.(message.analytics_facts, conversation);
      },
      onLiveState: (next) => {
        if (active)
          analyticsCallback.current?.(next.analytics_facts, conversation);
      },
      onMessage: (message) => {
        if (active) {
          if (message.role === 'agent' && seeded && !seen.has(message.id))
            humanCallback.current?.(message);
          seen.add(message.id);
          if (seen.size > 2000) seen.delete(seen.values().next().value!);
          setMessages((current) =>
            mergeNativeMessage(current, message, conversation)
          );
        }
      },
      onState: (next) => {
        if (active) {
          acceptState(next);
          seeded = true;
        }
      },
      onStatus: (next) => {
        if (active) setStatus(next);
      },
      onHistoryInfo: (info) => {
        if (active) setOlder(info.olderCursor);
      },
    });
    subscription.done.catch((cause) => {
      if (!active || version !== generation.current) return;
      if (
        cause instanceof AkilioHttpError &&
        cause.status === 409 &&
        cause.payload &&
        typeof cause.payload === 'object' &&
        'code' in cause.payload &&
        String(cause.payload.code) === 'native_handover_unavailable'
      ) {
        setUnsupported(true);
        setVerified(true);
        setProof({ client, project, conversation });
        setStatus('closed');
      } else {
        setFailed(true);
        if (
          cause instanceof AkilioHttpError &&
          [401, 403, 404].includes(cause.status)
        ) {
          setStatus('access_lost');
          setMessages([]);
        }
      }
    });
    return () => {
      active = false;
      generation.current++;
      subscription.close();
    };
  }, [
    client,
    project,
    conversation,
    protocol,
    setMessages,
    acceptState,
    retry,
  ]);
  const act = async (
    kind: 'request' | 'withdraw',
    contact?: NativeHandoverContact
  ) => {
    if (!conversation || lock.current) return;
    const version = generation.current;
    lock.current = true;
    setBusy(true);
    setFailed(false);
    try {
      let result;
      if (kind === 'request') {
        const payload = JSON.stringify(contact ?? {});
        if (requestAttempt.current?.payload !== payload) {
          requestAttempt.current = { payload, key: crypto.randomUUID() };
        }
        result = await client.requestNativeHandover(
          project,
          conversation,
          requestAttempt.current.key,
          contact
        );
      } else {
        const current = stateRef.current;
        if (!current?.episode_id) throw new Error('No active handover');
        const attempt =
          withdrawal.current?.episode === current.episode_id
            ? withdrawal.current
            : {
                episode: current.episode_id,
                revision: current.revision,
                key: crypto.randomUUID(),
              };
        withdrawal.current = attempt;
        result = await client.withdrawNativeHandover(
          project,
          conversation,
          attempt.episode,
          attempt.revision,
          attempt.key
        );
      }
      if (version !== generation.current) return;
      acceptState(result);
      if (kind === 'request')
        analyticsCallback.current?.(result.analytics_facts, conversation);
      requestAttempt.current = null;
      withdrawal.current = null;
    } catch (cause) {
      if (version === generation.current) {
        setFailed(true);
        if (
          cause instanceof AkilioHttpError &&
          [401, 403, 404].includes(cause.status)
        ) {
          setStatus('access_lost');
          setMessages([]);
        }
        if (cause instanceof AkilioHttpError && cause.status === 409) {
          requestAttempt.current = null;
          withdrawal.current = null;
          const page = await client
            .getNativeHistory(project, conversation)
            .catch(() => null);
          if (page && version === generation.current) acceptState(page.state);
        }
      }
    } finally {
      if (version === generation.current) {
        lock.current = false;
        setBusy(false);
      }
    }
  };
  const send = async (
    content: string,
    request: AkilioChatRequest
  ): Promise<AkilioChatResponse> => {
    if (!conversation || lock.current || status === 'access_lost')
      throw new Error('Support session unavailable');
    const version = generation.current;
    lock.current = true;
    setBusy(true);
    setFailed(false);
    const storageKey = `akilio:native-send:${project}:${conversation}`;
    let previous: { content: string; key: string } | null = null;
    try {
      previous = JSON.parse(readLocalValue(storageKey) || 'null');
    } catch {
      /* Ignore malformed local drafts. */
    }
    previous = sendAttempt.current || previous;
    const attempt =
      previous?.content === content && typeof previous.key === 'string'
        ? previous
        : { content, key: crypto.randomUUID() };
    sendAttempt.current = attempt;
    if (persist) writeLocalValue(storageKey, JSON.stringify(attempt));
    try {
      const response = await client.sendNativeCustomerMessage(
        project,
        conversation,
        content,
        attempt.key,
        request
      );
      if (version !== generation.current)
        throw new Error('Support session changed');
      sendAttempt.current = null;
      if (persist) writeLocalValue(storageKey, null);
      if ('accepted' in response && response.accepted) {
        setMessages((current) =>
          mergeNativeMessage(
            current,
            {
              id: response.message_id,
              role: 'user',
              content,
              format: 'plain_text',
              author_label: null,
              created_at:
                current.find((m) => m.backendMessageId === response.message_id)
                  ?.createdAt || new Date().toISOString(),
            },
            conversation
          )
        );
        return {
          ...response,
          context_id: response.context_id || '',
          context_relation: 'continuation',
          context_changed: false,
          content: { plain_text: '', markdown: '' },
        };
      }
      return response as AkilioChatResponse;
    } finally {
      if (version === generation.current) {
        lock.current = false;
        setBusy(false);
      }
    }
  };
  const loadOlder = async () => {
    if (!conversation || !older || loadingOlder) return;
    const version = generation.current;
    setLoadingOlder(true);
    try {
      const page = await client.getNativeHistory(project, conversation, {
        cursor: older,
      });
      if (version !== generation.current) return;
      page.messages.forEach((m) =>
        setMessages((current) => mergeNativeMessage(current, m, conversation))
      );
      setOlder(page.next_cursor);
    } catch {
      if (version === generation.current) setFailed(true);
    } finally {
      if (version === generation.current) setLoadingOlder(false);
    }
  };
  return {
    loseAccess: () => {
      setStatus('access_lost');
      setMessages([]);
    },
    reconnect: () => setRetry((v) => v + 1),
    state: proofMatches ? state : null,
    status: proofMatches
      ? status
      : status === 'access_lost'
        ? status
        : 'connecting',
    verified: verified && proofMatches,
    unsupported: unsupported && proofMatches,
    busy,
    failed,
    older,
    loadingOlder,
    loadOlder,
    request: (contact?: NativeHandoverContact) => act('request', contact),
    withdraw: () => act('withdraw'),
    send,
    isHuman: proofMatches && !!state && state.handling_state !== 'akilio',
    blocked:
      protocol &&
      !!conversation &&
      (!verified || !proofMatches || status === 'access_lost'),
  };
}
