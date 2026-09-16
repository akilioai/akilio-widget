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
    content: { markdown: 'Answer' },
    confidence: 'high',
    sources: [],
    commerce: {
      capability: 'product_search',
      products: [],
      suggested_products: [],
      actions: [],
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
});
