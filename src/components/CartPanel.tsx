import { useEffect, useRef, useState } from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import type { AkilioCart, AkilioCartAction, AkilioCartLine } from '../types';
import { CloseIcon } from './Icons';

interface CartPanelProps {
  cart: AkilioCart | null;
  loading?: boolean;
  copy: AkilioResolvedCopy;
  locale: string;
  onClose: () => void;
  onRefresh: () => void;
  onAction: (
    line: AkilioCartLine,
    action: AkilioCartAction,
    quantity?: number
  ) => Promise<void>;
}

function formatPrice(value: string, currency: string, locale: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value;
  try {
    return new Intl.NumberFormat(locale, {
      style: currency ? 'currency' : 'decimal',
      currency: currency || undefined,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)}${currency ? ` ${currency}` : ''}`;
  }
}

function actionLabel(action: AkilioCartAction, copy: AkilioResolvedCopy) {
  if (action.label?.trim()) return action.label;
  if (action.type === 'update_quantity') return copy.updateQuantity;
  if (action.type === 'remove_from_cart') return copy.removeFromCart;
  return action.type.replace(/[_-]/g, ' ');
}

export function CartPanel({
  cart,
  loading = false,
  copy,
  locale,
  onClose,
  onRefresh,
  onAction,
}: CartPanelProps) {
  const [confirmation, setConfirmation] = useState<{
    line: AkilioCartLine;
    action: AkilioCartAction;
    quantity?: number;
  } | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  // Confirming, cancelling, and removing a line all make the focused button
  // disappear. Keep keyboard users in the cart.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || pendingKey) return;
    if (confirmation) {
      panel
        .querySelector<HTMLElement>('.akilio-cart-line-confirmation button')
        ?.focus();
      return;
    }
    const trigger = triggerRef.current;
    if (!trigger) return;
    triggerRef.current = null;
    const root = panel.getRootNode() as Document | ShadowRoot;
    const active = root.activeElement;
    if (active && active !== panel.ownerDocument.body) return;
    if (trigger.isConnected && !trigger.matches(':disabled')) trigger.focus();
    else panel.focus({ preventScroll: true });
  }, [confirmation, pendingKey]);
  const checkoutUrl =
    cart?.checkout_url ||
    (cart?.checkout.next_action?.type === 'external_redirect'
      ? cart.checkout.next_action.url
      : '');
  const actionKey = (line: AkilioCartLine, action: AkilioCartAction) =>
    `${line.id}:${action.type}`;
  const runAction = async (
    line: AkilioCartLine,
    action: AkilioCartAction,
    quantity?: number
  ) => {
    setPendingKey(actionKey(line, action));
    setError(null);
    try {
      await onAction(line, action, quantity);
      setConfirmation(null);
    } catch {
      setError(copy.commerceActionFailed);
    } finally {
      setPendingKey(null);
    }
  };
  const requestAction = (
    line: AkilioCartLine,
    action: AkilioCartAction,
    trigger: HTMLElement,
    quantity?: number
  ) => {
    triggerRef.current = trigger;
    setError(null);
    if (action.requires_confirmation) {
      setConfirmation({ line, action, quantity });
      return;
    }
    void runAction(line, action, quantity);
  };

  return (
    <section
      ref={panelRef}
      className='akilio-cart-panel'
      aria-label={copy.cart}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !confirmation || pendingKey) return;
        event.preventDefault();
        setConfirmation(null);
      }}
    >
      <header>
        <div>
          <span className='akilio-cart-panel-icon' aria-hidden='true'>
            <svg viewBox='0 0 24 24' fill='none'>
              <path d='M3.5 5h2l1.7 9.1a2 2 0 0 0 2 1.7h7.9a2 2 0 0 0 2-1.6L20.4 8H6.1' />
              <circle cx='9.5' cy='19' r='1.25' />
              <circle cx='17.5' cy='19' r='1.25' />
            </svg>
          </span>
          <strong>{copy.cart}</strong>
        </div>
        <div>
          <button
            type='button'
            className='akilio-cart-refresh'
            onClick={onRefresh}
            disabled={loading}
          >
            {copy.refreshCart}
          </button>
          <button
            type='button'
            className='akilio-cart-close'
            onClick={onClose}
            aria-label={copy.close}
          >
            <CloseIcon />
          </button>
        </div>
      </header>
      {loading && !cart ? (
        <p className='akilio-cart-status'>{copy.loading}</p>
      ) : !cart?.lines.length ? (
        <p className='akilio-cart-status'>{copy.cartEmpty}</p>
      ) : (
        <>
          <ul className='akilio-cart-lines'>
            {cart.lines.map((line) => {
              const product = line.product;
              const variant = line.variant;
              const title = product?.title || line.title;
              const details = [product?.vendor, variant?.title]
                .filter(Boolean)
                .join(' · ');
              const updateAction = line.actions?.find(
                (action) => action.type === 'update_quantity'
              );
              const removeAction = line.actions?.find(
                (action) => action.type === 'remove_from_cart'
              );
              const key = (action: AkilioCartAction) => actionKey(line, action);

              return (
                <li key={line.id} className='akilio-cart-line'>
                  <div className='akilio-cart-line-media' aria-hidden='true'>
                    {product?.image_url ? (
                      <img src={product.image_url} alt='' />
                    ) : (
                      <span>A</span>
                    )}
                  </div>
                  <div className='akilio-cart-line-copy'>
                    <strong>{title}</strong>
                    {details ? <small>{details}</small> : null}
                    <small>
                      {line.quantity} ×{' '}
                      {formatPrice(line.price, line.currency, locale)}
                    </small>
                    {updateAction || removeAction ? (
                      <div className='akilio-cart-line-actions'>
                        {updateAction ? (
                          <div
                            className='akilio-cart-quantity'
                            role='group'
                            aria-label={`${actionLabel(updateAction, copy)}: ${title}`}
                          >
                            <button
                              type='button'
                              disabled={
                                line.quantity <= 1 ||
                                pendingKey === key(updateAction)
                              }
                              aria-label={`${actionLabel(updateAction, copy)}: -1, ${title}`}
                              onClick={(event) =>
                                requestAction(
                                  line,
                                  updateAction,
                                  event.currentTarget,
                                  line.quantity - 1
                                )
                              }
                            >
                              −
                            </button>
                            <span>{line.quantity}</span>
                            <button
                              type='button'
                              disabled={pendingKey === key(updateAction)}
                              aria-label={`${actionLabel(updateAction, copy)}: +1, ${title}`}
                              onClick={(event) =>
                                requestAction(
                                  line,
                                  updateAction,
                                  event.currentTarget,
                                  line.quantity + 1
                                )
                              }
                            >
                              +
                            </button>
                          </div>
                        ) : null}
                        {removeAction ? (
                          <button
                            type='button'
                            className='akilio-cart-line-action akilio-cart-line-action--remove'
                            disabled={pendingKey === key(removeAction)}
                            aria-label={`${actionLabel(removeAction, copy)}: ${title}`}
                            onClick={(event) =>
                              requestAction(
                                line,
                                removeAction,
                                event.currentTarget
                              )
                            }
                          >
                            {pendingKey === key(removeAction)
                              ? copy.commerceActionWorking
                              : actionLabel(removeAction, copy)}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <span>{formatPrice(line.price, line.currency, locale)}</span>
                  {confirmation?.line.id === line.id ? (
                    <div className='akilio-cart-line-confirmation'>
                      <small>
                        {confirmation.action.type === 'remove_from_cart'
                          ? `${copy.removeFromCart}: ${title}?`
                          : `${copy.updateQuantity}: ${confirmation.quantity}`}
                      </small>
                      <div>
                        <button
                          type='button'
                          disabled={pendingKey === key(confirmation.action)}
                          onClick={() =>
                            void runAction(
                              confirmation.line,
                              confirmation.action,
                              confirmation.quantity
                            )
                          }
                        >
                          {pendingKey === key(confirmation.action)
                            ? copy.commerceActionWorking
                            : copy.commerceActionConfirm}
                        </button>
                        <button
                          type='button'
                          disabled={pendingKey === key(confirmation.action)}
                          onClick={() => setConfirmation(null)}
                        >
                          {copy.commerceActionCancel}
                        </button>
                      </div>
                      {error ? <small role='alert'>{error}</small> : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {checkoutUrl ? (
            <a className='akilio-cart-checkout' href={checkoutUrl}>
              {copy.checkout} <span aria-hidden='true'>→</span>
            </a>
          ) : (
            <p className='akilio-cart-status'>{copy.cartUnavailable}</p>
          )}
        </>
      )}
    </section>
  );
}
