import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { BrandLogo, BrandingContext } from './components/BrandLogo';
import { resolveCopy } from './lib/copy';
import type { AkilioProjectConfig } from './types';
import { parseScriptOptions } from './vanilla';

afterEach(cleanup);

it('uses business images and falls back safely without restoring white-label branding', () => {
  const view = render(
    <BrandingContext.Provider
      value={{ logoUrl: 'https://example.test/logo.png', name: 'Acme' }}
    >
      <BrandLogo showAkilio={false} />
    </BrandingContext.Provider>
  );
  expect(view.getByAltText('Acme').getAttribute('src')).toBe(
    'https://example.test/logo.png'
  );
  fireEvent.error(view.getByAltText('Acme'));
  expect(view.container.querySelector('img')).toBeNull();
  expect(view.container.querySelector('[role="img"]')).toBeNull();
  expect(view.container.querySelector('svg')).not.toBeNull();
  view.rerender(
    <BrandingContext.Provider
      value={{ logoUrl: 'https://example.test/new.png', name: 'New' }}
    >
      <BrandLogo showAkilio={false} />
    </BrandingContext.Provider>
  );
  expect(view.getByAltText('New')).toBeTruthy();
  view.rerender(
    <BrandingContext.Provider value={{ logoUrl: 'javascript:alert(1)' }}>
      <BrandLogo showAkilio={false} />
    </BrandingContext.Provider>
  );
  expect(view.container.querySelector('img')).toBeNull();
});

it('resolves branding precedence and treats empty prompts and welcome text as intentional', () => {
  const projectConfig = {
    title: 'Server agent',
    business_profile: {
      name: 'Server business',
      brand: { display_name: 'Server business' },
    },
    theme_config: {},
    starter_questions: [],
    welcome_message: 'Welcome from server',
  } as unknown as AkilioProjectConfig;
  // expect(resolveCopy({ projectConfig }).title).toBe('Server business');
  expect(resolveCopy({ projectConfig }).suggestions).toEqual([]);
  expect(resolveCopy({ projectConfig }).emptyState).toBe('Welcome from server');
  const copy = resolveCopy({
    projectConfig,
    brandName: 'Host business',
    agentName: 'Agent',
    welcomeMessage: '',
    starterPrompts: ['Help'],
    overrides: { title: 'Final title' },
  });
  expect(copy.title).toBe('Final title');
  expect(copy.emptyState).toBe('');
  expect(copy.suggestions).toEqual(['Help']);
  expect(resolveCopy({ starterPrompts: [] }).suggestions).toEqual([]);
});

it('parses standalone branding attributes and ignores invalid prompt JSON', () => {
  const script = document.createElement('script');
  Object.assign(script.dataset, {
    projectKey: 'key',
    agentName: 'Alex',
    welcomeMessage: 'Welcome!',
    starterPrompts: '[]',
    logoUrl: 'https://example.test/logo.png',
    brandName: 'Acme',
    theme: '{"primary_color":"#123456"}',
    launcherPosition: 'bottom-left',
    launcher: 'hidden',
  });
  const options = parseScriptOptions(script);
  expect(options).toMatchObject({
    agentName: 'Alex',
    welcomeMessage: 'Welcome!',
    starterPrompts: [],
    launcher: 'hidden',
    launcherPosition: 'bottom-left',
    theme: {
      logo_url: 'https://example.test/logo.png',
      brand_name: 'Acme',
      primary_color: '#123456',
    },
  });
  script.dataset.starterPrompts = '[1]';
  expect(parseScriptOptions(script).starterPrompts).toBeUndefined();
});

it('keeps omitted script presentation options unset so server settings can apply', () => {
  const script = document.createElement('script');
  script.dataset.widgetKey = 'managed-widget';
  const options = parseScriptOptions(script);
  for (const key of [
    'mode',
    'colorMode',
    'launcherPosition',
    'launcherExperience',
    'allowColorModeToggle',
    'enableResponseSound',
    'enableTour',
  ] as const) {
    expect(options[key]).toBeUndefined();
  }
  script.dataset.enableTour = 'false';
  script.dataset.allowColorModeToggle = 'false';
  expect(parseScriptOptions(script).enableTour).toBe(false);
  expect(parseScriptOptions(script).allowColorModeToggle).toBe(false);
});
