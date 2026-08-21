import { Link, useNavigate, useParams } from 'react-router-dom';
import { TopBar } from '../components/TopBar';
import { useApp } from '../context/AppContext';
import { db } from '../db/db';
import { useLiveQuery } from '../hooks';
import { formatCountdown } from '../lib/exam';
import { formatAnswer, formatUserAnswer, TYPE_COLORS, TYPE_LABELS } from '../lib/quiz';
import type { Question } from '../types';

export function ExamResultPage() {
  const { id } = useParams<{ id: string }>();
  const { bank } = useApp();
  const navigate = useNavigate();

  const data = useLiveQuery(async () => {
    const rec = await db.examRecords.get(Number(id));
    if (!rec) return null;
    const qmap = new Map<number, Question>((bank?.questions ?? []).map((q) => [q.id, q]));
    return { rec, qmap };
  }, [id, bank]);

  if (data === undefined) {
    return (
      <div className="page center-screen">
        <div className="spinner" />
      </div>
    );
  }
  if (data === null) {
    return (
      <div className="page">
        <TopBar title="考试结果" />
        <div className="card empty-state">
          <p>未找到该考试记录</p>
          <Link className="btn primary block" to="/exam" style={{ marginTop: 14 }}>
            返回模拟考试
          </Link>
        </div>
      </div>
    );
  }

  const { rec, qmap } = data;
  const wrongList = rec.detail.filter((d) => !d.correct);

  return (
    <div className="page">
      <TopBar title="考试结果" />
      <div className="card" style={{ textAlign: 'center' }}>
        <p className="muted small">最终得分</p>
        <p style={{ fontSize: 44, fontWeight: 800, color: rec.score >= 60 ? 'var(--correct)' : 'var(--wrong)', lineHeight: 1.2 }}>
          {rec.score}
          <span style={{ fontSize: 16, fontWeight: 500, color: 'var(--text-3)' }}> / {rec.fullScore} 分</span>
        </p>
        <p className="muted small">
          {rec.autoSubmitted ? '⏱ 时间到自动交卷' : '已交卷'} · 用时 {formatCountdown(rec.durationSec)}
        </p>
        <div className="stat-grid" style={{ marginTop: 14, marginBottom: 0 }}>
          <div className="stat">
            <div className="num" style={{ color: 'var(--correct)' }}>{rec.correct}</div>
            <div className="lbl">答对</div>
          </div>
          <div className="stat">
            <div className="num" style={{ color: 'var(--wrong)' }}>{rec.wrong}</div>
            <div className="lbl">答错</div>
          </div>
          <div className="stat">
            <div className="num">{rec.unanswered}</div>
            <div className="lbl">未答</div>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 8 }}>各题型统计</h3>
        <table className="kv-table">
          <tbody>
            {(Object.keys(rec.perType) as Array<keyof typeof rec.perType>).map((t) => {
              const st = rec.perType[t];
              return (
                <tr key={t}>
                  <td>{TYPE_LABELS[t]}</td>
                  <td>
                    对 {st.correct} / 错 {st.wrong} / 未答 {st.unanswered} · 得 {st.score} 分
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {wrongList.length > 0 && (
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>错题回顾（{wrongList.length} 题）</h3>
          {wrongList.map((d) => {
            const q = qmap.get(d.questionId);
            if (!q) return null;
            return (
              <div key={d.questionId} style={{ borderBottom: '1px solid var(--line)', padding: '10px 0' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                  <span className="type-badge" style={{ background: TYPE_COLORS[q.type] }}>
                    {TYPE_LABELS[q.type]} #{q.number}
                  </span>
                  {d.unanswered && <span className="pill">未作答</span>}
                </div>
                <p style={{ fontWeight: 500, marginBottom: 6 }}>{q.question.split('\n')[0]}</p>
                <div className="small">
                  <div>
                    <span className="muted">你的答案：</span>
                    <span style={{ color: d.unanswered ? 'var(--text-3)' : 'var(--wrong)' }}>
                      {formatUserAnswer(q, d.userAnswer)}
                    </span>
                  </div>
                  <div>
                    <span className="muted">正确答案：</span>
                    <span style={{ color: 'var(--correct)' }}>{formatAnswer(q)}</span>
                  </div>
                </div>
                <div className="explanation-box small" style={{ marginBottom: 0 }}>
                  <span className="lbl">解析</span>
                  {q.explanation}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="action-row">
        <button className="btn primary block" onClick={() => navigate('/exam', { replace: true })}>
          再考一次
        </button>
        <Link className="btn plain block" to="/">
          返回首页
        </Link>
      </div>
    </div>
  );
}
