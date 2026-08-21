/** 题型 */
export type QuestionType = 'single' | 'multi' | 'judge';

export interface QuestionOption {
  key: string;
  text: string;
}

export interface Question {
  id: number;
  /** 题型内原题号（单选 1-860 / 多选 1-240 / 判断 1-400） */
  number: number;
  type: QuestionType;
  question: string;
  options: QuestionOption[];
  /** 单选/多选为大写字母数组（如 ["A","B","D"]）；判断为 ["正确"] 或 ["错误"] */
  answer: string[];
  explanation: string;
  /** 每题分值（来自题库 Word 中的理论考核方案） */
  score: number;
}

export interface BankCounts {
  single: number;
  multi: number;
  judge: number;
  total: number;
}

export interface BankMeta {
  title: string;
  sourceFile: string;
  generatedAt: string;
  total: number;
  counts: BankCounts;
}

export interface ExamSectionRule {
  count: number;
  score: number;
}

export interface ExamConfig {
  judge: ExamSectionRule;
  single: ExamSectionRule;
  multi: ExamSectionRule;
  total: number;
  totalScore: number;
  durationMinutes: number;
  durationNote: string;
  note: string;
}

export interface QuestionBank {
  meta: BankMeta;
  exam: ExamConfig;
  questions: Question[];
}

export type AnswerResult = 'correct' | 'wrong';

/** 每道题的用户进度（错误/正确/收藏/熟练度都由此派生） */
export interface Progress {
  questionId: number;
  /** 作答次数 */
  attempts: number;
  /** 正确次数 */
  correct: number;
  /** 错误次数 */
  wrong: number;
  lastResult: AnswerResult;
  lastAnsweredAt: number;
}

/** 单次作答记录 */
export interface Attempt {
  id: number;
  questionId: number;
  userAnswer: string[];
  correct: boolean;
  ts: number;
}

export interface Favorite {
  questionId: number;
  createdAt: number;
}

/** 模拟考试记录 */
export interface ExamRecord {
  id: number;
  ts: number;
  startedAt: number;
  submittedAt: number;
  durationSec: number;
  autoSubmitted: boolean;
  total: number;
  answered: number;
  correct: number;
  wrong: number;
  unanswered: number;
  score: number;
  fullScore: number;
  perType: Record<QuestionType, { total: number; correct: number; wrong: number; unanswered: number; score: number }>;
  detail: ExamAnswerDetail[];
}

/** 尚未入库的考试记录（评分函数返回） */
export type NewExamRecord = Omit<ExamRecord, 'id'>;

export interface ExamAnswerDetail {
  questionId: number;
  type: QuestionType;
  number: number;
  userAnswer: string[];
  correct: boolean;
  unanswered: boolean;
}

/** 考试草稿：中途退出后可恢复 */
export interface ExamDraft {
  startedAt: number;
  deadline: number;
  paper: ExamPaper;
  answers: Record<number, string[]>;
  index: number;
}

export interface ExamPaper {
  judge: Question[];
  single: Question[];
  multi: Question[];
}

/** 设置表键值 */
export interface SettingKV {
  key: string;
  value: unknown;
}

/** 练习会话快照（用于“继续刷题”） */
export interface PracticeSession {
  mode: PracticeMode;
  questionIds: number[];
  index: number;
  savedAt: number;
}

export type PracticeMode =
  | 'sequential'
  | 'random'
  | 'single'
  | 'multi'
  | 'judge'
  | 'wrong'
  | 'favorite'
  | 'unfinished';

export interface StatsSummary {
  total: number;
  done: number;
  undone: number;
  wrong: number;
  favorites: number;
  totalAttempts: number;
  correctAttempts: number;
  accuracy: number | null;
  days: DayStat[];
}

export interface DayStat {
  date: string;
  attempts: number;
  correct: number;
}

export interface BackupFile {
  format: 'qbank-backup';
  version: 1;
  exportedAt: string;
  progress: Progress[];
  attempts: Attempt[];
  favorites: Favorite[];
  examRecords: ExamRecord[];
  settings: SettingKV[];
}
