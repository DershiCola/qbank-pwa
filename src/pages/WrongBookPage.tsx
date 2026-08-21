import { Link, useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { TopBar } from '../components/TopBar';
import { db } from '../db/db';
import { useLiveQuery } from '../hooks';
import { TYPE_COLORS, TYPE_LABELS } from '../lib/quiz';
import type { Progress, Question } from '../types';

export function WrongBookPage() {
  const navigate = useNavigate();

  const rows = useLiveQuery(async () => {
    const [progress, questions] = await Promise.all([db.progress.toArray(), db.questions.toArray()]);
    const qmap = new Map<number, Question>(questions.map((q) => [q.id, q]));
    return progress
      .filter((p) => p.wrong > 0)
      .map((p) => ({ p, q: qmap.get(p.questionId) }))
      .filter((x): x is { p: Progress; q: Question } => Boolean(x.q))
      .sort((a, b) => a.p.questionId - b.p.questionId);
  }, []);

  const remove = async (id: number) => {
    await db.progress.delete(id);
    await db.attempts.where('questionId').equals(id).delete();
  };

  return (
    <div className="page with-bottom-nav">
      <TopBar title="错题本" back={false} />
      <div className="action-row" style={{ marginBottom: 12 }}>
        <button className="btn primary block" disabled={!rows || rows.length === 0} onClick={() => navigate('/practice/wrong')}>
          错题重练（{rows?.length ?? 0} 题）
        </button>
      </div>
      {!rows || rows.length === 0 ? (
        <div className="card empty-state">
          <p>还没有错题 🎉</p>
          <p className="small muted" style={{ marginTop: 8 }}>
            做错的题会自动进入错题本
          </p>
        </div>
      ) : (
        <div className="card" style={{ padding: '4px 12px' }}>
          {rows.map(({ p, q }) => (
            <div key={p.questionId} className="list-row">
              <span className="type-badge" style={{ background: TYPE_COLORS[q.type] }}>
                {TYPE_LABELS[q.type]}
              </span>
              <div className="main">
                <div className="title">#{q.number} {q.question.split('\n')[0]}</div>
                <div className="sub">
                  作答 {p.attempts} 次 · 错 {p.wrong} 次 · 最近{p.lastResult === 'correct' ? '已答对' : '仍答错'}
                </div>
              </div>
              <button className="btn plain" style={{ minHeight: 36, padding: '4px 10px', fontSize: 13 }} onClick={() => void remove(p.questionId)}>
                移除
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="action-row" style={{ marginTop: 14 }}>
        <Link className="btn plain block" to="/">
          返回首页
        </Link>
      </div>
      <BottomNav />
    </div>
  );
}
