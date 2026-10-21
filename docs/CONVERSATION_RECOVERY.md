# Missing conversation recovery

The widget can retain a conversation ID after the server deletes the conversation,
or after the authenticated customer no longer has access to it. The server must
continue enforcing ownership; recovery never fetches another customer's history.

On an explicit missing-conversation rejection, the widget clears its persisted
conversation/context IDs and identity-resume UI, then resends an ordinary question
once without those IDs. Existing visible messages remain local display history;
they are not submitted as the new conversation's server history.

`recoverMissingConversation` checks only `error_code: conversation_not_found`
on stream errors or HTTP 404 payloads. The existing `code` category remains
separate; translated `detail` is never matched. Deploy the backend first; older
servers without the stable reason show an error rather than triggering recovery.
Generic errors, network failures and timeouts are
not retried because the server may already have processed the request.
Conversation-bound confirmations, clarification responses and external resumptions
are never replayed automatically. Their stale session is cleared and the normal
error handling remains visible. A failed recovery is not retried again.
