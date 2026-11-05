# Native human handover — Phase 5 widget experience

Implemented 2026-11-05. The customer interface and transport integration are implemented. Notifications/operating controls are Phase 6, messaging providers are Phase 7, and production qualification remains Phase 8. Production rollout was not enabled and no package/CDN release was published by this task.

## Customer experience

The widget offers Talk to a person after a customer conversation exists and the backend advertises native support. No contact form is required for live handover. It explains request received/waiting, human handling, resolution and explicit return to the assistant. Waiting requests can be cancelled; a claim/withdrawal race refreshes the latest state rather than overriding staff ownership. Resolving a conversation keeps human control; another customer message can reopen it.

Customer text remains usable while waiting and during human handling. The canonical chat endpoint persists these messages without generating an AI reply. The widget does not manufacture an empty assistant bubble or show AI typing while a human owns the conversation. Human messages have a separate person icon and staff label, render as plain text, and do not expose AI feedback controls. Existing rich assistant messages retain their richer local content when safe plain-text recovery records arrive.

Live staff replies update the conversation and the existing unread/chime behavior. Reconnects use bounded snapshots and event replay; message IDs deduplicate receipts and streamed copies. Earlier messages can be loaded explicitly, preserving reading position. The interface reports reconnection and never promises that someone is online or will reply by a particular time. Existing consented callback/contact actions remain separate and available only when actually offered by the backend; native support does not fabricate an authorized callback action or require personal details to continue.

The composer retains text after a failed send and restores scoped drafts after reload. Uncertain customer sends retain the UUID retry key for the same text, including across reload when local history is enabled. A successful retry does not create a duplicate customer bubble and removes its temporary failure notice. Concurrent sends within one widget instance are rejected until the first completes. The transport keeps each tab bound to its authenticated identity and never switches identity on reconnect.

Native-enabled conversation/history storage is shared across locale changes within the same widget, so switching English/French preserves the human conversation and draft. IndexedDB restoration completes before native subscription starts, preventing delayed local hydration from overwriting live replies. Browser persistence is optional; blocked storage uses the existing in-memory fallback. Without persistence, reload cannot promise restoration of an anonymous conversation or unsent text.

Host applications should remount the widget with an account-specific key when changing signed-in customers. Token renewal for the same customer continues through the existing authentication flow.

## Negotiation and compatibility

Published public widget configuration adds:

```json
{ "native_handover": { "protocol_version": 1, "enabled": true } }
```

Enabled requires an active workspace, the native rollout allowlist, published native agent mode and human escalation enabled. Draft/preview sessions advertise protocol_version 0 and do not subscribe to the public native transport. A backend without the field retains the existing widget flow. Version 1 with enabled false does not offer new requests; existing native episodes can still recover through the scoped transport.

An authenticated, origin/subject/widget-bound call to the versioned native transport enrolls the conversation by recording native_handover_protocol=1 in its existing metadata. Enrollment follows conversation ownership, runtime and prepared-history checks. Portal proactive claim and new native episode start require this enrollment. Old widget sessions that never open the transport cannot be stranded in a newly claimed native conversation. Enrollment is feature negotiation, not authorization; a public key, guessed conversation ID or forged metadata cannot grant access.

A changed client/conversation must prove access again before cached messages appear. Revoked/expired access fails closed, hides cached transcript content and preserves an already-authorized visitor's unsent text. Neither failed authentication nor a missing native conversation silently creates a replacement identity/thread. An explicit Start a new conversation action is available for anonymous SDK-managed sessions; host-managed authentication must be renewed by its host. Do not roll an active native episode back to an old widget build; drain/return active conversations deliberately.

## Deployment and validation

No new schema migration is required for Phase 5. Apply Phase 2/3 migrations and historical sequencing prerequisites, run the required workers/shared broker/cache and ASGI transport, deploy the backend contracts and cut a new immutable widget package/CDN release. Do not overwrite an already-published widget release path. Keep NATIVE_HANDOVER_WORKSPACE_IDS empty until staged end-to-end and production infrastructure gates pass. This task did not apply application migrations, send provider messages, publish assets or enable native rollout.

Focused widget tests cover state transitions, no-contact requests, human attribution/plain-text rendering, retry-key continuity, receipt/replay merging, concurrent sends, stale conversation callbacks, access loss, unsupported-backend fallback, rich message preservation and failed-send draft restoration. Existing transport tests cover SSE framing/replay/reset/expiry/rotation and reconnect safety. Backend tests cover published configuration, preview exclusion, old-client enrollment and wrong-session denial in addition to the existing lifecycle/portal/public suites.

Browser validation uses a local simulated service, never real customer data: request, staff claim, two-way exchange, reload with history/draft, failed acknowledgement retry without duplication, disconnect/reconnect, resolution/explicit return, English/French continuity and 390px layout. The backend is tested independently against an isolated migration-backed database. A staged real Portal + ASGI + widget multi-user flow, production database contention, multi-replica fan-out and proxy/load qualification remain release gates; the simulation does not establish those properties.

Run widget npm test, npm run typecheck and npm run build (React and vanilla). The repository lint script currently lacks an ESLint flat configuration; this pre-existing tooling issue is not reported as a passing lint check.

## Final validation evidence

- Backend: 109 migration-backed isolated tests passed across widget negotiation, public transport, native lifecycle, portal support and shared workspace events. Scoped Ruff checks passed.
- Widget: 137 tests passed across 19 files. TypeScript and both React/vanilla production builds passed.
- Browser: local simulated request/claim/exchange, reload/draft recovery, uncertain-acknowledgement retry without duplicate messages, reconnect, resolution/return, French continuity and 390px overflow checks completed.
- Widget ESLint remains blocked by the pre-existing missing flat configuration. No production deployment or application database migration was performed.
