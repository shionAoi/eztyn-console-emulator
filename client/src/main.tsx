import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { applyMode, Mode } from '@cloudscape-design/global-styles';
import '@cloudscape-design/global-styles/index.css';
import './styles.css';
import './theme';
import { AppProvider } from './context';
import { FavoritesProvider } from './components/Favorites';
import App from './App';

applyMode(localStorage.getItem('theme') === 'light' ? Mode.Light : Mode.Dark);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <FavoritesProvider><App /></FavoritesProvider>
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);
