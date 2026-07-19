# Floating chat popover

## Change

`floating` mode now opens a compact chat interface immediately above the
floating launcher. It no longer opens a full-height side drawer or adds a page
overlay.

The other modes keep their existing responsibilities:

- `side-panel`: full-height desktop panel.
- `drawer`: full-height overlay drawer.
- `inline`: chat embedded in the host layout.
- `hybrid`: side panel on desktop and drawer on smaller screens.

## Responsive behavior

The floating chat is capped at 400px wide and 650px tall on desktop. On small
screens it preserves 14px page margins and stays above the launcher, while its
height adapts to the available viewport and safe-area inset.

The popup uses a short scale-and-rise transition with hidden pointer events
while closed, so it cannot intercept clicks on the host page.
