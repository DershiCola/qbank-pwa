import { Link } from 'react-router-dom';
import { TopBar } from '../components/TopBar';
import { useApp } from '../context/AppContext';
import { TYPE_COLORS, TYPE_LABELS } from '../lib/quiz';

export function CategoryPage() {
  const { bank } = useApp();
  const counts = bank?.meta.counts ?? { single: 0, multi: 0, judge: 0 };
  const types: Array<{ type: 'single' | 'multi' | 'judge'; count: number }> = [
    { type: 'single', count: counts.single },
    { type: 'multi', count: counts.multi },
    { type: 'judge', count: counts.judge },
  ];
  return (
    <div className="page">
      <TopBar title="题库分类" />
      <div className="card" style={{ padding: '8px 12px' }}>
        {types.map(({ type, count }) => (
          <Link key={type} to={`/practice/${type}`} className="list-row">
            <span className="type-badge" style={{ background: TYPE_COLORS[type] }}>
              {TYPE_LABELS[type]}
            </span>
            <div className="main">
              <div className="title">{TYPE_LABELS[type]}</div>
              <div className="sub">顺序练习全部题目</div>
            </div>
            <span className="muted" style={{ fontWeight: 600 }}>
              {count} 题
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
