import { NavLink } from 'react-router-dom';

const TABS = [
  { to: '/', ico: '▦', label: '首页' },
  { to: '/wrong', ico: '✕', label: '错题' },
  { to: '/favorites', ico: '★', label: '收藏' },
  { to: '/stats', ico: '◔', label: '统计' },
  { to: '/settings', ico: '⚙', label: '设置' },
];

export function BottomNav() {
  return (
    <nav className="bottom-nav">
      {TABS.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.to === '/'}
          className={({ isActive }) => (isActive ? 'active' : undefined)}
        >
          <span className="ico">{t.ico}</span>
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}
