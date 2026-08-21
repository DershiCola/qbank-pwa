import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { db, recordAnswer, removeProgress, setSetting, getSetting, toggleFavorite, deleteSetting } from '../src/db/db';

/**
 * 进度持久化测试：模拟“刷新页面/重启应用”后数据仍在
 * （同一 IndexedDB 数据库在不同连接实例间共享）。
 */

async function freshConnection() {
  const d = new Dexie('qbank-pwa');
  d.version(1).stores({
    questions: 'id, number, type',
    progress: 'questionId, attempts, correct, wrong, lastResult, lastAnsweredAt',
    attempts: '++id, questionId, correct, ts',
    favorites: 'questionId, createdAt',
    examRecords: '++id, ts',
    settings: 'key',
  });
  return d;
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

afterEach(async () => {
  await db.delete();
});

describe('作答记录', () => {
  it('首次答对：progress 建立 + attempt 追加', async () => {
    await recordAnswer(10, ['C'], true, 1000);
    const p = await db.progress.get(10);
    expect(p).toMatchObject({ questionId: 10, attempts: 1, correct: 1, wrong: 0, lastResult: 'correct' });
    expect(await db.attempts.count()).toBe(1);
  });

  it('累计作答次数与对错统计', async () => {
    await recordAnswer(10, ['C'], true, 1000);
    await recordAnswer(10, ['A'], false, 2000);
    await recordAnswer(10, ['C'], true, 3000);
    const p = await db.progress.get(10);
    expect(p).toMatchObject({ attempts: 3, correct: 2, wrong: 1, lastResult: 'correct' });
    expect(await db.attempts.where('questionId').equals(10).count()).toBe(3);
  });
});

describe('错题本', () => {
  it('答错过的题进入错题本（wrong>0）', async () => {
    await recordAnswer(5, ['A'], false);
    await recordAnswer(5, ['B'], true);
    const wrongs = await db.progress.filter((p) => p.wrong > 0).toArray();
    expect(wrongs.map((w) => w.questionId)).toEqual([5]);
  });

  it('移除记录后从错题本消失', async () => {
    await recordAnswer(5, ['A'], false);
    await removeProgress(5);
    expect(await db.progress.get(5)).toBeUndefined();
    expect(await db.attempts.where('questionId').equals(5).count()).toBe(0);
  });
});

describe('收藏', () => {
  it('收藏/取消收藏往返', async () => {
    expect(await toggleFavorite(7)).toBe(true);
    expect(await db.favorites.get(7)).toBeDefined();
    expect(await toggleFavorite(7)).toBe(false);
    expect(await db.favorites.get(7)).toBeUndefined();
  });
});

describe('设置', () => {
  it('set/get/delete', async () => {
    await setSetting('lastSession', { mode: 'sequential', index: 3 });
    expect(await getSetting<{ mode: string; index: number }>('lastSession')).toEqual({ mode: 'sequential', index: 3 });
    await deleteSetting('lastSession');
    expect(await getSetting('lastSession')).toBeUndefined();
  });
});

describe('进度持久化（重启后保留）', () => {
  it('新连接实例仍能读到记录', async () => {
    await recordAnswer(42, ['D'], true);
    await toggleFavorite(42);
    await setSetting('k', { v: 1 });

    db.close();
    const d = await freshConnection();
    const p = await d.table('progress').get(42);
    const f = await d.table('favorites').get(42);
    const s = await d.table('settings').get('k');
    expect(p).toBeDefined();
    expect(p?.correct).toBe(1);
    expect(f).toBeDefined();
    expect(s?.value).toEqual({ v: 1 });
    d.close();
  });

  it('题库与用户数据分离：清空用户数据不影响题库', async () => {
    await db.questions.bulkPut([
      { id: 1, number: 1, type: 'single' as const, question: 'q', options: [], answer: ['A'], explanation: 'e', score: 0.6 },
    ]);
    await recordAnswer(1, ['A'], true);
    await db.progress.clear();
    await db.attempts.clear();
    await db.favorites.clear();
    expect(await db.questions.count()).toBe(1);
    expect(await db.progress.count()).toBe(0);
  });
});
