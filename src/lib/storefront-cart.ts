import type { AkilioCommercePublicAction, AkilioProduct } from '../types';

/** Offer direct cart operations only for a supported, same-origin storefront. */
export function storefrontActions(product: AkilioProduct): AkilioCommercePublicAction[] {
  if (product.cart_provider !== 'shopify' || !window.Shopify || !product.url ||
      product.available === false || product.business_rule_decision?.allowed === false) return [];
  try {
    if (new URL(product.url, window.location.href).origin !== window.location.origin) return [];
  } catch { return []; }
  return product.variants.filter(variant => variant.available).map(variant => ({
    type: 'add_to_cart', product_id: product.id, variant_id: variant.id,
    storefront: 'shopify', requires_confirmation: false,
  }));
}

/** Shopify Ajax Cart uses the browser session, sharing the theme's actual cart. */
export async function addToStorefrontCart(product: AkilioProduct, variantId: string): Promise<void> {
  if (!storefrontActions(product).some(action => action.variant_id === variantId)) {
    throw new Error('Storefront cart unavailable');
  }
  const variant = product.variants.find(item => item.id === variantId)!;
  const merchandiseId = variant.external_id.split('/').pop() || '';
  if (!/^\d+$/.test(merchandiseId)) throw new Error('Invalid storefront variant');
  const shopify = window.Shopify as { routes?: { root?: string } };
  const root = shopify.routes?.root || '/';
  if (!root.startsWith('/') || root.startsWith('//')) throw new Error('Invalid storefront route');
  const response = await fetch(`${root.replace(/\/$/, '')}/cart/add.js`, {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ items: [{ id: merchandiseId, quantity: 1 }] }),
  });
  if (!response.ok) throw new Error('Storefront cart update failed');
  window.dispatchEvent(new CustomEvent('akilio:cart-updated'));
}
