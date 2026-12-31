import clsx from 'clsx';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useAnswerAnnouncement } from '../hooks/answer-announcement';
import type { AkilioChatResponse, ChatPanelProps } from '../types';
import { BrandLogo } from './BrandLogo';
import { CartPanel } from './CartPanel';
import Composer, { ComposerHandle } from './Composer';
import EmptyState from './EmptyState';
import { CartIcon, CloseIcon, MoonIcon, SunIcon, TrashIcon, UserIcon } from './Icons';
import { MessageBubble } from './MessageBubble';
import MessageList, { latestHandoffOffer } from './MessageList';
import StreamActivity from './StreamActivity';

export interface ChatPanelHandle {
  getDraft(): string;
  setDraft(
    text: string,
    options?: { focus?: boolean; clearExisting?: boolean }
  ): void;
  clearDraft(): void;
  focusDraft(): void;
  submitDraft(): Promise<AkilioChatResponse>;
}

export const ChatPanel = forwardRef<ChatPanelHandle, ChatPanelProps>(
  function ChatPanel(props, ref) {
    const {
      open,
      panelId,
      isDesktop,
      inline,
      colorMode,
      allowColorModeToggle,
      widgetAvailable,
      showBranding,
      businessLogo,
      showPoweredBy,
      copy,
      locale,
      messages,
      feedbackPending,
      contactRequestCapability,
      onContactRequest,
      onConfirmExternalOperation,
      onConfirmHumanRequest,
      onClarificationSubmit,
      streamingMessage,
      loading,
      loadingLabel,
      consentDecision,
      consentGranted,
      requireConsent,
      privacyNotice,
      privacyNoticeUrl,
      onConsentDecision,
      onClose,
      onToggleColorMode,
      onClear,
      onSubmit,
      onVoiceSubmit,
      onDraftChange,
      onFeedback,
      onProductClick,
      onCommerceAction,
      onSuggestion,
      onProactiveAction,
      intentActions,
      onIntentAction,
      starterQuestions,
      primaryColor,
      slug,
      cart,
      cartLoading,
      onRefreshCart,
      onCartAction,
    } = props;
    const panelRef = useRef<HTMLElement | null>(null);
    const returnFocusRef = useRef<HTMLElement | null>(null);

    const wasOpenRef = useRef<boolean | null>(null);

    useLayoutEffect(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const root = panel.getRootNode();
      const active =
        (root instanceof ShadowRoot && root.activeElement) ||
        panel.ownerDocument.activeElement;
      const wasOpen = wasOpenRef.current;
      wasOpenRef.current = open;
      panel.toggleAttribute('inert', !open);
      if (inline || wasOpen === open) return;
      if (open) {
        // A chat that is open when the page loads must not take the focus.
        if (wasOpen === null) return;
        returnFocusRef.current = active instanceof HTMLElement ? active : null;
        panel.focus({ preventScroll: true });
        return;
      }
      const body = panel.ownerDocument.body;
      const target = returnFocusRef.current;
      returnFocusRef.current = null;
      // Leave the focus alone when the customer already moved elsewhere.
      if (active && active !== body && !panel.contains(active)) return;
      const next =
        target?.isConnected && target !== body && !panel.contains(target)
          ? target
          : (root as ParentNode).querySelector<HTMLElement>('.akilio-launcher');
      next?.focus({ preventScroll: true });
    }, [inline, open]);

    const scrollRef = useRef<HTMLDivElement | null>(null);
    const composerRef = useRef<ComposerHandle | null>(null);
    const [cartOpen, setCartOpen] = useState(false);
    const cartButtonRef = useRef<HTMLButtonElement | null>(null);
    const closeCart = () => {
      setCartOpen(false);
      (cartButtonRef.current || panelRef.current)?.focus({
        preventScroll: true,
      });
    };

    // The consent buttons disappear once used, which would lose the focus.
    const consentAnsweredRef = useRef(false);
    const waitingQuestionRef = useRef<{
      text: string;
      followUp: boolean;
    } | null>(null);
    const privacyRef = useRef<HTMLElement | null>(null);
    const decideConsent = (decision: 'accepted' | 'rejected') => {
      consentAnsweredRef.current = true;
      onConsentDecision(decision);
    };
    const ask = (text: string, followUp: boolean) => {
      if (followUp) onSuggestion(text);
      else void onSubmit(text).catch(() => undefined);
    };
    // A suggested question waits for the answer to the consent request.
    const askWithConsent = (text: string, followUp = false) => {
      if (!requireConsent || consentGranted) return ask(text, followUp);
      waitingQuestionRef.current = { text, followUp };
      if (consentDecision !== 'pending') onConsentDecision('pending');
      window.setTimeout(() => privacyRef.current?.focus(), 0);
    };
    // Messages are memoized, so keep one stable callback for them.
    const askWithConsentRef = useRef(askWithConsent);
    useLayoutEffect(() => {
      askWithConsentRef.current = askWithConsent;
    });
    const askFollowUp = useCallback(
      (text: string) => askWithConsentRef.current(text, true),
      []
    );
    useEffect(() => {
      if (consentDecision === 'pending') return;
      const waiting = waitingQuestionRef.current;
      waitingQuestionRef.current = null;
      if (waiting && consentDecision === 'accepted')
        ask(waiting.text, waiting.followUp);
    }, [consentDecision]);
    useEffect(() => {
      if (!consentAnsweredRef.current || consentDecision === 'pending') return;
      consentAnsweredRef.current = false;
      // Focusing the message box would open the keyboard on phones.
      const touch = window.matchMedia?.('(pointer: coarse)').matches;
      if (consentDecision === 'accepted' && !touch) composerRef.current?.focus();
      else panelRef.current?.focus({ preventScroll: true });
    }, [consentDecision]);
    const [clearing, setClearing] = useState<'chat' | 'identity' | null>(null);
    const clearTriggerRef = useRef<HTMLElement | null>(null);
    const clearCancelRef = useRef<HTMLButtonElement | null>(null);
    useEffect(() => {
      if (clearing) clearCancelRef.current?.focus({ preventScroll: true });
    }, [clearing]);
    const requestClear = (kind: 'chat' | 'identity', trigger: HTMLElement) => {
      if (kind === 'chat' && !messages.length) return onClear();
      clearTriggerRef.current = trigger;
      setClearing(kind);
    };
    const cancelClear = () => {
      setClearing(null);
      clearTriggerRef.current?.focus({ preventScroll: true });
    };
    const confirmClear = () => {
      if (clearing === 'identity') props.onForgetIdentity?.();
      else onClear();
      setClearing(null);
      panelRef.current?.focus({ preventScroll: true });
    };
    const [supportContactTarget, setSupportContactTarget] =
      useState<HTMLDivElement | null>(null);
    const hasInlineHandoffOffer = Boolean(latestHandoffOffer(messages));
    const cartItemCount = (cart?.lines || []).reduce(
      (count, line) => count + line.quantity,
      0
    );

    useImperativeHandle(
      ref,
      () => ({
        getDraft: () => composerRef.current?.getDraft() || '',
        setDraft: (text, options) =>
          composerRef.current?.setDraft(text, options),
        clearDraft: () => composerRef.current?.clearDraft(),
        focusDraft: () => composerRef.current?.focus(),
        submitDraft: () => {
          if (!composerRef.current)
            return Promise.reject(new Error('NOT_READY'));
          return composerRef.current.submit();
        },
      }),
      []
    );

    const announcement = useAnswerAnnouncement(messages, scrollRef, copy);
    const previousThread = useRef({
      first: '',
      last: '',
      question: '',
      height: 0,
    });
    const follow = useRef(true);
    useLayoutEffect(() => {
      const node = scrollRef.current;
      if (!node) return;
      const first = messages[0]?.id || '',
        last = messages[messages.length - 1]?.id || '';
      const question =
        messages.filter((message) => message.role === 'user').pop()?.id || '';
      const previous = previousThread.current;
      // Customers expect to see what they just sent and its answer.
      if (question && question !== previous.question) follow.current = true;
      if (previous.last === last && previous.first && previous.first !== first)
        node.scrollTop += node.scrollHeight - previous.height;
      else if (open && follow.current) node.scrollTop = node.scrollHeight;
      previousThread.current = {
        first,
        last,
        question,
        height: node.scrollHeight,
      };
    }, [messages, open, streamingMessage?.content, loading]);

    return (
      <aside
        ref={panelRef}
        id={panelId}
        role={inline ? undefined : 'dialog'}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (
            event.key !== 'Escape' ||
            event.defaultPrevented ||
            event.nativeEvent.isComposing ||
            (inline && !cartOpen && !clearing)
          )
            return;
          event.stopPropagation();
          if (clearing) cancelClear();
          else if (cartOpen) closeCart();
          else onClose();
        }}
        className={clsx(
          'akilio-panel',
          isDesktop && 'akilio-panel--desktop',
          inline && 'akilio-panel--inline',
          open && 'akilio-panel--open'
        )}
        aria-hidden={!open}
        aria-label={copy.title}
      >
        <div className='akilio-panel-glow' />
        <header className='akilio-panel-header'>
          {(showBranding || businessLogo) && (
            <div className='akilio-logo'>
              <BrandLogo
                variant={'mark'}
                showAkilio={showBranding}
                style={{ width: 40, height: 40 }}
                primaryColor={primaryColor}
              />
            </div>
          )}
          <div className='akilio-header-content'>
            <div className='akilio-header-topline'>
              <div className='akilio-header-title'>
                <h2>
                  {props.humanHandling
                    ? props.humanAgentName || copy.nativeTitle
                    : copy.title}
                </h2>
                {/*<span*/}
                {/*  className={clsx(*/}
                {/*    'akilio-online',*/}
                {/*    !widgetAvailable && 'akilio-online--unavailable'*/}
                {/*  )}*/}
                {/*>*/}
                {/*  <i />*/}
                {/*  {widgetAvailable ? copy.online : copy.widgetUnavailable}*/}
                {/*</span>*/}
              </div>
              <div className='akilio-header-actions'>
                {!hasInlineHandoffOffer &&
                  props.renderHandoverRequest?.(supportContactTarget)}
                {props.pushControl}
                {allowColorModeToggle && (
                  <button
                    type='button'
                    onClick={onToggleColorMode}
                    title={
                      colorMode === 'dark'
                        ? copy.switchToLightMode
                        : copy.switchToDarkMode
                    }
                    aria-label={
                      colorMode === 'dark'
                        ? copy.switchToLightMode
                        : copy.switchToDarkMode
                    }
                  >
                    {colorMode === 'dark' ? <SunIcon /> : <MoonIcon />}
                  </button>
                )}
                {cart ? (
                  <button
                    ref={cartButtonRef}
                    type='button'
                    className='akilio-header-cart'
                    aria-expanded={cartOpen}
                    onClick={() => setCartOpen((current) => !current)}
                    title={copy.cart}
                    aria-label={`${copy.cart}: ${cartItemCount}`}
                  >
                    <CartIcon />
                    {cartItemCount ? <span>{cartItemCount}</span> : null}
                  </button>
                ) : null}
                <button
                  type='button'
                  onClick={(event) =>
                    requestClear('chat', event.currentTarget)
                  }
                  disabled={loading}
                  title={copy.clearHistory}
                  aria-label={copy.clearHistory}
                >
                  <TrashIcon />
                </button>
                {props.onForgetIdentity && (
                  <button
                    type='button'
                    onClick={(event) =>
                      requestClear('identity', event.currentTarget)
                    }
                    disabled={loading}
                    title={copy.forgetIdentity}
                    aria-label={copy.forgetIdentity}
                  >
                    <UserIcon aria-hidden='true' />
                  </button>
                )}
                {!inline && (
                  <button
                    type='button'
                    className='akilio-header-close'
                    onClick={onClose}
                    title={copy.close}
                    aria-label={copy.close}
                  >
                    <CloseIcon />
                  </button>
                )}
              </div>
            </div>
            {!props.humanHandling || props.humanAgentName ? (
              <p className='akilio-header-description'>
                {props.humanHandling ? copy.nativeTitle : copy.description}
              </p>
            ) : null}
          </div>
        </header>

        {clearing && (
          <section
            className='akilio-privacy akilio-clear-confirmation'
            role='alertdialog'
            aria-labelledby={`${panelId}-clear-title`}
            aria-describedby={`${panelId}-clear-description`}
          >
            <div>
              <strong id={`${panelId}-clear-title`}>
                {clearing === 'identity'
                  ? copy.forgetIdentityTitle
                  : copy.clearHistoryTitle}
              </strong>
              <p id={`${panelId}-clear-description`}>
                {clearing === 'identity'
                  ? copy.forgetIdentityDescription
                  : copy.clearHistoryDescription}
              </p>
            </div>
            <div className='akilio-privacy-actions'>
              <button
                ref={clearCancelRef}
                type='button'
                className='akilio-privacy-decline'
                onClick={cancelClear}
              >
                {copy.clearHistoryCancel}
              </button>
              <button
                type='button'
                className='akilio-clear-confirm'
                disabled={loading}
                onClick={confirmClear}
              >
                {clearing === 'identity'
                  ? copy.forgetIdentityConfirm
                  : copy.clearHistoryConfirm}
              </button>
            </div>
          </section>
        )}
        {props.handoverPanel}
        {cartOpen ? (
          <CartPanel
            cart={cart}
            loading={cartLoading}
            copy={copy}
            locale={locale}
            onClose={closeCart}
            onRefresh={onRefreshCart}
            onAction={onCartAction}
          />
        ) : null}

        <div
          ref={scrollRef}
          className='akilio-thread'
          onScroll={() => {
            const node = scrollRef.current;
            if (node)
              follow.current =
                node.scrollHeight - node.scrollTop - node.clientHeight < 80;
          }}
          role='log'
          aria-live='off'
          aria-label={copy.conversation}
          tabIndex={0}
        >
          {props.renderHandoverRequest && !hasInlineHandoffOffer && (
            <div
              ref={setSupportContactTarget}
              className='akilio-native-contact-slot'
            />
          )}
          {messages.length === 0 && !loading ? (
            <EmptyState
              copy={copy}
              onSuggestion={(text) => askWithConsent(text)}
              widgetAvailable={widgetAvailable}
              showBranding={showBranding}
              primaryColor={primaryColor}
              starterQuestions={starterQuestions}
            />
          ) : (
            <MessageList
              showBranding={showBranding}
              messages={messages}
              handoverRequest={
                hasInlineHandoffOffer
                  ? props.renderHandoverRequest?.() ?? props.handoverRequest
                  : undefined
              }
              copy={copy}
              locale={locale}
              onFeedback={onFeedback}
              onProductClick={onProductClick}
              onCommerceAction={onCommerceAction}
              onSuggestion={askFollowUp}
              onProactiveAction={onProactiveAction}
              primaryColor={primaryColor}
              feedbackPending={feedbackPending}
              contactRequestCapability={contactRequestCapability}
              onContactRequest={onContactRequest}
              onConfirmExternalOperation={onConfirmExternalOperation}
              onConfirmHumanRequest={onConfirmHumanRequest}
              onClarificationSubmit={onClarificationSubmit}
              cart={cart}
            />
          )}
          {streamingMessage && (
            <MessageBubble
              showBranding={showBranding}
              message={streamingMessage}
              copy={copy}
              locale={locale}
              onFeedback={onFeedback}
              onProductClick={onProductClick}
              onCommerceAction={onCommerceAction}
              onSuggestion={askFollowUp}
              onProactiveAction={onProactiveAction}
              primaryColor={primaryColor}
              feedbackPending={feedbackPending[streamingMessage.id]}
              contactRequestCapability={contactRequestCapability}
              onContactRequest={onContactRequest}
              onConfirmExternalOperation={onConfirmExternalOperation}
              onConfirmHumanRequest={onConfirmHumanRequest}
              onClarificationSubmit={onClarificationSubmit}
              cart={cart}
            />
          )}
          {loading && !props.humanHandling && !streamingMessage && (
            <StreamActivity
              copy={copy}
              label={loadingLabel}
              primaryColor={primaryColor}
            />
          )}
        </div>

        <div className='akilio-sr-only' role='status' aria-live='polite'>
          {announcement}
        </div>

        {(privacyNotice || requireConsent) && consentDecision === 'pending' && (
          <section
            ref={privacyRef}
            tabIndex={-1}
            className='akilio-privacy'
            aria-label={copy.privacyTitle}
          >
            <div>
              <strong>{copy.privacyTitle}</strong>
              <p>
                {privacyNotice || copy.privacyDefaultNotice}{' '}
                {privacyNoticeUrl && (
                  <a href={privacyNoticeUrl} target='_blank' rel='noreferrer'>
                    {copy.privacyTitle}
                  </a>
                )}
              </p>
              {requireConsent && (
                <p className='akilio-privacy-consent-copy'>
                  {copy.privacyAccept}
                </p>
              )}
            </div>
            <div className='akilio-privacy-actions'>
              <button
                type='button'
                className='akilio-privacy-decline'
                onClick={() => decideConsent('rejected')}
              >
                {copy.privacyDecline}
              </button>
              <button
                type='button'
                className='akilio-privacy-accept'
                onClick={() => decideConsent('accepted')}
              >
                {copy.privacyAcceptAction}
              </button>
            </div>
          </section>
        )}
        {props.identityVerification}
        <Composer
          key={props.draftKey || 'ephemeral'}
          draftKey={props.draftKey}
          ref={composerRef}
          loading={loading}
          disabled={
            props.sessionBlocked ||
            !widgetAvailable ||
            (requireConsent && !consentGranted)
          }
          disabledMessage={
            props.sessionBlocked
              ? copy.nativeLost
              : !widgetAvailable
                ? copy.widgetUnavailable
                : copy.privacyRequired
          }
          showPoweredBy={showPoweredBy}
          copy={copy}
          onSubmit={onSubmit}
          onVoiceSubmit={open ? onVoiceSubmit : undefined}
          onDraftChange={onDraftChange}
          onReviewConsent={
            requireConsent && consentDecision === 'rejected'
              ? () => onConsentDecision('pending')
              : undefined
          }
          slug={slug}
          intentActions={
            widgetAvailable &&
            !loading &&
            messages.length === 0 &&
            !streamingMessage
              ? intentActions
              : []
          }
          onIntentAction={onIntentAction}
        />
      </aside>
    );
  }
);
