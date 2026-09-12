import { describe, expect, it } from 'vitest';
import { resolveCopy } from '../lib/copy';
import { en } from './en';
import { fr } from './fr';
import { resolveLanguagePack } from './index';

describe('language packs', () => {
  it('keeps built-in dictionaries complete and preserves interpolation tokens', () => {
    expect(Object.keys(fr.messages).sort()).toEqual(
      Object.keys(en.messages).sort()
    );
    for (const key of Object.keys(
      en.messages
    ) as (keyof typeof en.messages)[]) {
      const source = en.messages[key];
      const target = fr.messages[key];
      if (typeof source === 'string' && typeof target === 'string') {
        expect(target.match(/\{\w+\}/g) || []).toEqual(
          source.match(/\{\w+\}/g) || []
        );
      }
    }
  });
  it('merges regional dictionaries without losing parent and English fallbacks', () => {
    const pack = resolveLanguagePack(' FR_ca ', {
      fr: { messages: { submit: 'Transmettre' } },
      'fr-CA': { messages: { title: 'Assistant Québec', submit: undefined } },
    });
    expect(pack.messages.title).toBe('Assistant Québec');
    expect(pack.messages.submit).toBe('Transmettre');
    expect(pack.messages.close).toBe('Fermer');
    expect(resolveLanguagePack('zz').messages.submit).toBe('Send');
  });
  it('supports custom languages, scripts, directions, and white-label wording', () => {
    const translations = {
      zz: {
        direction: 'rtl' as const,
        messages: { title: 'Custom' },
        whiteLabel: { title: 'Neutral' },
      },
      'zz-Arab': { messages: { submit: 'Script submit' } },
    };
    expect(resolveLanguagePack('zz-Arab-XY', translations).direction).toBe(
      'rtl'
    );
    expect(
      resolveLanguagePack('zz-Arab-XY', translations).messages.submit
    ).toBe('Script submit');
    expect(
      resolveCopy({ locale: 'zz', translations, hideBranding: true }).title
    ).toBe('Neutral');
    expect(resolveLanguagePack('ar-EG').direction).toBe('rtl');
    expect(resolveLanguagePack('fr').direction).toBe('ltr');
  });
  it('keeps instance overrides highest priority and dictionaries isolated', () => {
    expect(
      resolveCopy({
        locale: 'fr',
        translations: { fr: { messages: { title: 'Dictionary' } } },
        overrides: { title: 'Instance' },
      }).title
    ).toBe('Instance');
    const pack = resolveLanguagePack('en');
    pack.messages.suggestions.push('Mutation');
    pack.messages.title = 'Changed';
    expect(resolveLanguagePack('en').messages.title).toBe('Ask Akilio');
    expect(resolveLanguagePack('en').messages.suggestions).not.toContain(
      'Mutation'
    );
  });
});
