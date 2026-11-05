import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { resolveCopy } from '../lib/copy';
import type { AkilioChatMessage } from '../types';
import { MessageBubble } from './MessageBubble';
afterEach(cleanup);
const message: AkilioChatMessage = {
  id: 'approval',
  createdAt: new Date().toISOString(),
  role: 'assistant',
  content: 'Cancel your order?',
  conversationId: 'conversation',
  agentTool: {
    tool_id: 'openapi.operation.operation',
    requires_confirmation: true,
    confirmation_id: 'approval-id',
    question: 'Cancel my order',
    expires_at: new Date(Date.now() + 60000).toISOString(),
  },
};
function show(confirm = vi.fn().mockResolvedValue(undefined), value = message) {
  render(
    <MessageBubble
      message={value}
      copy={resolveCopy({ locale: 'en' })}
      locale='en'
      onConfirmExternalOperation={confirm}
    />
  );
  return confirm;
}
it('requires an explicit click and prevents duplicate submissions', async () => {
  let finish!: () => void;
  const confirm = show(
    vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    )
  );
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  expect(confirm).toHaveBeenCalledWith(message, message.agentTool);
  expect(
    (screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement)
      .disabled
  ).toBe(true);
  finish();
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull()
  );
  expect(confirm).toHaveBeenCalledTimes(1);
});
it('dismisses without approving or executing', () => {
  const confirm = show();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(confirm).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
});
it('displays failure and allows retry', async () => {
  const confirm = show(
    vi
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValue(undefined)
  );
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull()
  );
  expect(confirm).toHaveBeenCalledTimes(2);
});
it('disables expired approval', () => {
  const confirm = show(undefined, {
    ...message,
    agentTool: {
      ...message.agentTool!,
      expires_at: new Date(Date.now() - 1000).toISOString(),
    },
  });
  expect(
    (screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement)
      .disabled
  ).toBe(true);
  expect(confirm).not.toHaveBeenCalled();
});
it('does not show generic approval for human handoff', () => {
  show(undefined, {
    ...message,
    agentTool: {
      ...message.agentTool!,
      tool_id: 'request_human',
      action: 'confirm_human_request',
    },
  });
  expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
});

it('renders human support replies without executable markup or links', () => {
  const { container } = render(
    <MessageBubble
      message={{
        id: 'staff-reply',
        createdAt: new Date().toISOString(),
        role: 'assistant',
        authorKind: 'human',
        content: '<img src=x onerror=alert(1)>\n\n[Open](javascript:alert%281%29)',
      }}
      copy={resolveCopy({ locale: 'en' })}
      locale='en'
    />,
  );
  expect(container.querySelector('[onerror]')).toBeNull();
  expect(container.querySelector('img[src="x"]')).toBeNull();
  expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
});
