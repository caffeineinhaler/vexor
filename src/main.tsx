import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './components/App';
import { vexorStore } from './state/useVexorStore';
import { initVexorWasm } from './wasm/vexorWasm';
import './styles/app.css';

async function boot() {
  const loaded = await initVexorWasm();
  if (loaded) {
    vexorStore.notify();
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  const rootEl = document.getElementById('root');
  if (rootEl) {
    createRoot(rootEl).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  }
}

void boot();
