import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AkilioWidget } from './AkilioWidget';
import { CartPanel } from './components/CartPanel';
import { resolveCopy } from './lib/copy';
import type { AkilioCart, AkilioWidgetProps } from './types';

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status });

async function mount(
  props: Partial<AkilioWidgetProps> = {},
  chat: () => Response = () =>
    json({
      answer: 'We deliver in **two days**.',
      content: { markdown: 'We deliver in **two days**.' },
      message_id: 'm',
      conversation_id: 'c',
    })
) {
  const fetchImpl = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/config/')) return json({ name: 'Shop' });
    if (url.includes('/widget-token/'))
      return json({ token: 't', expires_in: 900, continuation_token: 'c' });
    if (url.includes('/chat/')) return chat();
    if (url.includes('/capabilities/')) return json([]);
    return json({});
  };
  const view = render(
    <AkilioWidget
      apiBaseUrl='https://api.test'
      widgetKey='accessibility'
      locale='en'
      styleIsolation='none'
      streaming={false}
      fetchImpl={fetchImpl as typeof fetch}
      {...props}
    />
  );
  await waitFor(() => expect(window.AkilioWidget?.getState().ready).toBe(true));
  const find = <T extends HTMLElement>(selector: string) =>
    view.container.querySelector<T>(selector)!;
  return { view, find };
}

it('does not take the focus when the chat is open on page load', async () => {
  const { find } = await mount({ defaultOpen: true });
  expect(document.activeElement).toBe(document.body);
  fireEvent.keyDown(find('.akilio-panel'), { key: 'Escape' });
  expect(document.activeElement).toBe(find('.akilio-launcher'));
});

it('leaves the focus alone when the customer has moved to the page', async () => {
  const { view } = await mount();
  const pageButton = document.createElement('button');
  view.baseElement.append(pageButton);
  await act(() => window.AkilioWidget!.open());
  pageButton.focus();
  await act(() => window.AkilioWidget!.close());
  expect(document.activeElement).toBe(pageButton);
  pageButton.remove();
});

it('announces a finished reply once and names the authors', async () => {
  const { find } = await mount({ defaultOpen: true });
  const thread = find('.akilio-thread');
  expect(thread.getAttribute('role')).toBe('log');
  expect(thread.getAttribute('aria-live')).toBe('off');
  await act(() => window.AkilioWidget!.ask('When will it arrive?'));
  const status = find('.akilio-panel > .akilio-sr-only[role="status"]');
  await waitFor(() =>
    expect(status.textContent).toMatch(/^.+: We deliver in two days\.$/)
  );
  expect(find('.akilio-message-row--user').textContent).toMatch(/^You: /);
});

it('stays silent when an earlier conversation is restored', async () => {
  const first = await mount({ defaultOpen: true });
  await act(() => window.AkilioWidget!.ask('When will it arrive?'));
  first.view.unmount();
  const { find } = await mount({ defaultOpen: true });
  await waitFor(() =>
    expect(find('.akilio-thread').textContent).toContain('two days')
  );
  expect(
    find('.akilio-panel > .akilio-sr-only[role="status"]').textContent
  ).toBe('');
});

it('moves the focus to the message box after consent', async () => {
  const { find } = await mount({ defaultOpen: true, requireConsent: true });
  fireEvent.click(find('.akilio-privacy-accept'));
  await waitFor(() =>
    expect(document.activeElement).toBe(find('.akilio-composer textarea'))
  );
});

it('translates the suggestion labels', () => {
  const copy = resolveCopy({ locale: 'fr' });
  expect(copy.suggestedQuestions).toBe('Questions suggérées');
  expect(copy.untitledSource).toBe('Source sans titre');
});

const cart = {
  lines: ['Tea', 'Mug'].map((title, index) => ({
    id: String(index),
    title,
    quantity: 2,
    price: '5',
    currency: 'USD',
    actions: [
      { type: 'remove_from_cart', requires_confirmation: true },
      { type: 'update_quantity' },
    ],
  })),
  checkout: {},
} as unknown as AkilioCart;

it('keeps the focus in the cart while a line is confirmed and removed', async () => {
  const copy = resolveCopy({ locale: 'en' });
  const props = {
    copy,
    locale: 'en',
    onClose: vi.fn(),
    onRefresh: vi.fn(),
    onAction: vi.fn(async () => undefined),
  };
  const view = render(<CartPanel {...props} cart={cart} />);
  const panel = view.container.querySelector<HTMLElement>('section')!;
  expect(document.activeElement).toBe(panel);

  const remove = view.getByRole('button', { name: 'Remove: Tea' });
  fireEvent.click(remove);
  const confirm = view.getByRole('button', { name: 'Confirm' });
  expect(document.activeElement).toBe(confirm);

  expect(fireEvent.keyDown(confirm, { key: 'Escape' })).toBe(false);
  expect(view.queryByRole('button', { name: 'Confirm' })).toBeNull();
  expect(document.activeElement).toBe(remove);

  fireEvent.click(remove);
  props.onAction.mockImplementation(async () => {
    view.rerender(
      <CartPanel {...props} cart={{ ...cart, lines: [cart.lines[1]] }} />
    );
  });
  fireEvent.click(view.getByRole('button', { name: 'Confirm' }));
  await waitFor(() => expect(document.activeElement).toBe(panel));
  expect(
    within(panel).getByRole('button', { name: 'Update quantity: +1, Mug' })
  ).toBeTruthy();
});

it('has no text smaller than 12px except the cart count', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  const small = [...css.matchAll(/font-size:\s*([\d.]+)px/g)]
    .map((match) => Number(match[1]))
    .filter((size) => size < 12);
  expect(small).toEqual([10]);
});
