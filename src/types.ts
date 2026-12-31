import type { ReactNode } from 'react';
import type { AkilioResolvedCopy } from './lib/copy';

export type AkilioMode =
  'floating' | 'inline' | 'side-panel' | 'drawer' | 'hybrid';
export type AkilioColorMode = 'light' | 'dark' | 'system';
export type AkilioLauncherPosition =
  'bottom-right' | 'bottom-left' | 'right-middle';
export type AkilioLocale = string;
export type AkilioMessageRole = 'user' | 'assistant';
export type AkilioFeedbackRating = 'up' | 'down';
export type AkilioAssistantMode =
  'auto' | 'general' | 'knowledge' | 'ecommerce' | 'hybrid';
export type AkilioChatIntent =
  'answer' | 'summarize_page' | 'summarize_conversation' | 'contact';
export type AkilioCapabilitySurface = 'widget' | 'public_api';
export type AkilioWidgetBranding =
  'akilio_required' | 'removable' | 'white_label';
export type AkilioCommerceCapabilityType =
  | 'product_search'
  | 'product_recommendation'
  | 'product_comparison'
  | 'compatibility_check'
  | 'bundle_building'
  | 'upsell'
  | 'cross_sell'
  | 'shipping_estimate'
  | 'cart_actions'
  | (string & {});
export type AkilioCommerceActionType =
  'view_product' | 'compare' | 'add_to_cart';
export type AkilioCartActionType =
  'update_quantity' | 'remove_from_cart' | (string & {});
export type AkilioCommerceEventType =
  | 'search'
  | 'recommendation'
  | 'compare'
  | 'add_to_cart'
  | 'checkout'
  | 'purchase';
export type AkilioCredentialsMode = 'omit' | 'same-origin' | 'include';
export type StreamEventType =
  | 'open'
  | 'close'
  | 'answer-complete'
  | 'question'
  | 'answer-start'
  | 'answer-delta'
  | 'error'
  | 'typing-cancel'
  | 'draft-change'
  | 'typing-start'
  | 'typing-complete'
  | 'reset'
  | 'ready';
export type ConfidentLevel = 'high' | 'medium' | 'low' | 'none';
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
  primary_color?: string;
  primary_dark_color?: string;
  primary_foreground_color?: string;
  accent_color?: string;
  surface_color?: string;
  text_color?: string;
  muted_color?: string;
  radius?: string;
  launcher_label?: string;
  panel_width?: number;
  z_index?: number;
  logo_url?: string;
  brand_name?: string;
  color_mode?: AkilioColorMode;
  launcher_position?: AkilioLauncherPosition;
  // [key: string]: unknown;
}

/** Widget presentation settings persisted by Akilio. Brand identity lives in
 * the business profile; host applications may still use AkilioThemeConfig
 * props for explicit one-off visual overrides. */
export type AkilioWidgetThemeConfig = Omit<
  AkilioThemeConfig,
  'primary_color' | 'accent_color' | 'logo_url' | 'brand_name'
> & {
  widget_mode?: AkilioMode;
  launcher_experience?: 'adaptive' | 'static';
  enable_tour?: boolean;
  tour_delay_ms?: number;
  allow_color_mode_toggle?: boolean;
  enable_response_sound?: boolean;
  response_sound_volume?: number;
  contextual_prompt_enabled?: boolean;
  contextual_prompt_threshold?: number;
  contextual_prompt_placeholder?: string;
  contextual_prompt_dismissible?: boolean;
};

export interface AkilioPublicBusinessBrand {
  display_name: string;
  tagline: string;
  logo_url: string;
  primary_color: string;
  secondary_color: string;
}

export interface AkilioPublicBusinessProfile {
  name: string;
  description: string;
  website: string;
  industry: string | null;
  brand: AkilioPublicBusinessBrand | null;
  languages: Array<{ language: string; is_default: boolean }>;
}

export interface AkilioPageContext {
  url?: string;
  title?: string;
  productArea?: string;
  channel?: string;
  metadata?: Record<string, unknown>;
}

export type AkilioEntrySurface =
  | 'widget_launcher'
  | 'inline_widget'
  | 'product_card'
  | 'product_detail'
  | 'pricing'
  | 'cart'
  | 'checkout'
  | 'help_center'
  | 'portal'
  | 'demo'
  | 'integration'
  | 'api';
export type AkilioEntryTrigger =
  | 'manual_open'
  | 'inline_cta'
  | 'section_prompt'
  | 'text_selection'
  | 'product_question'
  | 'plan_question'
  | 'comparison'
  | 'cart_question'
  | 'checkout_help'
  | 'error_help'
  | 'proactive_suggestion'
  | 'external_handoff';
export type AkilioEntrySubjectType =
  | 'product'
  | 'product_variant'
  | 'plan'
  | 'cart'
  | 'order'
  | 'article'
  | 'faq'
  | 'knowledge_document'
  | 'workspace_offering';
