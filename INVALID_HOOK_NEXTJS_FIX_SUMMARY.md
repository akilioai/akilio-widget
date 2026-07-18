# Next.js invalid hook call fix

## Root cause

The distributed React entry was not marked with the Next.js `"use client"` directive. In the App Router, Next.js could therefore include the widget in the server-component graph and evaluate its hook-based component while React had no client hook dispatcher, producing `Cannot read properties of null (reading 'useMemo')` and `Invalid hook call`.

## Changes

- Added `'use client';` to `src/index.ts`, `src/AkilioWidget.tsx`, and `src/vanilla.tsx`.
- Added a Rollup output banner so Vite preserves `"use client"` in `dist/index.min.js` and the CommonJS bundle.
- Kept `react`, `react-dom`, and all React subpath imports external so the host application provides the single React instance.
- Tightened supported peer versions to React 18.2 or React 19.
- Updated the package version to `0.3.4`.

## Next.js usage

The widget can now be imported directly from a Client Component. For maximum isolation, a small client wrapper is still recommended:

```tsx
'use client';

import { AkilioWidget } from '@hachther/akilio-widget';
import '@hachther/akilio-widget/style.css';

export function AkilioAssistant() {
  return <AkilioWidget projectKey="..." apiBaseUrl="..." />;
}
```

Do not install or bundle a second React copy inside the consuming application. When testing a local package, prefer `npm pack` and install the generated tarball rather than `npm link`, because symlinked packages can resolve their own development React installation.
