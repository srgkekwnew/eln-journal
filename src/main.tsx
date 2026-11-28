import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { applyTheme, resolveInitialTheme } from './theme';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Не найден корневой элемент #root');
}

// Тему применяем до первого рендера, чтобы не было вспышки светлого фона.
applyTheme(
  resolveInitialTheme(
    window.localStorage,
    window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
  ),
);

createRoot(rootElement).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </MotionConfig>
  </StrictMode>,
);
