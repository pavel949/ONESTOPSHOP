import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { shouldLoadNewVersion } from '../utils/staleVersion';

interface ErrorBoundaryState {
  hasError: boolean;
  updating?: boolean;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  declare props: { children: React.ReactNode };
  declare setState: (next: Partial<ErrorBoundaryState>) => void;
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    if (shouldLoadNewVersion(error, navigator.onLine, () => window.sessionStorage)) {
      this.setState({ updating: true });
      window.location.reload();
      return;
    }
    console.error('Application render failed');
  }

  render() {
    if (this.state.hasError) {
      // Class component: cannot use the language hook, so read the persisted choice directly.
      let storedLang = 'ru';
      if (typeof window !== 'undefined') {
        try {
          storedLang = window.localStorage.getItem('osa_lang') || 'ru';
        } catch {
          storedLang = (typeof navigator !== 'undefined' && /^en\b/i.test(navigator.language || '')) ? 'en' : 'ru';
        }
      }
      const isRu = storedLang !== 'en';
      if (this.state.updating) return (
        <p role="status" className="min-h-screen bg-mist text-ink flex items-center justify-center p-6">
          {isRu ? 'Сайт обновился. Загружаем новую версию…' : 'The site was updated. Loading the new version…'}
        </p>
      );
      return (
        <div className="min-h-screen bg-mist text-ink flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-line rounded-card p-6 space-y-4">
            <div className="flex items-center gap-3 text-ochre">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-panel">
                {isRu ? 'Ошибка приложения' : 'Application error'}
              </h2>
            </div>
            <p className="text-sm text-muted leading-relaxed break-words">
              {isRu ? 'Обновите страницу и повторите действие.' : 'Reload the page and try again.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-brand hover:bg-brand-hover text-white text-xs font-semibold rounded-ctl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>{isRu ? 'Перезагрузить приложение' : 'Reload Application'}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
