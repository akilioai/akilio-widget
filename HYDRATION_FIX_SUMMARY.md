# Next.js hydration fix

## Root cause

`AkilioWidget` initialized `systemColorMode` by reading `window.matchMedia()` during the browser's first render. The server cannot read that preference and rendered light mode. On browsers using dark mode, hydration immediately rendered dark mode instead.

The color-mode button therefore differed:

- Server: `MoonIcon` (path only)
- First client render: `SunIcon` (contains a `<circle>`)

React reported that the server HTML did not contain a matching `<circle>` and aborted hydration.

## Fix

The initial `systemColorMode` is now always `light` on both server and client. The existing `useEffect` reads `prefers-color-scheme` immediately after hydration and updates the widget normally.

This keeps SSR deterministic while preserving system-theme support.

## Integration

The package can now be rendered normally from a Next.js Client Component. A dynamic import with `ssr: false` is no longer required as a workaround.
