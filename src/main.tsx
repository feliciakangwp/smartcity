import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AccessGate } from './components/layout/AccessGate';
import { markLoaded, reloadOnce } from './components/layout/AppErrorBoundary';
import './index.css';

// A page opened before the latest deploy may ask for script files that are gone: reload once.
window.addEventListener('vite:preloadError', (e) => {
  if (reloadOnce()) e.preventDefault();
});
window.addEventListener('load', () => setTimeout(markLoaded, 10000));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AccessGate />
  </StrictMode>,
);
