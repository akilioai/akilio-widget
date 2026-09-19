import { memo } from 'react';
import { ChatPanelProps } from '../types';
import { MessageBubble } from './MessageBubble';

const MessageList = memo(function MessageList({
  messages,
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
  onConfirmHumanRequest,
  onClarificationSubmit,
}: Pick<
  ChatPanelProps,
  | 'messages'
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
  | 'onConfirmHumanRequest'
  | 'onClarificationSubmit'
>) {
  console.log(messages)
  return (
    <>
      {messages.map((message) => (
        <MessageBubble
          key={message.id}
          message={message}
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
          onConfirmHumanRequest={onConfirmHumanRequest}
          onClarificationSubmit={onClarificationSubmit}
        />
      ))}
    </>
  );
});

export default MessageList;
