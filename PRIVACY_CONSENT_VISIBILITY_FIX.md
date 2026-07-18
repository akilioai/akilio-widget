# Privacy consent visibility fix

## Problem

The privacy block was rendered whenever a privacy notice or required-consent setting existed. The stored value only represented accepted (`true`) or empty, so rejecting or unchecking consent was indistinguishable from not having made a decision. As a result, the privacy block remained visible permanently.

## Fix

Consent is now represented internally by three states:

- `pending`
- `accepted`
- `rejected`

The decision is persisted in local storage under the existing versioned consent key. Legacy stored `true` values are treated as accepted.

The full privacy panel renders only while the decision is `pending`. Selecting either Accept or Decline hides it immediately and across reloads.

When consent is required and the visitor declines:

- the composer stays disabled;
- the full privacy panel stays hidden;
- a compact **Review privacy choice** action lets the visitor reopen the prompt and accept later.

When consent is optional, declining hides the notice without disabling the composer.

## Updated files

- `src/AkilioWidget.tsx`
- `src/components/ChatPanel.tsx`
- `src/lib/copy.ts`
- `src/types.ts`
- `src/styles.css`
- rebuilt `dist/` artifacts

## Validation

- TypeScript type check passed.
- React library build passed.
- Vanilla widget build passed.
