# Changelog

All notable changes to the Akilio widget are documented here.

## 2.0.1 — 2026-12-30

### Security and privacy

- Page addresses and referrers no longer include private query parameters,
  logins, or token fragments. Only parameters that identify a page or product,
  such as `p`, `page_id`, `product_id`, and `variant`, are sent.
- Images in answers are shown as links instead of loading from other websites.
- Script-tag installations follow the workspace consent setting when
  `data-require-consent` is absent.

### Accessibility

- Opening the chat moves the focus into it, closing returns the focus, and a
  chat that is open on page load no longer takes the focus from the page.
- Escape closes a cart confirmation, then the cart, then the chat. The focus
  stays in the cart after confirming, cancelling, or removing a line.
- Screen readers announce each finished reply once and name the author of every
  message. Suggestion groups and untitled sources are now translated.
- Text is at least 12px, except the cart count, and shopping controls are larger.
- The consent reminder and its review button are visible on phones.

### Changed

- Clearing the chat and forgetting the identity ask for confirmation first.
- Links in answers open in a new tab, so the chat stays open.
- `[source N]` markers are buttons that open the matching source. They are
  numbered like the visible source list; markers without a source are removed.

### Fixed

- Suggested questions chosen before consent are sent once consent is given.
- Sending a message scrolls the conversation back to the latest message.
- Wide tables in answers scroll instead of squeezing their columns.
- Web addresses inside code samples are no longer rewritten.
- Server error pages and technical messages are replaced by the localized error
  message. Explanations written by the API are still shown.
- The title and close button stay visible on narrow phones and in short windows.
- Text, icons, and links stay readable with any hex or `rgb()` brand color. A
  configured foreground or hover color is replaced when it is too hard to read.

## 2.0.0 — 2026-11-27

### Breaking changes

- `projectKey` and `data-project-key` are replaced by `widgetKey` and
  `data-widget-key`. Copy the widget's public key from **Portal → Widget** and
  update each embed before upgrading the package or the standalone loader.

### Added

- Added **Forget my identity** in the chat and `forgetIdentity()` in the browser
  API. Clearing the chat history now keeps the visitor's verification.
- Added a button in the chat header to ask for a person.
- Added a six-digit code input for identity verification.

### Changed

- Improved the layout and keyboard focus of action confirmations and the style
  of conversation recaps.
- The chat panel manages focus and closes with Escape.

### Fixed

- Completed external actions no longer fail when the response has no tool
  details.
- Support controls reset when the conversation changes.

## 1.2.0 — 2026-11-08

### Added

- Added live conversations with a team member inside the chat, including a
  contact form, message history, reconnection, and a way to cancel the request.
- Added browser notifications for replies. They need
  `akilio-support-push.js` on the host website.
- Added Google Analytics and Google Tag Manager events, sent only after the host
  website reports analytics consent.

### Changed

- Messages are grouped by author and show their time.

## 1.1.1 — 2026-10-21

### Fixed

- A question sent to a conversation that no longer exists is sent once more in a
  new conversation. Confirmations are never repeated automatically.
- An open chat keeps its visitor identity when its access token is renewed.

## 1.1.0 — 2026-10-18

### Added

- Added confirmation of external actions before they run.
- Added support for several widget installations, with layout, launcher, tour,
  sound, and prompt settings managed in the portal.
- Clarification answers can resume an external action.

## 1.0.3 — 2026-10-06

- Added email verification for visitors.
- Refresh the current cart when customers return from checkout, regain browser focus, or reopen a visible page. Refresh every 15 seconds while a cart is open.
- Clear paid carts, retain cart state during temporary network errors, deduplicate requests, and ignore responses from a previous workspace.

## 1.0.2 — 2026-10-03

- Added voice messages with recording, preview, and transcription, when the
  workspace plan includes audio.
- Added variant selection and direct add-to-cart on product cards, including the
  Shopify storefront cart.
- Added branding from the workspace's business profile.

## 1.0.0 — 2026-09-23

### Added

- Added built-in English and French language packs and custom translations.
- Added human handoff: contact requests are sent to the team with a conversation
  summary, and the widget shows their delivery status.
- Added a detailed product view with variants and specifications, clarification
  questions, and confirmation before an assistant action runs.
