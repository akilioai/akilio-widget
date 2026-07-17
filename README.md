# Akilio React Widget

Standalone frontend widget for the Akilio Django SaaS backend.

It supports two integration modes:

```txt
1. React package integration
2. Vanilla JavaScript / script-tag integration
```

Backend endpoints expected:

```txt
GET  /api/v1/projects/{project_key}/config/
POST /api/v1/chat/
GET  /api/v1/conversations/{conversation_id}/?project_key=ask_pk_xxx
POST /api/v1/messages/{message_id}/feedback/
```

## Features

```txt
- Hybrid UX: persistent right panel on desktop, drawer overlay on mobile/tablet
- Public project config loading from backend
- Chat endpoint integration
- Backend conversation ID persistence
- Optional server history sync
- LocalStorage message history
- Answer feedback: useful / not useful
- Source/citation display
- Markdown rendering with syntax highlighting
- Brand/theme config from backend Project.theme_config
- Optional local copy/theme overrides
- Driver.js app tour
- Minified production build
- React package build
- Vanilla JS / script-tag build
- No Next.js dependency
- No Tailwind dependency in the package CSS
```

## Install for development

```bash
npm install
cp .env.example .env
npm run dev
```

Then open the Vite URL and make sure your backend is running.

## Build

```bash
npm run build
```

This generates minified outputs:

```txt
dist/index.min.js              # React ESM package build
dist/index.umd.min.cjs         # React UMD package build
dist/index.d.ts                # TypeScript declarations
dist/style.css                 # CSS for React package consumers
dist/akilio-widget.min.js       # Vanilla JS browser build with CSS injected at runtime
```

The package build is minified through Vite/esbuild:

```ts
build: {
  minify: 'esbuild',
  cssMinify: true,
  sourcemap: false
}
```

## React usage

```tsx
import { EjibuWidget } from '@hachther/akilio-widget'
import '@hachther/akilio-widget/style.css'

export function App() {
  return (
    <>
      <YourWebsite />

      <EjibuWidget
        apiBaseUrl="https://assist.hachther.com"
        projectKey="ask_pk_xxx"
        locale="en"
        mode="hybrid"
      />
    </>
  )
}
```

## React usage with page context

```tsx
<EjibuWidget
  apiBaseUrl="https://assist.hachther.com"
  projectKey="ask_pk_xxx"
  locale="fr"
  channel="website"
  audience="visitor"
  pageContext={() => ({
    url: window.location.href,
    title: document.title,
    productArea: 'public-website',
  })}
/>
```

The widget sends this backend request:

```json
{
  "project_key": "ask_pk_xxx",
  "conversation_id": "optional-existing-id",
  "message": "How can I volunteer?",
  "locale": "fr",
  "channel": "website",
  "audience": "visitor",
  "page": {
    "url": "https://example.org/volunteer",
    "title": "Volunteer"
  }
}
```

## Vanilla JavaScript integration

Use this for WordPress, static HTML, Webflow, plain PHP/Laravel templates, or any website that does not use React.

After building, upload this file to your CDN or public assets:

```txt
dist/akilio-widget.min.js
```

Then add this before `</body>`:

```html
<script
  data-akilio-widget
  src="https://cdn.hachther.com/akilio/akilio-widget.min.js"
  data-api-base-url="https://assist.hachther.com"
  data-project-key="ask_pk_xxx"
  data-locale="fr"
  data-mode="hybrid"
  data-channel="website"
  data-audience="visitor"
  data-enable-tour="true">
</script>
```

The vanilla build bundles React, ReactDOM, Markdown rendering, syntax highlighting, Driver.js, and the widget CSS. The CSS is injected automatically at runtime, so the host website does not need to load `style.css` separately.

## Vanilla JavaScript options

Supported script attributes:

```txt
data-api-base-url="https://assist.hachther.com"      required
data-project-key="ask_pk_xxx"                       required
data-locale="fr"                                    optional, default: html lang or en
data-mode="hybrid"                                  optional: hybrid | side-panel | drawer
data-default-open="false"                           optional
data-persist-open-state="true"                      optional
data-enable-tour="true"                             optional
data-enable-local-history="true"                    optional
data-enable-server-history-sync="true"              optional
data-anonymous-id="visitor-123"                     optional
data-external-user-id="user-123"                    optional
data-channel="website"                              optional
data-audience="visitor"                             optional
data-product-area="public-website"                  optional
data-theme='{"primary":"#0891b2","radius":"22px"}' optional JSON
```

Boolean values can be:

```txt
true, false, 1, 0, yes, no, on, off
```

