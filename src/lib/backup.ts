import type { BackupFile } from '../types';

export const BACKUP_FORMAT = 'qbank-backup' as const;
export const BACKUP_VERSION = 1 as const;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isString(v: unknown): v is string {
  return typeof v === 'string';
}

function isNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every(isString);
}

/** 严格校验备份 JSON，拒绝非法数据，避免导入导致 App 崩溃 */
export function validateBackup(raw: unknown): { ok: true; data: BackupFile } | { ok: false; error: string } {
  if (!isRecord(raw)) return { ok: false, error: '文件内容不是 JSON 对象' };
  if (raw.format !== BACKUP_FORMAT) return { ok: false, error: '不是本应用的备份文件（format 不匹配）' };
  if (raw.version !== BACKUP_VERSION) return { ok: false, error: `备份版本不兼容：期望 v${BACKUP_VERSION}，实际 v${String(raw.version)}` };
  if (!isString(raw.exportedAt)) return { ok: false, error: '缺少导出时间 exportedAt' };

  const listChecks: Array<[string, (item: unknown) => boolean]> = [
    [
      'progress',
      (x) =>
        isRecord(x) &&
        isNumber(x.questionId) &&
        isNumber(x.attempts) &&
        isNumber(x.correct) &&
        isNumber(x.wrong) &&
        (x.lastResult === 'correct' || x.lastResult === 'wrong') &&
        isNumber(x.lastAnsweredAt),
    ],
    [
      'attempts',
      (x) =>
        isRecord(x) &&
        (x.id === undefined || isNumber(x.id)) &&
        isNumber(x.questionId) &&
        isStringArray(x.userAnswer) &&
        typeof x.correct === 'boolean' &&
        isNumber(x.ts),
    ],
    ['favorites', (x) => isRecord(x) && isNumber(x.questionId) && isNumber(x.createdAt)],
    [
      'examRecords',
      (x) =>
        isRecord(x) &&
        isNumber(x.ts) &&
        isNumber(x.startedAt) &&
        isNumber(x.submittedAt) &&
        isNumber(x.durationSec) &&
        typeof x.autoSubmitted === 'boolean' &&
        isNumber(x.total) &&
        isNumber(x.correct) &&
        isNumber(x.wrong) &&
        isNumber(x.unanswered) &&
        isNumber(x.score) &&
        isNumber(x.fullScore) &&
        isRecord(x.perType) &&
        Array.isArray(x.detail),
    ],
    ['settings', (x) => isRecord(x) && isString(x.key)],
  ];

  for (const [field, check] of listChecks) {
    const value: unknown = (raw as Record<string, unknown>)[field];
    if (!Array.isArray(value)) return { ok: false, error: `字段 ${field} 缺失或不是数组` };
    for (let i = 0; i < value.length; i++) {
      if (!check(value[i])) return { ok: false, error: `字段 ${field} 第 ${i + 1} 项格式非法` };
    }
  }

  const data = raw as unknown as BackupFile;
  if (data.progress.some((p) => data.progress.filter((q) => q.questionId === p.questionId).length > 1))
    return { ok: false, error: 'progress 中存在重复 questionId' };
  if (data.favorites.some((f) => data.favorites.filter((q) => q.questionId === f.questionId).length > 1))
    return { ok: false, error: 'favorites 中存在重复 questionId' };

  return { ok: true, data };
}

export function buildBackupFile(exportedAt: string, payload: Omit<BackupFile, 'format' | 'version' | 'exportedAt'>): BackupFile {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt, ...payload };
}