export interface AkilioEntryContext {
  schema_version?: '1.0';
  origin: { surface: AkilioEntrySurface; trigger: AkilioEntryTrigger };
  page?: {
    url: string;
    title?: string;
    section?: { id?: string; title?: string; anchor?: string };
  };
  subject?: { type: AkilioEntrySubjectType; id: string; parent_id?: string };
  selection?: {
    text: string;
    start_offset?: number;
    end_offset?: number;
    selector?: string;
  };
  state?: {
    cart_id?: string;
    order_id?: string;
    error_code?: string;
    error_message?: string;
  };
  metadata?: { referrer?: string; campaign?: string; experiment?: string };
}
export type AkilioWidgetAnalyticsEventType =
  | 'contextual_entry_impression'
  | 'contextual_entry_open'
  | 'contextual_entry_dismissed'
  | 'contextual_entry_question_submitted'
  | 'widget_opened'
  | 'widget_closed'
  | 'suggestion_clicked';
export interface AkilioWidgetAnalyticsEvent {
  event_id: string;
  event_type: AkilioWidgetAnalyticsEventType;
  entry_context?: AkilioEntryContext;
  metadata: Record<string, string | undefined>;
}

export interface AkilioInlineDecisionSubject {
  type: 'product' | 'product_variant' | 'plan' | 'workspace_offering';
  id: string;
  parent_id?: string;
}

export interface AkilioInlineDecisionCardProps {
  title: string;
  description: string;
  subject?: AkilioInlineDecisionSubject;
  page?: AkilioEntryContext['page'];
  primaryQuestion: string;
  followUpQuestions?: string[];
  onStartConversation?: (
    question: string,
    entryContext: AkilioEntryContext
  ) => void;
  className?: string;
}

export interface AkilioSectionPromptProps {
  sectionTitle: string;
  sectionId?: string;
  question: string;
  page?: AkilioEntryContext['page'];
  onStartConversation?: (
    question: string,
    entryContext: AkilioEntryContext
  ) => void;
  className?: string;
}

export interface AkilioTextSelectionPromptProps {
  container: HTMLElement | null;
  sectionTitle?: string;
  sectionId?: string;
  minCharacters?: number;
  question: string;
  onStartConversation?: (
    question: string,
    entryContext: AkilioEntryContext
  ) => void;
}

export interface AkilioSource {
  /** Number used by `[source N]` markers in the answer. */
  index?: number;
  title?: string | null;
  url?: string | null;
  section_path?: unknown;
  score?: number;
  excerpt?: string | null;
}

export interface AkilioProductVariant {
  id: string;
  external_id: string;
  title?: string;
  sku?: string;
  price: string;
  compare_at_price?: string | null;
  currency?: string;
  inventory_quantity?: number;
  options?: Record<string, string>;
  available: boolean;
}

export interface AkilioProductAttribute {
  key: string;
  label: string;
  value: string;
}

export interface AkilioProduct {
  cart_provider?: 'shopify' | null;
  id: string;
  external_id: string;
  title: string;
  description?: string;
  vendor?: string;
  product_type?: string;
  url?: string;
  image_url?: string;
  tags?: string[];
  attributes?: AkilioProductAttribute[];
  available: boolean;
  variants: AkilioProductVariant[];
  business_rule_decision?: {
    allowed: boolean;
    score_adjustment: number;
    reasons: string[];
    required_product_ids: string[];
  };
  search_relevance?: number;
}

export interface AkilioCommerceCapability {
  capability: AkilioCommerceCapabilityType;
  products: AkilioProduct[];
  suggestedProducts?: AkilioProduct[];
  actions?: AkilioCommercePublicAction[];
  /** Controls the presentation of a trusted product-detail response. */
  display?: 'list' | 'detail';
}

export interface AkilioCommercePublicAction {
  /** Direct storefront action; the customer's button click supplies consent. */
  storefront?: 'shopify';
  type: AkilioCommerceActionType;
  product_id?: string;
  variant_id?: string;
  label_key?: string;
  label_parameters?: Record<string, string>;
  requires_confirmation?: boolean;
  confirmation?: {
    capability_id: string;
    request_endpoint: string;
    approve_endpoint_template: string;
    execution_endpoint: string;
    payload: {
      items: {
        variant_id: string;
        quantity: number;
      }[];
    };
    idempotency_key_required?: boolean;
  };
}

/** OpenAPI `CommercePublicResponse`; its product/action payloads are extensible. */
export interface AkilioCommercePublicResponse {
  capability: AkilioCommerceCapabilityType;
  products: AkilioProduct[];
  suggested_products?: AkilioProduct[];
  actions?: AkilioCommercePublicAction[];
}

export interface AkilioCommerceEvent {
  event_type: AkilioCommerceEventType;
  product_id?: string | null;
  variant_id?: string | null;
  conversation_id?: string | null;
  external_user_id?: string;
  value?: string | null;
  currency?: string;
  metadata?: Record<string, unknown>;
}

/** Compact cart summary returned alongside a chat response. */
export interface AkilioCartState {
  id: string;
  provider_cart_id: string;
  provider: string;
  status: string;
  item_count: number;
  updated_at: string;
}

