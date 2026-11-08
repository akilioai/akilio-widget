# Website analytics

Implemented 2026-11-08 for the version 1.0 event contract.

## Configure a destination

Open **Integrations → Google Analytics** in the portal. Select a website widget,
choose GTM or direct GA4, choose events, save the draft, and review and publish it.
The backend publishes tracking separately from widget appearance and Agent content.
An enabled published configuration and the widget installation UUID must be present
in the public configuration response before the widget can dispatch analytics.
Older backends and widgets with tracking disabled continue to work normally.

The new dispatcher is shared by the React and standalone builds. It uses fresh
configuration fetched from the backend. Cached configuration cannot enable tracking
before that request succeeds.

## Connect analytics consent

The host website supplies its analytics decision from its consent-management
platform. Initial state is `unknown`. `unknown` and `denied` discard tracking
attempts. `granted` permits subsequent selected events. The widget keeps chat
privacy consent, contact consent, and notification permission separate.

In React, pass the current CMP decision through `analyticsConsent`. Update the prop
whenever the visitor changes the analytics choice.

```tsx
import { AkilioWidget, type AkilioAnalyticsConsent } from '@hachther/akilio-widget';

function WebsiteChat({ analyticsConsent }: {
  analyticsConsent: AkilioAnalyticsConsent;
}) {
  return <AkilioWidget widgetKey='YOUR_WIDGET_KEY' analyticsConsent={analyticsConsent} />;
}
```

In a standalone installation, update all widgets on the page when your CMP supplies
a decision. Call this function from your CMP's initial-decision and change handlers,
after the Akilio script has initialized.

```js
function updateAkilioAnalyticsConsent(allowed) {
  window.Akilio?.setAnalyticsConsent(allowed ? 'granted' : 'denied');
}
```

For a manually mounted installation, the instance also supports consent updates.

```js
const chat = window.Akilio.mount({
  widgetKey: 'YOUR_WIDGET_KEY',
  analyticsConsent: 'unknown'
});

// Invoke from the host CMP when an explicit analytics decision is available.
function updateChatAnalyticsConsent(allowed) {
  chat.setAnalyticsConsent(allowed ? 'granted' : 'denied');
}
```

Automatic script embeds accept `data-analytics-consent="unknown"`, `"denied"`, or
`"granted"`. Omission defaults to `unknown`. A supplied initial value must reflect
the host CMP decision. `window.Akilio.setAnalyticsConsent(value, instanceId)` updates
one standalone instance. Without the instance ID, it updates all standalone widgets
and supplies the initial decision for widgets subsequently mounted on the page.

For a single React widget, the existing `window.AkilioWidget` API additionally
supports `setAnalyticsConsent(value)`. Controlled React props are preferable for
multiple instances. A prop change updates the controller. An imperative decision
remains effective until the prop changes or the widget is remounted.

The host CMP owns Google Consent Mode and propagation of consent choices between
pages and tabs. It should update each widget from its authoritative decision.
Granting consent does not replay earlier interactions. Revocation invalidates
pending Akilio dispatches and removes local duplicate claims. Commands already
handed to the website's Google infrastructure follow the host's consent controls.

## GTM and direct GA4

GTM mode pushes one flat, allowlisted event object into the configured data layer.
The default layer is `dataLayer`. A custom layer name must match the host's GTM
installation. The widget preserves an existing compatible layer. GTM container
installation and publication remain part of website setup.

Configure GA4 Event tags for the selected `akilio_*` names using Custom Event
triggers. Each tag should forward the common parameters and only that event's
specific parameter. GTM data-layer values can persist between events, so forwarding
an unrelated event's earlier parameter would misrepresent the current event.

Direct GA4 reuses the host's default Google tag function when available. Otherwise,
it reuses a compatible Google tag script or loads the Google tag for the configured
layer after consent. Shared loading and initialization prevent duplicate widget
loaders. Event commands use an explicit `send_to` measurement ID. Initialization
uses the supported `config` command with `send_page_view: false` to avoid creating
an additional automatic page-view event. The widget delegates Google Consent Mode
to the host CMP. Website CSP and content blockers can affect tag loading.

The portal's privacy guidance covers automatic data collection configured in Google,
including page locations and referrers. These settings belong to the website's Google
configuration. Akilio event parameters have their own strict allowlist.

## Events and parameters

| Event | Confirmation and event-specific parameter |
| --- | --- |
| `akilio_chat_opened` | A deliberate closed-to-open transition. `akilio_open_method` identifies `launcher`, `contextual_prompt`, `proactive_prompt`, or `host_api`. Initial, restored, and inline open state are excluded. |
| `akilio_conversation_started` | The backend acknowledges the first saved customer message of a new conversation. |
| `akilio_answer_received` | A complete eligible assistant reply is acknowledged. `akilio_response_kind` identifies `answer`, `clarification`, `refusal`, or `no_answer`. |
| `akilio_handoff_requested` | A handoff request is accepted. `akilio_handoff_mode` identifies `native` or `external`. |
| `akilio_lead_submitted` | Contact information is accepted. `akilio_lead_source` identifies `contact_request`, `native_handoff`, or `external_handoff`. |

