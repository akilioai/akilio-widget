import { afterEach, expect, it, vi } from 'vitest';
import { addToStorefrontCart, storefrontActions } from './storefront-cart';
import type { AkilioProduct } from '../types';

const product: AkilioProduct = {
  id: 'shirt', external_id: '1', title: 'Shirt', available: true,
  cart_provider: 'shopify', url: `${window.location.origin}/products/shirt`,
  variants: [{ id: 'small', external_id: 'gid://shopify/ProductVariant/123',
    title: 'Small', available: true, price: '20', currency: 'CAD' }],
};
afterEach(() => { delete window.Shopify; vi.unstubAllGlobals(); });

it('adds the selected provider variant to the existing browser cart without an LLM', async () => {
  window.Shopify = { routes: { root: '/fr/' } };
  const fetch = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', fetch);
  expect(storefrontActions(product)).toHaveLength(1);
  await addToStorefrontCart(product, 'small');
  expect(fetch).toHaveBeenCalledWith('/fr/cart/add.js', expect.objectContaining({
    credentials: 'same-origin',
    body: JSON.stringify({ items: [{ id: '123', quantity: 1 }] }),
  }));
});

it('does not offer automatic cart actions on another store or for sold out variants', () => {
  window.Shopify = {};
  expect(storefrontActions({ ...product, url: 'https://another-store.example/shirt' })).toEqual([]);
  expect(storefrontActions({ ...product, variants: [{ ...product.variants[0], available: false }] })).toEqual([]);
});
