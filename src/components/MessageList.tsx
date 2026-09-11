import { memo } from 'react';
import { ChatPanelProps } from '../types';
import { MessageBubble } from './MessageBubble';

const MessageList = memo(function MessageList({
  messages,
  copy,
  locale,
  onFeedback,
  onProductClick,
  onSuggestion,
  primaryColor,
  feedbackPending,
  contactRequestCapability,
  onContactRequest,
  onConfirmHumanRequest,
}: Pick<
  ChatPanelProps,
  | 'messages'
  | 'copy'
  | 'locale'
  | 'onFeedback'
  | 'onProductClick'
  | 'onSuggestion'
  | 'primaryColor'
  | 'feedbackPending'
  | 'contactRequestCapability'
  | 'onContactRequest'
  | 'onConfirmHumanRequest'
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
          onSuggestion={onSuggestion}
          primaryColor={primaryColor}
          feedbackPending={feedbackPending[message.id]}
          contactRequestCapability={contactRequestCapability}
          onContactRequest={onContactRequest}
          onConfirmHumanRequest={onConfirmHumanRequest}
        />
      ))}
    </>
  );
});

export default MessageList;
