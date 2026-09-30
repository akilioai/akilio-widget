import { memo, useMemo } from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import type {
  AkilioCart,
  AkilioCommerceCapability,
  AkilioCommercePublicAction,
  AkilioProduct,
  AkilioProductVariant,
} from '../types';
import ProductCard from './ProductCard';
import ProductDetail from './ProductDetail';

interface ProductCardsProps {
  commerce: AkilioCommerceCapability;
  copy: AkilioResolvedCopy;
  locale: string;
  products?: AkilioProduct[];
  suggestedProducts?: AkilioProduct[];
  heading?: string;
  onProductClick?: (
    product: AkilioProduct,
    variant?: AkilioProductVariant
  ) => void;
  onCommerceAction?: (action: AkilioCommercePublicAction) => Promise<void>;
  cart?: AkilioCart | null;
}

function cartContainsProduct(
  cart: AkilioCart | null | undefined,
  productId: string
) {
  return Boolean(
    cart?.lines.some(
      (line) => (line.product?.id || line.product_id) === productId
    )
  );
}

function capabilityHeading(
  capability: string,
  copy: AkilioResolvedCopy
): string {
  const headings: Record<string, string> = {
    product_search: copy.products,
    product_recommendation: copy.productRecommendations,
    product_comparison: copy.productComparison,
    compatibility_check: copy.compatibleProducts,
    bundle_building: copy.bundleProducts,
    upsell: copy.upgradeOptions,
    cross_sell: copy.complementaryProducts,
  };
  return headings[capability] || copy.products;
}

export const ProductCards = memo(function ProductCards({
  commerce,
  copy,
  locale,
  products: suppliedProducts,
  suggestedProducts: suppliedSuggestions,
  heading,
  onProductClick,
  onCommerceAction,
  cart,
}: ProductCardsProps) {
  const products = useMemo(
    () =>
      Array.isArray(suppliedProducts || commerce.products)
        ? (suppliedProducts || commerce.products).filter(
            (product) => product?.id && product?.title
          )
        : [],
    [commerce.products, suppliedProducts]
  );
  const suggestedProducts = useMemo(
    () =>
      Array.isArray(suppliedSuggestions || commerce.suggestedProducts)
        ? (suppliedSuggestions || commerce.suggestedProducts || []).filter(
            (product) => product?.id && product?.title
          )
        : [],
    [commerce.suggestedProducts, suppliedSuggestions]
  );

  if (
    !products.length &&
    !suggestedProducts.length &&
    !commerce.actions?.length
  )
    return null;
  const isDetail = commerce.display === 'detail';
  const isComparison = commerce.capability === 'product_comparison';
  const allProducts = [...products, ...suggestedProducts].filter(
    (product, index, list) =>
      list.findIndex((candidate) => candidate.id === product.id) === index
  );

  const renderProducts = (items: AkilioProduct[]) => (
    <div
      className={`akilio-products-grid akilio-products-grid--${
        isDetail ? 'detail' : isComparison ? 'comparison' : 'carousel'
      }`}
      role='list'
    >
      {items.map((product) => {
        const productActions = (commerce.actions || []).filter(
          (action) =>
            action.product_id === product.id &&
            !(
              action.type === 'add_to_cart' &&
              !action.storefront && cartContainsProduct(cart, product.id)
            )
        );
        return isDetail ? (
          <ProductDetail
            key={product.id}
            product={product}
            copy={copy}
            locale={locale}
            onProductClick={onProductClick}
            actions={productActions}
            onCommerceAction={onCommerceAction}
          />
        ) : (
          <ProductCard
            key={product.id}
            product={product}
            copy={copy}
            locale={locale}
            layout='vertical'
            onProductClick={onProductClick}
            actions={productActions}
            onCommerceAction={onCommerceAction}
          />
        );
      })}
    </div>
  );

  return (
    <section
      className='akilio-products akilio-commerce-result'
      aria-label={capabilityHeading(commerce.capability, copy)}
      data-capability={commerce.capability}
    >
      <div className='akilio-products-heading'>
        <span className='akilio-commerce-icon' aria-hidden='true'>
          <svg viewBox='0 0 24 24' fill='none'>
            <path d='M4 8h16l-1.2 11H5.2L4 8Z' />
            <path d='M8 9V7a4 4 0 0 1 8 0v2' />
          </svg>
        </span>
        <strong>
          {heading ||
            (isDetail
              ? copy.productDetails
              : capabilityHeading(commerce.capability, copy))}
        </strong>
        {!isDetail && (
          <span className='akilio-products-count'>{allProducts.length}</span>
        )}
      </div>
      {products.length ? (
        <div className='akilio-product-group'>
          {suggestedProducts.length && !isDetail ? (
            <small>{copy.matchedProducts}</small>
          ) : null}
          {renderProducts(products)}
        </div>
      ) : null}
      {suggestedProducts.length ? (
        <div className='akilio-product-group akilio-product-group--suggested'>
          {products.length ? <small>{copy.suggestedProducts}</small> : null}
          {renderProducts(suggestedProducts)}
        </div>
      ) : null}
    </section>
  );
});
