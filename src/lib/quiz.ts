import type { AnswerResult, Question } from '../types';

/** 规范化答案键：去重、排序（多选判定依赖它） */
export function normalizeKeys(keys: string[]): string[] {
  return [...new Set(keys.map((k) => k.trim()).filter((k) => k.length > 0))].sort();
}

/**
 * 判题（纯函数）。
 * - 单选：用户所选与标准答案完全一致
 * - 多选：选项集合必须与标准答案完全一致（多选/少选/错选均为错误）
 * - 判断：用户选择的“正确/错误”与标准答案一致
 */
export function gradeAnswer(q: Question, userAnswer: string[]): AnswerResult {
  const user = normalizeKeys(userAnswer);
  const std = normalizeKeys(q.answer);
  if (user.length === 0) return 'wrong';
  if (q.type === 'judge') {
    return user[0] === std[0] ? 'correct' : 'wrong';
  }
  if (user.length !== std.length) return 'wrong';
  return user.every((k, i) => k === std[i]) ? 'correct' : 'wrong';
}

/** 答案展示文本：多选排序后的字母串，判断为“正确/错误” */
export function formatAnswer(q: Question): string {
  return q.type === 'judge' ? q.answer[0] ?? '' : normalizeKeys(q.answer).join('');
}

/** 用户作答展示文本 */
export function formatUserAnswer(q: Question, userAnswer: string[]): string {
  const user = normalizeKeys(userAnswer);
  if (user.length === 0) return '未作答';
  if (q.type === 'judge') return user[0];
  return user.join('');
}

export const TYPE_LABELS: Record<Question['type'], string> = {
  single: '单选题',
  multi: '多选题',
  judge: '判断题',
};

export const TYPE_COLORS: Record<Question['type'], string> = {
  single: '#0b66c3',
  multi: '#b45309',
  judge: '#15803d',
};

export const MODE_LABELS: Record<string, string> = {
  sequential: '顺序刷题',
  random: '随机刷题',
  single: '单选题',
  multi: '多选题',
  judge: '判断题',
  wrong: '错题重练',
  favorite: '收藏题',
  unfinished: '未做题',
};
