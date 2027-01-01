import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(err: Error): State {
    return { hasError: true, message: err?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error) {
    console.error('Campus Vision UI Error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#080C12] text-[#F1F5F9] p-6">
          <div className="bg-[#0D131C] border border-[#25303D] rounded-xl p-6 max-w-md w-full text-center">
            <AlertTriangle className="w-8 h-8 text-[#F5B942] mx-auto mb-3" />
            <h2 className="text-base font-semibold">Display Error Recovered</h2>
            <p className="text-xs text-[#94A3B8] mt-1.5 font-mono">{this.state.message}</p>
            <button
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-4 inline-flex items-center gap-2 bg-[#1E7CF5] hover:bg-[#3B8FF8] text-white text-xs font-medium px-4 py-2 rounded-lg"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reload View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
