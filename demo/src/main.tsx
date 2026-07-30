import React from 'react';
import { createRoot } from 'react-dom/client';
import { EjibuWidget } from '../../src';
import '../../src/styles.css';
import './styles.css';

function App() {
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

      <EjibuWidget
        apiBaseUrl={
          import.meta.env.VITE_AKILIO_API_BASE_URL || 'http://localhost:8000'
        }
        projectKey={
          import.meta.env.VITE_AKILIO_PROJECT_KEY || 'ask_pk_replace_me'
        }
        locale={import.meta.env.VITE_AKILIO_LOCALE || 'fr'}
        mode={'floating'}
        enableTour
        tourDelayMs={3000}
        tourVersion="v1"
        pageContext={() => ({
          url: window.location.href,
          title: document.title,
          channel: 'demo',
          audience: 'visitor',
        })}
        assistantMode={'knowledge'}
        streaming={true}
      />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
