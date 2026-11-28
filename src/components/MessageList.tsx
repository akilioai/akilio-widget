import { Fragment, memo, useMemo } from 'react';
import type { AkilioChatMessage, ChatPanelProps } from '../types';
import { MessageBubble } from './MessageBubble';

function sharesGroup(first?: AkilioChatMessage, second?: AkilioChatMessage) {
  if (
    !first ||
    !second ||
    first.nativeHandoffOffer ||
    second.nativeHandoffOffer ||
    first.error ||
    second.error ||
    first.streaming ||
    second.streaming ||
    first.role !== second.role ||
    first.authorKind !== second.authorKind ||
    first.authorLabel !== second.authorLabel
  )
    return false;

  const firstDate = new Date(first.createdAt);
  const secondDate = new Date(second.createdAt);
  const gap = secondDate.getTime() - firstDate.getTime();
  return (
    gap >= 0 &&
    gap < 300_000 &&
    firstDate.toDateString() === secondDate.toDateString()
  );
}

export function latestHandoffOffer(messages: AkilioChatMessage[]) {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (message.role === 'assistant') {
      return message.nativeHandoffOffer ? message : undefined;
    }
  }
  return undefined;
}

const MessageList = memo(function MessageList({
  messages,
  handoverRequest,
  copy,
  locale,
  onFeedback,
  onProductClick,
  onCommerceAction,
  onSuggestion,
  onProactiveAction,
  showBranding,
  primaryColor,
  feedbackPending,
  contactRequestCapability,
  onContactRequest,
  onConfirmExternalOperation,
  onConfirmHumanRequest,
  onClarificationSubmit,
  cart,
}: Pick<
  ChatPanelProps,
  | 'messages'
  | 'handoverRequest'
  | 'copy'
  | 'locale'
  | 'onFeedback'
  | 'onProductClick'
  | 'onCommerceAction'
  | 'onSuggestion'
  | 'onProactiveAction'
  | 'showBranding'
  | 'primaryColor'
  | 'feedbackPending'
  | 'contactRequestCapability'
  | 'onContactRequest'
  | 'onConfirmExternalOperation'
  | 'onConfirmHumanRequest'
  | 'onClarificationSubmit'
  | 'cart'
>) {
  const [formatDate, formatTime] = useMemo(() => {
    let language: string | undefined;
    try {
      language = Intl.DateTimeFormat.supportedLocalesOf(
        locale.replace(/_/g, '-')
      )[0];
    } catch {
      // A custom locale may be malformed; use the browser locale.
    }
    return [
      new Intl.DateTimeFormat(language, { dateStyle: 'medium' }),
      new Intl.DateTimeFormat(language, { timeStyle: 'short' }),
    ];
  }, [locale]);

  const groups: AkilioChatMessage[][] = [];
  messages.forEach((message, index) => {
    if (sharesGroup(messages[index - 1], message)) {
      groups[groups.length - 1].push(message);
    } else {
      groups.push([message]);
    }
  });

  const offer = latestHandoffOffer(messages);

  return (
    <>
      {groups.map((group, groupIndex) => {
        const first = group[0];
        const date = new Date(first.createdAt);
        const validDate = Number.isFinite(date.getTime());
        const previous = groups[groupIndex - 1]?.[0];
        const newDay =
          validDate &&
          (!previous ||
            date.toDateString() !==
              new Date(previous.createdAt).toDateString());
        const sharedBubble = !first.error;
        const bubbles = group.map((message, index) => {
          const sentAt = new Date(message.createdAt);
          const showTime =
            Number.isFinite(sentAt.getTime()) && index === group.length - 1;
          return (
            <MessageBubble
              key={message.id}
              message={message}
              groupedWithPrevious={index > 0}
              embedded={sharedBubble}
              timestamp={showTime ? formatTime.format(sentAt) : undefined}
              timestampTitle={
                showTime
                  ? `${formatDate.format(sentAt)} · ${formatTime.format(sentAt)}`
                  : undefined
              }
              copy={copy}
              locale={locale}
              onFeedback={onFeedback}
              onProductClick={onProductClick}
              onCommerceAction={onCommerceAction}
              onSuggestion={onSuggestion}
              onProactiveAction={onProactiveAction}
              showBranding={showBranding}
              primaryColor={primaryColor}
              feedbackPending={feedbackPending[message.id]}
              contactRequestCapability={contactRequestCapability}
              onContactRequest={onContactRequest}
              onConfirmExternalOperation={onConfirmExternalOperation}
              onConfirmHumanRequest={onConfirmHumanRequest}
              onClarificationSubmit={onClarificationSubmit}
              cart={cart}
            />
          );
        });
        return (
          <Fragment key={first.id}>
            {newDay && (
              <div className='akilio-message-date'>
                <time dateTime={first.createdAt}>
                  {formatDate.format(date)}
                </time>
              </div>
            )}
            {sharedBubble ? (
              <div
                className={`akilio-message-group akilio-bubble${first.role === 'user' ? ' akilio-bubble--user' : ''}`}
              >
                {bubbles}
              </div>
            ) : (
              bubbles
            )}
            {offer && group.includes(offer) ? handoverRequest : null}
          </Fragment>
        );
      })}
    </>
  );
});

export default MessageList;
