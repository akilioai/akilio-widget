import type {
  AkilioAuthConfig,
  AkilioChatRequest,
  AkilioChatResponse,
  AkilioConversationResponse,
  AkilioFeedbackRating,
  AkilioProjectConfig,
} from '../types'

export interface AkilioClientOptions {
  apiBaseUrl: string
  auth?: AkilioAuthConfig
  fetchImpl?: typeof fetch
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const text = await response.text()
  let payload: any = {}
  try { payload = text ? JSON.parse(text) : {} } catch { payload = { detail: text } }
  if (!response.ok) {
    const message = payload?.detail || payload?.error || payload?.message || `Request failed with status ${response.status}`
    throw new Error(message)
  }
  return payload as T
}

export class AkilioClient {
  private apiBaseUrl: string
  private fetchImpl: typeof fetch
  private auth?: AkilioAuthConfig

  constructor(options: AkilioClientOptions) {
    this.apiBaseUrl = options.apiBaseUrl
    const fetchFunction = options.fetchImpl || globalThis.fetch
    if (!fetchFunction) throw new Error('Fetch API is not available in this environment')
    // Native window.fetch requires its original receiver in some browsers.
    // Binding it prevents: Failed to execute 'fetch' on 'Window': Illegal invocation.
    this.fetchImpl = fetchFunction.bind(globalThis)
    this.auth = options.auth
  }

  private async headers(contentType = false): Promise<Record<string, string>> {
    const headers: Record<string, string> = { Accept: 'application/json', ...(this.auth?.headers || {}) }
    if (contentType) headers['Content-Type'] = 'application/json'
    const token = this.auth?.getAccessToken ? await this.auth.getAccessToken() : this.auth?.accessToken
    if (token) headers.Authorization = `${this.auth?.tokenScheme || 'Bearer'} ${token}`
    if (this.auth?.apiKey) headers[this.auth.apiKeyHeader || 'X-Akilio-Key'] = this.auth.apiKey
    return headers
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await this.fetchImpl(joinUrl(this.apiBaseUrl, path), {
      ...init,
      credentials: this.auth?.credentials || 'omit',
      headers: { ...(await this.headers(Boolean(init.body))), ...(init.headers || {}) },
    })
    return parseJsonResponse<T>(response)
  }

  getProjectConfig(projectKey: string): Promise<AkilioProjectConfig> {
    return this.request(`/api/v1/projects/${encodeURIComponent(projectKey)}/config/`)
  }

  sendMessage(request: AkilioChatRequest): Promise<AkilioChatResponse> {
    return this.request('/api/v1/chat/', { method: 'POST', body: JSON.stringify(request) })
  }

  getConversation(projectKey: string, conversationId: string): Promise<AkilioConversationResponse> {
    const searchParams = new URLSearchParams({ project_key: projectKey })
    return this.request(`/api/v1/conversations/${encodeURIComponent(conversationId)}/?${searchParams}`)
  }

  sendFeedback(params: { projectKey: string; messageId: string; rating: AkilioFeedbackRating; comment?: string; metadata?: Record<string, unknown> }): Promise<{ ok: boolean; feedback_id: string }> {
    return this.request(`/api/v1/messages/${encodeURIComponent(params.messageId)}/feedback/`, {
      method: 'POST',
      body: JSON.stringify({ project_key: params.projectKey, rating: params.rating, comment: params.comment || '', metadata: params.metadata || {} }),
    })
  }
}
