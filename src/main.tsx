import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { notifyOtaAppReady } from './services/otaService';
import './index.css';
import App from './App';

// Beri tahu native Capacitor Updater segera bahwa bundel berjalan sehat
notifyOtaAppReady();

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
