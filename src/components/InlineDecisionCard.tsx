import clsx from 'clsx';
import { useEffect } from 'react';
import type {
  AkilioEntryContext,
  AkilioInlineDecisionCardProps,
} from '../types';

function pageContext(
  page: AkilioEntryContext['page']
): AkilioEntryContext['page'] {
  if (page?.url) return page;
  if (typeof window === 'undefined') return undefined;
  return { url: window.location.href, title: document.title };
}

export function InlineDecisionCard({
  title,
  description,
  subject,
  page,
  primaryQuestion,
  followUpQuestions = [],
  onStartConversation,
  className,
}: AkilioInlineDecisionCardProps) {
  const context = (): AkilioEntryContext => ({
    schema_version: '1.0',
    origin: {
      surface:
        subject?.type === 'plan'
          ? 'pricing'
          : subject
            ? 'product_detail'
            : 'inline_widget',
      trigger:
        subject?.type === 'plan'
          ? 'plan_question'
          : subject
            ? 'product_question'
            : 'inline_cta',
    },
    page: pageContext(page),
    subject,
  });
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('akilio:contextual-entry', {
        detail: {
          eventType: 'contextual_entry_impression',
          entryContext: context(),
        },
      })
    );
  }, []);
  const start = (question: string) => {
    const entryContext: AkilioEntryContext = {
      schema_version: '1.0',
      origin: {
        surface:
          subject?.type === 'product' || subject?.type === 'product_variant'
            ? 'product_detail'
            : subject?.type === 'plan'
              ? 'pricing'
              : 'inline_widget',
        trigger:
          subject?.type === 'product' || subject?.type === 'product_variant'
            ? 'product_question'
            : subject?.type === 'plan'
              ? 'plan_question'
              : 'inline_cta',
      },
      page: pageContext(page),
      subject,
    };
    window.dispatchEvent(
      new CustomEvent('akilio:contextual-entry', {
        detail: { eventType: 'contextual_entry_open', entryContext },
      })
    );
    if (onStartConversation) onStartConversation(question, entryContext);
    else void window.AkilioWidget?.startConversation(question, entryContext);
  };

  return (
    <aside className={clsx('akilio-inline-decision-card', className)}>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      <button type='button' onClick={() => start(primaryQuestion)}>
        {primaryQuestion}
      </button>
      {followUpQuestions.length > 0 && (
        <div className='akilio-inline-decision-followups'>
          {followUpQuestions.map((question) => (
            <button
              key={question}
              type='button'
              onClick={() => start(question)}
            >
              {question}
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
