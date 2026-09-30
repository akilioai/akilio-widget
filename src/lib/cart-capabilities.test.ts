import { expect, it } from 'vitest';
import { productCartActions } from './cart-capabilities';
import type { AkilioProduct } from '../types';

const product: AkilioProduct = {
  id: 'shirt', external_id: '1', title: 'Shirt', available: true,
  variants: [{ id: 'small', external_id: '123', title: 'Small', available: true, price: '20', currency: 'CAD' }],
};
it('offers direct cart actions for a non-Shopify product when the capability exists', () => {
  const actions = productCartActions(product, [{ id: 'commerce.add_to_cart' }]);
  expect(actions).toHaveLength(1);
  expect(actions[0].confirmation?.capability_id).toBe('commerce.add_to_cart');
  expect(actions[0].requires_confirmation).toBe(false);
});
it('hides cart actions when the capability is missing or unavailable', () => {
  expect(productCartActions(product, [])).toEqual([]);
  expect(productCartActions(product, [{ id: 'commerce.add_to_cart', executable: false }])).toEqual([]);
  expect(productCartActions({ ...product, available: false }, [{ id: 'commerce.add_to_cart' }])).toEqual([]);
});
