import { Component, ErrorInfo, ReactNode } from 'react';
import { clearGateDraftsForRoadmap } from './GateExaminerModal';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[canon] Unhandled render error:', error, info.componentStack);
  }

  handleResetStorage = () => {
    try {
      window.localStorage.removeItem('canon_study_state_v1');
      clearGateDraftsForRoadmap();
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white text-ink flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface border border-hairline rounded-md p-6 space-y-4">
            <h1 className="font-serif text-xl font-normal text-ink">
              Something went wrong displaying this roadmap
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Your local data may contain an incomplete or corrupted entry. Try reloading first, or reset saved browser storage if the problem persists.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-xs font-medium text-white bg-lapis hover:bg-lapis-hover rounded-md cursor-pointer"
              >
                Reload App
              </button>
              <button
                type="button"
                onClick={this.handleResetStorage}
                className="px-4 py-2 text-xs font-medium text-ink-secondary hover:text-red-700 bg-white border border-hairline rounded-md cursor-pointer"
              >
                Reset Local Storage
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