export interface AkilioCartLine {
  id: string;
  line_id: string;
  product_id?: string | null;
  /** Product snapshot returned with the cart line, when available. */
  product?: {
    id: string;
    title: string;
    vendor?: string | null;
    image_url?: string | null;
    url?: string | null;
  } | null;
  /** Variant snapshot returned with the cart line, when available. */
  variant?: {
    id: string;
    title?: string | null;
    sku?: string | null;
    options?: Record<string, string> | null;
  } | null;
  variant_id?: string | null;
  title: string;
  quantity: number;
  price: string;
  currency: string;
  /** Provider-approved actions appropriate for this cart's current state. */
  actions?: AkilioCartAction[];
}

export interface AkilioCartCheckout {
  mode: 'provider' | 'internal' | 'external_redirect' | string;
  status: string;
  next_action?: {
    type: 'contact_request' | 'external_redirect' | string;
    url?: string;
  };
}

/**
 * A widget-safe action supplied with the current cart. Cart actions are
 * intentionally independent from chat product actions: they may not target a
 * product and their destination is supplied by the cart provider.
 */
export interface AkilioCartAction {
  id?: string;
  type: AkilioCartActionType;
  label?: string;
  label_key?: string;
  label_parameters?: Record<string, string>;
  requires_confirmation?: boolean;
  confirmation?: {
    capability_id: string;
    request_endpoint: string;
    approve_endpoint_template: string;
    execution_endpoint: string;
    payload: Record<string, unknown>;
    idempotency_key_required?: boolean;
  };
}

export interface AkilioCart {
  id: string;
  provider: string;
  provider_cart_id: string;
  checkout_url?: string;
  checkout: AkilioCartCheckout;
  status: 'active' | 'checkout_started' | 'completed' | 'expired' | string;
  lines: AkilioCartLine[];
}

export interface AkilioCurrentCartResponse {
  cart: AkilioCart | null;
}

export type AkilioAnalyticsConsent = 'unknown' | 'denied' | 'granted';
export type AkilioAnalyticsEventName =
  | 'akilio_chat_opened'
  | 'akilio_conversation_started'
  | 'akilio_answer_received'
  | 'akilio_handoff_requested'
  | 'akilio_lead_submitted';

export interface AkilioAnalyticsConfig {
  schema_version: '1.0';
  enabled: boolean;
  mode: 'gtm' | 'ga4';
  measurement_id: string;
  data_layer_name: string;
  events: AkilioAnalyticsEventName[];
}

/** Backend acknowledgements for local deduplication. Never forward these IDs. */
export interface AkilioAnalyticsFacts {
  schema_version: '1.0';
  customer_message_id?: string;
  conversation_started?: boolean;
  assistant_message_id?: string;
  response_kind?: 'answer' | 'clarification' | 'refusal' | 'no_answer';
  handoff_id?: string;
  handoff_mode?: 'native' | 'external';
  contact_submission_id?: string;
  lead_source?: 'contact_request' | 'native_handoff' | 'external_handoff';
}

export interface AkilioAnalyticsDiagnostic {
  status:
    | 'disabled'
    | 'consent_required'
    | 'event_disabled'
    | 'duplicate'
    | 'invalid_payload'
    | 'dispatched'
    | 'adapter_unavailable';
  event?: AkilioAnalyticsEventName;
  parameters?: Readonly<Record<string, string>>;
  storage?: 'indexeddb' | 'memory';
}

export interface AkilioProjectConfig {
  widget_id?: string;
  analytics?: AkilioAnalyticsConfig;
  native_handover?: {
    protocol_version: number;
    enabled: boolean;
    web_push_public_key?: string;
  };
  identity_verification_methods?: ('email' | 'phone')[];
  workspace_key: string;
  name: string;
  slug: string;
  title: string;
  placeholder: string;
  starter_questions: string[];
  welcome_message?: string;
  theme_config: AkilioWidgetThemeConfig;
  business_profile?: AkilioPublicBusinessProfile;
  default_language: string;
  supported_languages: string[];
  widget_policy?: AkilioWidgetPolicy;
  capabilities?: AkilioPublicRuntimeCapabilities;
  privacy_notice?: string;
  privacy_notice_url?: string;
  require_consent?: boolean;
}

export interface AkilioChatIntentCapability {
  code: AkilioChatIntent | string;
  enabled: boolean;
  requirements: string[];
  surfaces: AkilioCapabilitySurface[];
}

export interface AkilioChatIntentCatalog {
  intents_schema_version: string;
  default_intent: AkilioChatIntent | string;
  intents: AkilioChatIntentCapability[];
  contact_request?: AkilioContactRequestCapability;
}

export interface AkilioContactRequestCapability {
  enabled: boolean;
  endpoint: string;
  method: string;
  consent_required: boolean;
  consent_text: string;
  required_fields: string[];
}

export type AkilioQuickActionType = 'email' | 'phone' | 'form';
export interface AkilioQuickActionOption {
  type: AkilioQuickActionType;
  label: string;
  value?: string;
  url: string;
}

export type AkilioCustomerActionType =
  'start_contact_request' | 'start_human_handoff';

