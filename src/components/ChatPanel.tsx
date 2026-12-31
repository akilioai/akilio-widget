import clsx from 'clsx';
import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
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

    useLayoutEffect(() => {
      const panel = panelRef.current;
      if (!panel) return;
      panel.toggleAttribute('inert', !open);
      if (inline) return;
      if (open) {
        const root = panel.getRootNode();
        const active = root instanceof ShadowRoot
          ? root.activeElement || panel.ownerDocument.activeElement
          : panel.ownerDocument.activeElement;
        returnFocusRef.current = active instanceof HTMLElement ? active : null;
        panel.focus({ preventScroll: true });
      } else {
        const target = returnFocusRef.current;
        returnFocusRef.current = null;
        if (target?.isConnected) target.focus({ preventScroll: true });
      }
    }, [inline, open]);

    const scrollRef = useRef<HTMLDivElement | null>(null);
    const composerRef = useRef<ComposerHandle | null>(null);
    const [cartOpen, setCartOpen] = useState(false);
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

    const previousThread = useRef({ first: '', last: '', height: 0 });
    const follow = useRef(true);
    useLayoutEffect(() => {
      const node = scrollRef.current;
      if (!node) return;
      const first = messages[0]?.id || '',
        last = messages[messages.length - 1]?.id || '';
      const previous = previousThread.current;
      if (previous.last === last && previous.first && previous.first !== first)
        node.scrollTop += node.scrollHeight - previous.height;
      else if (open && follow.current) node.scrollTop = node.scrollHeight;
      previousThread.current = { first, last, height: node.scrollHeight };
    }, [messages, open, streamingMessage?.content, loading]);

    return (
      <aside
        ref={panelRef}
        id={panelId}
        role={inline ? undefined : 'dialog'}
        tabIndex={inline ? undefined : -1}
        onKeyDown={(event) => {
          if (inline || event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
          event.stopPropagation();
          onClose();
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
                    type='button'
                    className='akilio-header-cart'
                    onClick={() => setCartOpen(true)}
                    title={copy.cart}
                    aria-label={`${copy.cart}: ${cartItemCount}`}
                  >
                    <CartIcon />
                    {cartItemCount ? <span>{cartItemCount}</span> : null}
                  </button>
                ) : null}
                <button
                  type='button'
                  onClick={onClear}
                  disabled={loading}
                  title={copy.clearHistory}
                  aria-label={copy.clearHistory}
                >
                  <TrashIcon />
                </button>
                {props.onForgetIdentity && (
                  <button
                    type='button'
                    onClick={props.onForgetIdentity}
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

        {props.handoverPanel}
        {cartOpen ? (
          <CartPanel
            cart={cart}
            loading={cartLoading}
            copy={copy}
            locale={locale}
            onClose={() => setCartOpen(false)}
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
          aria-live='polite'
          aria-relevant='additions'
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
              onSuggestion={onSubmit}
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
              onSuggestion={onSuggestion}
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
              onSuggestion={onSuggestion}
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

        {(privacyNotice || requireConsent) && consentDecision === 'pending' && (
          <section className='akilio-privacy' aria-label={copy.privacyTitle}>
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
                onClick={() => onConsentDecision('rejected')}
              >
                {copy.privacyDecline}
              </button>
              <button
                type='button'
                className='akilio-privacy-accept'
                onClick={() => onConsentDecision('accepted')}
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
