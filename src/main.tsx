import React from 'react';
import { createRoot } from 'react-dom/client';
import App, { TrakrErrorBoundary } from './App';

/**
 * Safely trims optional public environment variables from Vite.
 * Returns undefined when unset or blank so App cleanly enters Demo Mode.
 */
function readEnv(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('[Trakr] Failed to locate #root element in index.html.');
}

// Public browser-safe configuration (see .env.example and Kiro.md)
const supabaseUrl = readEnv(import.meta.env.VITE_SUPABASE_URL);
const supabaseAnonKey = readEnv(import.meta.env.VITE_SUPABASE_ANON_KEY);
const bootstrapEndpoint = readEnv(import.meta.env.VITE_BOOTSTRAP_ENDPOINT);

createRoot(rootElement).render(
  <React.StrictMode>
    <TrakrErrorBoundary>
      <App
        supabaseUrl={supabaseUrl}
        supabaseAnonKey={supabaseAnonKey}
        bootstrapEndpoint={bootstrapEndpoint}
      />
    </TrakrErrorBoundary>
  </React.StrictMode>,
);