- Added page summaries offered to engaged readers and a conversation recap.
- Added `startConversation`, section prompts, text-selection prompts, and inline
  decision cards to start a chat from page content.
- Added the adaptive launcher, business logos, and widget analytics events.
- Added chat history storage in IndexedDB, with local storage as a fallback.
- Added the updated `AkilioCommercePublicResponse` presentation inside assistant
  messages, including separate matched and suggested products, capability-aware
  layouts, trusted commerce actions, and confirmation-gated idempotent cart
  creation/addition.
- Refined commerce actions with product-aware labels, dedicated cart and compare
  icons, stronger primary/secondary hierarchy, inline product confirmation,
  progress feedback, and compact success states.
- Moved product-targeted commerce actions into their matching product card;
  variant-specific cart actions appear only for the selected variant.
- Added current-cart synchronization through `GET /commerce/cart/current/`, a
  compact header cart panel with backend-supplied checkout links, and automatic
  refresh when a chat response includes `cart_state`.

### Changed

- Installations are addressed as workspaces instead of projects in API requests.
- Rate-limited requests show a retry message and wait before sending again.

## 0.7.0 — 2026-08-29

### Added

- Added `npm run deploy:r2` to validate, build, and publish the vanilla CDN
  assets directly to Cloudflare R2 with release-appropriate cache metadata.
- Added a stable vanilla `loader.js`, immutable versioned release bundles, a
  deployment manifest with SHA-256 metadata, generated Cloudflare Pages cache
  headers, and `akilio:loader-ready`/`akilio:loader-error` events.
- Added capability-driven support for the public `contact` intent, including
  direct contact-option links and authenticated, consent-aware contact request
  forms returned by chat actions.
- Added an opt-in page-end contextual question prompt for documentation pages.
  It appears near the document end, includes the current page context, and
  opens the main authenticated streaming conversation when submitted.
- Added contextual-prompt controls for trigger distance, placeholder text, and
  dismissal in React and standalone integrations.
- Added an opt-in, dependency-free final-response notification chime with a
  configurable volume and standalone data attributes.
- Added `bottom-left` and vertical `right-middle` launcher positions. The
  right-middle launcher opens a full-height desktop drawer and falls back to
  the compact bottom launcher on smaller screens.
- Added capability-driven chat actions from public `capabilities.chat`
  configuration, including an explicit, requirement-aware `summarize_page`
  action.

### Changed

- Vanilla embeds can retain one permanent loader URL while new package versions
  resolve to unique immutable release URLs; the legacy unversioned bundle
  remains available for compatibility.
- Redesigned contact-option cards with equal heights, top-left labels, and
  bottom-right contact values in a compact layout.
- Refined the contact-request form layout into full-width name and message
  rows with paired email/phone and contact-method/time rows; aligned select and
  input sizing and removed the duplicate input focus outline.
- Feedback controls now show a per-message sending indicator, disable duplicate
  votes while a request is active, confirm successful ratings, and recover for
  retry after failure.
- Floating chat panels now anchor above the bottom-left launcher when that
  position is selected, including mobile spacing and animation origin.
- Contextual-prompt focus styling now appears on the complete rounded container
  instead of the inner input.

### Validation

- Expanded automated coverage for contextual prompts, feedback progress,
  launcher positions, capability actions, widget policy, auto-resizing input,
  browser control, typing cancellation, busy handling, SSE completion,
  synchronous fallback, lifecycle event ordering, and reset behavior.

## 0.6.6 — 2026-08-13

- Updated the default public API base URL to version `v1`.

## 0.6.4 — 2026-07-30

### Added

- Added a dependency-free, one-time launcher coachmark through `enableTour`,
  including delay and version controls, persistent dismissal, Escape handling,
  and manual replay through `akilio:start-tour`.

## 0.6.1 — 2026-07-23

### Changed

- Non-inline Shadow DOM widgets use the browser top layer when supported, with
  a maximum-z fallback to prevent host overlays from covering the widget.

### Fixed

- Prevented host-site overlays from covering the widget when the composer
  receives focus.

## 0.6.0 — 2026-07-23

### Added

- Added the frozen `window.AkilioWidget` browser API with open, close, draft,
  progressive typing, cancellation, submission, ask, reset, and safe-state
  methods.
