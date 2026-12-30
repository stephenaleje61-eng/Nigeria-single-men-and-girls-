import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application boundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something went wrong while displaying this view. Please reload and try again.';
      if (this.state.message.includes('permission-denied') || this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'Access was denied by security rules. Please make sure you are signed in with the right account.';
      }
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF7FB] dark:bg-[#110D16] p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="font-display text-xl font-semibold text-[#18181B] dark:text-white">
              Unable to load view
            </h2>
            <p className="mt-2 text-sm text-[#52525B] dark:text-[#B8A9C6] leading-relaxed">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#581C87] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#4C1D95] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
