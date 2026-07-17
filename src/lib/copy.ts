import type { AkilioCopyOverrides, AkilioProjectConfig } from '../types'

export interface AkilioResolvedCopy {
  launcher: string
  title: string
  description: string
  placeholder: string
  helper: string
  submit: string
  loading: string
  emptyState: string
  sources: string
  confidence: string
  clearHistory: string
  close: string
  online: string
  feedbackQuestion: string
  feedbackThanks: string
  voteUp: string
  voteDown: string
  requestFailed: string
  configFailed: string
  newChat: string
  suggestions: string[]
}

export function resolveCopy(params: {
  locale?: string
  projectConfig?: AkilioProjectConfig | null
  overrides?: AkilioCopyOverrides
}): AkilioResolvedCopy {
  const isFrench = (params.locale || '').toLowerCase().startsWith('fr')
  const base = isFrench
    ? {
        launcher: 'Demander à Akilio',
        title: 'Demander à Akilio',
        description: 'Posez vos questions à partir des contenus validés de cette organisation.',
        placeholder: 'Posez votre question...',
        helper: 'Entrée pour envoyer. Maj + Entrée pour une nouvelle ligne.',
        submit: 'Envoyer',
        loading: 'Réflexion...',
        emptyState: 'Commencez avec une question ou choisissez une suggestion.',
        sources: 'Sources',
        confidence: 'Confiance',
        clearHistory: 'Effacer',
        close: 'Fermer',
        online: 'Assistant IA',
        feedbackQuestion: 'Cette réponse est-elle utile ?',
        feedbackThanks: 'Merci pour votre retour.',
        voteUp: 'Utile',
        voteDown: 'Pas utile',
        requestFailed: 'Impossible d’obtenir une réponse pour le moment.',
        configFailed: 'Impossible de charger la configuration Akilio.',
        newChat: 'Nouvelle conversation',
        suggestions: [
          'Quels services offrez-vous ?',
          'Comment puis-je vous contacter ?',
          'Où trouver plus d’informations ?',
          'Pouvez-vous résumer cette page ?',
        ],
      }
    : {
        launcher: 'Ask Akilio',
        title: 'Ask Akilio',
        description: 'Ask questions using this organization’s verified content.',
        placeholder: 'Ask your question...',
        helper: 'Press Enter to send. Shift + Enter for a new line.',
        submit: 'Send',
        loading: 'Thinking...',
        emptyState: 'Start with a question or choose a suggestion.',
        sources: 'Sources',
        confidence: 'Confidence',
        clearHistory: 'Clear',
        close: 'Close',
        online: 'AI assistant',
        feedbackQuestion: 'Was this answer useful?',
        feedbackThanks: 'Thanks for your feedback.',
        voteUp: 'Useful',
        voteDown: 'Not useful',
        requestFailed: 'Unable to get an answer right now.',
        configFailed: 'Unable to load Akilio configuration.',
        newChat: 'New chat',
        suggestions: [
          'What services do you offer?',
          'How can I contact you?',
          'Where can I find more information?',
          'Can you summarize this page?',
        ],
      }

  const config = params.projectConfig
  const overrides = params.overrides || {}

  return {
    ...base,
    launcher: overrides.launcher || config?.theme_config?.launcherLabel || base.launcher,
    title: overrides.title || config?.title || base.title,
    placeholder: overrides.placeholder || config?.placeholder || base.placeholder,
    suggestions: config?.starter_questions?.length ? config.starter_questions : base.suggestions,
    ...overrides,
  }
}
