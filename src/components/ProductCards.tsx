import { memo, useMemo } from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import type {
  AkilioCommerceCapability,
  AkilioProduct,
  AkilioProductVariant,
} from '../types';
import ProductCard from './ProductCard';

interface ProductCardsProps {
  commerce: AkilioCommerceCapability;
  copy: AkilioResolvedCopy;
  locale: string;
  onProductClick?: (
    product: AkilioProduct,
    variant?: AkilioProductVariant
  ) => void;
}

export const ProductCards = memo(function ProductCards({
  commerce,
  copy,
  locale,
  onProductClick,
}: ProductCardsProps) {
  const products = useMemo(
    () =>
      Array.isArray(commerce.products)
        ? commerce.products.filter((product) => product?.id && product?.title)
        : [],
    [commerce.products]
  );

  if (!products.length) return null;
  const layout = 'horizontal'; // TODO: make this configurable

  return (
    <section className='akilio-products' aria-label={copy.products}>
      <div className='akilio-products-heading'>
        <strong>{copy.products}</strong>
        <span>{products.length}</span>
      </div>
      <div
        className={`akilio-products-grid akilio-products-grid--${layout}`}
        role='list'
      >
        {products.map((product) => {
          return (
            <ProductCard
              product={product}
              copy={copy}
              locale={locale}
              layout={products.length > 3 ? 'vertical' : 'horizontal'}
              onProductClick={onProductClick}
            />
          );
        })}
      </div>
    </section>
  );
});
