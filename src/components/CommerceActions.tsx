import { useState } from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import type { AkilioCommercePublicAction, AkilioProduct } from '../types';

interface CommerceActionsProps {
  actions: AkilioCommercePublicAction[];
  products: AkilioProduct[];
  copy: AkilioResolvedCopy;
  onAction: (action: AkilioCommercePublicAction) => Promise<void>;
  embedded?: boolean;
}

function actionLabel(
  action: AkilioCommercePublicAction,
  copy: AkilioResolvedCopy
) {
  if (action.type === 'add_to_cart') return copy.addToCart;
  if (action.type === 'compare') return copy.compareProduct;
  return copy.viewProduct;
}

function ActionIcon({ type }: { type: AkilioCommercePublicAction['type'] }) {
  if (type === 'add_to_cart') {
    return (
      <svg viewBox='0 0 24 24' fill='none' aria-hidden='true'>
        <path d='M3.5 5h2l1.7 9.1a2 2 0 0 0 2 1.7h7.9a2 2 0 0 0 2-1.6L20.4 8H6.1' />
        <path d='M10 11h5M12.5 8.5v5' />
        <circle cx='9.5' cy='19' r='1.25' />
        <circle cx='17.5' cy='19' r='1.25' />
      </svg>
    );
  }
  return (
    <svg viewBox='0 0 24 24' fill='none' aria-hidden='true'>
      <path d='M7 4v16M17 4v16M4 7h6M14 7h6M4 17h6M14 17h6' />
      <path d='m8 9 2-2-2-2M16 15l-2 2 2 2' />
    </svg>
  );
}

export function CommerceActions({
  actions,
  products,
  copy,
  onAction,
  embedded = false,
}: CommerceActionsProps) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [completed, setCompleted] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const safeActions = actions.filter(
    (action) =>
      // Product cards already expose the trusted view-product interaction.
      // Keep this row for additional commerce operations only.
      (action.type === 'compare' || action.type === 'add_to_cart') &&
      products.some((product) => product.id === action.product_id)
  );

  if (!safeActions.length) return null;

  return (
    <div
      className={`akilio-commerce-actions${embedded ? ' akilio-commerce-actions--embedded' : ''}`}
      aria-live='polite'
    >
      {safeActions.map((action) => {
        const key = `${action.type}:${action.product_id || ''}:${action.variant_id || ''}`;
        const product = products.find((item) => item.id === action.product_id);
        const variant = product?.variants.find(
          (item) => item.id === action.variant_id
        );
        const needsConfirmation =
          action.requires_confirmation === true &&
          action.type === 'add_to_cart';

        if (completed === key) {
          return (
            <span key={key} className='akilio-commerce-action-success'>
              <span className='akilio-commerce-success-icon' aria-hidden='true'>
                ✓
              </span>
              <span>
                <strong>{copy.commerceActionComplete}</strong>
                {product?.title ? <small>{product.title}</small> : null}
                {action.storefront === 'shopify' ? (
                  <a href={`${((window.Shopify as { routes?: { root?: string } })?.routes?.root || '/').replace(/\/$/, '')}/cart`}>
                    {copy.cart}
                  </a>
                ) : null}
              </span>
            </span>
          );
        }

        if (confirming === key) {
          return (
            <div key={key} className='akilio-commerce-confirmation'>
              <div className='akilio-commerce-confirmation-product'>
                {product?.image_url ? (
                  <img src={product.image_url} alt='' loading='lazy' />
                ) : (
                  <span className='akilio-commerce-confirmation-icon'>
                    <ActionIcon type={action.type} />
                  </span>
                )}
                <span>
                  <strong>{product?.title}</strong>
                  {variant?.title ? <small>{variant.title}</small> : null}
                </span>
              </div>
              <div className='akilio-commerce-confirmation-actions'>
                <button
                  type='button'
                  className='akilio-commerce-confirm'
                  disabled={pending === key}
                  onClick={() => {
                    setPending(key);
                    setError(null);
                    void onAction(action)
                      .then(() => {
                        setCompleted(key);
                        setConfirming(null);
                      })
                      .catch(() => setError(copy.commerceActionFailed))
                      .finally(() => setPending(null));
                  }}
                >
                  {pending === key ? (
                    <span
                      className='akilio-commerce-spinner'
                      aria-hidden='true'
                    />
                  ) : null}
                  {pending === key
                    ? copy.commerceActionWorking
                    : copy.commerceActionConfirm}
                </button>
                <button
                  type='button'
                  className='akilio-commerce-cancel'
                  disabled={pending === key}
                  onClick={() => {
                    setConfirming(null);
                    setError(null);
                  }}
                >
                  {copy.commerceActionCancel}
                </button>
              </div>
              {error && <small role='alert'>{error}</small>}
            </div>
          );
        }

        return (
          <button
            key={key}
            type='button'
            className={`akilio-commerce-action akilio-commerce-action--${action.type}`}
            onClick={() => {
              setError(null);
              if (needsConfirmation) {
                setConfirming(key);
                return;
              }
              setPending(key);
              void onAction(action)
                .then(() => setCompleted(key))
                .catch(() => setError(copy.commerceActionFailed))
                .finally(() => setPending(null));
            }}
            disabled={pending === key}
          >
            <span className='akilio-commerce-action-icon'>
              {pending === key ? (
                <span className='akilio-commerce-spinner' aria-hidden='true' />
              ) : (
                <ActionIcon type={action.type} />
              )}
            </span>
            <span className='akilio-commerce-action-copy'>
              <strong>
                {pending === key
                  ? copy.commerceActionWorking
                  : actionLabel(action, copy)}
              </strong>
              {product?.title ? (
                <small>
                  {product.title}
                  {variant?.title ? ` · ${variant.title}` : ''}
                </small>
              ) : null}
            </span>
            <span className='akilio-commerce-action-arrow' aria-hidden='true'>
              →
            </span>
          </button>
        );
      })}
      {error && !confirming ? <small role='alert'>{error}</small> : null}
    </div>
  );
}
