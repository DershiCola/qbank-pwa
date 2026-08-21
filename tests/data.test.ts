import { describe, expect, it } from 'vitest';
import bankData from '../data/questions.json';
import { gradeAnswer } from '../src/lib/quiz';
import type { Question, QuestionBank } from '../src/types';

/**
 * 题库数据完整性测试（TS 侧兜底校验，与 Python 解析脚本的校验互补）。
 * 核心验收：860 + 240 + 400 = 1500。
 */
const bank = bankData as unknown as QuestionBank;
const { questions } = bank;

describe('题库数量', () => {
  it('总题数 = 1500', () => {
    expect(questions).toHaveLength(1500);
  });
  it('单选 860', () => {
    expect(questions.filter((q) => q.type === 'single')).toHaveLength(860);
  });
  it('多选 240', () => {
    expect(questions.filter((q) => q.type === 'multi')).toHaveLength(240);
  });
  it('判断 400', () => {
    expect(questions.filter((q) => q.type === 'judge')).toHaveLength(400);
  });
  it('860 + 240 + 400 = 1500', () => {
    expect(860 + 240 + 400).toBe(1500);
  });
});

describe('题目结构', () => {
  it('id 唯一且为 1..1500 连续', () => {
    const ids = questions.map((q) => q.id);
    expect(new Set(ids).size).toBe(1500);
    expect([...ids].sort((a, b) => a - b)).toEqual(Array.from({ length: 1500 }, (_, i) => i + 1));
  });
  it('题型内题号连续（单选 1-860 / 多选 1-240 / 判断 1-400）', () => {
    const check = (type: Question['type'], n: number) => {
      const nums = questions.filter((q) => q.type === type).map((q) => q.number).sort((a, b) => a - b);
      expect(nums).toEqual(Array.from({ length: n }, (_, i) => i + 1));
    };
    check('single', 860);
    check('multi', 240);
    check('judge', 400);
  });
  it('无空题干', () => {
    expect(questions.filter((q) => !q.question.trim())).toHaveLength(0);
  });
  it('无空解析', () => {
    expect(questions.filter((q) => !q.explanation.trim())).toHaveLength(0);
  });
  it('单选/多选均有 4 个选项且无空文本', () => {
    for (const q of questions) {
      if (q.type === 'judge') continue;
      expect(q.options, `题 ${q.id} 选项数`).toHaveLength(4);
      for (const o of q.options) expect(o.text.trim().length, `题 ${q.id} 选项 ${o.key}`).toBeGreaterThan(0);
    }
  });
  it('判断题无选项', () => {
    for (const q of questions) {
      if (q.type === 'judge') expect(q.options).toHaveLength(0);
    }
  });
});

describe('答案合法性', () => {
  it('单选：恰好 1 个字母且存在于选项', () => {
    for (const q of questions) {
      if (q.type !== 'single') continue;
      expect(q.answer, `题 ${q.id}`).toHaveLength(1);
      expect(q.answer[0]).toMatch(/^[A-H]$/);
      expect(q.options.map((o) => o.key)).toContain(q.answer[0]);
    }
  });
  it('多选：2-4 个字母、排序去重、全部存在于选项', () => {
    for (const q of questions) {
      if (q.type !== 'multi') continue;
      const ans = q.answer;
      expect(ans.length, `题 ${q.id} 多选答案长度`).toBeGreaterThanOrEqual(2);
      expect(ans.length).toBeLessThanOrEqual(4);
      expect(ans).toEqual([...ans].sort());
      expect(new Set(ans).size).toBe(ans.length);
      for (const k of ans) expect(q.options.map((o) => o.key)).toContain(k);
    }
  });
  it('判断：答案仅为 正确/错误', () => {
    for (const q of questions) {
      if (q.type !== 'judge') continue;
      expect(['正确', '错误']).toContain(q.answer[0]);
    }
  });
});

describe('分值', () => {
  it('单选 0.6 / 多选 1 / 判断 0.5', () => {
    for (const q of questions) {
      const expectScore = q.type === 'single' ? 0.6 : q.type === 'multi' ? 1 : 0.5;
      expect(q.score, `题 ${q.id} 分值`).toBe(expectScore);
    }
  });
});

describe('判题逻辑与题库真实答案', () => {
  it('单选：标准答案本身判对，其余键判错', () => {
    const q = questions.find((x) => x.type === 'single')!;
    expect(gradeAnswer(q, [...q.answer])).toBe('correct');
    const other = q.options.find((o) => o.key !== q.answer[0])!.key;
    expect(gradeAnswer(q, [other])).toBe('wrong');
  });
  it('多选：标准答案完全匹配判对，少选/多选/错选判错', () => {
    const q = questions.find((x) => x.type === 'multi' && x.answer.length === 3)!;
    expect(gradeAnswer(q, [...q.answer])).toBe('correct');
    expect(gradeAnswer(q, q.answer.slice(0, -1))).toBe('wrong');
    const wrongKey = q.options.find((o) => !q.answer.includes(o.key))!.key;
    expect(gradeAnswer(q, [...q.answer, wrongKey])).toBe('wrong');
    expect(gradeAnswer(q, [wrongKey])).toBe('wrong');
  });
  it('判断：标准答案判对', () => {
    const q = questions.find((x) => x.type === 'judge')!;
    expect(gradeAnswer(q, [...q.answer])).toBe('correct');
    expect(gradeAnswer(q, q.answer[0] === '正确' ? ['错误'] : ['正确'])).toBe('wrong');
  });
});

describe('考试配置', () => {
  it('判断 20×0.5 + 单选 100×0.6 + 多选 30×1 = 150 题 100 分', () => {
    const e = bank.exam;
    expect(e.judge).toEqual({ count: 20, score: 0.5 });
    expect(e.single).toEqual({ count: 100, score: 0.6 });
    expect(e.multi).toEqual({ count: 30, score: 1 });
    expect(e.total).toBe(150);
    expect(e.totalScore).toBe(100);
  });
});
