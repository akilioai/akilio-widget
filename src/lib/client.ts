import pkg from '../../package.json';
import { readLocalValue, writeLocalValue } from '../hooks/storage';
import type {
  AkilioAuthConfig,
  AkilioCapability,
  AkilioCapabilityConfirmation,
  AkilioChatRequest,
  AkilioChatResponse,
  AkilioChatStreamHandlers,
  AkilioCommerceEvent,
  AkilioContactRequest,
  AkilioContactRequestResponse,
  AkilioConversationResponse,
  AkilioCurrentCartResponse,
  AkilioCustomerServiceToolResponse,
  AkilioEntryContext,
  AkilioFeedbackRating,
  AkilioIdentitySession,
  AkilioIdentityVerification,
  AkilioMode,
  AkilioProjectConfig,
  AkilioWidgetAnalyticsEvent,
  AkilioWidgetTokenResponse,
  IntegrationType,
} from '../types';
import { detectIntegration } from './detector';
import {
  subscribeNativeConversation,
  type NativeHandoverContact,
  type NativeHandoverState,
  type NativeHistoryPage,
  type NativeSubscriptionOptions,
} from './native-handover';

export interface AkilioClientOptions {
  apiBaseUrl: string;
  auth?: AkilioAuthConfig;
  fetchImpl?: typeof fetch;
  mode: AkilioMode;
  locale: string;
  integration?: IntegrationType;
}

interface CachedWidgetToken {
  token: string;
  tokenType: string;
  expiresAt: number;
  projectKey: string;
}

export class AkilioHttpError extends Error {
  status: number;
  payload: unknown;
  retryAfterSeconds?: number;
  errorCode?: string;

  constructor(
    message: string,
    status: number,
    payload: unknown,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'AkilioHttpError';
    this.status = status;
    this.payload = payload;
    if (
      payload &&
      typeof payload === 'object' &&
      'error_code' in payload &&
      typeof payload.error_code === 'string'
    )
      this.errorCode = payload.error_code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class AkilioStreamError extends Error {
  constructor(
    public code: string,
    message: string,
    public errorCode?: string
  ) {
    super(message);
    this.name = 'AkilioStreamError';
  }
}

/** Retry only a rejected stale conversation, never ambiguous network/tool failures. */
export async function recoverMissingConversation<T>(
  request: AkilioChatRequest,
  send: (request: AkilioChatRequest) => Promise<T>,
  reset: () => void,
  allowReset = true
): Promise<T> {
  try {
    return await send(request);
  } catch (error) {
    const missing =
      (error instanceof AkilioStreamError &&
        error.errorCode === 'conversation_not_found') ||
      (error instanceof AkilioHttpError &&
        error.status === 404 &&
        error.errorCode === 'conversation_not_found');
    if (!allowReset || !request.conversation_id || !missing) throw error;
    reset();
    // Conversation-bound actions must be initiated again in the fresh session.
    if (
      request.capability_confirmation_id ||
      request.clarification_response ||
      request.external_resume_token
    )
      throw error;
    const { conversation_id, context_id, ...freshRequest } = request;
    return send(freshRequest);
  }
}

function getRetryAfterSeconds(response: Response): number | undefined {
  const value = response.headers.get('Retry-After');
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const date = Date.parse(value);
  return Number.isNaN(date)
    ? undefined
    : Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let payload: any = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { detail: text };
  }
  if (!response.ok) {
    const message =
      payload?.detail ||
      payload?.error ||
      payload?.message ||
      `Request failed with status ${response.status}`;
    throw new AkilioHttpError(
      message,
      response.status,
      payload,
      response.status === 429 ? getRetryAfterSeconds(response) : undefined
    );
  }
  return payload as T;
}

function continuationStorageKey(
  apiBaseUrl: string,
  projectKey: string
): string {
  const scope = `${apiBaseUrl.replace(/\/$/, '')}|${projectKey}`;
  let hash = 2166136261;
  for (let index = 0; index < scope.length; index += 1) {
    hash ^= scope.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `akilio:continuation:v1:${(hash >>> 0).toString(16)}`;
}

function readContinuation(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return readLocalValue(key);
  } catch {
    return null;
  }
}

function writeContinuation(key: string, continuation: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (continuation) writeLocalValue(key, continuation);
    else writeLocalValue(key, null);
  } catch {
    // Storage may be blocked by browser privacy settings; the session remains usable.
  }
}

