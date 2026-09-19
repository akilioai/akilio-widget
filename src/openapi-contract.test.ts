import { expect, it } from 'vitest';
import type { AkilioChatResponse } from './types';

it('models the documented /chat/ response fields', () => {
  const response: AkilioChatResponse = {
    schema_version: '1.0',
    conversation_id: 'conversation-id',
    context_id: 'context-id',
    context_relation: 'continuation',
    context_changed: false,
    message_id: 'message-id',
    response_type: 'answer',
    intent: 'answer',
    content: { markdown: 'Answer', plain_text: 'Answer' },
    confidence: 'high',
    sources: [],
    commerce: {
      capability: 'cart_actions',
      products: [],
      suggested_products: [],
      actions: [
        {
          type: 'add_to_cart',
          product_id: 'product-id',
          variant_id: 'variant-id',
          label_key: 'commerce.add_to_cart',
          requires_confirmation: true,
          confirmation: {
            capability_id: 'commerce.create_cart',
            request_endpoint: '/capabilities/confirmations/',
            approve_endpoint_template:
              '/capabilities/confirmations/{confirmation_id}/confirm/',
            execution_endpoint:
              '/capabilities/customer-service/commerce.create_cart/',
            payload: {
              items: [{ variant_id: 'variant-id', quantity: 1 }],
            },
            idempotency_key_required: true,
          },
        },
      ],
    },
    cart_state: {
      id: 'cart-id',
      provider_cart_id: 'provider-cart-id',
      provider: 'shopify',
      status: 'active',
      item_count: 2,
      updated_at: '2026-09-19T12:00:00Z',
    },
    suggestions: ['Follow up'],
    warnings: [],
    effective_market: { scope_type: 'global' },
    grounded: true,
    refused: false,
    escalation: null,
    actions: [],
    agent_tool: null,
    intent_decision: {
      schema_version: '1.0',
      intent_id: 'answer',
      confidence: 1,
      source: 'rule',
    },
  };

  expect(response.context_relation).toBe('continuation');
  expect(response.commerce?.products).toEqual([]);
  expect(response.commerce?.suggested_products).toEqual([]);
  expect(response.commerce?.actions?.[0]?.type).toBe('add_to_cart');
  expect(response.cart_state?.item_count).toBe(2);
});
