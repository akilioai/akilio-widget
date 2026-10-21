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

## Preserving an active identity through idle token renewal

An `AkilioClient` now retains the continuation credential returned for each public
key in memory. When its short-lived access token expires (or receives HTTP 401),
it renews with that retained credential instead of adopting a potentially different
identity from shared browser storage. Successful renewal updates the retained
credential. Explicit `forgetAnonymousIdentity` clears it.

Storage still provides continuity for newly constructed clients and page reloads.
An active client does not overwrite a different credential that another client
has installed in storage. Host-managed authentication remains the host's responsibility.

This prevents an open chat switching identity during renewal because storage was
cleared or replaced by another tab/instance. It does not reconstruct the original
identity for a conversation already saved against a different principal, recover
expired continuation credentials, serialize concurrent first-time bootstraps across
tabs, or fix changes to widget scope configuration. In those cases, use backend
identity diagnostics; a new conversation remains the safe fallback when the old
principal is no longer available. Never remove the memory-scope access check.
