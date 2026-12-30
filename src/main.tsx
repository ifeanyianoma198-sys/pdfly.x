import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ViewModeProvider} from './lib/ViewModeContext.tsx';
import './index.css';

// Lock the app shell against accidental mobile pinch/gesture zoom
// (documents inside the Reader and Reconstruct editor still have dedicated zoom controls)
document.addEventListener('gesturestart', (e) => {
  e.preventDefault();
}, { passive: false });

document.addEventListener('touchmove', (e) => {
  if (e.touches.length > 1) {
    e.preventDefault();
  }
}, { passive: false });

createRoot(document.getElementById('root')!).render(
  <ViewModeProvider>
    <App />
  </ViewModeProvider>
);