export interface AkilioCustomerAction {
  type: AkilioCustomerActionType;
  label: string;
  prompt: string;
  endpoint: string;
  method: string;
  requires_confirmation: boolean;
  confirmation_mode?: 'form_consent' | string;
  fields: string[];
  quickActions?: AkilioQuickActionOption[];
}

export interface AkilioProactiveAction {
  type: 'summarize_conversation' | string;
  label?: string;
  intent: 'summarize_conversation' | string;
  message?: string;
}

export type AkilioContextRelation =
  'initial' | 'continuation' | 'new_topic' | 'explicit_reset';

export interface AkilioMarketContext {
  scope_type: string;
  code?: string;
  name?: string;
  parent_code?: string;
  source?: string;
  confidence?: number;
  approximate?: boolean;
}

export interface AkilioChatHumanEscalation {
  id: string;
  status?: string;
  reason:
    | 'customer_request'
    | 'insufficient_evidence'
    | 'sensitive_question'
    | 'invalid_citation'
    | 'policy_review';
}

export type AkilioPreferredContactMethod = 'email' | 'phone' | 'either';
export interface AkilioContactRequest {
  conversation_id: string;
  source_message_id: string;
  name?: string;
  email?: string;
  phone?: string;
  preferred_contact_method: AkilioPreferredContactMethod;
  preferred_contact_time?: string;
  message: string;
  consent_given: boolean;
  website?: string;
}

export interface AkilioContactRequestResponse {
  analytics_facts?: AkilioAnalyticsFacts;
  id: string;
  status?: string;
  created_at: string;
  handoff: AkilioHumanHandoff;
}

export type AkilioHumanHandoffStatus =
  'queued' | 'delivering' | 'delivered' | 'failed' | 'cancelled';

/** Browser-safe status returned by the server-owned human-handoff workflow. */
export interface AkilioHumanHandoff {
  id: string;
  status: AkilioHumanHandoffStatus;
  created_at: string;
}

export interface AkilioPublicRuntimeCapabilities {
  chat: AkilioChatIntentCatalog;
}

export interface AkilioWidgetPolicy {
  /** Whether the widget may currently accept user interactions. */
  available: boolean;
  /** Server-authoritative assistant behavior for this project. */
  assistant_mode: AkilioAssistantMode;
  /** Whether product results and commerce events may be used. */
  commerce_enabled: boolean;
  /** Whether the workspace plan allows voice input. */
  audio_enabled?: boolean;
  /** Branding treatment the widget must apply. */
  branding: AkilioWidgetBranding;
}

export interface AkilioChatRequest {
  native_handover_protocol?: 1;
  external_resume_token?: string;
  voice_transcription_id?: string;
  workspace_key: string;
  conversation_id?: string;
  identity_conversation_id?: string;
  context_id?: string;
  reset_context?: boolean;
  capability_confirmation_id?: string;
  clarification_response?: AkilioClarificationResponse;
  message: string;
  /** Explicit action selected from the public config capability catalog. */
  intent?: AkilioChatIntent;
  locale?: string;
  channel?: string;
  product_area?: string;
  assistant_mode?: AkilioAssistantMode | null;
  page?: { url?: string; title?: string; [key: string]: unknown };
  entry_context?: AkilioEntryContext;
  anonymous_id?: string;
  external_user_id?: string;
  consent?: { granted: boolean; granted_at?: string; notice_version?: string };
}

export interface AkilioWidgetTokenResponse {
  token: string;
  token_type?: string;
  expires_in: number;
  continuation_token?: string;
  continuation_expires_in?: number;
}

export interface AkilioCapability {
  id: string;
  code?: string;
  name?: string;
  input_schema?: Record<string, unknown>;
  output_schema?: Record<string, unknown>;
  requires_confirmation?: boolean;
  risk_level?: string;
  provider?: string;
  executable?: boolean;
}

export interface AkilioCapabilityConfirmation {
  id: string;
  capability_id: string;
  expires_at?: string;
  action?: string;
}

export interface AkilioCustomerServiceToolResponse {
  tool_id: string;
  result: unknown;
}

export interface AkilioAgentTool {
  resume_token?: string;
  tool_id: string;
  requires_confirmation?: boolean;
  confirmation_id?: string;
  error?: string;
  expires_at?: string;
  question?: string;
  entry_context?: AkilioEntryContext;
  action?: 'confirm_human_request' | 'start_contact_request' | string;
  payload?: Record<string, unknown>;
  result?: { escalation_id?: string; [key: string]: unknown };
}

export interface AkilioIntentDecision {
  schema_version?: string;
  intent_id?: string;
  confidence?: number;
  source?: string;
  reason?: string;
  entities?: Record<string, unknown>;
  clarification?: AkilioClarification | null;
}

export interface AkilioClarificationOption {
  value: string;
  label: string;
}

export interface AkilioClarificationField {
  key: string;
  label: string;
  type: 'text' | 'email' | 'tel' | 'number' | 'select' | string;
  required: boolean;
  options?: AkilioClarificationOption[];
}

export interface AkilioClarification {
  question: string;
  submission_template?: string | null;
  reason?: string;
  missing_entities?: string[];
  fields?: AkilioClarificationField[];
  options?: AkilioClarificationOption[];
}

