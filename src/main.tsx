import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { initTheme } from './ui/theme';
import './ui/tokens.css';
import './ui/base.css';
import './ui/features.css';
import './ui/scene.css';

initTheme();
const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
