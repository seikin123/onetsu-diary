import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startAnalytics } from './analytics';
import { App } from './App';

// 開いた人数と回数の計測。公開のビルドのときだけ動く
startAnalytics(import.meta.env.PROD);

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
