import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { NavPanel } from '../components/NavPanel';
import { QuestionView } from '../components/QuestionView';
import { TopBar } from '../components/TopBar';
import { useApp } from '../context/AppContext';
import { db, deleteSetting, getSetting, setSetting } from '../db/db';
import { buildExamPaper, examDurationSeconds, formatCountdown, paperToOrderedList, remainingSeconds, scoreExam } from '../lib/exam';
import { TYPE_LABELS } from '../lib/quiz';
import type { ExamDraft, ExamPaper, Question } from '../types';

const DRAFT_KEY = 'examDraft';

export function ExamPage() {
  const { bank } = useApp();
  const navigate = useNavigate();
  const config = bank!.exam;

  const [phase, setPhase] = useState<'intro' | 'running'>('intro');
  const [paper, setPaper] = useState<ExamPaper | null>(null);
  const [answers, setAnswers] = useState<Record<number, string[]>>({});
  const [deadline, setDeadline] = useState(0);
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [showNav, setShowNav] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [draft, setDraft] = useState<ExamDraft | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);

  const paperRef = useRef<ExamPaper | null>(null);
  const answersRef = useRef(answers);
  const startedAtRef = useRef(0);
  const indexRef = useRef(0);
  const deadlineRef = useRef(0);
  const submittingRef = useRef(false);
  answersRef.current = answers;
  indexRef.current = index;
  deadlineRef.current = deadline;

  const ordered: Question[] = useMemo(() => (paper ? paperToOrderedList(paper) : []), [paper]);

  const beginExam = useCallback(
    (p: ExamPaper, resume?: { startedAt: number; deadline: number; answers: Record<number, string[]>; index: number }) => {
      const start = resume?.startedAt ?? Date.now();
      const end = resume?.deadline ?? start + examDurationSeconds(config) * 1000;
      paperRef.current = p;
      startedAtRef.current = start;
      setPaper(p);
      setDeadline(end);
      setAnswers(resume?.answers ?? {});
      setIndex(resume?.index ?? 0);
      setPhase('running');
    },
    [config],
  );

  const submit = useCallback(
    async (auto: boolean) => {
      const p = paperRef.current;
      if (!p || submittingRef.current) return;
      submittingRef.current = true;
      const rec = scoreExam(p, answersRef.current, startedAtRef.current, Date.now(), config.totalScore, auto);
      const id = await db.examRecords.add(rec);
      await deleteSetting(DRAFT_KEY);
      navigate(`/exam/result/${id}`, { replace: true });
    },
    [config, navigate],
  );
  const submitRef = useRef(submit);
  submitRef.current = submit;

  // 倒计时
  useEffect(() => {
    if (phase !== 'running') return;
    const tick = () => {
      const r = remainingSeconds(deadlineRef.current);
      setRemaining(r);
      if (r <= 0) void submitRef.current(true);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  // 保存草稿（可中断恢复）
  useEffect(() => {
    if (phase !== 'running' || !paper) return;
    const draftData: ExamDraft = {
      startedAt: startedAtRef.current,
      deadline: deadlineRef.current,
      paper,
      answers,
      index: indexRef.current,
    };
    void setSetting(DRAFT_KEY, draftData);
  }, [phase, paper, answers, index]);

  // 读取草稿
  useEffect(() => {
    void getSetting<ExamDraft>(DRAFT_KEY).then((d) => {
      setDraft(d ?? null);
      setDraftLoaded(true);
    });
  }, []);

  const startNew = useCallback(() => {
    beginExam(buildExamPaper(bank!.questions, config, Math.random));
  }, [bank, beginExam, config]);

  const resumeDraft = useCallback(() => {
    if (!draft) return;
    beginExam(draft.paper, {
      startedAt: draft.startedAt,
      deadline: draft.deadline,
      answers: draft.answers,
      index: draft.index,
    });
  }, [draft, beginExam]);

  const answeredCount = useMemo(
    () => ordered.filter((q) => (answers[q.id] ?? []).length > 0).length,
    [ordered, answers],
  );

  // ============ 介绍页 ============
  if (phase === 'intro') {
    const sections = [
      { t: '判断题', ...config.judge },
      { t: '单选题', ...config.single },
      { t: '多选题', ...config.multi },
    ];
    return (
      <div className="page">
        <TopBar title="模拟考试" />
        <div className="card">
          <h2 style={{ marginBottom: 8 }}>理论考核 · 模拟考试</h2>
          <p className="muted small">按正式考试结构随机组卷，交卷后自动评分</p>
          <table className="kv-table" style={{ marginTop: 10 }}>
            <tbody>
              {sections.map((s) => (
                <tr key={s.t}>
                  <td>{s.t}</td>
                  <td>
                    {s.count} 题 × {s.score} 分
                  </td>
                </tr>
              ))}
              <tr>
                <td>合计</td>
                <td>
                  {config.total} 题 · {config.totalScore} 分
                </td>
              </tr>
              <tr>
                <td>考试时长</td>
                <td>{config.durationMinutes} 分钟</td>
              </tr>
            </tbody>
          </table>
          <p className="muted small" style={{ marginTop: 8 }}>
            {config.note}
          </p>
          <p className="muted small">{config.durationNote}</p>
        </div>

        {draftLoaded && draft && remainingSeconds(draft.deadline) > 0 && (
          <div className="card" style={{ borderColor: 'var(--primary)' }}>
            <h3>有一场未完成的考试</h3>
            <p className="muted small" style={{ margin: '6px 0' }}>
              已答 {Object.values(draft.answers).filter((a) => a.length > 0).length} / {paperToOrderedList(draft.paper).length} 题 ·
              剩余 {formatCountdown(remainingSeconds(draft.deadline))}
            </p>
            <div className="action-row">
              <button className="btn primary" onClick={resumeDraft}>
                继续考试
              </button>
              <button
                className="btn plain"
                onClick={() => {
                  void deleteSetting(DRAFT_KEY);
                  setDraft(null);
                }}
              >
                放弃
              </button>
            </div>
          </div>
        )}

        <button className="btn primary block" style={{ marginTop: 14 }} onClick={startNew}>
          开始考试（{config.total} 题）
        </button>
        <p className="muted small" style={{ marginTop: 10, textAlign: 'center' }}>
          考试过程中不显示答案；时间到将自动交卷
        </p>
      </div>
    );
  }

  // ============ 考试页 ============
  const current = ordered[index];
  const selected = current ? (answers[current.id] ?? []) : [];
  const warn = remaining <= 300;

  return (
    <div className="page" style={{ paddingBottom: 16 }}>
      <TopBar
        title="模拟考试"
        back={false}
        right={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className={`exam-timer ${warn ? 'warning' : ''}`}>{formatCountdown(remaining)}</span>
            <button className="btn primary" style={{ minHeight: 36, padding: '4px 12px' }} onClick={() => setConfirmOpen(true)}>
              交卷
            </button>
          </div>
        }
      />

      <div className="card" style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="muted small">
            第 {index + 1} / {ordered.length} 题
          </span>
          <button className="icon-btn" onClick={() => setShowNav((v) => !v)}>
            ☰ 题卡
          </button>
        </div>
        <div
          style={{
            height: 4,
            background: 'var(--line)',
            borderRadius: 2,
            overflow: 'hidden',
            marginTop: 8,
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${Math.round((answeredCount / ordered.length) * 100)}%`,
              background: 'var(--primary)',
              transition: 'width .2s',
            }}
          />
        </div>
        <div className="muted small" style={{ marginTop: 6 }}>
          已答 {answeredCount} 题 · 未答 {ordered.length - answeredCount} 题
        </div>
      </div>

      {showNav && (
        <NavPanel
          ids={ordered.map((q) => q.id)}
          current={index}
          variant="exam"
          stateOf={(id) => ((answers[id] ?? []).length > 0 ? true : undefined)}
          onJump={setIndex}
        />
      )}

      {current && (
        <div className="card">
          <span className="muted small">
            {TYPE_LABELS[current.type]} #{current.number}（{current.score} 分）
          </span>
          <QuestionView
            q={current}
            selected={selected}
            onSelect={(keys) => setAnswers((prev) => ({ ...prev, [current.id]: keys }))}
            revealed={false}
          />
          <div className="action-row">
            <button className="btn plain" disabled={index === 0} onClick={() => setIndex((i) => Math.max(0, i - 1))}>
              ← 上一题
            </button>
            <button className="btn soft" disabled={index >= ordered.length - 1} onClick={() => setIndex((i) => Math.min(ordered.length - 1, i + 1))}>
              下一题 →
            </button>
          </div>
          <button className="btn primary block" style={{ marginTop: 10 }} onClick={() => setConfirmOpen(true)}>
            交卷并查看成绩
          </button>
          <button
            className="btn plain block"
            style={{ marginTop: 8 }}
            onClick={() => navigate('/', { replace: true })}
          >
            暂存退出（已答内容自动保存）
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="确认交卷？"
        confirmText={answeredCount === ordered.length ? '交卷' : `还有 ${ordered.length - answeredCount} 题未答，交卷`}
        danger
        onConfirm={() => void submitRef.current(false)}
        onCancel={() => setConfirmOpen(false)}
      >
        已答 {answeredCount} / {ordered.length} 题，未答 {ordered.length - answeredCount} 题。交卷后立即评分，不可修改。
      </ConfirmDialog>
    </div>
  );
}
