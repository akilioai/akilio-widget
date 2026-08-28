import { FormEvent, KeyboardEvent, useState } from 'react';
import { SendIcon } from './Icons';

export function ContextualPrompt({
  placeholder,
  dismissLabel,
  dismissible,
  onDismiss,
  onSubmit,
}: {
  placeholder: string;
  dismissLabel: string;
  dismissible: boolean;
  onDismiss: () => void;
  onSubmit: (question: string) => Promise<void>;
}) {
  const [question, setQuestion] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = question.trim();
    if (!value) return;
    void onSubmit(value).catch(() => {
      // The main chat owns and displays request errors.
    });
  };

  return (
    <section
      className='akilio-contextual-prompt'
      aria-label={placeholder}
      role='region'
    >
      <form onSubmit={submit}>
        <input
          type='text'
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
            if (event.key === 'Escape' && dismissible) onDismiss();
          }}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        <button
          type='submit'
          className='akilio-contextual-submit'
          disabled={!question.trim()}
          aria-label={placeholder}
        >
          <SendIcon color='#fff' />
        </button>
      </form>
      {dismissible && (
        <button
          type='button'
          className='akilio-contextual-dismiss'
          onClick={onDismiss}
          aria-label={dismissLabel}
          title={dismissLabel}
        >
          <span aria-hidden='true'>×</span>
        </button>
      )}
    </section>
  );
}
