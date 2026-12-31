import { type RefObject, useEffect, useRef, useState } from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import type { AkilioChatMessage } from '../types';

/**
 * Text for a screen-reader status region: each finished reply once, without
 * the partial text, buttons, and sources that surround it in the thread.
 * Conversations restored from history stay silent.
 */
export function useAnswerAnnouncement(
  messages: AkilioChatMessage[],
  threadRef: RefObject<HTMLElement | null>,
  copy: AkilioResolvedCopy
): string {
  const [announcement, setAnnouncement] = useState('');
  const seen = useRef<Set<string> | null>(null);
  const [startedAt] = useState(() => Date.now());

  useEffect(() => {
    const previous = seen.current;
    seen.current = messages.length
      ? new Set(messages.map((message) => message.id))
      : null;
    if (!messages.length) setAnnouncement('');
    if (!messages.length) return;

    const replies: AkilioChatMessage[] = [];
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index];
      if (message.role === 'user' || previous?.has(message.id)) break;
      // The first messages to appear can be a restored conversation.
      if (!previous && !(Date.parse(message.createdAt) >= startedAt)) break;
      replies.unshift(message);
    }
    if (!replies.length) return;

    const rows = [
      ...(threadRef.current?.querySelectorAll<HTMLElement>(
        '[data-akilio-message-id]'
      ) || []),
    ];
    setAnnouncement(
      replies
        .map((message) => {
          // Rendered text has no Markdown symbols to read aloud.
          const answer = rows
            .find((row) => row.dataset.akilioMessageId === message.id)
            ?.querySelector('.akilio-answer')
            ?.cloneNode(true) as HTMLElement | undefined;
          answer
            ?.querySelectorAll('.source-ref')
            .forEach((reference) => reference.remove());
          const text = answer?.textContent || message.content;
          const products = message.commerce?.products.length;
          return [
            `${
              message.authorKind === 'human'
                ? message.authorLabel || copy.nativeTeam
                : copy.title
            }: ${text.replace(/\s+/g, ' ').trim()}`,
            message.clarification?.question,
            products ? `${copy.products}: ${products}` : undefined,
          ]
            .filter(Boolean)
            .join(' ');
        })
        .join(' ')
    );
  }, [copy, messages, startedAt, threadRef]);

  return announcement;
}
