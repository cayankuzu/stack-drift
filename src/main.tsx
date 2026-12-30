import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
// Fonts travel with the game: it must look right without a connection
import '@fontsource/anton/latin-400.css';
import '@fontsource/anton/latin-ext-400.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import '@fontsource/jetbrains-mono/latin-800.css';
import '@fontsource/jetbrains-mono/latin-ext-700.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import '@fontsource/plus-jakarta-sans/latin-ext-500.css';
import '@fontsource/plus-jakarta-sans/latin-ext-600.css';
import '@fontsource/plus-jakarta-sans/latin-ext-700.css';
import '@fontsource/plus-jakarta-sans/latin-ext-800.css';
import './styles.css';
import './ui.css';
import { noteError, showTrouble } from './trouble';

window.addEventListener('error', (e) => noteError(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => noteError(e.reason));

class Guard extends React.Component<{ children: React.ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch(e: Error) {
    showTrouble('crash', e);
  }
  render() {
    return this.state.broken ? null : this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Guard>
      <App />
    </Guard>
  </React.StrictMode>
);
