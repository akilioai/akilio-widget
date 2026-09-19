import type { AkilioResolvedCopy } from '../lib/copy';
import type { AkilioCart } from '../types';
import { CloseIcon } from './Icons';

interface CartPanelProps {
  cart: AkilioCart | null;
  loading?: boolean;
  copy: AkilioResolvedCopy;
  locale: string;
  onClose: () => void;
  onRefresh: () => void;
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

export function CartPanel({
  cart,
  loading = false,
  copy,
  locale,
  onClose,
  onRefresh,
}: CartPanelProps) {
  const checkoutUrl =
    cart?.checkout_url ||
    (cart?.checkout.next_action?.type === 'external_redirect'
      ? cart.checkout.next_action.url
      : '');

  return (
    <section className='akilio-cart-panel' aria-label={copy.cart}>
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
              const details = [product?.vendor, variant?.title]
                .filter(Boolean)
                .join(' · ');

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
                    <strong>{product?.title || line.title}</strong>
                    {details ? <small>{details}</small> : null}
                    <small>
                      {line.quantity} ×{' '}
                      {formatPrice(line.price, line.currency, locale)}
                    </small>
                  </div>
                  <span>{formatPrice(line.price, line.currency, locale)}</span>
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
