import {SafetyPage,safetyLang} from './components/Safety';
import {TranslationProvider} from './components/Translations';
import {captureTouch} from './domain/attribution';
import {normalizeTeamUrl} from './domain/about';
captureTouch();
normalizeTeamUrl();
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import {lazy,Suspense} from 'react';
import {lifestylePage} from './domain/lifestyle';
const LifestyleEditorialDesk=lazy(()=>import('./components/LifestyleEditorialDesk'));
const Lifestyle=lazy(()=>import('./components/Lifestyle'));
import ErrorBoundary from './components/ErrorBoundary.tsx';
import { LanguageProvider } from './i18n.tsx';
import { CurrencyProvider } from './currency.tsx';
import './index.css';

// Fonts are optional. An unavailable font service must not block the first paint.
const fonts = document.createElement('link');
fonts.rel = 'stylesheet';
fonts.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=JetBrains+Mono:wght@400;500;600&display=swap';
document.head.append(fonts);

const root = document.getElementById('root')!;
const safety=/^\/phuket\/safety\/?$/.test(location.pathname)
const landingLifestyle = lifestylePage(location.pathname);
const mount = () => createRoot(root).render(
  safety?<SafetyPage locale={safetyLang(new URLSearchParams(location.search).get('lang'))}/>:
  <StrictMode>
    <ErrorBoundary>
      <LanguageProvider>
        <TranslationProvider><CurrencyProvider>
          {location.pathname==='/lifestyle/editorial' ? <Suspense fallback={null}><LifestyleEditorialDesk/></Suspense> : landingLifestyle ? <Suspense fallback={null}><Lifestyle page={landingLifestyle}/></Suspense> : <App />}
        </CurrencyProvider></TranslationProvider>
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

// Off by default. Send a numeric sample only, never DOM nodes, page URLs or user identifiers.
if (import.meta.env.PROD && import.meta.env.VITE_WEB_VITALS === 'true') {
  void import('web-vitals').then(({onLCP,onINP,onCLS}) => {
    const viewport = window.matchMedia('(max-width: 767px)').matches ? 'narrow' : 'wide';
    const report = ({name,value}: {name:string; value:number}) => {
      const body = JSON.stringify({name:'web_vital',props:{kind:name,value,viewport}});
      void fetch('/api/events',{method:'POST',headers:{'Content-Type':'application/json'},
        credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,body}).catch(()=>{});
    };
    onLCP(report);
    onINP(report);
    onCLS(report);
  }).catch(()=>{});
}
