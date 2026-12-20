import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, FileJson, Plus, Trash2 } from 'lucide-react';
import { SUBJECT_LIST } from '../lib/subjects';
import type { CanonicalSubject, Question, QuestionType, QuizSessionConfig, YearDataset } from '../types';

interface HomeViewProps {
  datasets: YearDataset[];
  allQuestions: Question[];
  loadErrors: string[];
  onStartSession: (config: QuizSessionConfig) => void;
  onOpenSchemaModal: () => void;
  onRemoveCustomYear: (year: number) => void;
}

export function HomeView({
  datasets,
  allQuestions,
  loadErrors,
  onStartSession,
  onOpenSchemaModal,
  onRemoveCustomYear,
}: HomeViewProps) {
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [selectedType, setSelectedType] = useState<QuestionType | 'ALL'>('ALL');

  const stats = useMemo(() => {
    let mcq = 0;
    let msq = 0;
    let nat = 0;
    let totalMarks = 0;
    let withDiagrams = 0;
    const subjectCounts = new Map<CanonicalSubject, number>();

    for (const q of allQuestions) {
      totalMarks += q.marks;
      if (q.type === 'MCQ') mcq += 1;
      else if (q.type === 'MSQ') msq += 1;
      else nat += 1;
      if (q.diagram || q.questionImage) withDiagrams += 1;
      subjectCounts.set(q.subject, (subjectCounts.get(q.subject) ?? 0) + 1);
    }

    return { mcq, msq, nat, totalMarks, withDiagrams, subjectCounts };
  }, [allQuestions]);

  const filteredQuestions = useMemo(() => {
    return allQuestions.filter((q) => {
      if (selectedYear !== 'ALL') {
        const ds = datasets.find((d) => d.id === selectedYear);
        if (ds && !ds.questions.some((dq) => dq.id === q.id)) return false;
      }
      if (selectedSubject !== 'ALL' && q.subject !== selectedSubject) return false;
      if (selectedType !== 'ALL' && q.type !== selectedType) return false;
      return true;
    });
  }, [allQuestions, datasets, selectedYear, selectedSubject, selectedType]);

  const filteredMarks = useMemo(
    () => filteredQuestions.reduce((acc, q) => acc + q.marks, 0),
    [filteredQuestions]
  );

  const handleCustomStart = () => {
    if (filteredQuestions.length === 0) return;
    const selectedDs = selectedYear === 'ALL' ? null : datasets.find((d) => d.id === selectedYear);
    const yearLabel = selectedDs ? selectedDs.label : 'All Uploaded Papers';
    const subjectLabel = selectedSubject === 'ALL' ? 'All Subjects' : selectedSubject;
    const typeLabel = selectedType === 'ALL' ? '' : ` · ${selectedType}`;
    onStartSession({
      title: `${yearLabel} · ${subjectLabel}`,
      subtitle: `${filteredQuestions.length} question${filteredQuestions.length === 1 ? '' : 's'}${typeLabel}`,
      questions: filteredQuestions,
    });
  };

  const handleYearStart = (ds: YearDataset) => {
    onStartSession({
      title: `${ds.label} · All Subjects`,
      subtitle: `${ds.source} · ${ds.questions.length} questions`,
      questions: ds.questions,
    });
  };

  const handleSubjectStart = (subject: CanonicalSubject, displayLabel: string) => {
    const qs = allQuestions.filter((q) => q.subject === subject);
    if (qs.length === 0) return;
    onStartSession({
      title: displayLabel,
      subtitle: `All years · ${qs.length} question${qs.length === 1 ? '' : 's'}`,
      questions: qs,
    });
  };

  return (
    <main className="container">
      <section className="hero">
        <div className="hero-row">
          <div>
            <h1>GATE CSE Practice Desk</h1>
            <p>
              Powered <strong>exclusively by your uploaded PDFs</strong> with embedded official
              answer keys — crisp cropped questions, exact <strong>MCQ</strong> /{' '}
              <strong>NAT</strong> scoring with negative marking, click-to-zoom, and instant key
              checking.
            </p>
          </div>
          <span className="source-pill">
            <BookOpen size={14} /> Uploaded PDFs only · Official embedded keys
          </span>
        </div>
      </section>

      {loadErrors.length > 0 && (
        <div className="alert alert-error" style={{ marginBottom: 20 }}>
          {loadErrors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}

      <section className="stats-strip" aria-label="Archive summary">
        <div className="stat-cell">
          <div className="stat-label">Questions Loaded</div>
          <div className="stat-val">{allQuestions.length}</div>
          <div className="stat-sub">
            {stats.totalMarks} total marks · cropped from PDFs
          </div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">Active Papers</div>
          <div className="stat-val">{datasets.length}</div>
          <div className="stat-sub">
            {[...new Set(datasets.map((d) => d.year))].join(', ') || 'None'}
          </div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">Type Mix</div>
            <div className="stat-val" style={{ fontSize: 16 }}>
              {stats.mcq} / {stats.msq} / {stats.nat}
            </div>
          <div className="stat-sub">MCQ / MSQ / NAT</div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">Marking Rule</div>
          <div className="stat-val" style={{ fontSize: 15 }}>
            −⅓ / −⅔
          </div>
          <div className="stat-sub">MCQ only · MSQ &amp; NAT have 0 penalty</div>
        </div>
      </section>

      {/* Combined Session Builder */}
      <section className="builder-card" aria-label="Build custom practice session">
        <div className="builder-grid">
          <div className="field">
            <label htmlFor="filter-year">Paper / Set</label>
            <select
              id="filter-year"
              className="select"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
            >
              <option value="ALL">All loaded papers ({datasets.length})</option>
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.label} — {ds.questions.length} Qs{ds.isCustom ? ' (Imported)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="filter-subject">Subject</label>
            <select
              id="filter-subject"
              className="select"
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
            >
              <option value="ALL">All 12 subjects</option>
              {SUBJECT_LIST.map((sub) => {
                const count = stats.subjectCounts.get(sub.name) ?? 0;
                return (
                  <option key={sub.name} value={sub.name}>
                    {sub.displayLabel} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="field">
            <label htmlFor="filter-type">Question Type</label>
            <select
              id="filter-type"
              className="select"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as QuestionType | 'ALL')}
            >
              <option value="ALL">All types (MCQ, MSQ, NAT)</option>
              <option value="MCQ">MCQ — Single correct</option>
              <option value="MSQ">MSQ — Multiple correct</option>
              <option value="NAT">NAT — Numerical answer</option>
            </select>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ height: 40 }}
            disabled={filteredQuestions.length === 0}
            onClick={handleCustomStart}
          >
            Start Practice <ArrowRight size={15} />
          </button>
        </div>

        <div className="builder-meta">
          <span>
            Matching set:{' '}
            <strong className="mono" style={{ color: 'var(--ink)' }}>
              {filteredQuestions.length}
            </strong>{' '}
            {filteredQuestions.length === 1 ? 'question' : 'questions'} (
            <span className="mono">{filteredMarks}</span> marks)
          </span>
          <span className="mono">Instant grading · Official answer key shown when wrong</span>
        </div>
      </section>

      {/* Practice by Year */}
      <section className="section">
        <div className="section-header">
          <h2>Practice by Year</h2>
          <span>Stored as individual JSON files under public/data/years/</span>
        </div>
        <div className="year-grid">
          {datasets.map((ds) => {
            const counts = ds.questions.reduce(
              (acc, q) => {
                acc[q.type] += 1;
                acc.marks += q.marks;
                return acc;
              },
              { MCQ: 0, MSQ: 0, NAT: 0, marks: 0 }
            );
            return (
              <article key={`${ds.id}-${ds.isCustom ? 'custom' : 'core'}`} className="year-card">
                <div className="year-card-top">
                  <div>
                    <div className="year-num" style={{ fontSize: 18 }}>{ds.label}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                      {ds.source}
                      {ds.isCustom ? ' · Local import' : ''}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="year-marks">{ds.questions.length} questions</div>
                    <div className="year-marks">{counts.marks} marks</div>
                  </div>
                </div>

                <div className="chip-row">
                  <span className="chip chip-mcq">{counts.MCQ} MCQ</span>
                  {counts.MSQ > 0 && <span className="chip chip-msq">{counts.MSQ} MSQ</span>}
                  <span className="chip chip-nat">{counts.NAT} NAT</span>
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => handleYearStart(ds)}
                  >
                    Start Paper <ArrowRight size={13} />
                  </button>
                  {ds.isCustom && (
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      title="Remove imported dataset"
                      aria-label={`Remove imported ${ds.year} dataset`}
                      onClick={() => onRemoveCustomYear(ds.year)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </article>
            );
          })}

          <button type="button" className="year-card year-card-add" onClick={onOpenSchemaModal}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--ink)' }}>
              <Plus size={18} />
              <strong style={{ fontSize: 14.5 }}>Add or Validate Year JSON</strong>
            </div>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5 }}>
              Drop in your own 1987–present JSON paper to validate schema and practice immediately.
            </p>
            <span className="chip">
              <FileJson size={12} /> JSON Schema Guide
            </span>
          </button>
        </div>
      </section>

      {/* Practice by Subject */}
      <section className="section">
        <div className="section-header">
          <h2>Practice by Subject</h2>
          <span>GA section exact · CS subjects auto-tagged from PDF text</span>
        </div>
        <div className="subject-grid">
          {SUBJECT_LIST.map((sub) => {
            const count = stats.subjectCounts.get(sub.name) ?? 0;
            return (
              <button
                key={sub.name}
                type="button"
                className="subject-card"
                disabled={count === 0}
                onClick={() => handleSubjectStart(sub.name, sub.displayLabel)}
              >
                <div className="subject-left">
                  <span className="subject-code">{sub.short}</span>
                  <span className="subject-name" title={sub.name}>
                    {sub.displayLabel}
                  </span>
                </div>
                <span className="subject-count">
                  {count} {count === 1 ? 'Q' : 'Qs'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Uploaded PDFs without embedded answer keys */}
      <section className="section">
        <div className="section-header">
          <h2>Other Uploaded PDFs (Pending Answer Keys)</h2>
          <span>Not loaded into quizzes until official answer keys are added to raw/keys/</span>
        </div>
        <div className="panel" style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            {[
              'CS1 2025.pdf',
              'CS2 2025.pdf',
              'CS1 2024.pdf',
              'CS2 2024.pdf',
              'CS2023.pdf',
              'CS2022.pdf',
              'CS1 2021.pdf (scanned)',
              'CS2 2021.pdf (corrupt EOF)',
              'CS2019.pdf (scanned)',
              'CS1 2017.pdf',
              'CS2015.pdf (NAT only)',
              'CS2013.pdf',
              'CS2011.pdf (scanned)',
              'CS2010.pdf (scanned, no EOF)',
              'CS2009.pdf (scanned)',
              'CS2008.pdf (scanned)',
              'CS2007.pdf (scanned)',
            ].map((label) => (
              <span key={label} className="chip" style={{ fontWeight: 500 }}>
                {label}
              </span>
            ))}
          </div>
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-muted)' }}>
            Only papers with complete embedded official answer key tables are active right now
            (zero guessed or placeholder questions). Add official key PDFs to{' '}
            <code>raw/keys/</code> to enable the remaining papers.
          </p>
        </div>
      </section>
    </main>
  );
}
