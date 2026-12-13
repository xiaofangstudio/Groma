import React from 'react';
import ReactDOM from 'react-dom/client';
import { invoke } from '@tauri-apps/api/core';
import App from './App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import './styles/tokens.css';
import './styles/global.css';
import './styles/app.css';
import './styles/welcome.css';

/** 未进入渲染树的异常也要落盘，避免只闪一下控制台就没了。 */
function reportCrash(text: string) {
  invoke('groma_log_crash', { message: text }).catch(() => undefined);
}

window.addEventListener('error', (event) => {
  const stack = event.error instanceof Error ? (event.error.stack ?? '') : '';
  reportCrash(`[window.error] ${event.message} @ ${event.filename}:${event.lineno}\n${stack}`);
});
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const text = reason instanceof Error ? `${reason.message}\n${reason.stack ?? ''}` : String(reason);
  reportCrash(`[unhandledrejection] ${text}`);
});

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
