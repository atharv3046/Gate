import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Flag,
  LayoutGrid,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import {
  evaluateAnswer,
  formatCorrectAnswer,
  formatThirdsDecimal,
  formatThirdsSigned,
  parseNatInput,
} from '../lib/scoring';
import {
  OPTION_KEYS,
  type EvaluationResult,
  type OptionKey,
  type QuizSessionConfig,
  type UserAnswer,
} from '../types';
import { DiagramFigure } from './DiagramFigure';
import { MathText } from './MathText';

interface QuizViewProps {
  session: QuizSessionConfig;
  responses: Record<string, UserAnswer>;
  evaluations: Record<string, EvaluationResult>;
  currentIndex: number;
  onChangeIndex: (index: number) => void;
  onSubmitAnswer: (questionId: string, answer: UserAnswer, evaluation: EvaluationResult) => void;
  onFinish: () => void;
  onExit: () => void;
}

export function QuizView({
  session,
  responses,
  evaluations,
  currentIndex,
  onChangeIndex,
  onSubmitAnswer,
  onFinish,
  onExit,
}: QuizViewProps) {
  const question = session.questions[currentIndex];
  const evaluation = evaluations[question.id];
  const savedResponse = responses[question.id];

  // Draft input state (cleared/synced when navigating between questions)
  const [draftMcq, setDraftMcq] = useState<OptionKey | null>(null);
  const [draftMsq, setDraftMsq] = useState<OptionKey[]>([]);
  const [draftNat, setDraftNat] = useState<string>('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [expandedCorrectSol, setExpandedCorrectSol] = useState<boolean>(false);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);

  const natInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!paletteOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPaletteOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [paletteOpen]);

  useEffect(() => {
    setInputError(null);
    setExpandedCorrectSol(false);
    if (savedResponse) {
      if (savedResponse.type === 'MCQ') {
        setDraftMcq(savedResponse.value);
        setDraftMsq([]);
        setDraftNat('');
      } else if (savedResponse.type === 'MSQ') {
        setDraftMcq(null);
        setDraftMsq(savedResponse.value);
        setDraftNat('');
      } else {
        setDraftMcq(null);
        setDraftMsq([]);
        setDraftNat(savedResponse.raw);
      }
    } else {
      setDraftMcq(null);
      setDraftMsq([]);
      setDraftNat('');
    }
  }, [question.id, savedResponse]);

  const totals = useMemo(() => {
    let scoreThirds = 0;
    let maxThirds = 0;
    let correct = 0;
    let wrong = 0;
    for (const q of session.questions) {
      maxThirds += q.marks * 3;
      const ev = evaluations[q.id];
      if (ev) {
        scoreThirds += ev.scoreThirds;
        if (ev.status === 'correct') correct += 1;
        else if (ev.status === 'wrong') wrong += 1;
      }
    }
    const skipped = session.questions.length - correct - wrong;
    return { scoreThirds, maxThirds, correct, wrong, skipped };
  }, [session.questions, evaluations]);

  const isLocked = Boolean(evaluation);
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === session.questions.length - 1;

  const canCheck =
    !isLocked &&
    ((question.type === 'MCQ' && draftMcq !== null) ||
      (question.type === 'MSQ' && draftMsq.length > 0) ||
      (question.type === 'NAT' && draftNat.trim().length > 0));

  const toggleMsqOption = useCallback(
    (key: OptionKey) => {
      if (isLocked) return;
      setInputError(null);
      setDraftMsq((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key].sort()
      );
    },
    [isLocked]
  );

  const handleCheck = useCallback(() => {
    if (isLocked) return;
    setInputError(null);

    let answer: UserAnswer | null = null;
    if (question.type === 'MCQ') {
      if (!draftMcq) {
        setInputError('Select one option before checking.');
        return;
      }
      answer = { type: 'MCQ', value: draftMcq };
    } else if (question.type === 'MSQ') {
      if (draftMsq.length === 0) {
        setInputError('Select at least one option before checking.');
        return;
      }
      answer = { type: 'MSQ', value: [...draftMsq].sort() };
    } else {
      const parsed = parseNatInput(draftNat);
      if (parsed === null) {
        setInputError('Enter a valid number (integers, decimals, or negative values allowed).');
        return;
      }
      answer = { type: 'NAT', raw: draftNat.trim(), value: parsed };
    }

    const result = evaluateAnswer(question, answer);
    onSubmitAnswer(question.id, answer, result);
  }, [isLocked, question, draftMcq, draftMsq, draftNat, onSubmitAnswer]);

  const handleClearDraft = () => {
    if (isLocked) return;
    setDraftMcq(null);
    setDraftMsq([]);
    setDraftNat('');
    setInputError(null);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if (inInput) {
        if (e.key === 'Enter' && question.type === 'NAT' && !isLocked) {
          e.preventDefault();
          handleCheck();
        }
        return;
      }

      if (e.key === 'ArrowLeft' && !isFirst) {
        e.preventDefault();
        onChangeIndex(currentIndex - 1);
        return;
      }
      if (e.key === 'ArrowRight' && !isLast) {
        e.preventDefault();
        onChangeIndex(currentIndex + 1);
        return;
      }

      if (!isLocked && (question.type === 'MCQ' || question.type === 'MSQ')) {
        const keyMap: Record<string, OptionKey> = {
          '1': 'A',
          '2': 'B',
          '3': 'C',
          '4': 'D',
          a: 'A',
          b: 'B',
          c: 'C',
          d: 'D',
        };
        const mapped = keyMap[e.key.toLowerCase()];
        if (mapped) {
          e.preventDefault();
          if (question.type === 'MCQ') {
            setDraftMcq(mapped);
            setInputError(null);
          } else {
            toggleMsqOption(mapped);
          }
          return;
        }
      }

      if (e.key === 'Enter' && canCheck) {
        e.preventDefault();
        handleCheck();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canCheck,
    currentIndex,
    handleCheck,
    isFirst,
    isLast,
    isLocked,
    onChangeIndex,
    question.type,
    toggleMsqOption,
  ]);

  const isImageOnlyOptions =
    Boolean(question.questionImage) &&
    (question.type === 'MCQ' || question.type === 'MSQ') &&
    question.options.every((opt, idx) => opt.trim() === OPTION_KEYS[idx]);

  const showSolution =
    isLocked && (evaluation.status === 'wrong' || expandedCorrectSol || Boolean(question.mta));

  const negativeLabel = question.mta
    ? 'Marks to All (MTA)'
    : question.type === 'MCQ'
      ? `−${question.marks === 1 ? '⅓' : '⅔'} if wrong`
      : 'No negative marking';

  const getOptionStateClass = (optKey: OptionKey): string => {
    if (!isLocked) {
      if (question.type === 'MCQ' && draftMcq === optKey) return 'selected';
      if (question.type === 'MSQ' && draftMsq.includes(optKey)) return 'selected';
      return '';
    }

    if (question.type === 'MCQ') {
      if (optKey === question.answer) return 'correct';
      if (savedResponse?.type === 'MCQ' && savedResponse.value === optKey) return 'wrong';
      return '';
    }

    if (question.type === 'MSQ') {
      const isRightKey = question.answer.includes(optKey);
      const isPicked = savedResponse?.type === 'MSQ' && savedResponse.value.includes(optKey);
      if (isRightKey) return 'correct';
      if (isPicked && !isRightKey) return 'wrong';
      return '';
    }

    return '';
  };

  const getOptionBadgeText = (optKey: OptionKey): { text: string; tone: 'ok' | 'bad' } | null => {
    if (!isLocked) return null;
    if (question.type === 'MCQ') {
      if (optKey === question.answer) return { text: 'Correct', tone: 'ok' };
      if (savedResponse?.type === 'MCQ' && savedResponse.value === optKey) {
        return { text: 'Your choice', tone: 'bad' };
      }
      return null;
    }
    if (question.type === 'MSQ') {
      const isRightKey = question.answer.includes(optKey);
      const isPicked = savedResponse?.type === 'MSQ' && savedResponse.value.includes(optKey);
      if (isRightKey && isPicked) return { text: 'Correct ✓', tone: 'ok' };
      if (isRightKey && !isPicked) return { text: 'Missed', tone: 'ok' };
      if (!isRightKey && isPicked) return { text: 'Incorrect', tone: 'bad' };
    }
    return null;
  };

  return (
    <>
      <div className="quiz-subbar">
        <div className="quiz-subbar-inner">
          <div className="quiz-title-group">
            <button type="button" className="btn btn-sm btn-ghost" onClick={onExit}>
              <ArrowLeft size={14} /> Archive
            </button>
            <div>
              <div className="quiz-session-name">{session.title}</div>
              <div className="quiz-progress-text">
                Question {currentIndex + 1} of {session.questions.length} · {session.subtitle}
              </div>
            </div>
          </div>

          <div className="quiz-live-metrics">
            <span className="score-pill" title="Current score / maximum possible marks">
              {formatThirdsDecimal(totals.scoreThirds)} / {formatThirdsDecimal(totals.maxThirds)}
            </span>
            <button type="button" className="btn btn-sm btn-primary" onClick={onFinish}>
              <Flag size={13} />
              <span className="hide-sm">Finish &amp; Summary</span>
              <span className="show-sm">Finish</span>
            </button>
          </div>
        </div>
      </div>

      <main className="container quiz-container">
        <div className="quiz-layout">
          {/* Question Stage */}
          <article className="question-card" key={question.id}>
            <div className="question-meta">
              <div className="meta-left">
                <span className="qid-tag">{question.id}</span>
                <span className={`chip chip-${question.type.toLowerCase()}`}>{question.type}</span>
                <span className="chip">{question.subject}</span>
                <span className="topic-tag">· {question.topic}</span>
              </div>
              <div className="meta-right">
                <span className="marks-badge">
                  {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
                </span>
                <span className={`neg-note ${question.type !== 'MCQ' ? 'safe' : ''}`}>
                  {negativeLabel}
                </span>
              </div>
            </div>

            <div className="question-body">
              {!question.questionImage && <MathText content={question.question} />}

              {question.questionImage && (
                <DiagramFigure diagram={question.questionImage} variant="question" />
              )}

              {question.diagram && <DiagramFigure diagram={question.diagram} />}

              <div className="answer-section">
                <div className="answer-instruction">
                  <span>
                    {question.type === 'MCQ' &&
                      (isImageOnlyOptions
                        ? 'Select the matching option (A, B, C, or D) from the paper above.'
                        : 'Choose one option.')}
                    {question.type === 'MSQ' &&
                      'Select all options that apply (exact match required, no partial credit).'}
                    {question.type === 'NAT' && 'Type your numerical answer below.'}
                  </span>
                  {question.type === 'MSQ' && !isLocked && draftMsq.length > 0 && (
                    <span className="mono">{draftMsq.length} selected</span>
                  )}
                </div>

                {(question.type === 'MCQ' || question.type === 'MSQ') && (
                  <div
                    className={`option-list ${isImageOnlyOptions ? 'option-list-compact' : ''}`.trim()}
                    role={question.type === 'MCQ' ? 'radiogroup' : 'group'}
                    aria-label="Answer options"
                  >
                    {OPTION_KEYS.map((optKey, idx) => {
                      const optText = question.options[idx];
                      const stateClass = getOptionStateClass(optKey);
                      const badge = getOptionBadgeText(optKey);
                      const isSelected =
                        question.type === 'MCQ'
                          ? draftMcq === optKey
                          : draftMsq.includes(optKey);

                      return (
                        <button
                          key={optKey}
                          type="button"
                          disabled={isLocked}
                          aria-pressed={isSelected}
                          className={`option-item ${isImageOnlyOptions ? 'option-item-compact' : ''} ${stateClass}`.trim()}
                          onClick={() => {
                            if (question.type === 'MCQ') {
                              setDraftMcq(optKey);
                              setInputError(null);
                            } else {
                              toggleMsqOption(optKey);
                            }
                          }}
                        >
                          <span
                            className={`option-key ${question.type === 'MSQ' ? 'msq' : ''}`.trim()}
                          >
                            {optKey}
                          </span>
                          {!isImageOnlyOptions && (
                            <div className="option-content">
                              <MathText content={optText} inline />
                            </div>
                          )}
                          {badge && (
                            <span className={`option-badge ${badge.tone}`}>{badge.text}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {question.type === 'NAT' && (
                  <div className="nat-box">
                    <input
                      ref={natInputRef}
                      type="text"
                      inputMode="decimal"
                      aria-label="Numerical answer"
                      className="input nat-input"
                      placeholder="e.g. 42 or -3.5"
                      value={draftNat}
                      disabled={isLocked}
                      onChange={(e) => {
                        setDraftNat(e.target.value);
                        setInputError(null);
                      }}
                    />
                    <span className="nat-hint">
                      Integers or decimals accepted · No negative marking
                    </span>
                  </div>
                )}

                {inputError && <div className="error-inline">{inputError}</div>}

                {!isLocked && (
                  <div className="submit-row">
                    <button
                      type="button"
                      className="btn btn-teal"
                      disabled={!canCheck}
                      onClick={handleCheck}
                    >
                      <CheckCircle2 size={15} /> Check Answer
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={
                        (question.type === 'MCQ' && draftMcq === null) ||
                        (question.type === 'MSQ' && draftMsq.length === 0) ||
                        (question.type === 'NAT' && draftNat === '')
                      }
                      onClick={handleClearDraft}
                    >
                      <RotateCcw size={13} /> Clear
                    </button>
                  </div>
                )}

                {/* Instant Feedback Banner */}
                {isLocked && evaluation && (
                  <div className={`feedback-banner ${evaluation.status}`}>
                    <div className="feedback-main">
                      {evaluation.status === 'correct' ? (
                        <CheckCircle2 size={20} style={{ color: 'var(--teal)', marginTop: 1, flexShrink: 0 }} />
                      ) : (
                        <XCircle size={20} style={{ color: 'var(--crimson)', marginTop: 1, flexShrink: 0 }} />
                      )}
                      <div>
                        <div className="feedback-title">
                          {evaluation.status === 'correct' ? 'Correct' : 'Incorrect'}
                          <span className="mono">
                            ({formatThirdsSigned(evaluation.scoreThirds)}{' '}
                            {Math.abs(evaluation.scoreThirds) === 3 ? 'mark' : 'marks'})
                          </span>
                        </div>
                        <div className="feedback-detail">
                          Correct answer:{' '}
                          <strong className="mono" style={{ color: 'var(--ink)' }}>
                            {formatCorrectAnswer(question)}
                          </strong>
                          {evaluation.status === 'wrong' && question.type === 'MCQ' && (
                            <>
                              {' '}
                              · Negative marking applied:{' '}
                              <span className="mono">
                                −{question.marks === 1 ? '1/3' : '2/3'}
                              </span>
                            </>
                          )}
                          {evaluation.status === 'wrong' && question.type !== 'MCQ' && (
                            <> · No negative marking for {question.type}</>
                          )}
                        </div>
                      </div>
                    </div>

                    {evaluation.status === 'correct' && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setExpandedCorrectSol((prev) => !prev)}
                      >
                        {expandedCorrectSol ? (
                          <>
                            Hide solution <ChevronUp size={14} />
                          </>
                        ) : (
                          <>
                            Show solution <ChevronDown size={14} />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}

                {/* Solution Panel (auto-expanded when wrong, toggleable when right) */}
                {showSolution && (
                  <section className="solution-panel" aria-label="Written solution">
                    <div className="solution-header">
                      <span>Written Solution</span>
                      {question.videoUrl && (
                        <a href={question.videoUrl} target="_blank" rel="noreferrer">
                          Video solution <ExternalLink size={12} style={{ verticalAlign: 'middle' }} />
                        </a>
                      )}
                    </div>
                    <div className="solution-body">
                      <MathText content={question.solution} />
                    </div>
                  </section>
                )}
              </div>
            </div>

            <footer className="question-footer">
              <span className="kbd-hints">Keys: A–D / 1–4 select · Enter check · ← / → navigate</span>
              <div className="nav-buttons">
                <button
                  type="button"
                  className="btn"
                  disabled={isFirst}
                  onClick={() => onChangeIndex(currentIndex - 1)}
                >
                  <ArrowLeft size={15} /> Previous
                </button>
                {!isLast ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onChangeIndex(currentIndex + 1)}
                  >
                    {isLocked ? 'Next Question' : 'Skip / Next'} <ArrowRight size={15} />
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={onFinish}>
                    View Score Summary <Flag size={15} />
                  </button>
                )}
              </div>
            </footer>
          </article>

          {/* Right Question Palette (sticky sidebar on desktop, slide-up drawer on mobile) */}
          {paletteOpen && (
            <div
              className="palette-backdrop"
              aria-hidden="true"
              onClick={() => setPaletteOpen(false)}
            />
          )}
          <aside
            className={`palette-card ${paletteOpen ? 'open' : ''}`.trim()}
            aria-label="Question navigator"
          >
            <div className="palette-header">
              <div className="palette-title">Question Palette</div>
              <button
                type="button"
                className="btn btn-icon btn-ghost palette-close-btn"
                aria-label="Close question palette"
                onClick={() => setPaletteOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="palette-grid">
              {session.questions.map((q, idx) => {
                const ev = evaluations[q.id];
                const stateCls = ev ? ev.status : '';
                const curCls = idx === currentIndex ? 'current' : '';
                return (
                  <button
                    key={q.id}
                    type="button"
                    className={`pal-btn ${stateCls} ${curCls}`.trim()}
                    aria-label={`Go to question ${idx + 1}${ev ? `, ${ev.status}` : ', unanswered'}`}
                    aria-current={idx === currentIndex ? 'step' : undefined}
                    onClick={() => {
                      onChangeIndex(idx);
                      setPaletteOpen(false);
                    }}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="palette-legend">
              <div className="legend-row">
                <span className="legend-left">
                  <span className="dot correct" /> Correct
                </span>
                <span className="mono">{totals.correct}</span>
              </div>
              <div className="legend-row">
                <span className="legend-left">
                  <span className="dot wrong" /> Wrong
                </span>
                <span className="mono">{totals.wrong}</span>
              </div>
              <div className="legend-row">
                <span className="legend-left">
                  <span className="dot" /> Unanswered
                </span>
                <span className="mono">{totals.skipped}</span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-sm"
              style={{ width: '100%' }}
              onClick={() => {
                setPaletteOpen(false);
                onFinish();
              }}
            >
              <Flag size={13} /> Submit &amp; Summary
            </button>
          </aside>
        </div>
      </main>

      {/* Sticky mobile bottom navigation bar */}
      <nav className="mobile-bottom-bar" aria-label="Mobile quiz navigation">
        <button
          type="button"
          className="btn mobile-nav-btn"
          disabled={isFirst}
          onClick={() => onChangeIndex(currentIndex - 1)}
        >
          <ArrowLeft size={16} /> Prev
        </button>

        <button
          type="button"
          className="btn mobile-nav-grid-btn"
          aria-expanded={paletteOpen}
          onClick={() => setPaletteOpen((prev) => !prev)}
        >
          <LayoutGrid size={15} />
          <span className="mono">
            {currentIndex + 1}/{session.questions.length}
          </span>
        </button>

        {!isLast ? (
          <button
            type="button"
            className="btn btn-primary mobile-nav-btn"
            onClick={() => onChangeIndex(currentIndex + 1)}
          >
            Next <ArrowRight size={16} />
          </button>
        ) : (
          <button type="button" className="btn btn-primary mobile-nav-btn" onClick={onFinish}>
            Summary <Flag size={15} />
          </button>
        )}
      </nav>
    </>
  );
}
