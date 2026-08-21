import { describe, expect, it } from 'vitest';
import { buildBackupFile, validateBackup } from '../src/lib/backup';
import type { BackupFile } from '../src/types';

const sample: BackupFile = {
  format: 'qbank-backup',
  version: 1,
  exportedAt: '2026-08-21T00:00:00.000Z',
  progress: [
    { questionId: 1, attempts: 3, correct: 2, wrong: 1, lastResult: 'correct', lastAnsweredAt: 1 },
    { questionId: 2, attempts: 1, correct: 0, wrong: 1, lastResult: 'wrong', lastAnsweredAt: 2 },
  ],
  attempts: [
    { id: 1, questionId: 1, userAnswer: ['C'], correct: true, ts: 1 },
    { id: 2, questionId: 2, userAnswer: ['A'], correct: false, ts: 2 },
  ],
  favorites: [{ questionId: 3, createdAt: 3 }],
  examRecords: [],
  settings: [{ key: 'lastSession', value: { mode: 'sequential' } }],
};

describe('备份校验', () => {
  it('合法备份通过', () => {
    const res = validateBackup(JSON.parse(JSON.stringify(sample)));
    expect(res.ok).toBe(true);
  });

  it('非对象被拒绝', () => {
    expect(validateBackup(null).ok).toBe(false);
    expect(validateBackup([]).ok).toBe(false);
    expect(validateBackup('str').ok).toBe(false);
  });

  it('format 错误被拒绝', () => {
    const bad = { ...sample, format: 'other' };
    const res = validateBackup(bad);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('format');
  });

  it('版本不兼容被拒绝', () => {
    const bad = { ...sample, version: 2 };
    const res = validateBackup(bad);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('版本');
  });

  it('字段缺失/类型错误被拒绝', () => {
    expect(validateBackup({ ...sample, progress: 'x' }).ok).toBe(false);
    const p1 = { ...sample, progress: [{ questionId: 1, attempts: 'x' }] };
    expect(validateBackup(p1).ok).toBe(false);
    const p2 = { ...sample, progress: [{ ...sample.progress[0], lastResult: 'maybe' }] };
    expect(validateBackup(p2).ok).toBe(false);
    const a1 = { ...sample, attempts: [{ id: 1, questionId: 1, userAnswer: 'C', correct: true, ts: 1 }] };
    expect(validateBackup(a1).ok).toBe(false); // userAnswer 不是数组
    const f1 = { ...sample, favorites: [{ questionId: 'x' }] };
    expect(validateBackup(f1).ok).toBe(false);
  });

  it('progress/favorites 重复 questionId 被拒绝', () => {
    const dupP = { ...sample, progress: [sample.progress[0], sample.progress[0]] };
    const resP = validateBackup(dupP);
    expect(resP.ok).toBe(false);
    if (!resP.ok) expect(resP.error).toContain('重复');
    const dupF = { ...sample, favorites: [sample.favorites[0], sample.favorites[0]] };
    expect(validateBackup(dupF).ok).toBe(false);
  });

  it('buildBackupFile 构造的备份自洽', () => {
    const b = buildBackupFile('2026-08-21T00:00:00.000Z', {
      progress: sample.progress,
      attempts: sample.attempts,
      favorites: sample.favorites,
      examRecords: [],
      settings: sample.settings,
    });
    const res = validateBackup(JSON.parse(JSON.stringify(b)));
    expect(res.ok).toBe(true);
  });
});
