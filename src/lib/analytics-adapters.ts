import type { AkilioAnalyticsConfig, AkilioAnalyticsEventName } from '../types';

type Layer = { push: (value: unknown) => unknown };
type Command = (...args: unknown[]) => void;
const scripts = new Map<string, Promise<void>>();
const initialized = new Set<string>();

function dataLayer(name: string): Layer {
  const host = window as unknown as Record<string, unknown>;
  if (host[name] === undefined) host[name] = [];
  const value = host[name];
  if (!value || typeof (value as Layer).push !== 'function')
    throw new Error('Data layer unavailable');
  return value as Layer;
}

function existingScript(layer: string): boolean {
  return Array.from(document.scripts).some((script) => {
    if (!script.src) return false;
    const url = new URL(script.src, document.baseURI);
    return (
      url.origin === 'https://www.googletagmanager.com' &&
      url.pathname === '/gtag/js' &&
      (url.searchParams.get('l') || 'dataLayer') === layer
    );
  });
}

function loadTag(config: AkilioAnalyticsConfig): Promise<void> {
  const name = config.data_layer_name;
  const pending = scripts.get(name);
  if (pending) return pending;
  if (existingScript(name)) return Promise.resolve();
  const script = document.createElement('script');
  script.async = true;
  const url = new URL('https://www.googletagmanager.com/gtag/js');
  url.searchParams.set('id', config.measurement_id);
  if (name !== 'dataLayer') url.searchParams.set('l', name);
  script.src = url.href;
  const promise = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(failed, 8000);
    function failed() {
      clearTimeout(timer);
      script.remove();
      scripts.delete(name);
      reject(new Error('Google tag unavailable'));
    }
    script.onerror = failed;
    script.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    document.head.appendChild(script);
  });
  scripts.set(name, promise);
  return promise;
}

/** Preparation loads no Google code in GTM mode. Call only after analytics consent. */
export async function analyticsAdapter(
  config: AkilioAnalyticsConfig
): Promise<
  (event: AkilioAnalyticsEventName, parameters: Record<string, string>) => void
> {
  if (config.mode === 'gtm') {
    return (event, parameters) => {
      dataLayer(config.data_layer_name).push({ event, ...parameters });
    };
  }
  const host = window as unknown as { gtag?: Command };
  const existing =
    config.data_layer_name === 'dataLayer' ? host.gtag : undefined;
  if (typeof existing !== 'function') await loadTag(config);
  return (event, parameters) => {
    const layer = dataLayer(config.data_layer_name);
    const command: Command =
      typeof existing === 'function'
        ? existing
        : function (..._args: unknown[]) {
            // The Google tag API expects an Arguments object in the selected layer.
            layer.push(arguments);
          };
    const key = `${config.data_layer_name}:${config.measurement_id}`;
    if (!initialized.has(key)) {
      if (typeof existing !== 'function') command('js', new Date());
      command('config', config.measurement_id, { send_page_view: false });
      initialized.add(key);
    }
    command('event', event, { ...parameters, send_to: config.measurement_id });
  };
}
