## 0.3.3

- Made the React package safe to import during Next.js server rendering.
- Deferred `driver.js` loading until the browser-only tour effect runs.
- Added Next.js App Router integration guidance.

## 0.3.2

- Removed the native square focus outline from the composer textarea.
- Preserved an accessible focus indication on the rounded composer container.

## 0.3.1

- Replaced the generic sparkle branding with the official Akilio mark and wordmark.
- Uses the compact mark in the floating launcher and empty state.
- Uses the long wordmark in the chat header.
- Added transparent, optimized logo assets for light and dark widget surfaces.

## 0.2.1

- Fixed dark-mode textarea text and caret contrast.
- Added a persistent, accessible manual light/dark theme toggle.
- Fixed native `fetch` receiver binding to prevent `Illegal invocation`.

# Changelog

## Unreleased

- Keep contextual-prompt focus styling on the rounded container instead of the
  inner text input.
- Add an opt-in page-end contextual question prompt for documentation pages;
  submissions open the main chat and use the existing authenticated stream.
- Show a per-message loading indicator while feedback is being submitted,
  prevent duplicate votes, and restore feedback controls after failures.
- Anchor floating panels above the bottom-left launcher when that position is
  selected.
- Add bottom-left and vertical right-middle launcher positions. The
  right-middle edge tab opens a full-height desktop drawer and falls back to
  the compact mobile launcher on small screens.
- Add an opt-in, dependency-free final-response notification chime with a
  configurable volume and standalone data attributes.
- Read public runtime chat capabilities and expose supported widget intent
  actions, including an explicit, requirement-aware `summarize_page` action.
- Added a dependency-free, one-time launcher coachmark using the existing `enableTour` option.
- Added coachmark delay/version controls, persistent dismissal, Escape handling, and manual replay via `akilio:start-tour`.
- Moved non-inline Shadow DOM widgets into the browser top layer with a maximum-z fallback.
- Prevented host-site overlays from covering the widget when its composer receives focus.
- Updated the default primary and interactive colors to the Akilio palette.
- Added a subtle “Powered by Akilio” footer for projects requiring branding.
- Added support for the public configuration `widget_policy`.
- Enforced project availability, server-effective assistant mode, commerce availability, and branding treatment.
- Added `showAkilioBranding` and `data-show-akilio-branding` for removable-branding projects.
- Added a bounded auto-resizing message composer.
- Added policy and composer auto-resize acceptance coverage.
- Added the frozen `window.AkilioWidget` integration API for direct widget control.
- Added draft setting, progressive typing, cancellation, submission, ask, reset, and safe state methods.
- Added stable public error codes and browser lifecycle events.
- Added automatic synchronous chat fallback for unsupported SSE endpoints.
- Prevented duplicate standalone auto-initialization when the script is loaded repeatedly.
- Added automated public API, typing cancellation, busy, SSE completion, fallback, event-order, and reset tests.
- Added authenticated POST-based SSE chat streaming with token refresh.
- Added status, conversation, answer delta, final, error, and done event handling.
- Added progressive answers without persisting every intermediate delta.
- Moved SSE progress into a transient assistant activity message while keeping the header title static.
- Added `streaming` and `data-streaming` compatibility controls.
- Isolated React and standalone widget rendering in Shadow DOM by default.
- Added `shadow`, `scoped`, and `none` style-isolation modes.
- Kept guided-tour targeting and styles working across the shadow boundary.
- Preserved the compatibility stylesheet export for normal-DOM integrations.

## 0.2.0

- Added floating, inline, side-panel, drawer, and hybrid presentation modes.
- Added Bearer token, asynchronous token provider, API key, custom headers, and cookie credential authentication options.
- Added configurable privacy notice, privacy link, persisted consent, and consent metadata on chat requests.
- Added light, dark, and system color modes.
- Added mobile safe-area layouts, focus-visible states, live regions, labels, and reduced-motion behavior.
- Isolated composer state and memoized message/Markdown rendering to prevent input latency as history grows.
- Corrected package output names to match package exports.
- Retained project title, placeholder, starter questions, theme settings, citations, feedback, and local/server history support.

## 0.3.0 - Widget bearer authentication

- Automatically requests a short-lived widget token from `POST /api/v1/projects/{public_key}/widget-token/`.
- Creates and persists a stable browser subject when no `anonymousId` or `externalUserId` is supplied.
- Uses the issued bearer token for chat, conversation retrieval/deletion, and feedback.
- Tracks `expires_in` and refreshes the token before expiration.
- Deduplicates concurrent token requests.
- Retries an authenticated request once with a fresh token after HTTP 401.
- Stores short-lived tokens in `sessionStorage`, with an in-memory fallback when storage is unavailable.
- Preserves host-managed `accessToken` and `getAccessToken` overrides.

## 0.4.0 — Ecommerce responses

- Added typed support for `ChatResponse.commerce`.
- Added responsive product cards with image, vendor, variant, stock status, price and compare-at price.
- Added dark-mode and mobile product layouts.
- Persisted commerce payloads in local message history.
- Restored commerce payloads from server message metadata when supplied.
- Added authenticated commerce event tracking when a product card is opened.
- Added `onProductClick` for host application integration.

## 0.5.0

- Added the `assistantMode` React/vanilla option and forwards it to `/api/v1/chat/` as `assistant_mode`.
- Added typed support for `auto`, `general`, `knowledge`, `ecommerce`, and `hybrid` assistant modes.
- Added response-level suggestion chips below assistant messages.
- Suggestion clicks submit the selected text as the next chat message.
- Suggestions persist in local history and are restored from server message metadata or `structured_content` when available.
- Added accessible light/dark styling for follow-up suggestion controls.

## 0.6.6
- Point the api on version v1