export class AkilioClient {
  private apiBaseUrl: string;
  private fetchImpl: typeof fetch;
  private auth?: AkilioAuthConfig;
  private widgetToken: CachedWidgetToken | null = null;
  // Shared storage can change in another tab. An active chat must not adopt
  // another anonymous identity when its short-lived access token expires.
  private continuations = new Map<string, string>();
  private voiceRequestIds = new WeakMap<Blob, string>();
  private widgetTokenPromise: Promise<CachedWidgetToken> | null = null;
  private widgetTokenPromiseKey: string | null = null;
  private mode: AkilioMode;
  private locale: string;
  private integration?: IntegrationType;

  constructor(options: AkilioClientOptions) {
    this.apiBaseUrl = options.apiBaseUrl;
    const fetchFunction = options.fetchImpl || globalThis.fetch;
    if (!fetchFunction)
      throw new Error('Fetch API is not available in this environment');
    this.fetchImpl = fetchFunction.bind(globalThis);
    this.auth = options.auth;
    this.mode = options.mode;
    this.locale = options.locale;
    this.integration = options.integration;
  }

  private hasHostManagedToken(): boolean {
    return Boolean(this.auth?.getAccessToken || this.auth?.accessToken);
  }

  private async hostManagedToken(): Promise<string | null> {
    const token = this.auth?.getAccessToken
      ? await this.auth.getAccessToken()
      : this.auth?.accessToken;
    return token || null;
  }

  private tokenIsUsable(token: CachedWidgetToken, projectKey: string): boolean {
    const leewaySeconds = Math.max(
      0,
      this.auth?.tokenRefreshLeewaySeconds ?? 30
    );
    return (
      token.projectKey === projectKey &&
      token.expiresAt > Date.now() + leewaySeconds * 1000
    );
  }

  private clearWidgetToken(): void {
    this.widgetToken = null;
  }

  private clearAnonymousIdentity(projectKey: string): void {
    this.clearWidgetToken();
    this.widgetTokenPromise = null;
    this.widgetTokenPromiseKey = null;
    this.continuations.delete(projectKey);
    writeContinuation(
      continuationStorageKey(this.apiBaseUrl, projectKey),
      null
    );
  }

  private async issueWidgetToken(
    projectKey: string
  ): Promise<CachedWidgetToken> {
    const continuationKey = continuationStorageKey(this.apiBaseUrl, projectKey);
    const storedContinuation = readContinuation(continuationKey);
    const continuation =
      this.continuations.get(projectKey) || storedContinuation;
    const response = await this.publicRequest<AkilioWidgetTokenResponse>(
      `/workspaces/${encodeURIComponent(projectKey)}/widget-token/`,
      {
        method: 'POST',
        body: JSON.stringify(
          continuation
            ? { continuation_token: continuation }
            : { anonymous: true }
        ),
      }
    );
    if (!response.continuation_token) {
      throw new Error('Anonymous session continuation credential is missing');
    }
    this.continuations.set(projectKey, response.continuation_token);
    // Do not overwrite a different identity installed by another active client.
    // The backend's signed continuation credentials remain valid after renewal.
    const latestStored = readContinuation(continuationKey);
    if (!latestStored || latestStored === continuation) {
      writeContinuation(continuationKey, response.continuation_token);
    }
    const expiresIn = Math.max(1, Number(response.expires_in) || 1);
    const token: CachedWidgetToken = {
      token: response.token,
      tokenType: response.token_type || 'Bearer',
      expiresAt: Date.now() + expiresIn * 1000,
      projectKey,
    };
    this.widgetToken = token;
    this.auth?.onWidgetToken?.({
      token: token.token,
      tokenType: token.tokenType,
      expiresAt: token.expiresAt,
    });
    return token;
  }

  private async ensureWidgetToken(
    projectKey: string,
    forceRefresh = false
  ): Promise<CachedWidgetToken> {
    if (
      !forceRefresh &&
      this.widgetToken &&
      this.tokenIsUsable(this.widgetToken, projectKey)
    ) {
      return this.widgetToken;
    }

    if (forceRefresh) this.clearWidgetToken();
    const requestKey = projectKey;
    if (!this.widgetTokenPromise || this.widgetTokenPromiseKey !== requestKey) {
      this.widgetTokenPromiseKey = requestKey;
      this.widgetTokenPromise = this.issueWidgetToken(projectKey).finally(
        () => {
          if (this.widgetTokenPromiseKey === requestKey) {
            this.widgetTokenPromise = null;
            this.widgetTokenPromiseKey = null;
          }
        }
      );
    }
    return this.widgetTokenPromise;
  }

