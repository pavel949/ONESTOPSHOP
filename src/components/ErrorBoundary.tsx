import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  declare props: { children: React.ReactNode };
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    console.error('Application render failed');
  }

  render() {
    if (this.state.hasError) {
      // Class component: cannot use the language hook, so read the persisted choice directly.
      const isRu = (typeof window === 'undefined' ? 'ru' : window.localStorage.getItem('osa_lang') || 'ru') !== 'en';
      return (
        <div className="min-h-screen bg-[#FAF8F4] text-[#14171A] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#14171A]/[0.12] rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#A57A22]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-panel">
                {isRu ? 'Ошибка приложения' : 'Application error'}
              </h2>
            </div>
            <p className="text-sm text-[#5E666E] leading-relaxed break-words">
              {isRu ? 'Обновите страницу и повторите действие.' : 'Reload the page and try again.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors"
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
