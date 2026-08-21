import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import { AppProvider } from './context/AppContext';
import { ToastProvider } from './components/Toast';
import { App } from './App';
import './styles/global.css';

// PWA 自动更新（离线可用）
registerSW({ immediate: true });

const container = document.getElementById('root');
if (!container) throw new Error('未找到 #root 节点');

// GitHub Pages 子路径部署时由 Vite base 决定路由前缀
const basename = import.meta.env.BASE_URL !== '/' ? import.meta.env.BASE_URL.replace(/\/$/, '') : undefined;

createRoot(container).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <AppProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);