export interface AkilioClarificationResponse {
  source_message_id: string;
  values: Record<string, string>;
}

export interface AkilioIdentityVerification {
  identifier_type?: 'email' | 'phone';
  verification_id: string;
  status: string;
  masked_identifier: string;
  expires_at: string;
}
export interface AkilioIdentitySession {
  authenticated: boolean;
  identity_id: string | null;
  assurance_level: string | null;
  verified_at: string | null;
  expires_at: string | null;
}
export interface AkilioIdentityRequirement {
  methods: string[];
  purpose?: 'identity' | 'step_up';
}

export interface AkilioChatResponse {
  analytics_facts?: AkilioAnalyticsFacts;
  accepted?: boolean;
  external_operation_resume?: { token: string; question: string };
  identity_verification_required?: AkilioIdentityRequirement;
  schema_version?: string;
  conversation_id: string;
  context_id: string;
  context_relation: AkilioContextRelation;
  context_changed: boolean;
  message_id: string;
  response_type: string;
  /** Canonical response body. Use markdown for the rich widget surface. */
  content: {
    plain_text: string;
    markdown: string;
  };
  /** @deprecated Compatibility field. The widget renders `content` instead. */
  answer?: string;
  confidence?: ConfidentLevel;
  sources?: AkilioSource[];
  commerce?: AkilioCommercePublicResponse | null;
  cart_state?: AkilioCartState | null;
  suggestions?: string[];
  intent?: AkilioChatIntent;
  warnings?: string[];
  effective_market?: AkilioMarketContext | null;
  grounded?: boolean;
  refused?: boolean;
  escalation?: AkilioChatHumanEscalation | null;
  actions?: AkilioCustomerAction[];
  proactive_actions?: AkilioProactiveAction[];
  agent_tool?: Record<string, unknown> | null;
  intent_decision?: AkilioIntentDecision;
}

export type AkilioStreamEventName =
  'status' | 'conversation' | 'answer.delta' | 'final' | 'error' | 'done';

export interface AkilioStreamEvent {
  event: AkilioStreamEventName | string;
  data: Record<string, unknown>;
}

export interface AkilioChatStreamHandlers {
  onEvent?: (event: AkilioStreamEvent) => void;
  onStatus?: (stage: string, data: Record<string, unknown>) => void;
  onConversation?: (conversationId: string) => void;
  onDelta?: (delta: string) => void;
  onFinish?: (finalResponse: AkilioChatResponse) => void;
}

export type AkilioPublicApiErrorCode =
  | 'NOT_READY'
  | 'INVALID_QUESTION'
  | 'EMPTY_DRAFT'
  | 'BUSY'
  | 'TYPING_CANCELLED'
  | 'STREAM_FAILED'
  | 'RESET_FAILED';

export interface AkilioDraftOptions {
  focus?: boolean;
  clearExisting?: boolean;
}

export interface AkilioTypeDraftOptions extends AkilioDraftOptions {
  interval?: number;
}

export interface AkilioPublicState {
  ready: boolean;
  open: boolean;
  busy: boolean;
  typing: boolean;
  draft: string;
  conversationId: string | null;
}

export interface AkilioPublicApi {
  open(): Promise<void>;
  close(): Promise<void>;
  setDraft(text: string, options?: AkilioDraftOptions): Promise<void>;
  typeDraft(text: string, options?: AkilioTypeDraftOptions): Promise<void>;
  clearDraft(): Promise<void>;
  cancelTyping(): void;
  submit(): Promise<AkilioChatResponse>;
  ask(text: string, options?: AkilioDraftOptions): Promise<AkilioChatResponse>;
  startConversation(
    text: string,
    entryContext: AkilioEntryContext
  ): Promise<AkilioChatResponse>;
  reset(): Promise<void>;
  forgetIdentity(): Promise<void>;
  getState(): AkilioPublicState;
  setAnalyticsConsent(consent: AkilioAnalyticsConsent): void;
  getAnalyticsDiagnostics(): AkilioAnalyticsDiagnostic[];
}

declare global {
  interface Window {
    AkilioWidget?: AkilioPublicApi;
  }
}

export class AkilioPublicApiError extends Error {
  readonly code: AkilioPublicApiErrorCode;

  constructor(code: AkilioPublicApiErrorCode, message: string) {
    super(message);
    this.name = 'AkilioPublicApiError';
    this.code = code;
  }
}

export interface AkilioConversationMessageResponse {
  id: string;
  role: AkilioMessageRole;
  content: string;
  sources?: AkilioSource[];
  confidence?: ConfidentLevel;
  metadata?: Record<string, unknown>;
  structured_content?: string;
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
  nativeSendFailure?: boolean;
  nativeHandoffOffer?: boolean;
  authorKind?: 'human';
  authorLabel?: string;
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
  commerce?: AkilioCommerceCapability | null;
  agentTool?: AkilioAgentTool | null;
  clarification?: AkilioClarification | null;
  suggestions?: string[];
  /** True while answer deltas are still arriving. */
  streaming?: boolean;
  error?: boolean;
  feedback?: AkilioFeedbackRating;
  actions?: AkilioCustomerAction[];
  proactiveActions?: AkilioProactiveAction[];
  intentDecision?: AkilioIntentDecision;
}

