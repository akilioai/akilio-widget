import clsx from 'clsx';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type { AkilioChatResponse, ChatPanelProps } from '../types';
import { BrandLogo } from './BrandLogo';
import { CartPanel } from './CartPanel';
import Composer, { ComposerHandle } from './Composer';
import EmptyState from './EmptyState';
import { CartIcon, CloseIcon, MoonIcon, SunIcon, TrashIcon } from './Icons';
import { MessageBubble } from './MessageBubble';
import MessageList from './MessageList';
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
    const scrollRef = useRef<HTMLDivElement | null>(null);
    const composerRef = useRef<ComposerHandle | null>(null);
    const [cartOpen, setCartOpen] = useState(false);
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

    useEffect(() => {
      if (!open) return;
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: messages.length > 1 ? 'auto' : 'smooth',
      });
    }, [messages.length, streamingMessage?.content, loading, open]);

    return (
      <aside
        id={panelId}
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
                <h2>{copy.title}</h2>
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
                  title={copy.clearHistory}
                  aria-label={copy.clearHistory}
                >
                  <TrashIcon />
                </button>
                {!inline && (
                  <button
                    type='button'
                    onClick={onClose}
                    title={copy.close}
                    aria-label={copy.close}
                  >
                    <CloseIcon />
                  </button>
                )}
              </div>
            </div>
            <p className='akilio-header-description'>{copy.description}</p>
          </div>
        </header>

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
          aria-live='polite'
          aria-relevant='additions'
        >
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
          {loading && !streamingMessage && (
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
          ref={composerRef}
          loading={loading}
          disabled={!widgetAvailable || (requireConsent && !consentGranted)}
          disabledMessage={
            !widgetAvailable ? copy.widgetUnavailable : copy.privacyRequired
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
