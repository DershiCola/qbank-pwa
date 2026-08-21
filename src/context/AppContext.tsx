import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { seedBankIfNeeded } from '../db/seed';
import type { QuestionBank } from '../types';

interface AppContextValue {
  bank: QuestionBank | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [bank, setBank] = useState<QuestionBank | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (force: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const b = await seedBankIfNeeded(force);
      setBank(b);
    } catch (e) {
      console.error('[bank]', e);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const reload = useCallback(() => load(true), [load]);

  return <AppContext.Provider value={{ bank, loading, error, reload }}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp 必须在 AppProvider 内使用');
  return ctx;
}
