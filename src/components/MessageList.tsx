import {MessageBubble} from "./MessageBubble";
import {ChatPanelProps} from "../types";
import {memo} from "react";

const MessageList = memo(function MessageList({
                                                messages,
                                                copy,
                                                locale,
                                                onFeedback,
                                                onProductClick,
                                                onSuggestion,
                                              }: Pick<
  ChatPanelProps,
  | 'messages'
  | 'copy'
  | 'locale'
  | 'onFeedback'
  | 'onProductClick'
  | 'onSuggestion'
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
        />
      ))}
    </>
  );
});

export default MessageList;
