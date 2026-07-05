# eJibu React Widget

Standalone React frontend package for the eJibu Django SaaS backend.

It is designed to work with the backend endpoints generated in the eJibu Django project:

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

## Basic usage

```tsx
import { EjibuWidget } from '@hachther/ejibu-widget'
import '@hachther/ejibu-widget/dist/style.css'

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

## Usage with page context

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
  "launcherLabel": "Ask eJibu"
}
```

You can also override locally:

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

## Build package

```bash
npm run build
```

Output:

```txt
dist/index.js
dist/index.umd.cjs
dist/index.d.ts
dist/style.css
```

## Backend CORS / allowed domains

The backend validates the request origin against the project allowed domains. For local dev, add the Vite dev origin/domain to your eJibu project configuration.

Example origins/domains to allow during development:

```txt
localhost:5173
127.0.0.1:5173
```
