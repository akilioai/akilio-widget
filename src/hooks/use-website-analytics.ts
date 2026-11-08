import { useEffect, useMemo } from 'react';
import { WebsiteAnalytics } from '../lib/website-analytics';
import type {
  AkilioAnalyticsConsent,
  AkilioAnalyticsDiagnostic,
  AkilioProjectConfig,
} from '../types';

export function useWebsiteAnalytics({
  project,
  config,
  consent,
  locale,
  channel,
  persist,
  verified,
  onDiagnostic,
}: {
  project: string;
  config: AkilioProjectConfig | null;
  consent?: AkilioAnalyticsConsent;
  locale: string;
  channel?: string;
  persist: boolean;
  verified: boolean;
  onDiagnostic?: (diagnostic: AkilioAnalyticsDiagnostic) => void;
}) {
  const analytics = useMemo(
    () => new WebsiteAnalytics({ locale, production: false, persist: false }),
    [project]
  );
  useEffect(() => {
    const local =
      typeof location !== 'undefined' &&
      /^(localhost|.*\.localhost|127\..*|\[?::1\]?)$/.test(location.hostname);
    analytics.configure({
      config: verified ? config?.analytics : undefined,
      widgetId: config?.widget_id,
      locale,
      channel,
      production:
        !import.meta.env.DEV &&
        !local &&
        config?.widget_policy?.available !== false,
      persist,
      onDiagnostic,
    });
  }, [analytics, config, verified, locale, channel, persist, onDiagnostic]);
  useEffect(() => {
    analytics.setConsent(consent ?? 'unknown');
  }, [analytics, consent]);
  useEffect(() => () => analytics.dispose(), [analytics]);
  return analytics;
}
