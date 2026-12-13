import { Component, type ReactNode } from 'react';
import { invoke } from '@tauri-apps/api/core';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  logPath: string;
  copied: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, logPath: '', copied: false };

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    this.setState({ error });
    const detail = `${error.message}\n${error.stack ?? ''}\n${info.componentStack ?? ''}`;
    invoke<string>('groma_log_crash', { message: detail })
      .then((logPath) => this.setState({ logPath }))
      .catch(() => undefined);
  }

  copyDetail = () => {
    const text = `${this.state.error?.message ?? ''}\n${this.state.error?.stack ?? ''}`;
    navigator.clipboard
      .writeText(text)
      .then(() => this.setState({ copied: true }))
      .catch(() => undefined);
  };

  render() {
    if (this.state.error) {
      return (
        <div className="error-screen">
          <h1>Groma 遇到了一个错误</h1>
          <p>{this.state.error.message || String(this.state.error)}</p>
          {this.state.logPath ? <p className="error-log-path">日志已写入 {this.state.logPath}</p> : null}
          <div className="error-actions">
            <button className="btn btn-primary" onClick={() => window.location.reload()}>
              重新加载
            </button>
            <button className="btn" onClick={this.copyDetail}>
              {this.state.copied ? '已复制' : '复制错误详情'}
            </button>
            <button className="btn" onClick={() => invoke('groma_open_logs').catch(() => undefined)}>
              打开日志文件夹
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
