import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import { LanguageProvider } from './i18n.tsx';
import { CurrencyProvider } from './currency.tsx';
import './index.css';

// Fonts are optional. An unavailable font service must not block the first paint.
const fonts = document.createElement('link');
fonts.rel = 'stylesheet';
fonts.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=JetBrains+Mono:wght@400;500;600&family=Manrope:wght@400;500;600;700;800&display=swap';
document.head.append(fonts);

const root = document.getElementById('root')!;
const mount = () => createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <LanguageProvider>
        <CurrencyProvider>
          <App />
        </CurrencyProvider>
      </LanguageProvider>
    </ErrorBoundary>
  </StrictMode>
);

// Keep server-rendered navigation usable while the browser paints the initial
// document. No delay for client-only routes, development or background tabs.
if (root.querySelector('.launch-home') && !document.hidden) {
  requestAnimationFrame(() => requestAnimationFrame(mount));
} else {
  mount();
}
