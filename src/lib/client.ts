import pkg from '../../package.json';
import type {
  AkilioAuthConfig,
  AkilioChatRequest,
  AkilioChatResponse,
  AkilioChatStreamHandlers,
  AkilioCommerceEvent,
  AkilioContactRequest,
  AkilioContactRequestResponse,
  AkilioConversationResponse,
  AkilioFeedbackRating,
  AkilioMode,
  AkilioProjectConfig,
  AkilioWidgetTokenResponse,
} from '../types';
import { detectIntegration } from './detector';

export interface AkilioClientOptions {
  apiBaseUrl: string;
  auth?: AkilioAuthConfig;
  fetchImpl?: typeof fetch;
  mode: AkilioMode;
  locale: string;
}

interface CachedWidgetToken {
  token: string;
  tokenType: string;
  expiresAt: number;
  projectKey: string;
  subject?: string;
}

class AkilioHttpError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = 'AkilioHttpError';
    this.status = status;
    this.payload = payload;
  }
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
    throw new AkilioHttpError(message, response.status, payload);
  }
  return payload as T;
}

function stableStorageKey(
  apiBaseUrl: string,
  projectKey: string,
  subject?: string
): string {
  const scope = `${apiBaseUrl.replace(/\/$/, '')}|${projectKey}|${subject || 'anonymous'}`;
  let hash = 2166136261;
  for (let index = 0; index < scope.length; index += 1) {
    hash ^= scope.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `akilio:widget-token:v1:${(hash >>> 0).toString(16)}`;
}

function readSessionToken(key: string): CachedWidgetToken | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as CachedWidgetToken) : null;
  } catch {
    return null;
  }
}

function writeSessionToken(key: string, token: CachedWidgetToken | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.sessionStorage.setItem(key, JSON.stringify(token));
    else window.sessionStorage.removeItem(key);
  } catch {
    // Storage may be blocked by browser privacy settings; the in-memory cache still works.
  }
}

export class AkilioClient {
  private apiBaseUrl: string;
  private fetchImpl: typeof fetch;
  private auth?: AkilioAuthConfig;
  private widgetToken: CachedWidgetToken | null = null;
  private widgetTokenPromise: Promise<CachedWidgetToken> | null = null;
  private widgetTokenPromiseKey: string | null = null;
  private mode: AkilioMode;
  private locale: string;

