import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { AkilioResolvedCopy } from '../lib/copy';
import type { AkilioProduct } from '../types';
import { CommerceActions } from './CommerceActions';

const copy = {
  addToCart: 'Add to cart',
  compareProduct: 'Compare',
  viewProduct: 'View product',
  commerceActionConfirm: 'Confirm',
  commerceActionCancel: 'Cancel',
  commerceActionWorking: 'Updating cart…',
  commerceActionComplete: 'Added to cart',
  commerceActionFailed: 'Failed',
} as AkilioResolvedCopy;

const product: AkilioProduct = {
  id: 'product-id',
  external_id: 'external-product',
  title: 'Jacket',
  available: true,
  variants: [
    {
      id: 'variant-id',
      external_id: 'external-variant',
      title: 'Medium',
      price: '49.00',
      currency: 'CAD',
      available: true,
    },
  ],
};

it('requires an explicit second click before executing a cart action', async () => {
  const onAction = vi.fn().mockResolvedValue(undefined);
  render(
    <CommerceActions
      copy={copy}
      products={[product]}
      onAction={onAction}
      actions={[
        {
          type: 'add_to_cart',
          product_id: product.id,
          variant_id: product.variants[0].id,
          requires_confirmation: true,
          confirmation: {
            capability_id: 'commerce.create_cart',
            request_endpoint: '/capabilities/confirmations/',
            approve_endpoint_template:
              '/capabilities/confirmations/{confirmation_id}/confirm/',
            execution_endpoint:
              '/capabilities/customer-service/commerce.create_cart/',
            payload: {
              items: [{ variant_id: product.variants[0].id, quantity: 1 }],
            },
          },
        },
      ]}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /add to cart/i }));
  expect(onAction).not.toHaveBeenCalled();
  expect(screen.getByText('Jacket')).toBeTruthy();
  expect(screen.getByText('Medium')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /confirm/i }));
  await waitFor(() => expect(onAction).toHaveBeenCalledTimes(1));
  expect(await screen.findByText(/added to cart/i)).toBeTruthy();
});
