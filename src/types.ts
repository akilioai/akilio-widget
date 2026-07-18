export type AkilioMode =
  'floating' | 'inline' | 'side-panel' | 'drawer' | 'hybrid';
export type AkilioColorMode = 'light' | 'dark' | 'system';
export type AkilioLocale = string;
export type AkilioMessageRole = 'user' | 'assistant';
export type AkilioFeedbackRating = 'up' | 'down';
export type AkilioCredentialsMode = 'omit' | 'same-origin' | 'include';
export type AkilioTokenProvider = () =>
  string | null | undefined | Promise<string | null | undefined>;

export interface AkilioIssuedWidgetToken {
  token: string;
  tokenType: string;
  expiresAt: number;
}

export interface AkilioAuthConfig {
  /** Bearer token issued by the Akilio backend for this widget/session. */
  accessToken?: string;
  /** Async token resolver, useful when the host application refreshes short-lived tokens. */
  getAccessToken?: AkilioTokenProvider;
  /** Optional API/widget key for deployments using key-based authentication. */
  apiKey?: string;
  /** Header used for apiKey. Defaults to X-Akilio-Key. */
  apiKeyHeader?: string;
  /** Authentication scheme used with accessToken. Defaults to Bearer. */
  tokenScheme?: string;
  credentials?: AkilioCredentialsMode;
  headers?: Record<string, string>;
  /** Automatically issue and refresh a short-lived widget token. Defaults to true when no host token is supplied. */
  autoIssueWidgetToken?: boolean;
  /** Refresh the widget token this many seconds before expiry. Defaults to 30 seconds. */
  tokenRefreshLeewaySeconds?: number;
  /** Called whenever the API issues or refreshes a widget token. */
  onWidgetToken?: (token: AkilioIssuedWidgetToken) => void;
}

export interface AkilioThemeConfig {
  primary?: string;
  primaryForeground?: string;
  accent?: string;
  surface?: string;
  text?: string;
  muted?: string;
  radius?: string;
  launcherLabel?: string;
  panelWidth?: number;
  zIndex?: number;
  logoUrl?: string;
  brandName?: string;
  colorMode?: AkilioColorMode;
  [key: string]: unknown;
}

export interface AkilioPageContext {
  url?: string;
  title?: string;
  audience?: string;
  productArea?: string;
  channel?: string;
  metadata?: Record<string, unknown>;
}

export interface AkilioSource {
  title?: string | null;
  url?: string | null;
  section_path?: unknown;
  score?: number;
  excerpt?: string | null;
}

export interface AkilioProjectConfig {
  project_key: string;
  name: string;
  slug: string;
  title: string;
  placeholder: string;
  starter_questions: string[];
  theme_config: AkilioThemeConfig;
  default_language: string;
  supported_languages: string[];
  privacy_notice?: string;
  privacy_notice_url?: string;
  require_consent?: boolean;
}

export interface AkilioChatRequest {
  project_key: string;
  conversation_id?: string;
  message: string;
  locale?: string;
  channel?: string;
  audience?: string;
  product_area?: string;
  page?: { url?: string; title?: string; [key: string]: unknown };
  anonymous_id?: string;
  external_user_id?: string;
  consent?: { granted: boolean; granted_at?: string; notice_version?: string };
}

export interface AkilioWidgetTokenResponse {
  token: string;
  token_type?: string;
  expires_in: number;
}

export interface AkilioChatResponse {
  conversation_id: string;
  message_id: string;
  answer: string;
  confidence?: string | number | null;
  sources: AkilioSource[];
  provider?: string;
  model?: string;
  cost_usd?: string;
}

export interface AkilioConversationMessageResponse {
  id: string;
  role: AkilioMessageRole;
  content: string;
  sources?: AkilioSource[];
  confidence?: string | number | null;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface AkilioConversationResponse {
  id: string;
  locale: string;
  page_url?: string | null;
  page_title?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  messages: AkilioConversationMessageResponse[];
}

export interface AkilioChatMessage {
  id: string;
  role: AkilioMessageRole;
  content: string;
  createdAt: string;
  backendMessageId?: string;
  conversationId?: string;
  confidence?: string | number | null;
  sources?: AkilioSource[];
  provider?: string;
  model?: string;
  costUsd?: string;
  error?: boolean;
  feedback?: AkilioFeedbackRating;
}

export interface AkilioCopyOverrides {
  launcher?: string;
  title?: string;
  description?: string;
  placeholder?: string;
  helper?: string;
  submit?: string;
  loading?: string;
  emptyState?: string;
  sources?: string;
  confidence?: string;
  clearHistory?: string;
  close?: string;
  online?: string;
  feedbackQuestion?: string;
  feedbackThanks?: string;
  voteUp?: string;
  voteDown?: string;
  requestFailed?: string;
  configFailed?: string;
  newChat?: string;
  privacyTitle?: string;
  privacyAccept?: string;
  privacyAcceptAction?: string;
  privacyDecline?: string;
  privacyReview?: string;
  privacyRequired?: string;
  privacyDefaultNotice?: string;
  switchToLightMode?: string;
  switchToDarkMode?: string;
}

export interface AkilioWidgetProps {
  apiBaseUrl: string;
  projectKey: string;
  locale?: AkilioLocale;
  mode?: AkilioMode;
  colorMode?: AkilioColorMode;
  /** Show a header control that lets visitors override the configured/system theme. */
  allowColorModeToggle?: boolean;
  defaultOpen?: boolean;
  persistOpenState?: boolean;
  enableTour?: boolean;
  enableLocalHistory?: boolean;
  enableServerHistorySync?: boolean;
  anonymousId?: string;
  externalUserId?: string;
  channel?: string;
  audience?: string;
  productArea?: string;
  pageContext?: AkilioPageContext | (() => AkilioPageContext);
  auth?: AkilioAuthConfig;
  /** Convenience alias for auth.accessToken. */
  accessToken?: string;
  privacyNotice?: string;
  privacyNoticeUrl?: string;
  requireConsent?: boolean;
  consentNoticeVersion?: string;
  initialConsent?: boolean;
  onConsentChange?: (granted: boolean) => void;
  copy?: AkilioCopyOverrides;
  theme?: AkilioThemeConfig;
  className?: string;
  onOpenChange?: (open: boolean) => void;
  onMessage?: (message: AkilioChatMessage) => void;
  onError?: (error: Error) => void;
}
