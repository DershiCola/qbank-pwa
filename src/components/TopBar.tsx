import { useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';

interface TopBarProps {
  title: string;
  back?: boolean;
  right?: ReactNode;
}

export function TopBar({ title, back = true, right }: TopBarProps) {
  const navigate = useNavigate();
  return (
    <header className="topbar">
      {back && (
        <button className="icon-btn" aria-label="返回" onClick={() => navigate(-1)}>
          ‹
        </button>
      )}
      <h1>{title}</h1>
      {right ?? <span className="spacer" />}
    </header>
  );
}