export interface AkilioCopyOverrides {
  /** Screen-reader author label for the customer's own messages. */
  you?: string;
  /** Screen-reader name of the message area. */
  conversation?: string;
  suggestedQuestions?: string;
  clearHistoryTitle?: string;
  clearHistoryDescription?: string;
  clearHistoryConfirm?: string;
  forgetIdentityTitle?: string;
  forgetIdentityDescription?: string;
  forgetIdentityConfirm?: string;
  clearHistoryCancel?: string;
  suggestedActions?: string;
  untitledSource?: string;
  nativeReconnect?: string;
  nativeRequest?: string;
  nativePushOn?: string;
  nativePushBlocked?: string;
  nativePushBlockedHelp?: string;
  nativePushStartChat?: string;
  nativePushOff?: string;
  nativePushUnavailable?: string;
  nativeRequestSupport?: string;
  nativeContactTitle?: string;
  nativeFollowUpEmail?: string;
  nativeFollowUpHelp?: string;
  nativeCancelContact?: string;
  nativeWaiting?: string;
  nativeHuman?: string;
  nativeResolved?: string;
  nativeReturned?: string;
  nativeWithdraw?: string;
  nativeOffline?: string;
  nativeLost?: string;
  nativeFailed?: string;
  nativeBusy?: string;
  nativeTeam?: string;
  nativeOlder?: string;
  nativeChecking?: string;
  nativeTitle?: string;
  nativeNew?: string;

  identityTitle?: string;
  identityEmail?: string;
  identityCode?: string;
  identitySend?: string;
  identityConfirm?: string;
  identityResend?: string;
  identityCancel?: string;
  identitySent?: string;
  identityVerified?: string;
  identityInvalid?: string;
  identityExpired?: string;
  identityUnavailable?: string;
  identityLimited?: string;
  identityChangeEmail?: string;
  identityBusy?: string;
  identityGenericTitle?: string;
  identityPhone?: string;
  identityPhoneHint?: string;
  identityPhoneSent?: string;
  identityPhoneCodeTitle?: string;
  identityPhoneCodeHint?: string;
  identityPhoneVerified?: string;
  identityChangePhone?: string;
  identityCodeTitle?: string;
  identityDescription?: string;
  identityCodeHint?: string;
  identitySending?: string;

  launcher?: string;
  title?: string;
  description?: string;
  placeholder?: string;
  helper?: string;
  submit?: string;
  loading?: string;
  searching?: string;
  reviewingSources?: string;
  checkingAnswer?: string;
  preparingAnswer?: string;
  emptyState?: string;
  sources?: string;
  confidence?: string;
  clearHistory?: string;
  forgetIdentity?: string;
  close?: string;
  online?: string;
  feedbackQuestion?: string;
  feedbackThanks?: string;
  feedbackSending?: string;
  contextualPlaceholder?: string;
  contextualDismiss?: string;
  contact?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  contactMethod?: string;
  contactMethodEmail?: string;
  contactMethodPhone?: string;
  contactMethodEither?: string;
  contactTime?: string;
  contactMessage?: string;
  contactConsent?: string;
  contactSubmit?: string;
  contactSending?: string;
  contactSuccess?: string;
  handoffQueued?: string;
  handoffDelivering?: string;
  handoffDelivered?: string;
  handoffFailed?: string;
  handoffCancelled?: string;
  contactFailed?: string;
  humanRequestTitle?: string;
  humanRequestDescription?: string;
  humanRequestConsequences?: string;
  humanRequestConfirm?: string;
  humanRequestCancel?: string;
  humanRequestSending?: string;
  humanRequestFailed?: string;
  humanRequestSuccess?: string;
  clarificationNeeded?: string;
  clarificationSubmit?: string;
  recordVoice?: string;
  stopVoice?: string;
  sendVoice?: string;
  cancelVoice?: string;
  voiceTranscribing?: string;
  voiceFailure?: string;
  voicePermissionError?: string;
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
  widgetUnavailable?: string;
  poweredBy?: string;
  aiContentWarning?: string;
  tourTitle?: string;
  tourMessage?: string;
  tourAction?: string;
  tourDismiss?: string;
  summarizePage?: string;
  summarizeConversation?: string;
  proactiveSummaryTitle?: string;
  proactiveSummaryMessage?: string;
  proactiveSummaryDismiss?: string;
  privacyDefaultNotice?: string;
  switchToLightMode?: string;
  switchToDarkMode?: string;
  products?: string;
  suggestedProducts?: string;
  matchedProducts?: string;
  productRecommendations?: string;
  productComparison?: string;
  compatibleProducts?: string;
  bundleProducts?: string;
  upgradeOptions?: string;
  complementaryProducts?: string;
  commerceActionConfirm?: string;
  commerceActionCancel?: string;
  commerceActionWorking?: string;
  commerceActionComplete?: string;
  commerceActionFailed?: string;
  addToCart?: string;
  compareProduct?: string;
  updateQuantity?: string;
  removeFromCart?: string;
  cart?: string;
  cartEmpty?: string;
  cartItems?: string;
  checkout?: string;
  cartUnavailable?: string;
  refreshCart?: string;
  viewProduct?: string;
  fromPrice?: string;
  unavailable?: string;
  inStock?: string;
  outOfStock?: string;
  rateLimited?: string;
  launcherAnswerReady?: string;
  launcherContact?: string;
  launcherPageHelp?: string;
  launcherProductHelp?: string;
  launcherPlanHelp?: string;
  productDetails?: string;
  productVariants?: string;
  productSpecifications?: string;
}

