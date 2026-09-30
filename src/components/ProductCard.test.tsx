import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { resolveCopy } from '../lib/copy';
import type { AkilioProduct } from '../types';
import ProductCard from './ProductCard';

afterEach(cleanup);

it('updates price, availability and the product interaction for the selected variant', () => {
  const product: AkilioProduct = {
    id: 'shirt',
    external_id: 'shirt',
    title: 'Shirt',
    available: true,
    variants: [
      {
        id: 'small',
        external_id: 'small',
        title: 'Small',
        price: '29.00',
        currency: 'CAD',
        available: true,
      },
      {
        id: 'large',
        external_id: 'large',
        title: 'Default Title',
        options: { Size: 'Large', Color: 'Green' },
        price: '35.00',
        currency: 'CAD',
        available: false,
      },
    ],
    url: 'https://store.example/shirt',
  };
  const onProductClick = vi.fn();
  render(
    <ProductCard
      product={product}
      locale='en-CA'
      copy={resolveCopy({ locale: 'en' })}
      onProductClick={onProductClick}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: /Large \/ Green/ }));
  expect(
    screen
      .getByRole('button', { name: /Large \/ Green/ })
      .getAttribute('aria-pressed')
  ).toBe('true');
  expect(
    document.querySelector('.akilio-product-price strong')?.textContent
  ).toContain('35.00');
  expect(document.querySelector('.akilio-stock')?.textContent).toBe(
    resolveCopy({ locale: 'en' }).outOfStock
  );
  fireEvent.click(
    screen.getByRole('link', {
      name: resolveCopy({ locale: 'en' }).viewProduct,
    })
  );
  expect(onProductClick).toHaveBeenCalledWith(product, product.variants[1]);
});

it('only exposes backend cart actions for the selected available variant', () => {
  const product: AkilioProduct = {
    id: 'shirt',
    external_id: 'shirt',
    title: 'Shirt',
    available: true,
    variants: [
      {
        id: 'small',
        external_id: 'small',
        title: 'Small',
        price: '29',
        available: true,
      },
      {
        id: 'large',
        external_id: 'large',
        title: 'Large',
        price: '35',
        available: true,
      },
    ],
  };
  const onAction = vi.fn().mockResolvedValue(undefined);
  const copy = resolveCopy({ locale: 'en' });
  render(
    <ProductCard
      product={product}
      locale='en'
      copy={copy}
      onCommerceAction={onAction}
      actions={[
        { type: 'add_to_cart', product_id: 'shirt', variant_id: 'small' },
      ]}
    />
  );
  expect(screen.getByRole('button', { name: /Add to cart/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Large/ }));
  expect(screen.queryByRole('button', { name: /Add to cart/ })).toBeNull();
});