- Added stable public API error codes and widget lifecycle events.
- Added authenticated POST-based SSE streaming with status, conversation,
  answer delta, final, error, and done event handling.
- Added automatic synchronous chat fallback when the SSE endpoint is not
  supported.
- Added support for public `widget_policy`, including project availability,
  effective assistant mode, commerce availability, and branding enforcement.
- Added `showAkilioBranding` and `data-show-akilio-branding` for projects where
  branding is removable.
- Added a compact “Powered by Akilio” footer when branding is required.
- Added a bounded, auto-resizing message composer.

### Changed

- SSE progress is displayed as transient assistant activity while the header
  title remains static.
- Progressive answer deltas are transient and are not individually persisted.
- The default primary and interactive colors now use the Akilio palette.
- React and standalone rendering use Shadow DOM style isolation by default,
  with `shadow`, `scoped`, and `none` compatibility modes.
- Guided-tour targeting, overlay behavior, and styles remain inside the widget
  isolation boundary.

### Fixed

- Prevented duplicate standalone initialization when a script is loaded more
  than once.
- Preserved the normal-DOM compatibility stylesheet export.

## 0.5.0

- Added the `assistantMode` React and standalone option and forwarded it to the
  chat endpoint as `assistant_mode`.
- Added typed support for `auto`, `general`, `knowledge`, `ecommerce`, and
  `hybrid` assistant modes.
- Added response-level suggestion chips below assistant messages.
- Suggestion clicks submit the selected text as the next chat message.
- Persisted suggestions in local history and restored them from server message
  metadata or `structured_content` when available.
- Added accessible light- and dark-mode styling for follow-up suggestions.

## 0.4.0 — Ecommerce responses

- Added typed support for `ChatResponse.commerce`.
- Added responsive product cards with image, vendor, variant, stock status,
  price, and compare-at price.
- Added dark-mode and mobile product layouts.
- Persisted commerce payloads in local message history.
- Restored commerce payloads from server message metadata when supplied.
- Added authenticated commerce event tracking when a product card is opened.
- Added `onProductClick` for host application integration.

## 0.3.3

- Made the React package safe to import during Next.js server rendering.
- Deferred `driver.js` loading until the browser-only tour effect runs.
- Added Next.js App Router integration guidance.

## 0.3.2

- Removed the native square focus outline from the composer textarea.
- Preserved an accessible focus indication on the rounded composer container.

## 0.3.1

- Replaced the generic sparkle branding with the official Akilio mark and
  wordmark.
- Used the compact mark in the floating launcher and empty state.
- Used the long wordmark in the chat header.
- Added transparent, optimized logo assets for light and dark widget surfaces.

## 0.3.0 — Widget bearer authentication

- Automatically requests a short-lived widget token from
  `POST /api/v1/projects/{public_key}/widget-token/`.
- Creates and persists a stable browser subject when no `anonymousId` or
  `externalUserId` is supplied.
- Uses the issued bearer token for chat, conversation retrieval, deletion, and
  feedback.
- Tracks `expires_in` and refreshes the token before expiration.
- Deduplicates concurrent token requests.
- Retries an authenticated request once with a fresh token after HTTP 401.
- Stores short-lived tokens in `sessionStorage`, with an in-memory fallback
  when storage is unavailable.
- Preserves host-managed `accessToken` and `getAccessToken` overrides.

## 0.2.1

- Fixed dark-mode textarea text and caret contrast.
- Added a persistent, accessible manual light/dark theme toggle.
- Fixed the native `fetch` receiver binding to prevent `Illegal invocation`.

## 0.2.0

- Added floating, inline, side-panel, drawer, and hybrid presentation modes.
- Added Bearer token, asynchronous token provider, API key, custom headers, and
  cookie credential authentication options.
- Added configurable privacy notice, privacy link, persisted consent, and
  consent metadata on chat requests.
- Added light, dark, and system color modes.
- Added mobile safe-area layouts, focus-visible states, live regions, labels,
  and reduced-motion behavior.
- Isolated composer state and memoized message and Markdown rendering to
  prevent input latency as history grows.
- Corrected package output names to match package exports.
- Retained project title, placeholder, starter questions, theme settings,
  citations, feedback, and local/server history support.