Every dispatched event includes `akilio_schema_version`, `akilio_widget_id`, a random
`akilio_event_id`, `akilio_channel` equal to `website`, and `akilio_language`.

Backend `analytics_facts` provide canonical IDs for local duplicate prevention.
Conversation, message, episode, and contact IDs stay inside the local ledger. Event
parameters exclude message text, contact details, raw backend objects, credentials,
and complete page URLs. Existing `akilio:question` and `akilio:answer-complete`
browser events remain separate compatibility APIs and must not be forwarded to Google.

Request responses and new native live events share the same dispatcher and ledger.
History snapshots and already-seen stream messages do not produce tracking events.
Human messages, handoff offers, status notices, and token fragments have no eligible
assistant-answer acknowledgement. A contact-bearing handoff can produce both the
accepted-handoff and accepted-contact milestones.

## Duplicate prevention and failures

IndexedDB read/write transactions claim each canonical operation atomically across
same-origin tabs. The ledger retains at most 2,000 claims per widget for seven days.
Clearing a conversation removes its claims. Access loss and consent revocation also
invalidate queued work and clean up its relevant claims.

When local history is disabled or IndexedDB is unavailable, a bounded memory ledger
provides page-local protection. Diagnostics report `storage: "memory"`, which has
reduced protection across reloads and separate tabs. Browser crashes, eviction,
multiple devices, blockers, and network failures still make analytics best-effort.
An event ID is useful for diagnostics and is not a GA4 custom-event deduplication guarantee.

Dispatch claims precede the adapter handoff. An uncertain failure after a push is
not retried. The queue and diagnostics are bounded. Tag loading and storage access
have timeouts, and failures cannot prevent chatting.

## Diagnostics and exclusions

Use `onAnalyticsDiagnostic` on either embedding to inspect local statuses. The
single-widget browser API exposes `window.AkilioWidget.getAnalyticsDiagnostics()`;
a standalone instance exposes `chat.getAnalyticsDiagnostics()`. Each returns at
most the latest 50 diagnostics.

Statuses are `disabled`, `consent_required`, `event_disabled`, `duplicate`,
`invalid_payload`, `dispatched`, and `adapter_unavailable`. Safe dispatched parameters
and storage mode help diagnose the website setup. `dispatched` confirms adapter
handoff. Google receipt must be verified using GTM Preview or GA4 DebugView.

Development builds, localhost pages, and non-website channels such as `demo` and
`playground` are excluded. The backend publishes disabled analytics for preview
sessions. Tracking remains disabled for unsupported configuration versions, missing
installation IDs, and unavailable widget entitlements. Guided verification runs on an installed website using its explicitly published
destination; it does not override these exclusions. Use a dedicated test destination
where possible, since production testing can affect Google reports.

## Verification

The regression suite exercises the real React and standalone entry points, separate
consent, no backfill, competing IndexedDB claims, native history/replay exclusion,
privacy allowlists, blocked Google scripts, existing Google tags, and revocation
during loading. `fake-indexeddb` is a development-only dependency used to test the
transactional ledger. Tests send no events to Google.

```bash
npm run typecheck
npm test
npm run build
```

Publish the updated widget distribution before enabling it on production websites.
Use the portal’s **Verify website tracking** checklist to check the complete host
CMP, widget, GTM, and GA4 flow. Start the check, reload the installed website, test
consent denial and grant, then perform each selected interaction. Under Developer
diagnostics, copy the read-only snippet and run it on the installed website. Paste
the returned report into the portal; only event names/statuses are exported. For
multiple standalone widgets, substitute the correct instance for window.AkilioWidget.

Reports remain in browser memory and are not uploaded. Local dispatch does not
prove Google receipt. Use GTM Preview / Tag Assistant, then confirm every selected
event and widget ID in GA4 DebugView. The final portal confirmation is manual and
lasts only for that check. The portal does not have access to Google reports.
Use Tag Assistant to enable session debug mode rather than adding a permanent
production debug setting. No script changes analytics consent or emits synthetic
events. Localhost and previews remain excluded.

## References

- [Google tag configuration and event routing](https://developers.google.com/tag-platform/gtagjs/configure)
- [GTM data layer](https://developers.google.com/tag-platform/tag-manager/datalayer)
- [Google Consent Mode](https://developers.google.com/tag-platform/security/guides/consent)

## Release candidate 1.2.0

After building, run `npm run validate:release` to check version/lock metadata,
loader target, manifest checksum and size, compatibility bundle, exported types,
ESM/CommonJS server imports and npm package contents. This does not publish anything
or verify Google receipt. Use the portal repository’s
`docs/WEBSITE_ANALYTICS_RELEASE_VALIDATION.md` for qualification results, remaining
baseline gates, deployment order and rollback. Publish 1.2.0 as a new immutable
release; do not overwrite 1.1.1.
