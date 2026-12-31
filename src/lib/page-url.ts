/**
 * Query parameters that identify which page or product is being viewed. Every
 * other parameter is dropped: addresses can carry password-reset codes, login
 * tokens, and personal data that must never leave the host website.
 */
const PAGE_PARAMETERS = new Set([
  'p',
  'page_id',
  'post_type',
  'cat',
  'category',
  'category_id',
  'collection',
  'collection_id',
  'article',
  'article_id',
  'product',
  'product_id',
  'id_product',
  'id_category',
  'variant',
  'variation_id',
  'sku',
  'route',
  'path',
  'controller',
  'page',
  'section',
  'tab',
  'lang',
  'language',
  'locale',
]);
const SIMPLE_VALUE = /^[\p{L}\p{N}_./-]{1,64}$/u;
/** In-page anchors and `#/route` addresses, never `#access_token=...`. */
const SIMPLE_HASH = /^#[\p{L}\p{N}_./-]{1,64}$/u;

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
}

/** Return a page address that is safe to send to the assistant service. */
export function publicPageUrl(value: string): string;
export function publicPageUrl(value: string | undefined): string | undefined;
export function publicPageUrl(value: string | undefined): string | undefined {
  if (!value) return value;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return value.split(/[?#]/)[0];
  }
  if (!url.search && !url.hash && !url.username && !url.password) return value;
  url.username = '';
  url.password = '';
  for (const [name, content] of [...url.searchParams]) {
    if (!PAGE_PARAMETERS.has(name.toLowerCase()) || !SIMPLE_VALUE.test(content))
      url.searchParams.delete(name);
  }
  if (!SIMPLE_HASH.test(decode(url.hash))) url.hash = '';
  return url.href;
}
