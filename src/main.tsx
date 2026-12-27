import { createRoot } from 'react-dom/client';
import { AiConnect } from '@tensorpass/aiconnect';
import { AiConnectProvider } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
import { App } from './App.tsx';
import './styles.css';

const client = new AiConnect({
  siteKey: import.meta.env.VITE_TENSORPASS_SITE_KEY,
  // Free answers and the signed-in TensorPass plan are returning 503.
  // OpenRouter's free router can answer without buying credits.
  openRouterModel: 'openrouter/free',
});

createRoot(document.getElementById('root')!).render(
  <AiConnectProvider client={client} locale="en">
    <App />
  </AiConnectProvider>,
);
