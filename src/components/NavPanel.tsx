import { useMemo } from 'react';

interface NavPanelProps {
  ids: number[];
  current: number;
  /** practice 模式：true=做对 false=做错 undefined=未做；exam 模式：true=已答 */
  stateOf: (id: number) => boolean | undefined;
  onJump: (index: number) => void;
  /** 状态着色方式 */
  variant?: 'practice' | 'exam';
}

export function NavPanel({ ids, current, stateOf, onJump, variant = 'practice' }: NavPanelProps) {
  const cells = useMemo(
    () =>
      ids.map((id, i) => {
        const st = stateOf(id);
        let cls = 'nav-cell';
        if (i === current) cls += ' current';
        else if (variant === 'exam' && st === true) cls += ' done';
        else if (variant === 'practice' && st === true) cls += ' done-correct';
        else if (variant === 'practice' && st === false) cls += ' done-wrong';
        return (
          <button key={id} className={cls} onClick={() => onJump(i)}>
            {i + 1}
          </button>
        );
      }),
    [ids, current, stateOf, variant],
  );
  return <div className="nav-grid">{cells}</div>;
}
