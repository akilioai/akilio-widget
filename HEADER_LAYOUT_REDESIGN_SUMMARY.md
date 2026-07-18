# Header Layout Redesign

## Goal

Give the assistant description more horizontal space without changing the overall visual identity of the widget.

## Previous structure

The header used three horizontal columns:

```text
Logo | Title and description | Actions
```

Because the actions occupied a separate column, the description was constrained to a narrow area.

## New structure

The header now uses two horizontal columns:

```text
Logo | Content
```

The content column contains:

```text
First row: Title, online status, actions
Second row: Description
```

## Implementation

Updated `src/components/ChatPanel.tsx` with these layout elements:

- `akilio-header-content`
- `akilio-header-topline`
- `akilio-header-title`
- `akilio-header-actions`
- `akilio-header-description`

Updated `src/styles.css` to:

- Align the logo with the top of the content.
- Keep action buttons on the title row.
- Allow the description to use the full width beneath the title and actions.
- Preserve title truncation and non-shrinking action buttons.
- Increase the description clamp from two to three lines.
- Preserve dark-mode and system-theme colors.

## Distribution

The React ESM, UMD, and vanilla bundles were rebuilt so the `dist/` directory already contains the new header.

## Validation

The following commands completed successfully:

```bash
npm run typecheck
npm run build
```
