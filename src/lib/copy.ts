import { resolveLanguagePack } from '../locales';
import type {
  AkilioCopyOverrides,
  AkilioProjectConfig,
  AkilioTranslations,
} from '../types';

export interface AkilioResolvedCopy extends Required<AkilioCopyOverrides> {
  suggestions: string[];
}

export function resolveCopy(params: {
  locale?: string;
  hideBranding?: boolean;
  projectConfig?: AkilioProjectConfig | null;
  overrides?: AkilioCopyOverrides;
  translations?: AkilioTranslations;
}): AkilioResolvedCopy {
  const pack = resolveLanguagePack(params.locale, params.translations);
  const base = {
    ...pack.messages,
    ...(params.hideBranding ? pack.whiteLabel : {}),
  };
  const config = params.projectConfig;
  const overrides = params.overrides || {};
  return {
    ...base,
    launcher:
      overrides.launcher ||
      config?.theme_config?.launcher_label ||
      base.launcher,
    title: overrides.title || config?.title || base.title,
    placeholder:
      overrides.placeholder || config?.placeholder || base.placeholder,
    suggestions: config?.starter_questions?.length
      ? config.starter_questions
      : config?.capabilities?.chat
        ? base.suggestions.slice(0, 3)
        : base.suggestions,
    ...overrides,
  } as AkilioResolvedCopy;
}
