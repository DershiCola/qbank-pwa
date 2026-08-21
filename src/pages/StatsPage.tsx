import { BottomNav } from '../components/BottomNav';
import { TopBar } from '../components/TopBar';
import { useApp } from '../context/AppContext';
import { useStats } from '../hooks';

function pct(v: number | null | undefined): string {
  return v == null ? '—' : `${Math.round(v * 100)}%`;
}

export function StatsPage() {
  const { bank } = useApp();
  const stats = useStats(bank?.meta.total ?? 1500);
  const days = stats?.days ?? [];
  const maxAttempts = Math.max(1, ...days.map((d) => d.attempts));

  return (
    <div className="page with-bottom-nav">
      <TopBar title="刷题统计" back={false} />
      <div className="card">
        <h3 style={{ marginBottom: 8 }}>总体情况</h3>
        <table className="kv-table">
          <tbody>
            <tr><td>总题数</td><td>{stats?.total ?? '…'}</td></tr>
            <tr><td>已做</td><td>{stats?.done ?? '…'}</td></tr>
            <tr><td>未做</td><td>{stats?.undone ?? '…'}</td></tr>
            <tr><td>累计作答</td><td>{stats?.totalAttempts ?? '…'} 次</td></tr>
            <tr><td>答对</td><td style={{ color: 'var(--correct)' }}>{stats?.correctAttempts ?? '…'}</td></tr>
            <tr><td>答错</td><td style={{ color: 'var(--wrong)' }}>{(stats?.totalAttempts ?? 0) - (stats?.correctAttempts ?? 0)}</td></tr>
            <tr><td>总体正确率</td><td>{pct(stats?.accuracy)}</td></tr>
            <tr><td>错题</td><td>{stats?.wrong ?? '…'}</td></tr>
            <tr><td>收藏</td><td>{stats?.favorites ?? '…'}</td></tr>
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 4 }}>最近 7 天</h3>
        <p className="muted small" style={{ marginBottom: 8 }}>柱高 = 作答数，底部数字 = 正确率</p>
        <div className="bar-chart">
          {days.map((d) => {
            const dayPct = d.attempts > 0 ? Math.round((d.correct / d.attempts) * 100) : null;
            return (
              <div key={d.date} className="bar-col">
                <div
                  className="bar"
                  style={{
                    height: `${Math.max(2, Math.round((d.attempts / maxAttempts) * 100))}%`,
                    opacity: d.attempts === 0 ? 0.2 : 1,
                  }}
                  title={`${d.date.slice(5)}：${d.attempts} 题`}
                />
                <span className="cap">{dayPct == null ? '—' : `${dayPct}%`}</span>
                <span className="cap">{d.date.slice(5)}</span>
              </div>
            );
          })}
        </div>
      </div>
      <BottomNav />
    </div>
  );
}
