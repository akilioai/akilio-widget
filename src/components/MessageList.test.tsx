import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { resolveCopy } from '../lib/copy';
import type { AkilioChatMessage } from '../types';
import MessageList from './MessageList';

afterEach(cleanup);

it('groups adjacent messages and shows the time at the end of each group', () => {
  const rows: AkilioChatMessage[] = [
    {
      id: 'a',
      role: 'assistant',
      content: 'First reply',
      createdAt: new Date(2026, 5, 1, 23, 50).toISOString(),
    },
    {
      id: 'b',
      role: 'assistant',
      content: 'Second reply',
      createdAt: new Date(2026, 5, 1, 23, 51).toISOString(),
    },
    {
      id: 'c',
      role: 'assistant',
      content: 'After the gap',
      createdAt: new Date(2026, 5, 1, 23, 57).toISOString(),
    },
    {
      id: 'd',
      role: 'assistant',
      nativeHandoffOffer: true,
      content: 'After midnight',
      createdAt: new Date(2026, 5, 2, 0, 0).toISOString(),
    },
    {
      id: 'e',
      role: 'user',
      content: 'A customer follows up',
      createdAt: new Date(2026, 5, 2, 0, 1).toISOString(),
    },
  ];
  const { container } = render(
    <MessageList
      messages={rows}
      handoverRequest={<button type='button'>Talk to a person</button>}
      copy={resolveCopy({ locale: 'fr' })}
      locale='fr'
      feedbackPending={{}}
      showBranding
      cart={null}
      onFeedback={vi.fn()}
      onProductClick={vi.fn()}
      onCommerceAction={vi.fn()}
      onSuggestion={vi.fn()}
      onProactiveAction={vi.fn()}
      onContactRequest={vi.fn()}
      onConfirmHumanRequest={vi.fn()}
      onClarificationSubmit={vi.fn()}
    />
  );
  const action = Array.from(container.querySelectorAll('button')).find(
    (button) => button.textContent === 'Talk to a person'
  );
  expect(action?.previousElementSibling?.textContent).toContain(
    'After midnight'
  );
  const group = container.querySelector('.akilio-message-group');
  expect(group?.querySelectorAll('.akilio-message-part')).toHaveLength(2);
  expect(group?.querySelectorAll('.akilio-bubble')).toHaveLength(0);
  expect(container.querySelectorAll('.akilio-message-row')).toHaveLength(5);
  expect(
    container.querySelectorAll('.akilio-message-row--continuation')
  ).toHaveLength(1);
  expect(container.querySelectorAll('.akilio-bubble-meta')).toHaveLength(3);
  expect(container.querySelectorAll('.akilio-message-date time')).toHaveLength(
    2
  );
  expect(
    Array.from(container.querySelectorAll('.akilio-message-time')).map((time) =>
      time.getAttribute('datetime')
    )
  ).toEqual(rows.slice(1).map((row) => row.createdAt));
});