export interface AkilioLauncherRenderProps {
  open: boolean;
  openChat: () => void;
  closeChat: () => void;
  toggleChat: () => void;
}

export type AkilioLauncher =
  'default' | 'hidden' | ((controls: AkilioLauncherRenderProps) => ReactNode);

/** Visual behaviour for the built-in launcher. */
export type AkilioLauncherExperience = 'adaptive' | 'static';

export type AkilioStyleIsolation = 'shadow' | 'scoped' | 'none';

export interface AkilioContextualPromptOptions {
  enabled?: boolean;
  trigger?: 'near-page-end';
  /** Distance from the document end that reveals the prompt. Defaults to 320px. */
  threshold?: number;
  placeholder?: string;
  dismissible?: boolean;
}

export interface AkilioProactiveSummaryOptions {
  enabled?: boolean;
  /** Score required to show the prompt. Defaults to 4. */
  threshold?: number;
  /** Change this value when page content changes and the prompt should reappear. */
  version?: string;
}

export type IntegrationType =
  | 'shopify'
  | 'woocommerce'
  | 'wordpress'
  | 'prestashop'
  | 'magento'
  | 'wix'
  | 'webflow'
  | 'squarespace'
  | 'nextjs'
  | 'react'
  | 'vue'
  | 'angular'
  | 'vanilla'
  | 'unknown';

/** Complete dictionary: TypeScript reports missing keys when adding built-in languages. */
export interface AkilioLanguagePack {
  direction: 'ltr' | 'rtl';
  messages: Required<AkilioCopyOverrides> & { suggestions: string[] };
  whiteLabel: Pick<
    Required<AkilioCopyOverrides>,
    'launcher' | 'title' | 'configFailed'
  >;
}
/** Partial dictionaries inherit missing strings from their parent locale, then English. */
export interface AkilioLanguagePackOverrides {
  direction?: 'ltr' | 'rtl';
  messages?: AkilioCopyOverrides & { suggestions?: string[] };
  whiteLabel?: Partial<AkilioLanguagePack['whiteLabel']>;
}
export type AkilioTranslations = Record<string, AkilioLanguagePackOverrides>;

export interface AkilioWidgetProps {
  /** Host CMP decision. Separate from chat consent; defaults to unknown. */
  analyticsConsent?: AkilioAnalyticsConsent;
  /** Local, allowlisted diagnostics. A dispatch does not prove Google receipt. */
  onAnalyticsDiagnostic?: (diagnostic: AkilioAnalyticsDiagnostic) => void;
  /** Business display name; copy.title takes precedence. */
  agentName?: string;
  /** Introductory text shown before the first message. */
  welcomeMessage?: string;
  /** Initial prompts. An empty list hides prompts; capability actions remain available. */
  starterPrompts?: string[];
  apiBaseUrl?: string;
  /** Installation public key. */
  widgetKey: string;
  locale?: AkilioLocale;
  /** Per-widget language dictionaries, also accepted by Akilio.mount(). */
  translations?: AkilioTranslations;
  mode?: AkilioMode;
  colorMode?: AkilioColorMode;
  /** Show a header control that lets visitors override the configured/system theme. */
  allowColorModeToggle?: boolean;
  /**
   * Show Akilio branding when widget_policy.branding is "removable".
   * Ignored when branding is required or the project is white-labelled.
   */
  showAkilioBranding?: boolean;
  /** Use the authenticated SSE chat endpoint. Set false for synchronous compatibility. */
  streaming?: boolean;
  /** Play a short notification chime after a successful final response. */
  enableResponseSound?: boolean;
  webPushServiceWorker?: string;
  /** Notification volume from 0 to 1. Defaults to 0.22. */
  responseSoundVolume?: number;
  /** Isolate widget CSS from the host page. Shadow DOM is the safest default. */
  styleIsolation?: AkilioStyleIsolation;
  defaultOpen?: boolean;
  /** Controlled open state. Pair with onOpenChange. */
  open?: boolean;
  /** Built-in launcher, no launcher, or a custom React launcher renderer. */
  launcher?: AkilioLauncher;
  /** Position of the built-in launcher. right-middle opens a desktop drawer. */
  launcherPosition?: AkilioLauncherPosition;
  /** Use the adaptive Akilio launcher or retain the original static capsule. */
  launcherExperience?: AkilioLauncherExperience;
  /** Show a question prompt as the reader approaches the end of the page. */
  contextualPrompt?: boolean | AkilioContextualPromptOptions;
  /** Offer a one-click page summary when the visitor shows meaningful reading intent. */
  proactiveSummary?: boolean | AkilioProactiveSummaryOptions;
  persistOpenState?: boolean;
  /** Show a one-time, dependency-free coachmark beside the default launcher. */
  enableTour?: boolean;
  /** Delay before the automatic coachmark appears. Defaults to 3000ms. */
  tourDelayMs?: number;
  /** Change this value to show a revised coachmark again. Defaults to "v1". */
  tourVersion?: string;
  enableLocalHistory?: boolean;
  enableServerHistorySync?: boolean;
  anonymousId?: string;
  externalUserId?: string;
  channel?: string;
  productArea?: string;
  /** Optional routing hint sent to the chat endpoint as assistant_mode. */
  assistantMode?: AkilioAssistantMode;
  pageContext?: AkilioPageContext | (() => AkilioPageContext);
  /** Context supplied when this widget instance is opened from a decision surface. */
  entryContext?: AkilioEntryContext;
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
  /** Final canonical response for host diagnostics; never changes widget rendering. */
  onResponse?: (response: AkilioChatResponse) => void;
  /** Disable cached configuration in authenticated previews that switch versions. */
  cacheProjectConfig?: boolean;
  /** Optional host transport; defaults to the browser fetch implementation. */
  fetchImpl?: typeof fetch;
  onProductClick?: (
    product: AkilioProduct,
    variant?: AkilioProductVariant
  ) => void;
  onError?: (error: Error) => void;
  integration?: IntegrationType;
}

