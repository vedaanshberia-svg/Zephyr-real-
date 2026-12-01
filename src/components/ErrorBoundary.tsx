import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(readable);
      if (parsed && typeof parsed.error === 'string') {
        readable = parsed.error;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FDF7F2] px-4 text-[#22322B]">
          <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-[#FFFDF9] p-8 text-center shadow-sm">
            <h1 className="font-serif-display text-2xl font-bold text-[#22322B]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[#5A6D64]">{this.state.message}</p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-xl bg-[#3D6B57] px-4 py-2 text-xs font-semibold text-white hover:bg-[#315847]"
              >
                Reload Page
              </button>
              <a
                href="/"
                className="rounded-xl border border-[#DECFC0] bg-white px-4 py-2 text-xs font-semibold text-[#3B5247] hover:bg-[#FAF4EC]"
              >
                Return Home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
