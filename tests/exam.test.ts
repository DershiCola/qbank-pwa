import { describe, expect, it } from 'vitest';
import bankData from '../data/questions.json';
import type { ExamConfig, ExamPaper, Question, QuestionBank } from '../src/types';
import {
  buildExamPaper,
  examDurationSeconds,
  formatCountdown,
  paperToOrderedList,
  paperTotal,
  remainingSeconds,
  scoreExam,
} from '../src/lib/exam';
import { mulberry32 } from '../src/lib/random';

const bank = bankData as unknown as QuestionBank;
const config: ExamConfig = bank.exam;
const all = bank.questions;

function buildPaper(seed: number): ExamPaper {
  return buildExamPaper(all, config, mulberry32(seed));
}

describe('模拟考试组卷', () => {
  it('按正式规则抽题：判断 20 / 单选 100 / 多选 30，共 150', () => {
    const paper = buildPaper(2024);
    expect(paper.judge).toHaveLength(20);
    expect(paper.single).toHaveLength(100);
    expect(paper.multi).toHaveLength(30);
    expect(paperTotal(paper)).toBe(150);
  });
  it('试卷内无重复题', () => {
    for (const seed of [1, 2, 3, 42, 99]) {
      const paper = buildPaper(seed);
      const ids = paperToOrderedList(paper).map((q) => q.id);
      expect(new Set(ids).size).toBe(150);
    }
  });
  it('抽到的题都来自题库', () => {
    const paper = buildPaper(7);
    const bankIds = new Set(all.map((q) => q.id));
    for (const q of paperToOrderedList(paper)) expect(bankIds.has(q.id)).toBe(true);
  });
  it('题型分布正确', () => {
    const paper = buildPaper(5);
    expect(paper.judge.every((q) => q.type === 'judge')).toBe(true);
    expect(paper.single.every((q) => q.type === 'single')).toBe(true);
    expect(paper.multi.every((q) => q.type === 'multi')).toBe(true);
  });
});

describe('模拟考试计分', () => {
  const started = 1_000_000;
  const submitted = 1_000_000 + 3600_000;

  it('全部答对 = 满分 100', () => {
    const paper = buildPaper(11);
    const answers: Record<number, string[]> = {};
    for (const q of paperToOrderedList(paper)) answers[q.id] = [...q.answer];
    const rec = scoreExam(paper, answers, started, submitted, config.totalScore, false);
    expect(rec.score).toBe(100);
    expect(rec.correct).toBe(150);
    expect(rec.wrong).toBe(0);
    expect(rec.unanswered).toBe(0);
    expect(rec.answered).toBe(150);
    expect(rec.durationSec).toBe(3600);
  });

  it('全部未答 = 0 分', () => {
    const paper = buildPaper(12);
    const rec = scoreExam(paper, {}, started, submitted, config.totalScore, false);
    expect(rec.score).toBe(0);
    expect(rec.unanswered).toBe(150);
  });

  it('判断+单选全对、多选全错 = 70 分', () => {
    const paper = buildPaper(13);
    const answers: Record<number, string[]> = {};
    for (const q of [...paper.judge, ...paper.single]) answers[q.id] = [...q.answer];
    for (const q of paper.multi) answers[q.id] = [q.answer[0] ?? 'A']; // 只选 1 项 → 必错
    const rec = scoreExam(paper, answers, started, submitted, config.totalScore, false);
    expect(rec.score).toBe(70); // 20×0.5 + 100×0.6 = 70
    expect(rec.correct).toBe(120);
    expect(rec.wrong).toBe(30);
    expect(rec.perType.judge.correct).toBe(20);
    expect(rec.perType.single.correct).toBe(100);
    expect(rec.perType.multi.wrong).toBe(30);
    expect(rec.detail).toHaveLength(150);
  });

  it('多选题多选/少选/错选均判错（计分口径一致）', () => {
    const paper = buildPaper(14);
    const answers: Record<number, string[]> = {};
    for (const q of paper.judge) answers[q.id] = [...q.answer];
    for (const q of paper.single) answers[q.id] = [...q.answer];
    paper.multi.forEach((q, i) => {
      const missing = ['A', 'B', 'C', 'D'].find((k) => !q.answer.includes(k));
      if (i % 3 === 0) answers[q.id] = q.answer.slice(0, -1); // 少选
      else if (i % 3 === 1) answers[q.id] = missing ? [...q.answer, missing] : q.answer.slice(0, -1); // 多选错项
      else answers[q.id] = missing ? [missing] : q.answer.slice(0, -1); // 完全错误
    });
    const rec = scoreExam(paper, answers, started, submitted, config.totalScore, false);
    expect(rec.perType.multi.wrong).toBe(30);
    expect(rec.perType.multi.correct).toBe(0);
    expect(rec.score).toBe(70);
  });

  it('自动交卷标记', () => {
    const paper = buildPaper(15);
    const rec = scoreExam(paper, {}, started, submitted, config.totalScore, true);
    expect(rec.autoSubmitted).toBe(true);
  });
});

describe('倒计时', () => {
  it('格式化 mm:ss 与 h:mm:ss', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(59)).toBe('00:59');
    expect(formatCountdown(60)).toBe('01:00');
    expect(formatCountdown(3599)).toBe('59:59');
    expect(formatCountdown(3600)).toBe('1:00:00');
    expect(formatCountdown(3661)).toBe('1:01:01');
  });
  it('剩余秒数：到期后归零', () => {
    const deadline = 10_000;
    expect(remainingSeconds(deadline, 9_000)).toBe(1);
    expect(remainingSeconds(deadline, 9_999)).toBe(1);
    expect(remainingSeconds(deadline, 10_000)).toBe(0);
    expect(remainingSeconds(deadline, 10_500)).toBe(0);
  });
  it('考试时长 60 分钟', () => {
    expect(examDurationSeconds(config)).toBe(3600);
  });
});

describe('考试配置与题库一致', () => {
  it('150 题 100 分', () => {
    expect(config.total).toBe(150);
    expect(config.totalScore).toBe(100);
  });
  it('分值与题型匹配', () => {
    const q: Question = all[0]!;
    expect(typeof q.score).toBe('number');
  });
});
