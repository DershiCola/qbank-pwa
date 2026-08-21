import bankUrl from '../../data/questions.json?url';
import type { QuestionBank } from '../types';
import { db, getSetting, setSetting } from './db';

export const SEED_STATE_KEY = 'bankSeedState';

export interface BankState {
  ready: boolean;
  seeding: boolean;
  error: string | null;
  bank: QuestionBank | null;
}

function isQuestionBank(v: unknown): v is QuestionBank {
  if (typeof v !== 'object' || v === null) return false;
  const b = v as Record<string, unknown>;
  return Array.isArray(b.questions) && typeof b.meta === 'object' && typeof b.exam === 'object';
}

/** 校验题库 JSON 最小结构（字段级完整校验见 tests/data.test.ts 与 Python 校验脚本） */
export function assertBankShape(raw: unknown): QuestionBank {
  if (!isQuestionBank(raw)) {
    throw new Error('题库数据格式无效：缺少 meta/exam/questions');
  }
  const { questions } = raw as QuestionBank;
  if (questions.length !== 1500) {
    throw new Error(`题库题目数量异常：期望 1500，实际 ${questions.length}`);
  }
  for (const q of questions) {
    if (
      typeof q.id !== 'number' ||
      typeof q.number !== 'number' ||
      typeof q.question !== 'string' ||
      !Array.isArray(q.options) ||
      !Array.isArray(q.answer) ||
      typeof q.explanation !== 'string' ||
      typeof q.score !== 'number' ||
      !['single', 'multi', 'judge'].includes(q.type)
    ) {
      throw new Error(`题库中题目 #${q.id} 字段结构非法`);
    }
  }
  return raw as QuestionBank;
}

export interface SeedState {
  version: string;
  total: number;
  meta: QuestionBank['meta'];
  exam: QuestionBank['exam'];
}

/**
 * 首次启动时把题库 JSON 写入 IndexedDB（后续启动直接读库，完全离线）。
 * 题库版本号变化时重新灌库。
 */
export async function seedBankIfNeeded(force = false): Promise<QuestionBank> {
  const state = await getSetting<SeedState>(SEED_STATE_KEY);
  const count = await db.questions.count();
  if (!force && state && count >= 1500 && state.total === 1500) {
    // 已有题库，直接返回元信息（不重新 fetch，保证离线可用）
    return buildBankFromDb();
  }
  const resp = await fetch(bankUrl);
  if (!resp.ok) throw new Error(`题库加载失败：HTTP ${resp.status}`);
  const raw: unknown = await resp.json();
  const bank = assertBankShape(raw);
  await db.transaction('rw', db.questions, async () => {
    await db.questions.clear();
    await db.questions.bulkPut(bank.questions);
  });
  await setSetting(SEED_STATE_KEY, {
    version: bank.meta.generatedAt,
    total: bank.questions.length,
    meta: bank.meta,
    exam: bank.exam,
  } satisfies SeedState);
  return bank;
}

/** 从 IndexedDB 组装题库对象（离线路径） */
export async function buildBankFromDb(): Promise<QuestionBank> {
  const questions = await db.questions.orderBy('id').toArray();
  const state = await getSetting<SeedState>(SEED_STATE_KEY);
  const fallbackMeta = {
    title: '江西省“天工杯”产业工人队伍建设改革技能竞赛题库',
    sourceFile: '题库.docx',
    generatedAt: '',
    total: questions.length,
    counts: {
      single: questions.filter((q) => q.type === 'single').length,
      multi: questions.filter((q) => q.type === 'multi').length,
      judge: questions.filter((q) => q.type === 'judge').length,
      total: questions.length,
    },
  };
  const bank: QuestionBank = {
    meta: state?.meta ?? fallbackMeta,
    exam: state?.exam ?? {
      judge: { count: 20, score: 0.5 },
      single: { count: 100, score: 0.6 },
      multi: { count: 30, score: 1 },
      total: 150,
      totalScore: 100,
      durationMinutes: 60,
      durationNote: '题库 Word 中未写明考试时长，60 分钟按需求方提供的考试规则设定',
      note: '理论考核试题80%从本题库中抽取，20%从指定内容中命制。',
    },
    questions,
  };
  return bank;
}
