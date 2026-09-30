import type { AkilioResolvedCopy } from '../lib/copy';
import type { AkilioProductVariant } from '../types';

export function variantLabel(variant: AkilioProductVariant) {
  const options = Object.values(variant.options || {})
    .filter(Boolean)
    .join(' / ');
  return variant.title && variant.title !== 'Default Title'
    ? variant.title
    : options || variant.sku || variant.title || variant.id;
}

export default function ProductVariantSelector({
  variants,
  selectedId,
  onSelect,
  copy,
}: {
  variants: AkilioProductVariant[];
  selectedId?: string;
  onSelect: (id: string) => void;
  copy: AkilioResolvedCopy;
}) {
  if (variants.length < 2) return null;
  const useDropdown =
    variants.length > 6 ||
    variants.some((variant) => variantLabel(variant).length > 24);
  return (
    <fieldset className='akilio-product-variants'>
      <legend>{copy.productVariants}</legend>
      {useDropdown ? (
        <select
          className='akilio-product-variant-select'
          aria-label={copy.productVariants}
          value={selectedId || ''}
          onChange={(event) => onSelect(event.target.value)}
        >
          {variants.map((variant) => (
            <option key={variant.id} value={variant.id}>
              {variantLabel(variant)}
            </option>
          ))}
        </select>
      ) : (
        <div>
          {variants.map((variant) => (
            <button
              key={variant.id}
              type='button'
              className={`akilio-product-variant-option${selectedId === variant.id ? ' akilio-product-variant-option--selected' : ''}`}
              aria-pressed={selectedId === variant.id}
              title={variantLabel(variant)}
              onClick={() => onSelect(variant.id)}
            >
              {variantLabel(variant)}
            </button>
          ))}
        </div>
      )}
    </fieldset>
  );
}
