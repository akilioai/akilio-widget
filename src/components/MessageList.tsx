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
}: Pick<
  ChatPanelProps,
  | 'messages'
  | 'copy'
  | 'locale'
  | 'onFeedback'
  | 'onProductClick'
  | 'onSuggestion'
  | 'primaryColor'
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
        />
      ))}
    </>
  );
});

export default MessageList;
