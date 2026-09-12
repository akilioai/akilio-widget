import clsx from 'clsx';
import type { AkilioEntryContext, AkilioSectionPromptProps } from '../types';

export function SectionPrompt({
  sectionTitle,
  sectionId,
  question,
  page,
  onStartConversation,
  className,
}: AkilioSectionPromptProps) {
  const start = () => {
    const currentPage = page?.url
      ? page
      : typeof window === 'undefined'
        ? undefined
        : { url: window.location.href, title: document.title };
    const entryContext: AkilioEntryContext = {
      schema_version: '1.0',
      origin: { surface: 'help_center', trigger: 'section_prompt' },
      page: {
        ...currentPage,
        url: currentPage?.url || '',
        section: { id: sectionId, title: sectionTitle },
      },
    };
    if (onStartConversation) onStartConversation(question, entryContext);
    else void window.AkilioWidget?.startConversation(question, entryContext);
  };

  return (
    <aside className={clsx('akilio-section-prompt', className)}>
      <div className='akilio-section-prompt-copy'>
        <span>{sectionTitle}</span>
        <strong>{question}</strong>
      </div>
      <button type='button' onClick={start} aria-label={question}>
        →
      </button>
    </aside>
  );
}
