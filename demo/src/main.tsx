import React, { useRef } from 'react';
import { createRoot } from 'react-dom/client';
import {
  AkilioWidget,
  InlineDecisionCard,
  SectionPrompt,
  TextSelectionPrompt,
} from '../../src';
import '../../src/styles.css';
import './styles.css';

function App() {
  const documentationRef = useRef<HTMLElement | null>(null);
  return (
    <main className='demo-page'>
      <section className='demo-hero'>
        <p className='eyebrow'>Hachther Akilio</p>
        <h1>Standalone AI assistant widget</h1>
        <p>
          This demo uses the React package exactly like a customer website or
          docs app would. Configure the backend URL and project key in your
          environment.
        </p>
      </section>

      <section className='demo-card'>
        <h2>Sample page content</h2>
        <p>
          Akilio can answer from indexed website pages, documentation, FAQs,
          OpenAPI files, and manual articles. The widget sends current page
          context to the backend.
        </p>
        <pre>{`POST /api/v1/chat/
{
  "project_key": "ask_pk_xxx",
  "message": "How do I verify a webhook?",
  "locale": "en"
}`}</pre>
      </section>

      <section className='demo-card' ref={documentationRef}>
        <h2>How billing works</h2>
        <p>
          Your subscription is billed monthly. Plan changes take effect at the
          beginning of the next billing period.
        </p>
        <p>
          Select part of this text to test the contextual explanation prompt.
        </p>
        <TextSelectionPrompt
          container={documentationRef.current}
          sectionId='billing'
          sectionTitle='How billing works'
          question='Explain this selection'
        />
      </section>

      <section className='demo-card'>
        <h2>Choose the right plan</h2>
        <p>Place this decision card beside a pricing or service choice.</p>
        <InlineDecisionCard
          title='Need help choosing a plan?'
          description='Ask about features, team size, and the best option for your needs.'
          subject={{ type: 'plan', id: 'team' }}
          primaryQuestion='Is the Team plan right for a five-person team?'
          followUpQuestions={[
            'What is included in the Team plan?',
            'How does it compare with the Business plan?',
          ]}
          onStartConversation={(question, entryContext) => {
            console.info('Akilio inline decision context', {
              question,
              entryContext,
            });
            void window.AkilioWidget?.startConversation(question, entryContext);
          }}
        />
        <SectionPrompt
          sectionTitle='Need more information?'
          question={
            'What is the difference between the Team and Business plans?'
          }
        />
      </section>

      <AkilioWidget
        apiBaseUrl={'http://localhost:8000/public/api/v1'}
        // projectKey={'ask_pk_pAGFQtIR05M9I1mKIut9bOvAXgEMJq'} // Assistant demo
        projectKey={'ask_pk_gJ67EOzBNiKGVVw8LZBGOHkpUkn1twK'} // Ecommerce demo
        locale={import.meta.env.VITE_AKILIO_LOCALE || 'fr'}
        mode={'floating'}
        enableTour
        pageContext={() => ({
          url: window.location.href,
          title: document.title,
          channel: 'demo',
        })}
        assistantMode={'knowledge'}
        streaming={false}
        launcherPosition={'bottom-right'}
        launcherExperience={'adaptive'}
        showAkilioBranding={true}
        proactiveSummary={{ enabled: true, threshold: 0, version: 'v1' }}
        starterPrompts={['What is Akilio?', 'How do I verify a webhook?']}
      />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
