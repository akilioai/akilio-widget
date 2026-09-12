import type { AkilioLanguagePack, AkilioTranslations } from '../types';
import { en } from './en';
import { fr } from './fr';

// Add an import and entry here to ship another built-in language.
const builtInLanguages: AkilioTranslations = { en, fr };

export function normalizeLocale(locale = 'en'): string {
  return locale.trim().replace(/_/g, '-').toLowerCase() || 'en';
}

export function resolveLanguagePack(
  locale = 'en',
  translations: AkilioTranslations = {}
): AkilioLanguagePack {
  const normalized = normalizeLocale(locale);
  const custom = Object.fromEntries(
    Object.entries(translations).map(([key, value]) => [
      normalizeLocale(key),
      value,
    ])
  );
  const parts = normalized.split('-');
  // Least specific first: English → language → script → region.
  const chain = [
    ...new Set([
      'en',
      ...parts.map((_, index) => parts.slice(0, index + 1).join('-')),
    ]),
  ];
  const result: AkilioLanguagePack = {
    direction: /^(ar|fa|he|ur|ps|sd|ug|yi)(-|$)/.test(normalized)
      ? 'rtl'
      : 'ltr',
    messages: { ...en.messages, suggestions: [...en.messages.suggestions] },
    whiteLabel: { ...en.whiteLabel },
  };
  for (const key of chain) {
    for (const pack of [builtInLanguages[key], custom[key]]) {
      if (!pack) continue;
      // English is a text fallback; its direction must not override an RTL request.
      if (
        pack.direction &&
        (key !== 'en' || normalized === 'en' || normalized.startsWith('en-'))
      )
        result.direction = pack.direction;
      for (const [name, value] of Object.entries(pack.messages || {})) {
        if (value !== undefined)
          Object.assign(result.messages, { [name]: value });
      }
      for (const [name, value] of Object.entries(pack.whiteLabel || {})) {
        if (value !== undefined)
          Object.assign(result.whiteLabel, { [name]: value });
      }
    }
  }
  result.messages.suggestions = [...result.messages.suggestions];
  return result;
}
