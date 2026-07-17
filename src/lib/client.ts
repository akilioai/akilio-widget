import type {
  AkilioChatRequest,
  AkilioChatResponse,
  AkilioConversationResponse,
  AkilioFeedbackRating,
  AkilioProjectConfig,
} from '../types'

export interface AkilioClientOptions {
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

export class AkilioClient {
  private apiBaseUrl: string
  private fetchImpl: typeof fetch

  constructor(options: AkilioClientOptions) {
    this.apiBaseUrl = options.apiBaseUrl
    this.fetchImpl = options.fetchImpl || fetch
  }

  async getProjectConfig(projectKey: string): Promise<AkilioProjectConfig> {
    const response = await fetch(joinUrl(this.apiBaseUrl, `/api/v1/projects/${projectKey}/config/`), {
      method: 'GET',
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
      },
    })
    return parseJsonResponse<AkilioProjectConfig>(response)
  }

  async sendMessage(request: AkilioChatRequest): Promise<AkilioChatResponse> {
    const response = await fetch(joinUrl(this.apiBaseUrl, '/api/v1/chat/'), {
      method: 'POST',
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    })
    return parseJsonResponse<AkilioChatResponse>(response)
  }

  async getConversation(projectKey: string, conversationId: string): Promise<AkilioConversationResponse> {
    const searchParams = new URLSearchParams({ project_key: projectKey })
    const response = await fetch(joinUrl(this.apiBaseUrl, `/api/v1/conversations/${conversationId}/?${searchParams}`), {
      method: 'GET',
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
      },
    })
    return parseJsonResponse<AkilioConversationResponse>(response)
  }

  async sendFeedback(params: {
    projectKey: string
    messageId: string
    rating: AkilioFeedbackRating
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
