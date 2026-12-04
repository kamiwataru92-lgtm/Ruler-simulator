import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { applyIcon, loadIconChoice } from './ui/icons';

// 前回選んだアイコンを最初に反映する
applyIcon(loadIconChoice());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
