import { Component, type ErrorInfo, type ReactNode } from 'react';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
    message: ''
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      message: error.message
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Page render failed', {
      message: error.message,
      stack: error.stack,
      componentStack: info.componentStack,
      path: window.location.pathname
    });
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="page-frame">
        <section className="panel empty-state app-error-state" role="alert">
          <strong>页面加载失败</strong>
          <p>当前页面渲染时出现异常，可以刷新页面或返回工作台继续操作。</p>
          {this.state.message ? <small>{this.state.message}</small> : null}
          <div className="row-actions">
            <button className="secondary-button" type="button" onClick={() => window.location.reload()}>
              刷新页面
            </button>
            <a className="primary-button" href="/dashboard">
              回到工作台
            </a>
          </div>
        </section>
      </main>
    );
  }
}
