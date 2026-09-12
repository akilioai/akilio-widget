import type { AkilioCopyOverrides, AkilioProjectConfig } from '../types';

export interface AkilioResolvedCopy extends Required<
  Omit<AkilioCopyOverrides, never>
> {
  suggestions: string[];
}

export function resolveCopy(params: {
  locale?: string;
  hideBranding?: boolean;
  projectConfig?: AkilioProjectConfig | null;
  overrides?: AkilioCopyOverrides;
}): AkilioResolvedCopy {
  const isFrench = (params.locale || '').toLowerCase().startsWith('fr');
  const base = isFrench
    ? {
        launcher: 'Demander à Akilio',
        title: 'Demander à Akilio',
        description: "Propulsé par l'IA",
        placeholder: 'Posez votre question...',
        helper: 'Entrée pour envoyer. Maj + Entrée pour une nouvelle ligne.',
        submit: 'Envoyer',
        loading: 'Réflexion...',
        searching: 'Recherche des informations pertinentes...',
        reviewingSources: 'Consultation des sources...',
        checkingAnswer: 'Vérification de la réponse...',
        preparingAnswer: 'Préparation de la réponse...',
        emptyState: 'Commencez avec une question ou choisissez une suggestion.',
        sources: 'Sources',
        confidence: 'Confiance',
        clearHistory: 'Effacer',
        close: 'Fermer',
        online: 'Assistant IA',
        feedbackQuestion: 'Cette réponse est-elle utile ?',
        feedbackThanks: 'Merci pour votre retour.',
        feedbackSending: 'Envoi de votre avis...',
        contextualPlaceholder: 'Posez une question sur cette page...',
        contextualDismiss: 'Fermer la question contextuelle',
        contact: 'Contacter l’équipe',
        contactName: 'Nom',
        contactEmail: 'Adresse courriel',
        contactPhone: 'Téléphone',
        contactMethod: 'Méthode de contact préférée',
        contactMethodEmail: 'Courriel',
        contactMethodPhone: 'Téléphone',
        contactMethodEither: 'Courriel ou téléphone',
        contactTime: 'Meilleur moment pour vous contacter',
        contactMessage: 'Comment pouvons-nous vous aider ?',
        contactConsent: 'J’accepte d’être contacté au sujet de cette demande.',
        contactSubmit: 'Envoyer la demande',
        contactSending: 'Envoi de la demande...',
        contactSuccess: 'Votre demande a été envoyée.',
        contactFailed: 'Impossible d’envoyer votre demande. Réessayez.',
        humanRequestTitle: 'Demander l’aide de l’équipe ? ',
        humanRequestDescription:
          'Votre demande et le contexte de cette conversation seront transmis à l’équipe.',
        humanRequestConsequences:
          'Vous recevrez un suivi par le canal de contact approprié.',
        humanRequestConfirm: 'Demander l’aide de l’équipe',
        humanRequestCancel: 'Pas maintenant',
        humanRequestSending: 'Envoi de votre demande…',
        humanRequestFailed: 'Impossible d’envoyer votre demande. Réessayez.',
        humanRequestSuccess:
          'Votre demande a été envoyée à l’équipe. Vous recevrez un suivi prochainement.',
        clarificationNeeded: 'Une précision est nécessaire',
        clarificationSubmit: 'Continuer',
        voteUp: 'Utile',
        voteDown: 'Pas utile',
        requestFailed: 'Impossible d’obtenir une réponse pour le moment.',
        configFailed: 'Impossible de charger la configuration Akilio.',
        newChat: 'Nouvelle conversation',
        privacyTitle: 'Confidentialité',
        privacyAccept:
          'J’accepte que ma question et les données de conversation soient traitées pour fournir une réponse.',
        privacyAcceptAction: 'Accepter',
        privacyDecline: 'Refuser',
        privacyReview: 'Revoir mon choix de confidentialité',
        privacyRequired:
          'Votre consentement est requis avant d’envoyer une question.',
        widgetUnavailable: 'Cet assistant est temporairement indisponible.',
        poweredBy: 'Propulsé par',
        aiContentWarning:
          'Le contenu généré par l’IA peut être inexact ou incomplet.',
        tourTitle: 'Besoin d’aide ?',
        tourMessage:
          'Posez une question à l’assistant pour trouver rapidement une réponse.',
        tourAction: 'Essayer',
        tourDismiss: 'Fermer cette aide',
        summarizePage: 'Résumer cette page',
        privacyDefaultNotice:
          'Vos questions peuvent être enregistrées afin de fournir le service et améliorer sa qualité.',
        switchToLightMode: 'Passer au thème clair',
        switchToDarkMode: 'Passer au thème sombre',
        products: 'Produits',
        viewProduct: 'Voir le produit',
        fromPrice: 'À partir de',
        unavailable: 'Prix indisponible',
        inStock: 'En stock',
        outOfStock: 'Rupture de stock',
        rateLimited: 'Veuillez patienter {seconds} s avant de réessayer.',
        launcherAnswerReady: 'Votre réponse est prête',
        launcherContact: 'Trouver le bon contact',
        launcherPageHelp: 'Poser une question sur cette page',
        launcherProductHelp: 'Une question sur ce produit ?',
        launcherPlanHelp: 'M’aider à choisir un forfait',
        productDetails: 'Détails du produit',
        productVariants: 'Variantes',
        productSpecifications: 'Caractéristiques',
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
        description: 'Powered by AI',
        placeholder: 'Ask your question...',
        helper: 'Press Enter to send. Shift + Enter for a new line.',
        submit: 'Send',
        loading: 'Thinking...',
        searching: 'Searching for relevant information...',
        reviewingSources: 'Reviewing sources...',
        checkingAnswer: 'Checking the answer...',
        preparingAnswer: 'Preparing the answer...',
        emptyState: 'Start with a question or choose a suggestion.',
        sources: 'Sources',
        confidence: 'Confidence',
        clearHistory: 'Clear',
        close: 'Close',
        online: 'AI assistant',
        feedbackQuestion: 'Was this answer useful?',
        feedbackThanks: 'Thanks for your feedback.',
        feedbackSending: 'Sending feedback...',
        contextualPlaceholder: 'Ask a question about this page...',
        contextualDismiss: 'Dismiss page question',
        contact: 'Contact the team',
        contactName: 'Name',
        contactEmail: 'Email address',
        contactPhone: 'Phone number',
        contactMethod: 'Preferred contact method',
        contactMethodEmail: 'Email',
        contactMethodPhone: 'Phone',
        contactMethodEither: 'Email or phone',
        contactTime: 'Best time to contact you',
        contactMessage: 'How can we help?',
        contactConsent: 'I agree to be contacted about this request.',
        contactSubmit: 'Send request',
        contactSending: 'Sending request...',
        contactSuccess: 'Your request has been sent.',
        contactFailed: 'Unable to send your request. Please try again.',
        humanRequestTitle: 'Request help from the team?',
        humanRequestDescription:
          'Your request and this conversation’s context will be sent to the team.',
        humanRequestConsequences:
          'The team will follow up through the appropriate contact channel.',
        humanRequestConfirm: 'Request help from the team',
        humanRequestCancel: 'Not now',
        humanRequestSending: 'Sending your request…',
        humanRequestFailed: 'Unable to send your request. Please try again.',
        humanRequestSuccess:
          'Your request has been sent to the team. You will receive a follow-up soon.',
        clarificationNeeded: 'A clarification is needed',
        clarificationSubmit: 'Continue',
        voteUp: 'Useful',
        voteDown: 'Not useful',
        requestFailed: 'Unable to get an answer right now.',
        configFailed: 'Unable to load Akilio configuration.',
        newChat: 'New chat',
        privacyTitle: 'Privacy',
        privacyAccept:
          'I agree that my question and conversation data may be processed to provide an answer.',
        privacyAcceptAction: 'Accept',
        privacyDecline: 'Decline',
        privacyReview: 'Review privacy choice',
        privacyRequired: 'Consent is required before sending a question.',
        widgetUnavailable: 'This assistant is temporarily unavailable.',
        poweredBy: 'Powered by',
        aiContentWarning: 'AI content may be inaccurate or incomplete.',
        tourTitle: 'Need help?',
        tourMessage:
          'Ask the assistant a question to quickly find the information you need.',
        tourAction: 'Try it',
        tourDismiss: 'Dismiss this tip',
        summarizePage: 'Summarize this page',
        privacyDefaultNotice:
          'Your questions may be stored to provide the service and improve its quality.',
        switchToLightMode: 'Switch to light mode',
        switchToDarkMode: 'Switch to dark mode',
        products: 'Products',
        viewProduct: 'View product',
        fromPrice: 'From',
        unavailable: 'Price unavailable',
        inStock: 'In stock',
        outOfStock: 'Out of stock',
        rateLimited: 'Please wait {seconds}s before trying again.',
        launcherAnswerReady: 'Your answer is ready',
        launcherContact: 'Find the right contact',
        launcherPageHelp: 'Ask about this page',
        launcherProductHelp: 'Questions about this product?',
        launcherPlanHelp: 'Help me choose a plan',
        productDetails: 'Product details',
        productVariants: 'Variants',
        productSpecifications: 'Specifications',
        suggestions: [
          'What services do you offer?',
          'How can I contact you?',
          'Where can I find more information?',
          'Can you summarize this page?',
        ],
      };
  if (params.hideBranding) {
    base.launcher = isFrench ? 'Poser une question' : 'Ask a question';
    base.title = isFrench ? 'Assistant' : 'Assistant';
    base.configFailed = isFrench
      ? 'Impossible de charger la configuration.'
      : 'Unable to load assistant configuration.';
  }
  const config = params.projectConfig;
  const overrides = params.overrides || {};
  return {
    ...base,
    launcher:
      overrides.launcher ||
      config?.theme_config?.launcher_label ||
      base.launcher,
    title: overrides.title || config?.title || base.title,
    placeholder:
      overrides.placeholder || config?.placeholder || base.placeholder,
    suggestions: config?.starter_questions?.length
      ? config.starter_questions
      : config?.capabilities?.chat
        ? base.suggestions.slice(0, 3)
        : base.suggestions,
    ...overrides,
  } as AkilioResolvedCopy;
}
