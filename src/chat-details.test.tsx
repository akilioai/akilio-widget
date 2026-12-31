import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AkilioWidget } from './AkilioWidget';
import { MarkdownAnswer } from './components/MarkdownAnswer';
import type { AkilioWidgetProps } from './types';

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

const json = (value: unknown) =>
  new Response(JSON.stringify(value), { status: 200 });

async function mount(props: Partial<AkilioWidgetProps> = {}) {
  const questions: string[] = [];
  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/config/')) return json({ name: 'Shop' });
    if (url.includes('/widget-token/'))
      return json({ token: 't', expires_in: 900, continuation_token: 'c' });
    if (url.includes('/capabilities/')) return json([]);
    if (!url.includes('/chat/')) return json({});
    questions.push(JSON.parse(String(init?.body)).message);
    const markdown = 'Two days [source 3]. Free [source 9].';
    return json({
      answer: markdown,
      content: { markdown },
      message_id: `m${questions.length}`,
      conversation_id: 'c',
      sources: [
        { index: 2, title: 'Prices', url: 'https://shop.test/prices' },
        { index: 3, title: 'Delivery', url: 'https://shop.test/delivery' },
      ],
    });
  };
  const view = render(
    <AkilioWidget
      apiBaseUrl='https://api.test'
      widgetKey='chat-details'
      locale='en'
      styleIsolation='none'
      defaultOpen
      streaming={false}
      enableServerHistorySync={false}
      starterPrompts={['Do you deliver?']}
      fetchImpl={fetchImpl as typeof fetch}
      {...props}
    />
  );
  await waitFor(() => expect(window.AkilioWidget?.getState().ready).toBe(true));
  const find = <T extends HTMLElement>(selector: string) =>
    view.container.querySelector<T>(selector)!;
  return { view, find, questions };
}

it('clears the chat only after confirmation', async () => {
  const { view, find } = await mount();
  await act(() => window.AkilioWidget!.ask('hello'));
  const bin = view.getByRole('button', { name: 'Clear chat history' });

  fireEvent.click(bin);
  expect(view.getByRole('alertdialog').textContent).toContain('this device');
  expect(document.activeElement?.textContent).toBe('Cancel');
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(view.queryByRole('alertdialog')).toBeNull();
  expect(document.activeElement).toBe(bin);
  expect(window.AkilioWidget!.getState().open).toBe(true);
  expect(find('.akilio-thread').textContent).toContain('hello');

  fireEvent.click(bin);
  fireEvent.click(view.getByRole('button', { name: 'Clear chat' }));
  expect(view.queryByRole('alertdialog')).toBeNull();
  expect(find('.akilio-thread').textContent).not.toContain('hello');
});

it('sends a starter question once consent is given', async () => {
  const { view, questions } = await mount({ requireConsent: true });
  fireEvent.click(view.getByRole('button', { name: 'Do you deliver?' }));
  await waitFor(() =>
    expect((document.activeElement as HTMLElement).className).toBe(
      'akilio-privacy'
    )
  );
  expect(questions).toEqual([]);
  fireEvent.click(view.getByRole('button', { name: 'Accept' }));
  await waitFor(() => expect(questions).toEqual(['Do you deliver?']));
});

it('drops the starter question when consent is declined', async () => {
  const { view, questions } = await mount({ requireConsent: true });
  const starter = view.getByRole('button', { name: 'Do you deliver?' });
  fireEvent.click(starter);
  fireEvent.click(view.getByRole('button', { name: 'Decline' }));
  fireEvent.click(view.getByRole('button', { name: 'Review privacy choice' }));
  fireEvent.click(view.getByRole('button', { name: 'Accept' }));
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(questions).toEqual([]);
});

it('returns to the latest message after sending', async () => {
  const { find } = await mount();
  await act(() => window.AkilioWidget!.ask('first'));
  const thread = find('.akilio-thread');
  Object.defineProperties(thread, {
    scrollHeight: { configurable: true, value: 1000 },
    clientHeight: { configurable: true, value: 200 },
  });
  thread.scrollTop = 0;
  fireEvent.scroll(thread);
  await act(() => window.AkilioWidget!.ask('second'));
  expect(thread.scrollTop).toBe(1000);
});

it('opens the cited source from the answer', async () => {
  const { view, find } = await mount();
  await act(() => window.AkilioWidget!.ask('hello'));
  const references = view.container.querySelectorAll('.source-ref');
  expect(references).toHaveLength(1);
  expect(references[0].getAttribute('aria-label')).toBe('Sources 2: Delivery');
  expect(
    find('.akilio-answer:not(.akilio-answer--user)').textContent?.trim()
  ).toBe('Two days2. Free.');

  fireEvent.click(references[0]);
  expect(find<HTMLDetailsElement>('.akilio-sources').open).toBe(true);
  expect(document.activeElement?.textContent).toContain('2. Delivery');
  // The number is not read out as part of the sentence.
  expect(find('.akilio-panel > .akilio-sr-only').textContent).toContain(
    'Two days. Free.'
  );
});

it('opens links in a new tab, wraps tables, and leaves code alone', () => {
  const { container } = render(
    <MarkdownAnswer
      content={
        '[Help](https://ok.test) [Mail](mailto:a@ok.test) `[source 1]`\n\n| a | b |\n| - | - |\n| 1 | 2 |'
      }
    />
  );
  const [help, mail] = container.querySelectorAll('a');
  expect([help.target, help.rel]).toEqual(['_blank', 'noopener noreferrer']);
  expect(mail.target).toBe('');
  expect(container.querySelector('code')?.textContent).toBe('[source 1]');
  expect(
    container.querySelector('.akilio-table-scroll[tabindex="0"] > table')
  ).not.toBeNull();
});
