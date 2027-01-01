import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register service worker safely in production builds (caches static app shell only)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    registerSW({ immediate: true });
  } catch {
    // Gracefully skip SW registration in restricted/embedded contexts
  }
}

createRoot(document.getElementById('root')!).render(<App />);
