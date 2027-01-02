import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@vevit-games/ui/styles.css';
import './styles/app.css';
import './styles/menu.css';
import { App } from './App.js';

const container = document.getElementById('root');
if (!container) throw new Error('Chybí #root — index.html je poškozený.');

// Kořen cesty bez jazyka přesměrujeme na výchozí lokalizaci, ať má
// každá stránka jednu kanonickou URL kvůli SEO.
if (window.location.pathname === '/') {
  window.history.replaceState(null, '', '/cs/');
}

// Přehled výkonu 3D her; podmínka při ostrém buildu zmizí i s celým modulem.
if (import.meta.env.DEV || import.meta.env.MODE === 'mereni') {
  const prehled = new URLSearchParams(window.location.search).get('prehled');
  if (prehled != null) (await import('./dev/prehled.js')).zapniPrehled(prehled === 'ticho');
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

/**
 * Service worker se registruje až po načtení stránky, aby nesoutěžil
 * o pásmo s prvním vykreslením. Ve vývoji ho neregistrujeme vůbec —
 * jinak by cachoval kód, který se za minutu změní.
 */
if (
  'serviceWorker' in navigator &&
  import.meta.env.PROD &&
  // Náhledové sestavení běží pod cizí cestou, kde na `/sw.js` nedosáhneme.
  import.meta.env.VITE_HASH_ROUTER !== '1'
) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Bez service workeru portál funguje dál, jen nebude offline.
    });
  });
}
