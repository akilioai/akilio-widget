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

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function showForm(
  submit: (
    message: AkilioChatMessage,
    values: Record<string, string>,
    text: string
  ) => Promise<void>,
  template?: string | null
) {
  const message: AkilioChatMessage = {
    id: 'clarification-test',
    createdAt: new Date().toISOString(),
    role: 'assistant',
    content: 'Indiquez la clé.',
    backendMessageId: 'source-message',
    clarification: {
      question: 'Clé de votre application',
      submission_template: template,
      fields: [
        { key: 'external_input_1', label: 'Clé', type: 'text', required: true },
      ],
    },
  };
  render(
    <MessageBubble
      message={message}
      copy={resolveCopy({ locale: 'fr' })}
      locale='fr'
      onClarificationSubmit={submit}
    />
  );
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'application-123' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
  return message;
}

it.each([null, undefined, ''])(
  'submits values when the backend has no submission template (%s)',
  async (template) => {
    const submit = vi.fn().mockResolvedValue(undefined);
    const message = showForm(submit, template);
    await waitFor(() =>
      expect(submit).toHaveBeenCalledWith(
        message,
        { external_input_1: 'application-123' },
        'Clé: application-123'
      )
    );
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Continuer' })).toBeNull()
    );
  }
);

it('preserves existing template substitution', async () => {
  const submit = vi.fn().mockResolvedValue(undefined);
  showForm(submit, 'Application {{external_input_1}}');
  await waitFor(() =>
    expect(submit.mock.calls[0][2]).toBe('Application application-123')
  );
});

it('allows retry with the entered value after a failed submission', async () => {
  const submit = vi
    .fn()
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValue(undefined);
  showForm(submit, null);
  await waitFor(() =>
    expect(
      (screen.getByRole('button', { name: 'Continuer' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  );
  expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe(
    'application-123'
  );
  fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Continuer' })).toBeNull()
  );
});
