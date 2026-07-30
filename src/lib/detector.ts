import { IntegrationDetection } from '../types';

declare global {
  interface Window {
    Shopify?: unknown;
    wcSettings?: unknown;
    prestashop?: unknown;
    PrestaShop?: unknown;
    requirejs?: unknown;
    __NEXT_DATA__?: unknown;
    __NUXT__?: unknown;
    React?: unknown;
    Vue?: unknown;
    angular?: unknown;
  }
}

function hasScriptContaining(value: string): boolean {
  const normalized = value.toLowerCase();

  return Array.from(document.scripts).some((script) =>
    (script.src || '').toLowerCase().includes(normalized)
  );
}

function hasLinkContaining(value: string): boolean {
  const normalized = value.toLowerCase();

  return Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[href]')
  ).some((link) => link.href.toLowerCase().includes(normalized));
}

function hasMeta(attribute: 'name' | 'property', value: string): boolean {
  return Array.from(
    document.querySelectorAll<HTMLMetaElement>(`meta[${attribute}]`)
  ).some((meta) => meta.getAttribute(attribute) === value);
}

function bodyHasClassContaining(value: string): boolean {
  const normalized = value.toLowerCase();

  return Array.from(document.body?.classList ?? []).some((className) =>
    className.toLowerCase().includes(normalized)
  );
}

