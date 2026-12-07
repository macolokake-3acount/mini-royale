import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || String(error || 'Error de renderizado') };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    const show = (window as unknown as { __mrShowFatalError?: (t: string, d: string) => void }).__mrShowFatalError;
    if (show) {
      show('Error en la interfaz del juego', `${error?.message || error}\n${info?.componentStack || ''}`);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            background: '#0a0d1a',
            color: '#fff',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: 520,
              width: '100%',
              background: '#161d38',
              border: '2px solid #ff5a5a',
              borderRadius: 16,
              padding: 22,
            }}
          >
            <h2 style={{ margin: '0 0 10px', fontSize: 22, fontWeight: 900 }}>
              Error al cargar Mini Royale
            </h2>
            <p style={{ margin: '0 0 14px', color: '#ffd6d6', fontSize: 14, whiteSpace: 'pre-wrap' }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: '10px 18px',
                borderRadius: 10,
                border: 0,
                background: 'linear-gradient(#ffe45c, #ffb21a)',
                color: '#2a1700',
                fontWeight: 900,
                cursor: 'pointer',
              }}
            >
              Reintentar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

try {
  const rootEl = document.getElementById('root');
  if (!rootEl) throw new Error('No se encontró el contenedor principal (#root).');
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
} catch (err) {
  const show = (window as unknown as { __mrShowFatalError?: (t: string, d: string) => void }).__mrShowFatalError;
  if (show) show('Error crítico al montar la aplicación', err instanceof Error ? err.message : String(err));
}
