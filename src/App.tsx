import { useEffect, useMemo, useState } from 'react';
import { FileJson, Moon, Sun } from 'lucide-react';
import { HomeView } from './components/HomeView';
import { QuizView } from './components/QuizView';
import { SchemaModal } from './components/SchemaModal';
import { SummaryView } from './components/SummaryView';
import { loadArchive } from './lib/dataLoader';
import type {
  ArchiveManifest,
  EvaluationResult,
  Question,
  QuizSessionConfig,
  UserAnswer,
  YearDataset,
} from './types';

type ViewMode = 'home' | 'quiz' | 'summary';

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem('gate-theme-v2');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access issues
  }
  return 'dark';
}

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [manifest, setManifest] = useState<ArchiveManifest | null>(null);
  const [coreDatasets, setCoreDatasets] = useState<YearDataset[]>([]);
  const [customDatasets, setCustomDatasets] = useState<YearDataset[]>([]);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);

  const [view, setView] = useState<ViewMode>('home');
  const [session, setSession] = useState<QuizSessionConfig | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, UserAnswer>>({});
  const [evaluations, setEvaluations] = useState<Record<string, EvaluationResult>>({});
  const [showSchemaModal, setShowSchemaModal] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#080b12' : '#f4f5f8');
    }
    try {
      localStorage.setItem('gate-theme-v2', theme);
    } catch {
      // Ignore storage access issues
    }
  }, [theme]);

  useEffect(() => {
    let active = true;
    loadArchive()
      .then((res) => {
        if (!active) return;
        setManifest(res.manifest);
        setCoreDatasets(res.datasets);
        setLoadErrors(res.loadErrors);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setFatalError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const datasets = useMemo(() => {
    const merged = [...customDatasets, ...coreDatasets];
    return merged.sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      if (b.isCustom !== a.isCustom) return (b.isCustom ? 1 : 0) - (a.isCustom ? 1 : 0);
      return a.label.localeCompare(b.label);
    });
  }, [coreDatasets, customDatasets]);

  const allQuestions = useMemo(() => {
    const list: Question[] = [];
    for (const ds of datasets) {
      list.push(...ds.questions);
    }
    return list;
  }, [datasets]);

  const startSession = (config: QuizSessionConfig) => {
    setSession(config);
    setCurrentIndex(0);
    setResponses({});
    setEvaluations({});
    setView('quiz');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitAnswer = (
    questionId: string,
    answer: UserAnswer,
    evaluation: EvaluationResult
  ) => {
    setResponses((prev) => ({ ...prev, [questionId]: answer }));
    setEvaluations((prev) => ({ ...prev, [questionId]: evaluation }));
  };

  const handleRestartSession = () => {
    if (!session) return;
    startSession(session);
  };

  const handleRetryWrong = (wrongQuestions: Question[]) => {
    startSession({
      title: 'Retry Missed Questions',
      subtitle: `${wrongQuestions.length} question${wrongQuestions.length === 1 ? '' : 's'}`,
      questions: wrongQuestions,
    });
  };

  const handleImportDataset = (dataset: YearDataset) => {
    setCustomDatasets((prev) => [
      dataset,
      ...prev.filter((d) => !(d.year === dataset.year && d.isCustom)),
    ]);
  };

  const handleRemoveCustomYear = (year: number) => {
    setCustomDatasets((prev) => prev.filter((d) => d.year !== year));
  };

  const handleGoHome = () => {
    setView('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand" onClick={handleGoHome}>
            <span className="brand-mark">CS</span>
            <span className="brand-text">
              <span className="brand-title">GATE CSE Archive</span>
              <span className="brand-sub">Uploaded PDFs · Official Keys</span>
            </span>
          </button>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowSchemaModal(true)}
            >
              <FileJson size={14} />
              <span className="hide-sm">Schema &amp; Import</span>
              <span className="show-sm">Import</span>
            </button>
            <button
              type="button"
              className="btn btn-icon"
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>
        </div>
      </header>

      {loading && (
        <main className="container">
          <div className="center-state">
            <h2 style={{ margin: '0 0 8px', fontFamily: 'var(--font-serif)' }}>
              Loading question archive…
            </h2>
            <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 14 }}>
              Reading JSON datasets from <code>public/data/</code>.
            </p>
          </div>
        </main>
      )}

      {!loading && fatalError && (
        <main className="container">
          <div className="center-state">
            <h2 style={{ margin: '0 0 8px', fontFamily: 'var(--font-serif)', color: 'var(--crimson)' }}>
              Could not load archive
            </h2>
            <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 14 }}>{fatalError}</p>
          </div>
        </main>
      )}

      {!loading && !fatalError && view === 'home' && (
        <HomeView
          datasets={datasets}
          allQuestions={allQuestions}
          loadErrors={loadErrors}
          onStartSession={startSession}
          onOpenSchemaModal={() => setShowSchemaModal(true)}
          onRemoveCustomYear={handleRemoveCustomYear}
        />
      )}

      {!loading && !fatalError && view === 'quiz' && session && (
        <QuizView
          session={session}
          responses={responses}
          evaluations={evaluations}
          currentIndex={currentIndex}
          onChangeIndex={(idx) => {
            setCurrentIndex(idx);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSubmitAnswer={handleSubmitAnswer}
          onFinish={() => {
            setView('summary');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onExit={handleGoHome}
        />
      )}

      {!loading && !fatalError && view === 'summary' && session && (
        <SummaryView
          session={session}
          responses={responses}
          evaluations={evaluations}
          onRestart={handleRestartSession}
          onRetryWrong={handleRetryWrong}
          onBackHome={handleGoHome}
        />
      )}

      <footer className="footer">
        <div className="footer-inner">
          <span>
            {manifest?.note ??
              'Static JSON-powered GATE CSE quiz desk. Zero backend required.'}
          </span>
          <span className="mono">MCQ −⅓ / −⅔ · MSQ &amp; NAT 0 penalty</span>
        </div>
      </footer>

      {showSchemaModal && (
        <SchemaModal
          onClose={() => setShowSchemaModal(false)}
          onImportDataset={handleImportDataset}
        />
      )}
    </div>
  );
}

export default App;
