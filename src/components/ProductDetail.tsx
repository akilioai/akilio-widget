import { useState } from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import type {
  AkilioCommercePublicAction,
  AkilioProduct,
  AkilioProductAttribute,
  AkilioProductVariant,
} from '../types';
import { CommerceActions } from './CommerceActions';

interface ProductDetailProps {
  product: AkilioProduct;
  copy: AkilioResolvedCopy;
  locale: string;
  onProductClick?: (
    product: AkilioProduct,
    variant?: AkilioProductVariant
  ) => void;
  actions?: AkilioCommercePublicAction[];
  onCommerceAction?: (action: AkilioCommercePublicAction) => Promise<void>;
}

function formatPrice(
  value: string | undefined,
  currency: string | undefined,
  locale: string
): string {
  if (!value) return '';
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

function productAttributes(
  attributes: AkilioProductAttribute[] | undefined
): AkilioProductAttribute[] {
  return (attributes || []).filter(
    (attribute) =>
      typeof attribute?.key === 'string' &&
      typeof attribute.label === 'string' &&
      typeof attribute.value === 'string'
  );
}

function sanitizedDescription(html: string): string {
  if (typeof DOMParser === 'undefined') return html.replace(/<[^>]*>/g, '');

  const document = new DOMParser().parseFromString(html, 'text/html');
  const allowedTags = new Set([
    'a',
    'b',
    'br',
    'em',
    'i',
    'li',
    'ol',
    'p',
    'strong',
    'ul',
  ]);

  document.body.querySelectorAll('*').forEach((element) => {
    const tag = element.tagName.toLowerCase();
    if (!allowedTags.has(tag)) {
      if (tag === 'script' || tag === 'style' || tag === 'template') {
        element.remove();
        return;
      }
      element.replaceWith(...Array.from(element.childNodes));
      return;
    }

    Array.from(element.attributes).forEach((attribute) => {
      if (tag !== 'a' || attribute.name !== 'href') {
        element.removeAttribute(attribute.name);
        return;
      }
      try {
        const url = new URL(attribute.value, window.location.href);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
          element.removeAttribute('href');
        }
      } catch {
        element.removeAttribute('href');
      }
    });
  });

  return document.body.innerHTML;
}

export default function ProductDetail({
  product,
  copy,
  locale,
  onProductClick,
  actions = [],
  onCommerceAction,
}: ProductDetailProps) {
  const initialVariant =
    product.variants.find((item) => item.available) || product.variants[0];
  const [selectedVariantId, setSelectedVariantId] = useState(
    initialVariant?.id
  );
  const variant =
    product.variants.find((item) => item.id === selectedVariantId) ||
    initialVariant;
  const available = Boolean(variant?.available) && product.available !== false;
  const price = formatPrice(variant?.price, variant?.currency, locale);
  const compareAt = formatPrice(
    variant?.compare_at_price || undefined,
    variant?.currency,
    locale
  );
  const attributes = productAttributes(product.attributes);
  const selectedActions = actions.filter(
    (action) =>
      action.type !== 'add_to_cart' ||
      !action.variant_id ||
      action.variant_id === variant?.id
  );
  const description = product.description
    ? sanitizedDescription(product.description)
    : '';

  return (
    <article
      className='akilio-product-card akilio-product-card--detail'
      role='listitem'
    >
      <div className='akilio-product-media'>
        {product.image_url ? (
          <img src={product.image_url} alt='' loading='lazy' decoding='async' />
        ) : (
          <div className='akilio-product-placeholder' aria-hidden='true'>
            A
          </div>
        )}
        <span
          className={
            available ? 'akilio-stock akilio-stock--available' : 'akilio-stock'
          }
        >
          {available ? copy.inStock : copy.outOfStock}
        </span>
      </div>
      <div className='akilio-product-body'>
        {product.vendor && (
          <span className='akilio-product-vendor'>{product.vendor}</span>
        )}
        <h4>{product.title}</h4>
        {description && (
          <div
            className='akilio-product-description'
            dangerouslySetInnerHTML={{ __html: description }}
          />
        )}
        {product.variants.length > 1 && (
          <fieldset className='akilio-product-variants'>
            <legend>{copy.productVariants}</legend>
            <div>
              {product.variants.map((item) => (
                <button
                  key={item.id}
                  type='button'
                  className={
                    item.id === variant?.id
                      ? 'akilio-product-variant-option akilio-product-variant-option--selected'
                      : 'akilio-product-variant-option'
                  }
                  disabled={!item.available}
                  aria-pressed={item.id === variant?.id}
                  onClick={() => setSelectedVariantId(item.id)}
                >
                  {item.title || item.sku || item.id}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {attributes.length > 0 && (
          <section className='akilio-product-specifications'>
            <h5>{copy.productSpecifications}</h5>
            <dl>
              {attributes.map((attribute) => (
                <div key={attribute.key}>
                  <dt>{attribute.label}</dt>
                  <dd>{attribute.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        <div className='akilio-product-price' aria-live='polite'>
          <strong>{price || copy.unavailable}</strong>
          {compareAt && compareAt !== price && <del>{compareAt}</del>}
        </div>
        {product.url ? (
          <a
            className='akilio-product-action'
            href={product.url}
            target='_blank'
            rel='noopener noreferrer'
            onClick={(event) => {
              if (!onProductClick) return;
              event.preventDefault();
              void onProductClick(product, variant);
            }}
          >
            {copy.viewProduct}
          </a>
        ) : (
          <button
            type='button'
            className='akilio-product-action'
            disabled={!available}
            onClick={() => onProductClick?.(product, variant)}
          >
            {copy.viewProduct}
          </button>
        )}
        {selectedActions.length && onCommerceAction ? (
          <CommerceActions
            actions={selectedActions}
            products={[product]}
            copy={copy}
            onAction={onCommerceAction}
            embedded
          />
        ) : null}
      </div>
    </article>
  );
}
