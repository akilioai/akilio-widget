# Native handover SDK transport

AkilioWidget now integrates this transport with native handover controls when the backend advertises protocol version 1. See [Phase 5 widget experience](native-handover-phase-5.md) for states, compatibility, drafts and deployment gates.

Use the existing AkilioClient and widget authentication configuration. The SDK reuses bearer renewal and anonymous session continuity; it never places credentials in URLs.

```ts
const subscription = client.watchNativeConversation(
  projectKey,
  conversationId,
  {
    onMessage: async (message) => {
      // Upsert by message.id. Preserve richer assistant content already rendered.
      await saveMessage(message);
    },
    onState: (state) => updateHandlingState(state),
    onHistoryInfo: ({ olderCursor, hasMore }) =>
      updateOlderHistory(olderCursor, hasMore),
    onCursor: (cursor) => saveScopedCursor(cursor),
    onStatus: (status) => updateConnectionStatus(status),
  }
);
subscription.done.catch(showConnectionError);
// On unmount or identity/conversation change:
subscription.close();
```

Callbacks in this example are application-owned. Persist cursors only within the same project/widget/customer/conversation scope; provide the saved cursor option when resuming. Cursors advance after successful message/state handlers. Initial history is one recent window, not the entire conversation. Use getNativeHistory(projectKey, conversationId, { cursor: olderCursor }) for older pages. Merge records by ID; callbacks can receive a recovery snapshot containing records already displayed.

requestNativeHandover and withdrawNativeHandover require a stable UUID idempotency key for each user operation. Withdrawal also takes episodeId and expectedRevision from the latest state. sendNativeCustomerMessage accepts text plus a stable retry key and can return an accepted human-handling response or the ordinary assistant response.

rotateNativeSession takes a UUID retry key, preserves identity and installs new credentials. Host-managed authentication must adopt onWidgetToken updates. revokeNativeSession invalidates the identity across its tabs and conversations. Do not silently replace an identity when access is lost. An explicit new start can use forgetAnonymousIdentity and clear the selected conversation.

The stream supports bounded replay/reset, duplicate suppression, AbortSignal, callback failure propagation and capped reconnect backoff. Handle access_lost visibly and retain unsent text. Server history/replay is plain text and excludes internal notes and technical response metadata. Backend APIs, limits and deployment prerequisites are documented in NATIVE_HUMAN_HANDOVER_PHASE_3.md in the backend repository.
