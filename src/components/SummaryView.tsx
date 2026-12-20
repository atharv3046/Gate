import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  computeSessionSummary,
  formatCorrectAnswer,
  formatThirdsDecimal,
  formatThirdsFraction,
  formatThirdsSigned,
  formatUserAnswer,
} from '../lib/scoring';
import type { EvaluationResult, Question, QuestionType, QuizSessionConfig, UserAnswer } from '../types';
import { DiagramFigure } from './DiagramFigure';
import { MathText } from './MathText';

interface SummaryViewProps {
  session: QuizSessionConfig;
  responses: Record<string, UserAnswer>;
  evaluations: Record<string, EvaluationResult>;
  onRestart: () => void;
  onRetryWrong: (wrongQuestions: Question[]) => void;
  onBackHome: () => void;
}

type ReviewFilter = 'ALL' | 'wrong' | 'correct' | 'skipped';

export function SummaryView({
  session,
  responses,
  evaluations,
  onRestart,
  onRetryWrong,
  onBackHome,
}: SummaryViewProps) {
  const [filter, setFilter] = useState<ReviewFilter>('ALL');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    for (const q of session.questions) {
      if (evaluations[q.id]?.status === 'wrong') {
        initial.add(q.id);
      }
    }
    return initial;
  });

  const summary = useMemo(
    () => computeSessionSummary(session.questions, evaluations),
    [session.questions, evaluations]
  );

  const wrongQuestions = useMemo(
    () => session.questions.filter((q) => evaluations[q.id]?.status === 'wrong'),
    [session.questions, evaluations]
  );

  const reviewItems = useMemo(() => {
    return session.questions
      .map((q, idx) => ({
        q,
        idx,
        ev: evaluations[q.id],
        status: evaluations[q.id]?.status ?? 'skipped',
      }))
      .filter((item) => (filter === 'ALL' ? true : item.status === filter));
  }, [session.questions, evaluations, filter]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const scorePct =
    summary.maxThirds > 0 ? Math.max(0, Math.round((summary.scoreThirds / summary.maxThirds) * 100)) : 0;

  return (
    <main className="container">
      <div className="summary-header-row">
        <div>
          <h1 className="summary-page-title">Session Summary</h1>
          <div style={{ color: 'var(--ink-muted)', fontSize: 13.5, marginTop: 3 }}>
            {session.title} · {session.subtitle}
          </div>
        </div>
        <button type="button" className="btn btn-sm" onClick={onBackHome}>
          <ArrowLeft size={14} /> <span className="hide-sm">Choose Another Set</span>
          <span className="show-sm">Archive</span>
        </button>
      </div>

      {/* Scorecard Hero */}
      <section className="summary-hero" aria-label="Final score summary">
        <div className="score-big">
          <div className="score-big-num">
            {formatThirdsDecimal(summary.scoreThirds)}
            <span className="score-big-denom"> / {formatThirdsDecimal(summary.maxThirds)}</span>
          </div>
          <div className="score-big-sub">
            Exact: {formatThirdsFraction(summary.scoreThirds)} marks ({scorePct}% of total)
          </div>
        </div>

        <div className="summary-kpis">
          <div className="kpi-item">
            <span className="kpi-label">Accuracy</span>
            <span className="kpi-val">{summary.accuracyPct}%</span>
          </div>
          <div className="kpi-item">
            <span className="kpi-label">Correct</span>
            <span className="kpi-val teal">{summary.correct}</span>
          </div>
          <div className="kpi-item">
            <span className="kpi-label">Wrong</span>
            <span className="kpi-val crimson">{summary.wrong}</span>
          </div>
          <div className="kpi-item">
            <span className="kpi-label">Negative</span>
            <span className="kpi-val crimson">{formatThirdsFraction(summary.penaltyThirds)}</span>
          </div>
        </div>

        <div className="summary-actions">
          {wrongQuestions.length > 0 && (
            <button
              type="button"
              className="btn btn-teal btn-sm"
              onClick={() => onRetryWrong(wrongQuestions)}
            >
              <RotateCcw size={13} /> Retry Wrong ({wrongQuestions.length})
            </button>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={onRestart}>
            <RotateCcw size={13} /> Restart Set
          </button>
          <button type="button" className="btn btn-sm" onClick={onBackHome}>
            Back to Archive
          </button>
        </div>
      </section>

      {/* Breakdown tables */}
      <section className="summary-grid-2">
        <div className="panel">
          <h3>By Question Type</h3>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th className="num">Right</th>
                  <th className="num">Wrong</th>
                  <th className="num">Skip</th>
                  <th className="num">Penalty</th>
                  <th className="num">Score</th>
                </tr>
              </thead>
              <tbody>
                {(['MCQ', 'MSQ', 'NAT'] as QuestionType[]).map((type) => {
                  const b = summary.byType[type];
                  return (
                    <tr key={type}>
                      <td>
                        <span className={`chip chip-${type.toLowerCase()}`}>{type}</span>
                      </td>
                      <td className="num" style={{ color: 'var(--teal)' }}>
                        {b.correct}
                      </td>
                      <td className="num" style={{ color: b.wrong > 0 ? 'var(--crimson)' : undefined }}>
                        {b.wrong}
                      </td>
                      <td className="num">{b.skipped}</td>
                      <td className="num" style={{ color: b.penaltyThirds < 0 ? 'var(--crimson)' : undefined }}>
                        {formatThirdsFraction(b.penaltyThirds)}
                      </td>
                      <td className="num" style={{ fontWeight: 700 }}>
                        {formatThirdsDecimal(b.scoreThirds)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <h3>By Subject</h3>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th className="num">Correct</th>
                  <th style={{ paddingLeft: 12, width: '28%' }}>Accuracy</th>
                  <th className="num">Marks</th>
                </tr>
              </thead>
              <tbody>
                {summary.bySubject.map((sub) => (
                  <tr key={sub.label}>
                    <td style={{ fontWeight: 500 }}>{sub.label}</td>
                    <td className="num">
                      {sub.correct}/{sub.total}
                    </td>
                    <td style={{ paddingLeft: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div className="bar-track">
                          <div className="bar-fill" style={{ width: `${sub.accuracyPct}%` }} />
                        </div>
                        <span className="mono" style={{ fontSize: 11.5, width: 34, textAlign: 'right' }}>
                          {sub.accuracyPct}%
                        </span>
                      </div>
                    </td>
                    <td className="num" style={{ fontWeight: 600 }}>
                      {formatThirdsDecimal(sub.scoreThirds)}/{formatThirdsDecimal(sub.maxThirds)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Question Review */}
      <section className="section">
        <div className="section-header" style={{ flexWrap: 'wrap' }}>
          <h2>Question Review</h2>
          <div className="tab-row" role="tablist" aria-label="Filter review items">
            {(
              [
                ['ALL', `All (${summary.total})`],
                ['wrong', `Wrong (${summary.wrong})`],
                ['correct', `Correct (${summary.correct})`],
                ['skipped', `Skipped (${summary.skipped})`],
              ] as [ReviewFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={`tab-btn ${filter === key ? 'active' : ''}`.trim()}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="review-list">
          {reviewItems.length === 0 ? (
            <div className="panel" style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
              No questions in this filter category.
            </div>
          ) : (
            reviewItems.map(({ q, idx, ev, status }) => {
              const isOpen = expandedIds.has(q.id);
              const scoreText = ev ? formatThirdsSigned(ev.scoreThirds) : '0.00';
              return (
                <div key={q.id} className="review-item">
                  <button
                    type="button"
                    className="review-head"
                    aria-expanded={isOpen}
                    onClick={() => toggleExpand(q.id)}
                  >
                    <div className="review-head-left">
                      <span className="mono" style={{ fontWeight: 700, color: 'var(--ink-muted)' }}>
                        Q{idx + 1}
                      </span>
                      <span className="qid-tag">{q.id}</span>
                      <span className={`chip chip-${q.type.toLowerCase()}`}>{q.type}</span>
                      <span style={{ fontWeight: 500, fontSize: 13.5 }}>{q.subject}</span>
                      <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>· {q.topic}</span>
                    </div>
                    <div className="review-head-right">
                      <span
                        className={`chip ${
                          status === 'correct'
                            ? 'chip-correct'
                            : status === 'wrong'
                              ? 'chip-wrong'
                              : ''
                        }`}
                      >
                        {status === 'correct'
                          ? 'Correct'
                          : status === 'wrong'
                            ? 'Wrong'
                            : 'Skipped'}
                      </span>
                      <span style={{ minWidth: 50, textAlign: 'right', fontWeight: 700 }}>
                        {scoreText}
                      </span>
                      {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="review-body">
                      {!q.questionImage && <MathText content={q.question} />}
                      {q.questionImage && (
                        <DiagramFigure diagram={q.questionImage} variant="question" />
                      )}
                      {q.diagram && <DiagramFigure diagram={q.diagram} />}

                      <div className="review-answer-compare">
                        <span>
                          Your answer:{' '}
                          <strong
                            className="mono"
                            style={{
                              color:
                                status === 'correct'
                                  ? 'var(--teal)'
                                  : status === 'wrong'
                                    ? 'var(--crimson)'
                                    : 'var(--ink-muted)',
                            }}
                          >
                            {formatUserAnswer(responses[q.id])}
                          </strong>
                        </span>
                        <span>
                          Correct answer:{' '}
                          <strong className="mono" style={{ color: 'var(--teal)' }}>
                            {formatCorrectAnswer(q)}
                          </strong>
                        </span>
                        <span style={{ color: 'var(--ink-muted)' }}>
                          ({q.marks} {q.marks === 1 ? 'mark' : 'marks'})
                        </span>
                      </div>

                      <div className="solution-panel" style={{ marginTop: 0 }}>
                        <div className="solution-header">
                          <span>Written Solution</span>
                        </div>
                        <div className="solution-body">
                          <MathText content={q.solution} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </main>
  );
}
