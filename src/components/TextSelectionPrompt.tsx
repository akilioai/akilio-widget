import { useEffect, useState } from 'react';
import type {
  AkilioEntryContext,
  AkilioTextSelectionPromptProps,
} from '../types';

export function TextSelectionPrompt({
  container,
  sectionTitle,
  sectionId,
  minCharacters = 12,
  question,
  onStartConversation,
}: AkilioTextSelectionPromptProps) {
  const [selection, setSelection] = useState<{
    text: string;
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (!container) return;
    const update = () => {
      const range = window.getSelection();
      const text = range?.toString().trim() || '';
      if (
        !text ||
        text.length < minCharacters ||
        !range?.rangeCount ||
        !container.contains(range.anchorNode)
      ) {
        setSelection(null);
        return;
      }
      const rect = range.getRangeAt(0).getBoundingClientRect();
      setSelection({
        text: text.slice(0, 5000),
        top: rect.bottom + window.scrollY + 8,
        left: rect.left + window.scrollX,
      });
    };
    document.addEventListener('selectionchange', update);
    return () => document.removeEventListener('selectionchange', update);
  }, [container, minCharacters]);

  if (!selection) return null;
  return (
    <button
      className='akilio-text-selection-prompt'
      style={{ top: selection.top, left: selection.left }}
      type='button'
      onClick={() => {
        const entryContext: AkilioEntryContext = {
          schema_version: '1.0',
          origin: { surface: 'help_center', trigger: 'text_selection' },
          page: {
            url: window.location.href,
            title: document.title,
            section: { id: sectionId, title: sectionTitle },
          },
          selection: { text: selection.text },
        };
        window.dispatchEvent(
          new CustomEvent('akilio:contextual-entry', {
            detail: { eventType: 'contextual_entry_open', entryContext },
          })
        );
        if (onStartConversation) onStartConversation(question, entryContext);
        else
          void window.AkilioWidget?.startConversation(question, entryContext);
        setSelection(null);
      }}
    >
      {question}
    </button>
  );
}
