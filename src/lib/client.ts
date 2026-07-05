import type {
  EjibuChatRequest,
  EjibuChatResponse,
  EjibuConversationResponse,
  EjibuFeedbackRating,
  EjibuProjectConfig,
} from '../types'

export interface EjibuClientOptions {
  apiBaseUrl: string
  fetchImpl?: typeof fetch
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const text = await response.text()
  const payload = text ? JSON.parse(text) : {}

  if (!response.ok) {
    const message = payload?.detail || payload?.error || payload?.message || `Request failed with status ${response.status}`
    throw new Error(message)
  }

  return payload as T
}

export class EjibuClient {
  private apiBaseUrl: string
  private fetchImpl: typeof fetch

  constructor(options: EjibuClientOptions) {
    this.apiBaseUrl = options.apiBaseUrl
    this.fetchImpl = options.fetchImpl || fetch
  }

  async getProjectConfig(projectKey: string): Promise<EjibuProjectConfig> {
    const response = await fetch(joinUrl(this.apiBaseUrl, `/api/v1/projects/${projectKey}/config/`), {
      method: 'GET',
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
      },
    })
    console.log("getProjectConfig")
    return parseJsonResponse<EjibuProjectConfig>(response)
  }

  async sendMessage(request: EjibuChatRequest): Promise<EjibuChatResponse> {
    const response = await fetch(joinUrl(this.apiBaseUrl, '/api/v1/chat/'), {
      method: 'POST',
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    })
    return parseJsonResponse<EjibuChatResponse>(response)
  }

  async getConversation(projectKey: string, conversationId: string): Promise<EjibuConversationResponse> {
    const searchParams = new URLSearchParams({ project_key: projectKey })
    const response = await fetch(joinUrl(this.apiBaseUrl, `/api/v1/conversations/${conversationId}/?${searchParams}`), {
      method: 'GET',
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
      },
    })
    return parseJsonResponse<EjibuConversationResponse>(response)
  }

  async sendFeedback(params: {
    projectKey: string
    messageId: string
    rating: EjibuFeedbackRating
    comment?: string
    metadata?: Record<string, unknown>
  }): Promise<{ ok: boolean; feedback_id: string }> {
    const response = await fetch(joinUrl(this.apiBaseUrl, `/api/v1/messages/${params.messageId}/feedback/`), {
      method: 'POST',
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        project_key: params.projectKey,
        rating: params.rating,
        comment: params.comment || '',
        metadata: params.metadata || {},
      }),
    })
    return parseJsonResponse<{ ok: boolean; feedback_id: string }>(response)
  }
}
