import { Link, useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { TopBar } from '../components/TopBar';
import { db, toggleFavorite } from '../db/db';
import { useLiveQuery } from '../hooks';
import { useToast } from '../components/Toast';
import { TYPE_COLORS, TYPE_LABELS } from '../lib/quiz';
import type { Question } from '../types';

export function FavoritesPage() {
  const navigate = useNavigate();
  const toast = useToast();

  const rows = useLiveQuery(async () => {
    const [favs, questions] = await Promise.all([db.favorites.toArray(), db.questions.toArray()]);
    const qmap = new Map<number, Question>(questions.map((q) => [q.id, q]));
    return favs
      .map((f) => qmap.get(f.questionId))
      .filter((q): q is Question => Boolean(q))
      .sort((a, b) => a.id - b.id);
  }, []);

  return (
    <div className="page with-bottom-nav">
      <TopBar title="收藏题" back={false} />
      <div className="action-row" style={{ marginBottom: 12 }}>
        <button className="btn primary block" disabled={!rows || rows.length === 0} onClick={() => navigate('/practice/favorite')}>
          刷收藏题（{rows?.length ?? 0} 题）
        </button>
      </div>
      {!rows || rows.length === 0 ? (
        <div className="card empty-state">
          <p>还没有收藏 ⭐</p>
          <p className="small muted" style={{ marginTop: 8 }}>
            刷题时点右上角 ☆ 即可收藏
          </p>
        </div>
      ) : (
        <div className="card" style={{ padding: '4px 12px' }}>
          {rows.map((q) => (
            <div key={q.id} className="list-row">
              <span className="type-badge" style={{ background: TYPE_COLORS[q.type] }}>
                {TYPE_LABELS[q.type]}
              </span>
              <div className="main">
                <div className="title">#{q.number} {q.question.split('\n')[0]}</div>
                <div className="sub">收藏题</div>
              </div>
              <button
                className="btn plain"
                style={{ minHeight: 36, padding: '4px 10px', fontSize: 13 }}
                onClick={() => {
                  void toggleFavorite(q.id);
                  toast('已取消收藏');
                }}
              >
                取消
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
