import Dexie, { type EntityTable } from 'dexie';
import type { Attempt, ExamRecord, Favorite, Progress, Question, SettingKV } from '../types';

/**
 * 本地数据层（IndexedDB / Dexie）。
 * 题库（静态）与用户数据（动态）分离存储。
 */
class AppDB extends Dexie {
  questions!: EntityTable<Question, 'id'>;
  progress!: EntityTable<Progress, 'questionId'>;
  attempts!: EntityTable<Attempt, 'id'>;
  favorites!: EntityTable<Favorite, 'questionId'>;
  examRecords!: EntityTable<ExamRecord, 'id'>;
  settings!: EntityTable<SettingKV, 'key'>;

  constructor() {
    super('qbank-pwa');
    this.version(1).stores({
      questions: 'id, number, type',
      progress: 'questionId, attempts, correct, wrong, lastResult, lastAnsweredAt',
      attempts: '++id, questionId, correct, ts',
      favorites: 'questionId, createdAt',
      examRecords: '++id, ts',
      settings: 'key',
    });
  }
}

export const db = new AppDB();

/** 记录一次作答：更新进度 + 追加作答记录（原子事务） */
export async function recordAnswer(questionId: number, userAnswer: string[], correct: boolean, ts = Date.now()): Promise<void> {
  await db.transaction('rw', db.progress, db.attempts, async () => {
    const prev = await db.progress.get(questionId);
    const next: Progress = prev
      ? {
          questionId,
          attempts: prev.attempts + 1,
          correct: prev.correct + (correct ? 1 : 0),
          wrong: prev.wrong + (correct ? 0 : 1),
          lastResult: correct ? 'correct' : 'wrong',
          lastAnsweredAt: ts,
        }
      : {
          questionId,
          attempts: 1,
          correct: correct ? 1 : 0,
          wrong: correct ? 0 : 1,
          lastResult: correct ? 'correct' : 'wrong',
          lastAnsweredAt: ts,
        };
    await db.progress.put(next);
    await db.attempts.add({ questionId, userAnswer, correct, ts });
  });
}

/** 清空某题记录（从错题本移除） */
export async function removeProgress(questionId: number): Promise<void> {
  await db.progress.delete(questionId);
  await db.attempts.where('questionId').equals(questionId).delete();
}

export async function toggleFavorite(questionId: number): Promise<boolean> {
  const exists = await db.favorites.get(questionId);
  if (exists) {
    await db.favorites.delete(questionId);
    return false;
  }
  await db.favorites.put({ questionId, createdAt: Date.now() });
  return true;
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const row = await db.settings.get(key);
  return row?.value as T | undefined;
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
  await db.settings.put({ key, value });
}

export async function deleteSetting(key: string): Promise<void> {
  await db.settings.delete(key);
}