## Manual vanilla mounting

Disable automatic initialization:

```html
<script src="https://cdn.hachther.com/akilio/akilio-widget.min.js" data-auto-init="false"></script>
```

Then mount manually:

```html
<div id="akilio-root"></div>

<script>
  window.Ejibu.mount({
    target: '#akilio-root',
    apiBaseUrl: 'https://assist.hachther.com',
    projectKey: 'ask_pk_xxx',
    locale: 'en',
    mode: 'hybrid',
    channel: 'website',
    audience: 'visitor',
    pageContext: function () {
      return {
        url: window.location.href,
        title: document.title,
        productArea: 'public-website'
      }
    },
    theme: {
      primary: '#0891b2',
      accent: '#2563eb',
      radius: '22px',
      launcherLabel: 'Ask Akilio'
    }
  })
</script>
```

The returned instance can be destroyed:

```js
const instance = window.Ejibu.mount({
  apiBaseUrl: 'https://assist.hachther.com',
  projectKey: 'ask_pk_xxx'
})

instance.destroy()
```

Or globally:

```js
window.Ejibu.destroy(instance.id)
window.Ejibu.destroyAll()
```

## WordPress integration

For a quick WordPress pilot, inject the script through a header/footer scripts plugin or the theme footer:

```html
<script
  data-akilio-widget
  src="https://cdn.hachther.com/akilio/akilio-widget.min.js"
  data-api-base-url="https://assist.hachther.com"
  data-project-key="ask_pk_obnl_xxx"
  data-locale="fr"
  data-mode="hybrid"
  data-channel="website"
  data-audience="visitor">
</script>
```

For production, a small WordPress plugin should expose these fields in the admin:

```txt
- Project key
- API base URL
- Language
- Widget mode
- Theme color
- Enable/disable tour
```

## Theme config from backend

The Django backend `Project.theme_config` can contain:

```json
{
  "primary": "#0891b2",
  "accent": "#2563eb",
  "primaryForeground": "#ffffff",
  "radius": "22px",
  "panelWidth": 440,
  "zIndex": 2147483000,
  "launcherLabel": "Ask Akilio"
}
```

You can also override locally in React:

```tsx
<EjibuWidget
  apiBaseUrl="https://assist.hachther.com"
  projectKey="ask_pk_xxx"
  theme={{
    primary: '#16a34a',
    accent: '#0f766e',
    launcherLabel: 'Ask our assistant',
  }}
/>
```

Or in vanilla JS:

```html
<script
  data-akilio-widget
  src="https://cdn.hachther.com/akilio/akilio-widget.min.js"
  data-api-base-url="https://assist.hachther.com"
  data-project-key="ask_pk_xxx"
  data-theme='{"primary":"#16a34a","accent":"#0f766e","launcherLabel":"Ask us"}'>
</script>
```

## Feedback endpoint

When a user clicks useful / not useful, the widget calls:

```http
POST /api/v1/messages/{message_id}/feedback/
```

Body:

```json
{
  "project_key": "ask_pk_xxx",
  "rating": "up",
  "comment": "",
  "metadata": {
    "conversation_id": "...",
    "locale": "en",
    "page": {
      "url": "https://...",
      "title": "..."
    }
  }
}
```

## Backend CORS / allowed domains

The backend validates the request origin against the project allowed domains. For local dev, add the Vite dev origin/domain to your Akilio project configuration.

Example origins/domains to allow during development:

```txt
localhost:5173
127.0.0.1:5173
```

For a production vanilla integration, add the website domain, for example:

```txt
example.org
www.example.org
```

## Fix: `ReferenceError: Can\'t find variable: process`

The vanilla bundle is built with browser-safe replacements for Node globals:

```ts
define: {
  'process.env.NODE_ENV': '"production"',
  'process.env': '{"NODE_ENV":"production"}',
  process: '{"env":{"NODE_ENV":"production"}}',
  global: 'globalThis',
}
```

If you see this error after deploying `akilio-widget.min.js`, rebuild and redeploy the latest file from `dist/akilio-widget.min.js`. Also clear CDN/browser cache, because the old bundle may still be served.

```bash
npm run build
grep -n "process.env" dist/akilio-widget.min.js || true
grep -n "process" dist/akilio-widget.min.js | head || true
```

For a plain HTML site, do not load the React library build. Use only:

```html
<script
  data-akilio-widget
  src="https://cdn.akilio.ai/akilio/v1/akilio-widget.min.js"
  data-api-base-url="https://api.akilio.ai"
  data-project-key="ask_pk_xxx"
  data-locale="fr">
</script>
```
