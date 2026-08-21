import { describe, expect, it } from 'vitest';
import { formatAnswer, formatUserAnswer, gradeAnswer, normalizeKeys } from '../src/lib/quiz';
import type { Question } from '../src/types';

const mkSingle = (answer: string[]): Question => ({
  id: 1,
  number: 1,
  type: 'single',
  question: '单选测试题？',
  options: [
    { key: 'A', text: '选项A' },
    { key: 'B', text: '选项B' },
    { key: 'C', text: '选项C' },
    { key: 'D', text: '选项D' },
  ],
  answer,
  explanation: '解析',
  score: 0.6,
});

const mkMulti = (): Question => ({
  id: 2,
  number: 2,
  type: 'multi',
  question: '多选测试题？',
  options: [
    { key: 'A', text: '甲' },
    { key: 'B', text: '乙' },
    { key: 'C', text: '丙' },
    { key: 'D', text: '丁' },
  ],
  answer: ['A', 'B', 'C'],
  explanation: '解析',
  score: 1,
});

const mkJudge = (answer: string[]): Question => ({
  id: 3,
  number: 3,
  type: 'judge',
  question: '判断测试题。',
  options: [],
  answer,
  explanation: '解析',
  score: 0.5,
});

describe('normalizeKeys', () => {
  it('去重排序', () => {
    expect(normalizeKeys(['C', 'A', 'C', 'B'])).toEqual(['A', 'B', 'C']);
    expect(normalizeKeys([])).toEqual([]);
  });
});

describe('单选题判题', () => {
  const q = mkSingle(['C']);
  it('完全匹配判定正确', () => {
    expect(gradeAnswer(q, ['C'])).toBe('correct');
  });
  it('其他选项判定错误', () => {
    expect(gradeAnswer(q, ['A'])).toBe('wrong');
    expect(gradeAnswer(q, ['D'])).toBe('wrong');
  });
  it('未作答判定错误', () => {
    expect(gradeAnswer(q, [])).toBe('wrong');
  });
});

describe('多选题判题（必须完全一致）', () => {
  const q = mkMulti(); // 答案 ABC
  it('ABC → 正确', () => {
    expect(gradeAnswer(q, ['A', 'B', 'C'])).toBe('correct');
    expect(gradeAnswer(q, ['C', 'A', 'B'])).toBe('correct'); // 顺序无关
  });
  it('AB → 错误（少选）', () => {
    expect(gradeAnswer(q, ['A', 'B'])).toBe('wrong');
  });
  it('ABCD → 错误（多选）', () => {
    expect(gradeAnswer(q, ['A', 'B', 'C', 'D'])).toBe('wrong');
  });
  it('BCD → 错误（含错项）', () => {
    expect(gradeAnswer(q, ['B', 'C', 'D'])).toBe('wrong');
  });
  it('AC → 错误', () => {
    expect(gradeAnswer(q, ['A', 'C'])).toBe('wrong');
  });
  it('未作答 → 错误', () => {
    expect(gradeAnswer(q, [])).toBe('wrong');
  });
});

describe('判断题判题', () => {
  it('正确/错误严格判定', () => {
    const q = mkJudge(['正确']);
    expect(gradeAnswer(q, ['正确'])).toBe('correct');
    expect(gradeAnswer(q, ['错误'])).toBe('wrong');
    expect(gradeAnswer(q, [])).toBe('wrong');
  });
});

describe('答案格式化', () => {
  it('多选排序展示', () => {
    expect(formatAnswer(mkMulti())).toBe('ABC');
  });
  it('判断展示原文', () => {
    expect(formatAnswer(mkJudge(['错误']))).toBe('错误');
  });
  it('未作答展示', () => {
    expect(formatUserAnswer(mkMulti(), [])).toBe('未作答');
  });
});
