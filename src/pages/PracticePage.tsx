import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { NavPanel } from '../components/NavPanel';
import { QuestionView } from '../components/QuestionView';
import { TopBar } from '../components/TopBar';
import { useToast } from '../components/Toast';
import { useApp } from '../context/AppContext';
import { db, getSetting, recordAnswer, setSetting, toggleFavorite } from '../db/db';
import { useFavorite, useLiveQuery } from '../hooks';
import { formatAnswer, formatUserAnswer, gradeAnswer, MODE_LABELS } from '../lib/quiz';
import { shuffle } from '../lib/random';
import type { AnswerResult, PracticeMode, PracticeSession, Question } from '../types';

const sameIds = (a: number[], b: number[]): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

export function PracticePage() {
  const { mode = 'sequential' } = useParams<{ mode: string }>();
  const m = mode as PracticeMode;
  const { bank } = useApp();
  const navigate = useNavigate();
  const toast = useToast();

  const [ids, setIds] = useState<number[] | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Map<number, AnswerResult>>(new Map());
  const [selections, setSelections] = useState<Map<number, string[]>>(new Map());
  const [showNav, setShowNav] = useState(false);
  const [resumed, setResumed] = useState(false);

  const qById = useMemo(() => {
    const map = new Map<number, Question>();
    for (const q of bank?.questions ?? []) map.set(q.id, q);
    return map;
  }, [bank]);

  // 会话内进度（DB 实时）
  const progressMap = useLiveQuery(
    async () => new Map((await db.progress.toArray()).map((r) => [r.questionId, r.lastResult] as const)),
    [],
  );

  // 构建题目列表 + 恢复上次会话
  useEffect(() => {
    let alive = true;
    void (async () => {
      const qs = bank?.questions ?? [];
      let list: number[];
      switch (m) {
        case 'sequential':
          list = qs.map((q) => q.id);
          break;
        case 'random':
          list = shuffle(qs.map((q) => q.id));
          break;
        case 'single':
        case 'multi':
        case 'judge':
          list = qs.filter((q) => q.type === m).map((q) => q.id);
          break;
        case 'wrong': {
          const rows = await db.progress.filter((p) => p.wrong > 0).toArray();
          list = rows.map((r) => r.questionId).sort((a, b) => a - b);
          break;
        }
        case 'favorite': {
          const rows = await db.favorites.toArray();
          list = rows.map((r) => r.questionId).sort((a, b) => a - b);
          break;
        }
        case 'unfinished': {
          const done = new Set((await db.progress.toArray()).map((r) => r.questionId));
          list = qs.filter((q) => !done.has(q.id)).map((q) => q.id);
          break;
        }
        default:
          list = [];
      }
      if (!alive) return;
      setIds(list);
      const last = await getSetting<PracticeSession>('lastSession');
      if (last && last.mode === m && sameIds(last.questionIds, list) && last.index > 0) {
        setIndex(Math.min(last.index, Math.max(0, list.length - 1)));
        setResumed(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [m, bank]);

  // 持久化会话位置
  useEffect(() => {
    if (!ids || ids.length === 0) return;
    void setSetting('lastSession', { mode: m, questionIds: ids, index, savedAt: Date.now() } satisfies PracticeSession);
  }, [ids, index, m]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [index]);

  const current: Question | undefined = ids ? qById.get(ids[index] ?? -1) : undefined;
  const selected = current ? (selections.get(current.id) ?? []) : [];
  const revealed = current ? results.has(current.id) : false;
  const isFavorite = useFavorite(current?.id ?? -1);

  const setSelection = useCallback((keys: string[]) => {
    if (!current) return;
    setSelections((prev) => new Map(prev).set(current.id, keys));
  }, [current]);

  const submit = useCallback(async () => {
    if (!current || !ids) return;
    const sel = selections.get(current.id) ?? [];
    if (sel.length === 0) {
      toast('请先选择答案');
      return;
    }
    const correct = gradeAnswer(current, sel) === 'correct';
    await recordAnswer(current.id, sel, correct);
    setResults((prev) => new Map(prev).set(current.id, correct ? 'correct' : 'wrong'));
  }, [current, ids, selections, toast]);

  const onFavorite = useCallback(async () => {
    if (!current) return;
    const nowFav = await toggleFavorite(current.id);
    toast(nowFav ? '已加入收藏' : '已取消收藏');
  }, [current, toast]);

  const stateOf = useCallback(
    (id: number): boolean | undefined => {
      const r = results.get(id);
      if (r) return r === 'correct';
      const p = progressMap?.get(id);
      if (!p) return undefined;
      return p === 'correct';
    },
    [results, progressMap],
  );

  if (!ids) {
    return (
      <div className="page center-screen">
        <div className="spinner" />
        <p className="muted">正在准备题目…</p>
      </div>
    );
  }

  if (ids.length === 0) {
    return (
      <div className="page">
        <TopBar title={MODE_LABELS[m] ?? '刷题'} />
        <div className="card empty-state">
          <p>这里暂时没有题目 🎉</p>
          <p className="small muted" style={{ marginTop: 8 }}>
            {m === 'wrong' && '还没有做错的题，去刷几题吧。'}
            {m === 'favorite' && '还没有收藏的题。'}
            {m === 'unfinished' && '所有题都做过了！'}
          </p>
          <Link className="btn primary block" to="/" style={{ marginTop: 16 }}>
            返回首页
          </Link>
        </div>
      </div>
    );
  }

  const total = ids.length;
  const answeredInSession = results.size;
  const progressPct = Math.round((answeredInSession / total) * 100);

  return (
    <div className="page">
      <TopBar
        title={MODE_LABELS[m] ?? '刷题'}
        right={
          <button className="icon-btn" aria-label="题目导航" onClick={() => setShowNav((v) => !v)}>
            ☰
          </button>
        }
      />
      <div>
        <div className="card" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span className="muted small">
              第 {index + 1} / {total} 题
            </span>
            <span className="muted small">
              本组已答 {answeredInSession} 题 · {progressPct}%
            </span>
          </div>
          <div
            style={{
              height: 4,
              background: 'var(--line)',
              borderRadius: 2,
              overflow: 'hidden',
            }}
          >
            <div
              style={{ height: '100%', width: `${progressPct}%`, background: 'var(--primary)', transition: 'width .2s' }}
            />
          </div>
          {resumed && index > 0 && (
            <p className="muted small" style={{ marginTop: 6 }}>
              已恢复上次进度
            </p>
          )}
        </div>

        {showNav && (
          <NavPanel ids={ids} current={index} stateOf={stateOf} onJump={(i) => setIndex(i)} />
        )}

        {current && (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <span className="muted small">
                {current.type === 'judge' ? `判断题 #${current.number}` : `${MODE_LABELS[current.type]} #${current.number}`}
              </span>
              <button
                className="icon-btn"
                aria-label={isFavorite ? '取消收藏' : '收藏'}
                style={{ color: isFavorite ? '#b45309' : undefined }}
                onClick={() => void onFavorite()}
              >
                {isFavorite ? '★' : '☆'}
              </button>
            </div>

            <QuestionView q={current} selected={selected} onSelect={setSelection} revealed={revealed} disabled={revealed} />

            {revealed ? (
              <div>
                <div className={`result-banner ${results.get(current.id) === 'correct' ? 'correct' : 'wrong'}`}>
                  {results.get(current.id) === 'correct' ? '✓ 回答正确' : '✗ 回答错误'}
                </div>
                <div className="explanation-box">
                  <div>
                    <span className="lbl">你的答案：</span>
                    {formatUserAnswer(current, selected)}
                  </div>
                  <div>
                    <span className="lbl">正确答案：</span>
                    {formatAnswer(current)}
                  </div>
                </div>
                <div className="explanation-box">
                  <span className="lbl">解析</span>
                  {current.explanation || '（本题无解析）'}
                </div>
              </div>
            ) : (
              <div className="action-row">
                <button className="btn primary block" onClick={() => void submit()}>
                  提交答案
                </button>
              </div>
            )}

            <div className="action-row">
              <button
                className="btn plain"
                disabled={index === 0}
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
              >
                ← 上一题
              </button>
              <button
                className="btn soft"
                disabled={index >= total - 1}
                onClick={() => setIndex((i) => Math.min(total - 1, i + 1))}
              >
                下一题 →
              </button>
            </div>
          </div>
        )}

        {showNav && (
          <div className="action-row" style={{ marginBottom: 20 }}>
            <button className="btn plain block" onClick={() => setShowNav(false)}>
              收起导航
            </button>
            <button className="btn soft block" onClick={() => navigate('/')}>
              结束练习
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
