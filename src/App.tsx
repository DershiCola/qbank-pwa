import { Route, Routes } from 'react-router-dom';
import { useApp } from './context/AppContext';
import { HomePage } from './pages/HomePage';
import { PracticePage } from './pages/PracticePage';
import { WrongBookPage } from './pages/WrongBookPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { ExamPage } from './pages/ExamPage';
import { ExamResultPage } from './pages/ExamResultPage';
import { StatsPage } from './pages/StatsPage';
import { SettingsPage } from './pages/SettingsPage';
import { CategoryPage } from './pages/CategoryPage';

export function App() {
  const { bank, loading, error, reload } = useApp();

  if (loading) {
    return (
      <div className="page center-screen">
        <div className="spinner" aria-label="加载中" />
        <p className="muted">正在加载题库…</p>
      </div>
    );
  }

  if (error || !bank) {
    return (
      <div className="page center-screen">
        <div className="card" style={{ maxWidth: 480 }}>
          <h2>题库加载失败</h2>
          <p className="muted">{error ?? '未知错误'}</p>
          <button className="btn primary block" onClick={() => void reload()}>
            重试
          </button>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/practice/:mode" element={<PracticePage />} />
      <Route path="/wrong" element={<WrongBookPage />} />
      <Route path="/favorites" element={<FavoritesPage />} />
      <Route path="/exam" element={<ExamPage />} />
      <Route path="/exam/result/:id" element={<ExamResultPage />} />
      <Route path="/stats" element={<StatsPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/category" element={<CategoryPage />} />
      <Route path="*" element={<HomePage />} />
    </Routes>
  );
}
