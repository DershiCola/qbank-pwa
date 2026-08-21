import type { ExamConfig, ExamPaper, NewExamRecord, Question } from '../types';
import { gradeAnswer } from './quiz';
import { sample } from './random';

/** 按正式考试规则随机抽题组卷（判断题在前，之后单选，最后多选） */
export function buildExamPaper(
  questions: Question[],
  config: ExamConfig,
  rand: () => number = Math.random,
): ExamPaper {
  const byType = (t: Question['type']): Question[] => questions.filter((q) => q.type === t);
  return {
    judge: sample(byType('judge'), config.judge.count, rand),
    single: sample(byType('single'), config.single.count, rand),
    multi: sample(byType('multi'), config.multi.count, rand),
  };
}

/** 试卷题目按答题顺序展开（判断 → 单选 → 多选） */
export function paperToOrderedList(paper: ExamPaper): Question[] {
  return [...paper.judge, ...paper.single, ...paper.multi];
}

export function paperTotal(paper: ExamPaper): number {
  return paper.judge.length + paper.single.length + paper.multi.length;
}

/**
 * 计算考试得分（纯函数）。
 * answers: questionId -> 用户所选（未作答 = 缺省或空数组）
 */
export function scoreExam(
  paper: ExamPaper,
  answers: Record<number, string[]>,
  startedAt: number,
  submittedAt: number,
  fullScore: number,
  autoSubmitted: boolean,
): NewExamRecord {
  const ordered = paperToOrderedList(paper);
  const empty = () => ({ total: 0, correct: 0, wrong: 0, unanswered: 0, score: 0 });

  const rec: NewExamRecord = {
    ts: submittedAt,
    startedAt,
    submittedAt,
    durationSec: Math.max(0, Math.round((submittedAt - startedAt) / 1000)),
    autoSubmitted,
    total: ordered.length,
    answered: 0,
    correct: 0,
    wrong: 0,
    unanswered: 0,
    score: 0,
    fullScore,
    perType: { single: empty(), multi: empty(), judge: empty() },
    detail: [],
  };

  for (const q of ordered) {
    const user = answers[q.id] ?? [];
    const unanswered = user.length === 0;
    const correct = !unanswered && gradeAnswer(q, user) === 'correct';
    const st = rec.perType[q.type];
    st.total += 1;
    if (unanswered) {
      st.unanswered += 1;
      rec.unanswered += 1;
    } else {
      rec.answered += 1;
      if (correct) {
        st.correct += 1;
        rec.correct += 1;
        st.score = round2(st.score + q.score);
        rec.score = round2(rec.score + q.score);
      } else {
        st.wrong += 1;
        rec.wrong += 1;
      }
    }
    rec.detail.push({
      questionId: q.id,
      type: q.type,
      number: q.number,
      userAnswer: user,
      correct,
      unanswered,
    });
  }
  return rec;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** 倒计时：剩余秒数格式化 mm:ss（或 h:mm:ss） */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** 考试时长（秒），由考试配置给出 */
export function examDurationSeconds(config: ExamConfig): number {
  return config.durationMinutes * 60;
}

/** 剩余秒数（由截止时间计算，供恢复草稿使用） */
export function remainingSeconds(deadline: number, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
