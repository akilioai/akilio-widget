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
  agentName?: string;
  welcomeMessage?: string;
  starterPrompts?: string[];
  brandName?: string;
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
    title:
      overrides.title ||
      params.agentName ||
      params.brandName ||
      config?.title ||
      config?.business_profile?.brand?.display_name ||
      config?.business_profile?.name ||
      base.title,
    emptyState:
      params.welcomeMessage ?? config?.welcome_message ?? base.emptyState,
    placeholder:
      overrides.placeholder || config?.placeholder || base.placeholder,
    suggestions:
      params.starterPrompts ??
      (Array.isArray(config?.starter_questions)
        ? config.starter_questions
        : config?.capabilities?.chat
          ? base.suggestions.slice(0, 3)
          : base.suggestions),
    ...overrides,
  } as AkilioResolvedCopy;
}
