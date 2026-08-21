import type { Question } from '../types';
import { TYPE_COLORS, TYPE_LABELS } from '../lib/quiz';

interface QuestionViewProps {
  q: Question;
  /** 当前所选（练习/考试进行中） */
  selected: string[];
  onSelect: (keys: string[]) => void;
  /** 提交后揭示对错（未提交时为 null，不显示答案） */
  revealed?: boolean;
  disabled?: boolean;
}

export function QuestionView({ q, selected, onSelect, revealed = false, disabled = false }: QuestionViewProps) {
  const isJudged = revealed;

  const optionState = (key: string): '' | 'selected' | 'correct-mark' | 'wrong-mark' => {
    if (!isJudged) return selected.includes(key) ? 'selected' : '';
    const std = q.answer;
    const inStd = std.includes(key);
    const inUser = selected.includes(key);
    if (inStd) return 'correct-mark';
    if (inUser) return 'wrong-mark';
    return '';
  };

  const handleOption = (key: string) => {
    if (disabled) return;
    if (q.type === 'multi') {
      onSelect(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
    } else {
      onSelect(selected[0] === key ? [] : [key]);
    }
  };

  const handleJudge = (val: '正确' | '错误') => {
    if (disabled) return;
    onSelect(selected[0] === val ? [] : [val]);
  };

  const judgeState = (val: string): '' | 'selected' | 'marked-correct' | 'marked-wrong' => {
    if (!isJudged) return selected[0] === val ? 'selected' : '';
    if (q.answer[0] === val) return 'marked-correct';
    if (selected[0] === val) return 'marked-wrong';
    return '';
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <span className="type-badge" style={{ background: TYPE_COLORS[q.type] }}>
          {TYPE_LABELS[q.type]}
        </span>
        <span className="muted small">分值 {q.score} 分</span>
      </div>
      <p className="question-stem">{q.question}</p>

      {q.type === 'judge' ? (
        <div className="judge-row" style={{ marginTop: 16 }}>
          <button
            className={`judge-btn ${judgeState('正确')}`}
            disabled={disabled}
            onClick={() => handleJudge('正确')}
          >
            正确
          </button>
          <button
            className={`judge-btn ${judgeState('错误')}`}
            disabled={disabled}
            onClick={() => handleJudge('错误')}
          >
            错误
          </button>
        </div>
      ) : (
        <div style={{ marginTop: 16 }}>
          {q.options.map((o) => (
            <button
              key={o.key}
              className={`option ${optionState(o.key)}`}
              disabled={disabled}
              onClick={() => handleOption(o.key)}
            >
              <span className="key">{o.key}</span>
              <span className="txt">{o.text}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