  constructor(options: AkilioClientOptions) {
    this.apiBaseUrl = options.apiBaseUrl;
    const fetchFunction = options.fetchImpl || globalThis.fetch;
    if (!fetchFunction)
      throw new Error('Fetch API is not available in this environment');
    this.fetchImpl = fetchFunction.bind(globalThis);
    this.auth = options.auth;
    this.mode = options.mode;
    this.locale = options.locale;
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

  private tokenIsUsable(
    token: CachedWidgetToken,
    projectKey: string,
    subject?: string
  ): boolean {
    const leewaySeconds = Math.max(
      0,
      this.auth?.tokenRefreshLeewaySeconds ?? 30
    );
    return (
      token.projectKey === projectKey &&
      token.subject === subject &&
      token.expiresAt > Date.now() + leewaySeconds * 1000
    );
  }

  private clearWidgetToken(projectKey: string, subject?: string): void {
    this.widgetToken = null;
    writeSessionToken(
      stableStorageKey(this.apiBaseUrl, projectKey, subject),
      null
    );
  }

  private async issueWidgetToken(
    projectKey: string,
    subject?: string
  ): Promise<CachedWidgetToken> {
    const response = await this.publicRequest<AkilioWidgetTokenResponse>(
      `/workspaces/${encodeURIComponent(projectKey)}/widget-token/`,
      {
        method: 'POST',
        body: JSON.stringify(subject ? { subject } : {}),
      }
    );
    const expiresIn = Math.max(1, Number(response.expires_in) || 1);
    const token: CachedWidgetToken = {
      token: response.token,
      tokenType: response.token_type || 'Bearer',
      expiresAt: Date.now() + expiresIn * 1000,
      projectKey,
      subject,
    };
    this.widgetToken = token;
    writeSessionToken(
      stableStorageKey(this.apiBaseUrl, projectKey, subject),
      token
    );
    this.auth?.onWidgetToken?.({
      token: token.token,
      tokenType: token.tokenType,
      expiresAt: token.expiresAt,
    });
    return token;
  }

  private async ensureWidgetToken(
    projectKey: string,
    subject?: string,
    forceRefresh = false
  ): Promise<CachedWidgetToken> {
    if (
      !forceRefresh &&
      this.widgetToken &&
      this.tokenIsUsable(this.widgetToken, projectKey, subject)
    ) {
      return this.widgetToken;
    }

    const storageKey = stableStorageKey(this.apiBaseUrl, projectKey, subject);
    if (!forceRefresh) {
      const stored = readSessionToken(storageKey);
      if (stored && this.tokenIsUsable(stored, projectKey, subject)) {
        this.widgetToken = stored;
        return stored;
      }
    }

    if (forceRefresh) this.clearWidgetToken(projectKey, subject);
    const requestKey = `${projectKey}|${subject || ''}`;
    if (!this.widgetTokenPromise || this.widgetTokenPromiseKey !== requestKey) {
      this.widgetTokenPromiseKey = requestKey;
      this.widgetTokenPromise = this.issueWidgetToken(
        projectKey,
        subject
      ).finally(() => {
        if (this.widgetTokenPromiseKey === requestKey) {
          this.widgetTokenPromise = null;
          this.widgetTokenPromiseKey = null;
        }
      });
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
    const headers = await this.baseHeaders(Boolean(init.body));
    const hostToken = await this.hostManagedToken();

    if (hostToken) {
      headers.Authorization = `${this.auth?.tokenScheme || 'Bearer'} ${hostToken}`;
      return this.execute<T>(path, init, headers);
    }

    if (this.auth?.autoIssueWidgetToken === false) {
      throw new Error('No widget authentication token is available');
    }

    let widgetToken = await this.ensureWidgetToken(projectKey, subject);
    headers.Authorization = `${widgetToken.tokenType} ${widgetToken.token}`;

    try {
      return await this.execute<T>(path, init, headers);
    } catch (error) {
      if (!(error instanceof AkilioHttpError) || error.status !== 401)
        throw error;
      widgetToken = await this.ensureWidgetToken(projectKey, subject, true);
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
      const widgetToken = await this.ensureWidgetToken(projectKey, subject);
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
      const refreshed = await this.ensureWidgetToken(projectKey, subject, true);
      headers.Authorization = `${refreshed.tokenType} ${refreshed.token}`;
      response = await request();
    }
    if (!response.ok) await parseJsonResponse(response);
    return response;
  }

  getProjectConfig(projectKey: string): Promise<AkilioProjectConfig> {
    const integration = detectIntegration();
    return this.publicRequest(
      `/workspaces/${encodeURIComponent(projectKey)}/config/`,
      {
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
      }
    );
  }

  async prepareWidgetToken(
    projectKey: string,
    subject?: string
  ): Promise<void> {
    if (this.hasHostManagedToken() || this.auth?.autoIssueWidgetToken === false)
      return;
    await this.ensureWidgetToken(projectKey, subject);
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
        throw new Error(
          String(
            data.detail ||
              data.error ||
              data.message ||
              'Streaming request failed'
          )
        );
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || '';
      for (const block of blocks) dispatch(block);
      if (done) break;
    }
    if (buffer.trim()) dispatch(buffer);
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
    return this.authenticatedRequest(
      projectKey,
      subject,
      '/commerce/events/',
      { method: 'POST', body: JSON.stringify(event) }
    );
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
        body: JSON.stringify({ project_key: projectKey, ...request }),
      }
    );
  }
}
