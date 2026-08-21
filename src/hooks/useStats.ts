import { useMemo } from 'react';
import { db } from '../db/db';
import type { DayStat, StatsSummary } from '../types';
import { useLiveQuery } from './useLiveQuery';

function dayKey(ts: number): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** 全局刷题统计（liveQuery 自动更新） */
export function useStats(totalQuestions?: number): StatsSummary | undefined {
  const query = useMemo(
    () => async () => {
      const [progress, favorites, attempts, total] = await Promise.all([
        db.progress.toArray(),
        db.favorites.toArray(),
        db.attempts.toArray(),
        totalQuestions ?? db.questions.count(),
      ]);
      const totalAttempts = attempts.length;
      const correctAttempts = attempts.filter((a) => a.correct).length;
      const done = progress.length;
      const wrong = progress.filter((p) => p.wrong > 0).length;
      const accuracy = totalAttempts > 0 ? correctAttempts / totalAttempts : null;

      // 最近 7 天
      const now = new Date();
      const days: DayStat[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const key = dayKey(d.getTime());
        const dayAttempts = attempts.filter((a) => dayKey(a.ts) === key);
        days.push({
          date: key,
          attempts: dayAttempts.length,
          correct: dayAttempts.filter((a) => a.correct).length,
        });
      }

      return {
        total,
        done,
        undone: Math.max(0, total - done),
        wrong,
        favorites: favorites.length,
        totalAttempts,
        correctAttempts,
        accuracy,
        days,
      } satisfies StatsSummary;
    },
    [totalQuestions],
  );
  return useLiveQuery(query, [query]);
}

/** 单题进度（实时） */
export function useProgress(questionId: number) {
  const query = useMemo(() => () => db.progress.get(questionId), [questionId]);
  return useLiveQuery(query, [query]);
}

/** 收藏状态（实时） */
export function useFavorite(questionId: number): boolean {
  const query = useMemo(() => () => db.favorites.get(questionId), [questionId]);
  const fav = useLiveQuery(query, [query]);
  return fav !== undefined;
}

/** 全部收藏 id 集合（实时） */
export function useFavoriteIds(): Set<number> {
  const query = useMemo(() => async () => {
    const rows = await db.favorites.toArray();
    return new Set(rows.map((r) => r.questionId));
  }, []);
  const set = useLiveQuery(query, [query]);
  return set ?? new Set<number>();
}
