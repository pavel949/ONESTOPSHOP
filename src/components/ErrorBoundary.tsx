import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  declare props: { children: React.ReactNode };
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'An unexpected application error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) {
        if (String(parsed.error).includes('Quota exceeded')) {
          readable =
            'Service capacity is temporarily full. Please try again in a few moments.';
        } else {
          readable = `${parsed.error}`;
        }
      }
    } catch {
      // Non-JSON error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      // Class component: cannot use the language hook, so read the persisted choice directly.
      const isRu = (typeof window === 'undefined' ? 'ru' : window.localStorage.getItem('osa_lang') || 'ru') !== 'en';
      return (
        <div className="min-h-screen bg-[#0B0C0E] text-[#F4F4F0] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#141619] border border-white/[0.12] rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-amber-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-panel">
                {isRu ? 'Временная проблема с подключением' : 'Temporary Connection Issue'}
              </h2>
            </div>
            <p className="text-sm text-[#A1A6B0] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#E5B84B] hover:bg-[#EFC866] text-[#0B0C0E] text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors"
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
