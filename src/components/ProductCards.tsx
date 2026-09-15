import { memo, useMemo } from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import type {
  AkilioCommerceCapability,
  AkilioProduct,
  AkilioProductVariant,
} from '../types';
import ProductCard from './ProductCard';
import ProductDetail from './ProductDetail';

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
  const isDetail = commerce.display === 'detail';

  return (
    <section className='akilio-products' aria-label={copy.products}>
      <div className='akilio-products-heading'>
        <strong>
          {isDetail ? copy.productDetails : copy.products}
        </strong>
        {!isDetail && <span>{products.length}</span>}
      </div>
      <div
        className={`akilio-products-grid akilio-products-grid--${isDetail ? 'detail' : 'carousel'}`}
        role='list'
      >
        {products.map((product) => {
          return isDetail ? (
            <ProductDetail
              key={product.id}
              product={product}
              copy={copy}
              locale={locale}
              onProductClick={onProductClick}
            />
          ) : (
            <ProductCard
              key={product.id}
              product={product}
              copy={copy}
              locale={locale}
              layout='vertical'
              onProductClick={onProductClick}
            />
          );
        })}
      </div>
    </section>
  );
});