  private async baseHeaders(
    contentType = false
  ): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(this.auth?.headers || {}),
    };
    if (contentType) headers['Content-Type'] = 'application/json';
    if (this.auth?.apiKey)
      headers[this.auth.apiKeyHeader || 'X-Akilio-Key'] = this.auth.apiKey;
    return headers;
  }

  private async execute<T>(
    path: string,
    init: RequestInit,
    headers: Record<string, string>
  ): Promise<T> {
    const response = await this.fetchImpl(joinUrl(this.apiBaseUrl, path), {
      ...init,
      credentials: this.auth?.credentials || 'omit',
      headers: { ...headers, ...(init.headers || {}) },
    });
    return parseJsonResponse<T>(response);
  }

  private async publicRequest<T>(
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    return this.execute<T>(
      path,
      init,
      await this.baseHeaders(Boolean(init.body))
    );
  }

  private async authenticatedRequest<T>(
    projectKey: string,
    subject: string | undefined,
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    const headers = await this.baseHeaders(
      Boolean(init.body) &&
        !(typeof FormData !== 'undefined' && init.body instanceof FormData)
    );
    if (typeof FormData !== 'undefined' && init.body instanceof FormData) {
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === 'content-type') delete headers[key];
      }
    }
    const hostToken = await this.hostManagedToken();

    if (hostToken) {
      headers.Authorization = `${this.auth?.tokenScheme || 'Bearer'} ${hostToken}`;
      return this.execute<T>(path, init, headers);
    }

    if (this.auth?.autoIssueWidgetToken === false) {
      throw new Error('No widget authentication token is available');
    }

    let widgetToken = await this.ensureWidgetToken(projectKey);
    headers.Authorization = `${widgetToken.tokenType} ${widgetToken.token}`;

    try {
      return await this.execute<T>(path, init, headers);
    } catch (error) {
      if (!(error instanceof AkilioHttpError) || error.status !== 401)
        throw error;
      widgetToken = await this.ensureWidgetToken(projectKey, true);
      headers.Authorization = `${widgetToken.tokenType} ${widgetToken.token}`;
      return this.execute<T>(path, init, headers);
    }
  }

  private async authenticatedResponse(
    projectKey: string,
    subject: string | undefined,
    path: string,
    init: RequestInit = {}
  ): Promise<Response> {
    const headers = await this.baseHeaders(Boolean(init.body));
    headers.Accept = 'text/event-stream';
    const hostToken = await this.hostManagedToken();
    if (hostToken) {
      headers.Authorization = `${this.auth?.tokenScheme || 'Bearer'} ${hostToken}`;
    } else {
      if (this.auth?.autoIssueWidgetToken === false) {
        throw new Error('No widget authentication token is available');
      }
      const widgetToken = await this.ensureWidgetToken(projectKey);
      headers.Authorization = `${widgetToken.tokenType} ${widgetToken.token}`;
    }

    const request = () =>
      this.fetchImpl(joinUrl(this.apiBaseUrl, path), {
        ...init,
        credentials: this.auth?.credentials || 'omit',
        headers: { ...headers, ...(init.headers || {}) },
      });
    let response = await request();
    if (response.status === 401 && !hostToken) {
      await response.body?.cancel().catch(() => undefined);
      const refreshed = await this.ensureWidgetToken(projectKey, true);
      headers.Authorization = `${refreshed.tokenType} ${refreshed.token}`;
      response = await request();
    }
    if (!response.ok) await parseJsonResponse(response);
    return response;
  }

  requestNativeHandover(
    projectKey: string,
    conversationId: string,
    idempotencyKey: string,
    contact?: NativeHandoverContact
  ): Promise<NativeHandoverState> {
    return this.authenticatedRequest(
      projectKey,
      undefined,
      `/chat/conversations/${encodeURIComponent(conversationId)}/handover/`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(contact ?? {}),
      }
    );
  }

  saveNativePush(
    project: string,
    conversation: string,
    subscription: {
      endpoint: string;
      keys: Record<string, string>;
      return_path: string;
    }
  ): Promise<void> {
    return this.authenticatedRequest(
      project,
      undefined,
      `/chat/conversations/${encodeURIComponent(conversation)}/push-subscription/`,
      { method: 'POST', body: JSON.stringify(subscription) }
    );
  }

  updateNativePushPresence(
    project: string,
    conversation: string,
    endpoint: string,
    tabId: string,
    foreground: boolean
  ): Promise<void> {
    return this.authenticatedRequest(
      project,
      undefined,
      `/chat/conversations/${encodeURIComponent(conversation)}/push-subscription/`,
      {
        method: 'PATCH',
        keepalive: !foreground,
        body: JSON.stringify({ endpoint, tab_id: tabId, foreground }),
      }
    );
  }

  removeNativePush(
    project: string,
    conversation: string,
    endpoint: string
  ): Promise<void> {
    return this.authenticatedRequest(
      project,
      undefined,
      `/chat/conversations/${encodeURIComponent(conversation)}/push-subscription/`,
      { method: 'DELETE', body: JSON.stringify({ endpoint }) }
    );
  }

  withdrawNativeHandover(
    projectKey: string,
    conversationId: string,
    episodeId: string,
    expectedRevision: number,
    idempotencyKey: string
  ): Promise<NativeHandoverState> {
    return this.authenticatedRequest(
      projectKey,
      undefined,
      `/chat/conversations/${encodeURIComponent(conversationId)}/handover/withdraw/`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          episode_id: episodeId,
          expected_revision: expectedRevision,
        }),
      }
    );
  }

  sendNativeCustomerMessage(
    projectKey: string,
    conversationId: string,
    content: string,
    idempotencyKey: string,
    request?: Partial<AkilioChatRequest>
  ): Promise<
    | AkilioChatResponse
    | {
        accepted: true;
        conversation_id: string;
        message_id: string;
        context_id: string | null;
        response_type: 'human_handover';
      }
  > {
    return this.authenticatedRequest(projectKey, undefined, '/chat/', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({
        ...request,
        conversation_id: conversationId,
        message: content,
      }),
    });
  }

  async rotateNativeSession(
    projectKey: string,
    conversationId: string,
    idempotencyKey: string
  ): Promise<AkilioWidgetTokenResponse> {
    const oldContinuation = this.continuations.get(projectKey);
    const response = await this.authenticatedRequest<AkilioWidgetTokenResponse>(
      projectKey,
      undefined,
      `/chat/conversations/${encodeURIComponent(conversationId)}/session/rotate/`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({}),
      }
    );
    const expiresAt =
      Date.now() + Math.max(1, Number(response.expires_in) || 1) * 1000;
    this.widgetToken = {
      projectKey,
      token: response.token,
      tokenType: response.token_type || 'Bearer',
      expiresAt,
    };
    if (response.continuation_token) {
      this.continuations.set(projectKey, response.continuation_token);
      const storageKey = continuationStorageKey(this.apiBaseUrl, projectKey);
      const stored = readContinuation(storageKey);
      if (!stored || stored === oldContinuation)
        writeContinuation(storageKey, response.continuation_token);
    }
    this.auth?.onWidgetToken?.({
      token: response.token,
      tokenType: response.token_type || 'Bearer',
      expiresAt,
    });
    return response;
  }

  revokeNativeSession(
    projectKey: string,
    conversationId: string
  ): Promise<void> {
    return this.authenticatedRequest(
      projectKey,
      undefined,
      `/chat/conversations/${encodeURIComponent(conversationId)}/session/`,
      { method: 'DELETE' }
    );
  }

  getNativeHistory(
    projectKey: string,
    conversationId: string,
    options: { cursor?: string; limit?: number; signal?: AbortSignal } = {}
  ): Promise<NativeHistoryPage> {
    const query = new URLSearchParams();
    if (options.cursor) query.set('cursor', options.cursor);
    if (options.limit) query.set('limit', String(options.limit));
    const suffix = query.size ? `?${query}` : '';
    return this.authenticatedRequest(
      projectKey,
      undefined,
      `/chat/conversations/${encodeURIComponent(conversationId)}/messages/${suffix}`,
      { signal: options.signal }
    );
  }

  watchNativeConversation(
    projectKey: string,
    conversationId: string,
    options: NativeSubscriptionOptions
  ) {
    return subscribeNativeConversation(
      {
        history: (cursor, signal) =>
          this.getNativeHistory(projectKey, conversationId, { cursor, signal }),
        events: (cursor, signal) =>
          this.authenticatedResponse(
            projectKey,
            undefined,
            `/chat/conversations/${encodeURIComponent(conversationId)}/events/`,
            { signal, headers: { 'Last-Event-ID': cursor } }
          ),
      },
      options
    );
  }

  getProjectConfig(projectKey: string): Promise<AkilioProjectConfig> {
    const integration = this.integration || detectIntegration();
    const request = this.hasHostManagedToken()
      ? (path: string, init: RequestInit) =>
          this.authenticatedRequest<AkilioProjectConfig>(
            projectKey,
            undefined,
            path,
            init
          )
      : (path: string, init: RequestInit) =>
          this.publicRequest<AkilioProjectConfig>(path, init);
    return request(`/workspaces/${encodeURIComponent(projectKey)}/config/`, {
      method: 'POST',
      body: JSON.stringify({
        widget: {
          version: pkg.version,
          mode: this.mode,
          locale: this.locale,
          integration: integration,
        },
        browser: {
          screen_width: window.innerWidth,
          viewport_width: window.innerWidth,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          referrer: document.referrer || undefined,
        },
      }),
    });
  }

  async prepareWidgetToken(projectKey: string): Promise<void> {
    if (this.hasHostManagedToken() || this.auth?.autoIssueWidgetToken === false)
      return;
    await this.ensureWidgetToken(projectKey);
  }

  forgetAnonymousIdentity(projectKey: string): void {
    this.clearAnonymousIdentity(projectKey);
  }

  async getCapabilities(
    projectKey: string,
    subject?: string
  ): Promise<AkilioCapability[]> {
    const payload = await this.authenticatedRequest<
      AkilioCapability[] | { results?: AkilioCapability[] }
    >(projectKey, subject, '/capabilities/', {
      method: 'GET',
    });
    return Array.isArray(payload) ? payload : payload.results || [];
  }

  getCurrentCart(
    projectKey: string,
    subject?: string
  ): Promise<AkilioCurrentCartResponse> {
    return this.authenticatedRequest(
      projectKey,
      subject,
      '/commerce/cart/current/',
      { method: 'GET' }
    );
  }

  createCapabilityConfirmation(
    projectKey: string,
    subject: string | undefined,
    capabilityId: string,
    payload: Record<string, unknown>,
    entryContext?: AkilioEntryContext | null
  ): Promise<AkilioCapabilityConfirmation> {
    return this.authenticatedRequest(
      projectKey,
      subject,
      '/capabilities/confirmations/',
      {
        method: 'POST',
        body: JSON.stringify({
          capability_id: capabilityId,
          payload,
          entry_context: entryContext || undefined,
        }),
      }
    );
  }

  confirmCapability(
    projectKey: string,
    subject: string | undefined,
    confirmationId: string
  ): Promise<AkilioCapabilityConfirmation> {
    return this.authenticatedRequest(
      projectKey,
      subject,
      `/capabilities/confirmations/${encodeURIComponent(confirmationId)}/confirm/`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  }

  executeCustomerServiceTool(
    projectKey: string,
    subject: string | undefined,
    toolId: string,
    payload: Record<string, unknown>,
    options?: {
      confirmationId?: string;
      entryContext?: AkilioEntryContext | null;
    }
  ): Promise<AkilioCustomerServiceToolResponse> {
    return this.authenticatedRequest(
      projectKey,
      subject,
      `/capabilities/customer-service/${encodeURIComponent(toolId)}/`,
      {
        method: 'POST',
        body: JSON.stringify({
          payload,
          confirmation_id: options?.confirmationId,
          entry_context: options?.entryContext || undefined,
        }),
      }
    );
  }

  sendWidgetEvent(
    projectKey: string,
    subject: string | undefined,
    event: AkilioWidgetAnalyticsEvent
  ): Promise<void> {
    return this.authenticatedRequest<void>(
      projectKey,
      subject,
      '/widget/events/',
      { method: 'POST', body: JSON.stringify(event) }
    );
  }

  async transcribeVoice(
    projectKey: string,
    subject: string | undefined,
    audio: Blob,
    signal?: AbortSignal
  ): Promise<{ transcript: string; id: string }> {
    type VoiceStatus = {
      id: string;
      status: string;
      transcript: string;
      language: string;
      error: string;
    };
    const body = new FormData();
    const extension = audio.type.includes('mp4')
      ? 'm4a'
      : audio.type.includes('ogg')
        ? 'ogg'
        : 'webm';
    body.append('audio', audio, 'voice.' + extension);
    body.append('workspace_key', projectKey);
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      const requestId = this.voiceRequestIds.get(audio) || crypto.randomUUID();
      this.voiceRequestIds.set(audio, requestId);
      body.append('request_id', requestId);
    }
    let result = await this.authenticatedRequest<VoiceStatus>(
      projectKey,
      subject,
      '/chat/voice/',
      { method: 'POST', body, signal }
    );
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      if (result.status === 'completed' && result.transcript.trim())
        return { transcript: result.transcript, id: result.id };
      if (result.status === 'failed') {
        this.voiceRequestIds.delete(audio);
        throw new Error(result.error || 'VOICE_TRANSCRIPTION_FAILED');
      }
      await new Promise<void>((resolve, reject) => {
        const abort = () => {
          clearTimeout(timer);
          signal?.removeEventListener('abort', abort);
          reject(new DOMException('Cancelled', 'AbortError'));
        };
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', abort);
          resolve();
        }, 3000);
        signal?.addEventListener('abort', abort, { once: true });
      });
      result = await this.authenticatedRequest<VoiceStatus>(
        projectKey,
        subject,
        '/chat/voice/' +
          encodeURIComponent(result.id) +
          '/?workspace_key=' +
          encodeURIComponent(projectKey),
        { signal }
      );
    }
    throw new Error('VOICE_TRANSCRIPTION_TIMEOUT');
  }

  requestIdentityVerification(
    projectKey: string,
    subject: string | undefined,
    conversationId: string,
    value: string,
    purpose: 'identity' | 'step_up' = 'identity',
    signal?: AbortSignal,
    identifierType: 'email' | 'phone' = 'email'
  ): Promise<AkilioIdentityVerification> {
    return this.authenticatedRequest(
      projectKey,
      subject,
      '/customer-identity/verifications/',
      {
        method: 'POST',
        signal,
        cache: 'no-store',
        body: JSON.stringify({
          workspace_key: projectKey,
          conversation_id: conversationId,
          type: identifierType,
          value,
          purpose,
        }),
      }
    );
  }
  confirmIdentityVerification(
    projectKey: string,
    subject: string | undefined,
    conversationId: string,
    verificationId: string,
    code: string,
    signal?: AbortSignal
  ): Promise<{
    verified: boolean;
    assurance_level: string | null;
    expires_at: string | null;
  }> {
    return this.authenticatedRequest(
      projectKey,
      subject,
      `/customer-identity/verifications/${encodeURIComponent(verificationId)}/confirm/`,
      {
        method: 'POST',
        signal,
        cache: 'no-store',
        body: JSON.stringify({
          workspace_key: projectKey,
          conversation_id: conversationId,
          code,
        }),
      }
    );
  }
  resendIdentityVerification(
    projectKey: string,
    subject: string | undefined,
    conversationId: string,
    verificationId: string,
    signal?: AbortSignal
  ): Promise<AkilioIdentityVerification> {
    return this.authenticatedRequest(
      projectKey,
      subject,
      `/customer-identity/verifications/${encodeURIComponent(verificationId)}/resend/`,
      {
        method: 'POST',
        signal,
        cache: 'no-store',
        body: JSON.stringify({
          workspace_key: projectKey,
          conversation_id: conversationId,
        }),
      }
    );
  }
  getIdentitySession(
    projectKey: string,
    subject: string | undefined,
    conversationId: string,
    signal?: AbortSignal
  ): Promise<AkilioIdentitySession> {
    return this.authenticatedRequest(
      projectKey,
      subject,
      `/customer-identity/session/?workspace_key=${encodeURIComponent(projectKey)}&conversation_id=${encodeURIComponent(conversationId)}`,
      { signal, cache: 'no-store' }
    );
  }

  sendMessage(
    projectKey: string,
    subject: string | undefined,
    request: AkilioChatRequest
  ): Promise<AkilioChatResponse> {
    return this.authenticatedRequest(projectKey, subject, '/chat/', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  async sendMessageStream(
    projectKey: string,
    subject: string | undefined,
    request: AkilioChatRequest,
    handlers: AkilioChatStreamHandlers = {},
    signal?: AbortSignal
  ): Promise<AkilioChatResponse> {
    let response: Response;
    try {
      response = await this.authenticatedResponse(
        projectKey,
        subject,
        '/chat/stream/',
        { method: 'POST', body: JSON.stringify(request), signal }
      );
    } catch (error) {
      if (
        error instanceof AkilioHttpError &&
        [404, 405, 406, 415, 501].includes(error.status)
      ) {
        return this.sendMessage(projectKey, subject, request);
      }
      throw error;
    }
    if (!response.body)
      throw new Error('Streaming response body is unavailable');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalPayload: AkilioChatResponse | null = null;

    const dispatch = (block: string) => {
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of block.split(/\r?\n/)) {
        if (!line || line.startsWith(':')) continue;
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
      }
      if (!dataLines.length) return;
      let data: Record<string, unknown>;
      try {
        const parsed = JSON.parse(dataLines.join('\n')) as unknown;
        data =
          parsed && typeof parsed === 'object'
            ? (parsed as Record<string, unknown>)
            : { value: parsed };
      } catch {
        data = { detail: dataLines.join('\n') };
      }
      handlers.onEvent?.({ event: eventName, data });
      if (eventName === 'status') {
        handlers.onStatus?.(String(data.stage || ''), data);
      } else if (eventName === 'conversation') {
        const id = data.conversation_id || data.id;
        if (id) handlers.onConversation?.(String(id));
      } else if (eventName === 'answer.delta') {
        if (typeof data.delta === 'string') handlers.onDelta?.(data.delta);
      } else if (eventName === 'final') {
        finalPayload = data as unknown as AkilioChatResponse;
      } else if (eventName === 'error') {
        throw new AkilioStreamError(
          String(data.code || 'stream_failed'),
          String(
            data.detail ||
              data.error ||
              data.message ||
              'Streaming request failed'
          ),
          typeof data.error_code === 'string' ? data.error_code : undefined
        );
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() || '';
        for (const block of blocks) dispatch(block);
        if (done) break;
      }
      if (buffer.trim()) dispatch(buffer);
    } finally {
      // Release a rejected SSE response before opening the recovery request.
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
    if (!finalPayload)
      throw new Error('The stream ended before a final response was received');
    return finalPayload;
  }

  getConversation(
    projectKey: string,
    subject: string | undefined,
    conversationId: string
  ): Promise<AkilioConversationResponse> {
    const searchParams = new URLSearchParams({ project_key: projectKey });
    return this.authenticatedRequest(
      projectKey,
      subject,
      `/conversations/${encodeURIComponent(conversationId)}/?${searchParams}`
    );
  }

  deleteConversation(
    projectKey: string,
    subject: string | undefined,
    conversationId: string
  ): Promise<void> {
    const searchParams = new URLSearchParams({ project_key: projectKey });
    return this.authenticatedRequest(
      projectKey,
      subject,
      `/conversations/${encodeURIComponent(conversationId)}/?${searchParams}`,
      { method: 'DELETE' }
    );
  }

  sendCommerceEvent(
    projectKey: string,
    subject: string | undefined,
    event: AkilioCommerceEvent
  ): Promise<void> {
    return this.authenticatedRequest(projectKey, subject, '/commerce/events/', {
      method: 'POST',
      body: JSON.stringify(event),
    });
  }

  sendFeedback(params: {
    projectKey: string;
    subject?: string;
    messageId: string;
    rating: AkilioFeedbackRating;
    comment?: string;
    metadata?: Record<string, unknown>;
  }): Promise<{ ok: boolean; feedback_id: string }> {
    return this.authenticatedRequest(
      params.projectKey,
      params.subject,
      `/messages/${encodeURIComponent(params.messageId)}/feedback/`,
      {
        method: 'POST',
        body: JSON.stringify({
          project_key: params.projectKey,
          rating: params.rating,
          comment: params.comment || '',
          metadata: params.metadata || {},
        }),
      }
    );
  }

  sendContactRequest(
    projectKey: string,
    subject: string | undefined,
    request: AkilioContactRequest
  ): Promise<AkilioContactRequestResponse> {
    return this.authenticatedRequest(
      projectKey,
      subject,
      '/chat/contact-requests/',
      {
        method: 'POST',
        body: JSON.stringify({ workspace_key: projectKey, ...request }),
      }
    );
  }

  sendHumanHandoff(
    projectKey: string,
    subject: string | undefined,
    request: AkilioContactRequest
  ): Promise<AkilioContactRequestResponse> {
    return this.authenticatedRequest(projectKey, subject, '/chat/handoffs/', {
      method: 'POST',
      body: JSON.stringify({ workspace_key: projectKey, ...request }),
    });
  }
}
