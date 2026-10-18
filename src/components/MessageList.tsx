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
  onConfirmExternalOperation,
  onConfirmHumanRequest,
  onClarificationSubmit,
  cart,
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
  | 'onConfirmExternalOperation'
  | 'onConfirmHumanRequest'
  | 'onClarificationSubmit'
  | 'cart'
>) {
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
          onConfirmExternalOperation={onConfirmExternalOperation}
          onConfirmHumanRequest={onConfirmHumanRequest}
          onClarificationSubmit={onClarificationSubmit}
          cart={cart}
        />
      ))}
    </>
  );
});

export default MessageList;
