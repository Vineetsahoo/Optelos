import { Component, ReactNode } from 'react';

// Keeps a crash inside one page from blanking the whole app; the sidebar stays usable and "Try again" re-renders the page.
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error('Page crashed:', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="rounded-xl border border-line bg-surface p-6">
        <h2 className="font-display text-xl font-semibold">This page hit a problem</h2>
        <p className="mt-2 text-sm text-muted">The data it received was not what it expected. Try again, or open another section from the sidebar.</p>
        <button onClick={() => this.setState({ failed: false })} className="btn btn-primary mt-4">Try again</button>
      </div>
    );
  }
}
