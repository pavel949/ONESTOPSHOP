import {TranslationProvider} from './components/Translations';
import {captureTouch} from './domain/attribution';
import {normalizeTeamUrl} from './domain/about';
captureTouch();
normalizeTeamUrl();
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import {lazy,Suspense,type ComponentType} from 'react';
import {lifestylePage} from './domain/lifestyle';
import {devRetryUrl, retryImport} from './utils/staleVersion';
const lazyRetry = <T extends ComponentType<any>>(load: () => Promise<{default: T}>, devPath: string) =>
  lazy(() =>
    retryImport(load, {
      retryLoad: import.meta.env.DEV
        ? attempt => import(/* @vite-ignore */ devRetryUrl(devPath, attempt))
        : undefined,
    }),
  );
const LifestyleEditorialDesk=lazyRetry(()=>import('./components/LifestyleEditorialDesk'),'/src/components/LifestyleEditorialDesk.tsx');
const Lifestyle=lazyRetry(()=>import('./components/Lifestyle'),'/src/components/Lifestyle.tsx');
const PlaceRequestPage=lazyRetry(()=>import('./components/PlaceRequestPage'),'/src/components/PlaceRequestPage.tsx');
import ErrorBoundary from './components/ErrorBoundary.tsx';
import { LanguageProvider } from './i18n.tsx';
import { CurrencyProvider } from './currency.tsx';
import './index.css';

// Apply saved dark theme before React paints so the header never flashes light-to-dark.
try {
  if (window.localStorage.getItem('myuno_theme') === 'dark') {
    document.documentElement.classList.add('dark');
  }
} catch {
  /* storage unavailable */
}

// Fonts are optional. An unavailable font service must not block the first paint.
const fonts = document.createElement('link');
fonts.rel = 'stylesheet';
fonts.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&display=swap';
document.head.append(fonts);

const root = document.getElementById('root')!;
const landingLifestyle = lifestylePage(location.pathname);
const mount = () => createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <LanguageProvider>
        <TranslationProvider><CurrencyProvider>
          {location.pathname.startsWith('/r/') ? <Suspense fallback={null}><PlaceRequestPage/></Suspense> : location.pathname==='/lifestyle/editorial' ? <Suspense fallback={null}><LifestyleEditorialDesk/></Suspense> : landingLifestyle ? <Suspense fallback={null}><Lifestyle page={landingLifestyle}/></Suspense> : <App />}
        </CurrencyProvider></TranslationProvider>
      </LanguageProvider>
    </ErrorBoundary>
  </StrictMode>
);

mount();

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
