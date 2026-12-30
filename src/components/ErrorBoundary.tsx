import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('PDFLY ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && parsed.error) friendly = parsed.error;
      } catch {
        // plain error message
      }
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F8F9FB] dark:bg-[#0F1115] text-[#111827] dark:text-[#F1F5F9]">
          <div className="max-w-md w-full bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl p-6 text-center space-y-4">
            <div className="w-11 h-11 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">Something went wrong</h2>
              <p className="text-sm text-[#5B6472] dark:text-[#94A3B8] mt-1 break-words">{friendly}</p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload PDFLY
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
