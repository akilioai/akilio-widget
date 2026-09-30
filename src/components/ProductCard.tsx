import { useContext, useState } from 'react';
import { CartCapabilitiesContext, productCartActions } from '../lib/cart-capabilities';
import type { AkilioResolvedCopy } from '../lib/copy';
import type {
  AkilioCommercePublicAction,
  AkilioProduct,
  AkilioProductVariant,
} from '../types';
import { CommerceActions } from './CommerceActions';
import ProductVariantSelector from './ProductVariantSelector';

function firstAvailableVariant(
  product: AkilioProduct
): AkilioProductVariant | undefined {
  return (
    product.variants?.find((variant) => variant.available) ||
    product.variants?.[0]
  );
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

export type ProductCardLayout = 'vertical' | 'horizontal';

export interface ProductCardProps {
  product: AkilioProduct;
  copy: AkilioResolvedCopy;
  locale: string;
  layout?: ProductCardLayout;
  onProductClick?: (
    product: AkilioProduct,
    variant?: AkilioProductVariant
  ) => void;
  actions?: AkilioCommercePublicAction[];
  onCommerceAction?: (action: AkilioCommercePublicAction) => Promise<void>;
}

function ProductCard({
  product,
  copy,
  locale,
  layout = 'vertical',
  onProductClick,
  actions = [],
  onCommerceAction,
}: ProductCardProps) {
  const capabilities = useContext(CartCapabilitiesContext);
  const directActions = productCartActions(product, capabilities);
  const [selectedId, setSelectedId] = useState(
    firstAvailableVariant(product)?.id
  );
  const variant =
    product.variants?.find((item) => item.id === selectedId) ||
    firstAvailableVariant(product);
  const available = Boolean(variant?.available) && product.available !== false;
  const selectedActions = [...directActions, ...actions.filter(action =>
    !(directActions.length && action.type === 'add_to_cart')
  )].filter(
    (action) =>
      action.type !== 'add_to_cart' ||
      (available && action.variant_id === variant?.id)
  );
  const price = formatPrice(variant?.price, variant?.currency, locale);
  const compareAt = formatPrice(
    variant?.compare_at_price || undefined,
    variant?.currency,
    locale
  );

  return (
    <article
      key={product.id}
      className={`akilio-product-card akilio-product-card--${layout}`}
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
        <ProductVariantSelector
          variants={product.variants || []}
          selectedId={variant?.id}
          onSelect={setSelectedId}
          copy={copy}
        />
        <div className='akilio-product-price' aria-live='polite'>
          {price ? (
            <strong>{price}</strong>
          ) : (
            <strong>{copy.unavailable}</strong>
          )}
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

export default ProductCard;