export function detectIntegration(): IntegrationDetection {
  const hostname = window.location.hostname.toLowerCase();
  const html = document.documentElement.innerHTML.toLowerCase();

  /*
   * Shopify
   */
  const shopifySignals: string[] = [];

  if (window.Shopify) {
    shopifySignals.push('window.Shopify');
  }

  if (hasScriptContaining('cdn.shopify.com')) {
    shopifySignals.push('cdn.shopify.com script');
  }

  if (html.includes('shopify-section')) {
    shopifySignals.push('shopify-section markup');
  }

  if (hostname.endsWith('.myshopify.com')) {
    shopifySignals.push('myshopify.com hostname');
  }

  if (shopifySignals.length >= 2) {
    return {
      integration: 'shopify',
      confidence: 'high',
      signals: shopifySignals,
    };
  }

  if (shopifySignals.length === 1) {
    return {
      integration: 'shopify',
      confidence: 'medium',
      signals: shopifySignals,
    };
  }

  /*
   * WooCommerce must be checked before generic WordPress.
   */
  const wooCommerceSignals: string[] = [];

  if (window.wcSettings) {
    wooCommerceSignals.push('window.wcSettings');
  }

  if (hasScriptContaining('woocommerce')) {
    wooCommerceSignals.push('WooCommerce script');
  }

  if (bodyHasClassContaining('woocommerce')) {
    wooCommerceSignals.push('WooCommerce body class');
  }

  if (
    html.includes('woocommerce-cart') ||
    html.includes('woocommerce-checkout') ||
    html.includes('wc-block-')
  ) {
    wooCommerceSignals.push('WooCommerce markup');
  }

  if (wooCommerceSignals.length >= 2) {
    return {
      integration: 'woocommerce',
      confidence: 'high',
      signals: wooCommerceSignals,
    };
  }

  if (wooCommerceSignals.length === 1) {
    return {
      integration: 'woocommerce',
      confidence: 'medium',
      signals: wooCommerceSignals,
    };
  }

  /*
   * WordPress
   */
  const wordpressSignals: string[] = [];

  if (hasLinkContaining('/wp-json/')) {
    wordpressSignals.push('WordPress REST API link');
  }

  if (
    hasScriptContaining('/wp-content/') ||
    hasScriptContaining('/wp-includes/')
  ) {
    wordpressSignals.push('WordPress asset path');
  }

  if (html.includes('/wp-content/') || html.includes('/wp-includes/')) {
    wordpressSignals.push('WordPress HTML asset path');
  }

  if (hasMeta('name', 'generator')) {
    const generator = document
      .querySelector<HTMLMetaElement>('meta[name="generator"]')
      ?.content.toLowerCase();

    if (generator?.includes('wordpress')) {
      wordpressSignals.push('WordPress generator metadata');
    }
  }

  if (wordpressSignals.length >= 2) {
    return {
      integration: 'wordpress',
      confidence: 'high',
      signals: wordpressSignals,
    };
  }

  if (wordpressSignals.length === 1) {
    return {
      integration: 'wordpress',
      confidence: 'medium',
      signals: wordpressSignals,
    };
  }

  /*
   * PrestaShop
   */
  const prestashopSignals: string[] = [];

  if (window.prestashop || window.PrestaShop) {
    prestashopSignals.push('PrestaShop global');
  }

  if (hasScriptContaining('/modules/') && html.includes('prestashop')) {
    prestashopSignals.push('PrestaShop module assets');
  }

  const generator = document
    .querySelector<HTMLMetaElement>('meta[name="generator"]')
    ?.content.toLowerCase();

  if (generator?.includes('prestashop')) {
    prestashopSignals.push('PrestaShop generator metadata');
  }

  if (prestashopSignals.length >= 2) {
    return {
      integration: 'prestashop',
      confidence: 'high',
      signals: prestashopSignals,
    };
  }

  if (prestashopSignals.length === 1) {
    return {
      integration: 'prestashop',
      confidence: 'medium',
      signals: prestashopSignals,
    };
  }

  /*
   * Magento / Adobe Commerce
   */
  const magentoSignals: string[] = [];

  if (window.requirejs && hasScriptContaining('mage/')) {
    magentoSignals.push('Magento RequireJS modules');
  }

  if (hasScriptContaining('/static/frontend/') || html.includes('mage-init')) {
    magentoSignals.push('Magento frontend assets');
  }

  if (html.includes('data-mage-init')) {
    magentoSignals.push('data-mage-init');
  }

  if (magentoSignals.length >= 2) {
    return {
      integration: 'magento',
      confidence: 'high',
      signals: magentoSignals,
    };
  }

  if (magentoSignals.length === 1) {
    return {
      integration: 'magento',
      confidence: 'medium',
      signals: magentoSignals,
    };
  }

  /*
   * Website builders
   */
  if (html.includes('wixstatic.com') || hasScriptContaining('wixstatic.com')) {
    return {
      integration: 'wix',
      confidence: 'high',
      signals: ['Wix static assets'],
    };
  }

  if (
    document.documentElement.hasAttribute('data-wf-page') ||
    hasScriptContaining('webflow')
  ) {
    return {
      integration: 'webflow',
      confidence: 'high',
      signals: ['Webflow page attributes or assets'],
    };
  }

  if (
    hasScriptContaining('static1.squarespace.com') ||
    html.includes('squarespace')
  ) {
    return {
      integration: 'squarespace',
      confidence: 'medium',
      signals: ['Squarespace assets'],
    };
  }

  /*
   * Frontend frameworks
   */
  if (window.__NEXT_DATA__ || document.getElementById('__next')) {
    return {
      integration: 'nextjs',
      confidence: 'high',
      signals: ['Next.js runtime markers'],
    };
  }

  if (document.querySelector('[ng-version]') || window.angular) {
    return {
      integration: 'angular',
      confidence: 'high',
      signals: ['Angular runtime markers'],
    };
  }

  if (window.__NUXT__ || document.getElementById('__nuxt')) {
    return {
      integration: 'vue',
      confidence: 'medium',
      signals: ['Nuxt/Vue runtime markers'],
    };
  }

  if (window.Vue) {
    return {
      integration: 'vue',
      confidence: 'medium',
      signals: ['Vue global'],
    };
  }

  if (
    document.getElementById('root') ||
    document.querySelector('[data-reactroot]')
  ) {
    return {
      integration: 'react',
      confidence: 'low',
      signals: ['Possible React root element'],
    };
  }

  return {
    integration: 'unknown',
    confidence: 'low',
    signals: [],
  };
}
