import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { useApp } from '../context/AppContext';
import { getSetting } from '../db/db';
import { useStats } from '../hooks/useStats';
import type { PracticeSession } from '../types';

function pct(v: number | null | undefined): string {
  return v == null ? '—' : `${Math.round(v * 100)}%`;
}

export function HomePage() {
  const { bank } = useApp();
  const stats = useStats(bank?.meta.total ?? 1500);
  const navigate = useNavigate();
  const [session, setSession] = useState<PracticeSession | null>(null);

  useEffect(() => {
    void getSetting<PracticeSession>('lastSession').then((s) => {
      if (s && s.questionIds.length > 0) setSession(s);
    });
  }, []);

  const entries: Array<{ to: string; t: string; d: string }> = [
    { to: '/practice/sequential', t: '顺序刷题', d: '从第 1 题开始' },
    { to: '/practice/random', t: '随机刷题', d: '打乱顺序练习' },
    { to: '/category', t: '题库分类', d: '按题型练习' },
    { to: '/practice/unfinished', t: '未做题', d: '只练没做过的' },
    { to: '/wrong', t: '错题本', d: '只练错过的题' },
    { to: '/favorites', t: '收藏题', d: '只看收藏的题' },
    { to: '/exam', t: '模拟考试', d: '150 题 · 100 分' },
    { to: '/stats', t: '刷题统计', d: '进度与正确率' },
  ];

  return (
    <div className="page with-bottom-nav">
      <header style={{ marginBottom: 14 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700 }}>产改知识题库</h1>
        <p className="muted small">{bank?.meta.title}</p>
      </header>

      <div className="stat-grid">
        <div className="stat hl">
          <div className="num">{stats?.total ?? '…'}</div>
          <div className="lbl">总题数</div>
        </div>
        <div className="stat">
          <div className="num">{stats?.done ?? '…'}</div>
          <div className="lbl">已做</div>
        </div>
        <div className="stat">
          <div className="num">{stats?.undone ?? '…'}</div>
          <div className="lbl">未做</div>
        </div>
        <div className="stat">
          <div className="num" style={{ color: 'var(--wrong)' }}>
            {stats?.wrong ?? '…'}
          </div>
          <div className="lbl">错题</div>
        </div>
        <div className="stat">
          <div className="num" style={{ color: '#b45309' }}>
            {stats?.favorites ?? '…'}
          </div>
          <div className="lbl">收藏</div>
        </div>
        <div className="stat">
          <div className="num" style={{ color: 'var(--correct)' }}>
            {pct(stats?.accuracy)}
          </div>
          <div className="lbl">正确率</div>
        </div>
      </div>

      {session && (
        <button
          className="btn primary block"
          style={{ marginBottom: 10 }}
          onClick={() => navigate(`/practice/${session.mode}`)}
        >
          继续刷题 · 上次到第 {session.index + 1} 题
        </button>
      )}

      <div className="section-title">开始刷题</div>
      <div className="entry-grid">
        {entries.map((e) => (
          <Link key={e.to} to={e.to} className="entry">
            <span className="t">{e.t}</span>
            <span className="d">{e.d}</span>
          </Link>
        ))}
      </div>

      <BottomNav />
    </div>
  );
}
