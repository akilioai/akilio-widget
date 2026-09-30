import { createContext } from 'react';
import type { AkilioCapability, AkilioCommercePublicAction, AkilioProduct } from '../types';
import { storefrontActions } from './storefront-cart';

/** Discovered backend capabilities control product-card cart visibility. */
export const CartCapabilitiesContext = createContext<AkilioCapability[]>([]);

export function productCartActions(product: AkilioProduct, capabilities: AkilioCapability[]): AkilioCommercePublicAction[] {
  const available = (code: string) => capabilities.some(item =>
    (item.code || item.id) === code && item.executable !== false);
  if (!available('commerce.add_to_cart') || !product.available ||
      product.business_rule_decision?.allowed === false) return [];
  const native = storefrontActions(product);
  if (native.length) return native;
  const capability = available('commerce.create_cart') ? 'commerce.create_cart' : 'commerce.add_to_cart';
  return product.variants.filter(variant => variant.available).map(variant => ({
    type: 'add_to_cart', product_id: product.id, variant_id: variant.id,
    requires_confirmation: false,
    confirmation: {
      capability_id: capability,
      request_endpoint: '/public/api/v1/capabilities/confirmations/',
      approve_endpoint_template: '/public/api/v1/capabilities/confirmations/{confirmation_id}/confirm/',
      execution_endpoint: `/public/api/v1/capabilities/customer-service/${capability}/`,
      payload: { items: [{ variant_id: variant.id, quantity: 1 }] },
      idempotency_key_required: true,
    },
  }));
}