export interface ChatPanelProps {
  handoverPanel?: ReactNode;
  pushControl?: ReactNode;
  handoverRequest?: ReactNode;
  renderHandoverRequest?: (contactTarget?: HTMLDivElement | null) => ReactNode;
  draftKey?: string;
  humanHandling?: boolean;
  humanAgentName?: string;
  sessionBlocked?: boolean;
  identityVerification?: ReactNode;
  panelId: string;
  open: boolean;
  isDesktop: boolean;
  inline: boolean;
  colorMode: 'light' | 'dark';
  allowColorModeToggle: boolean;
  widgetAvailable: boolean;
  showBranding: boolean;
  businessLogo?: string;
  showPoweredBy: boolean;
  copy: AkilioResolvedCopy;
  locale: string;
  messages: AkilioChatMessage[];
  feedbackPending: Record<string, AkilioFeedbackRating | undefined>;
  streamingMessage?: AkilioChatMessage | null;
  loading: boolean;
  loadingLabel?: string;
  consentDecision: 'pending' | 'accepted' | 'rejected';
  consentGranted: boolean;
  requireConsent: boolean;
  privacyNotice: string;
  privacyNoticeUrl?: string;
  onConsentDecision: (decision: 'pending' | 'accepted' | 'rejected') => void;
  onClose: () => void;
  onToggleColorMode: () => void;
  onClear: () => void;
  onForgetIdentity?: () => void;
  onSubmit: (query: string) => Promise<AkilioChatResponse>;
  onVoiceSubmit?: (audio: Blob, signal: AbortSignal) => Promise<void>;
  onDraftChange?: (draft: string, manual: boolean) => void;
  onFeedback: (
    message: AkilioChatMessage,
    rating: AkilioFeedbackRating
  ) => void;
  contactRequestCapability?: AkilioContactRequestCapability;
  onContactRequest: (
    request: AkilioContactRequest,
    actionType: AkilioCustomerActionType
  ) => Promise<AkilioContactRequestResponse>;
  onConfirmExternalOperation?: (
    message: AkilioChatMessage,
    tool: AkilioAgentTool
  ) => Promise<void>;
  onConfirmHumanRequest: (
    message: AkilioChatMessage,
    tool: AkilioAgentTool,
    request: AkilioContactRequest
  ) => Promise<void>;
  onClarificationSubmit: (
    message: AkilioChatMessage,
    values: Record<string, string>,
    submission: string
  ) => Promise<void>;
  onSuggestion: (suggestion: string) => void;
  onProactiveAction: (action: AkilioProactiveAction) => void;
  /** Resolved starter prompts for the empty chat state. */
  starterQuestions?: string[];
  intentActions?: Array<{ intent: AkilioChatIntent; label: string }>;
  onIntentAction: (intent: AkilioChatIntent, label: string) => void;
  onProductClick: (
    message: AkilioChatMessage,
    product: AkilioProduct,
    variant?: AkilioProductVariant
  ) => void;
  onCommerceAction: (
    message: AkilioChatMessage,
    action: AkilioCommercePublicAction
  ) => Promise<void>;
  primaryColor?: string;
  slug?: string;
  cart: AkilioCart | null;
  cartLoading?: boolean;
  onRefreshCart: () => void;
  onCartAction: (
    line: AkilioCartLine,
    action: AkilioCartAction,
    quantity?: number
  ) => Promise<void>;
}

export type IntegrationDetection = {
  integration: IntegrationType;
  confidence: 'high' | 'medium' | 'low';
  signals: string[];
};
