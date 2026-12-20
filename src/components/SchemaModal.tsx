import { useEffect, useState } from 'react';
import { CheckCircle2, Upload, X } from 'lucide-react';
import { validateQuestionArray, type ValidationResult } from '../lib/validator';
import type { Question, YearDataset } from '../types';

interface SchemaModalProps {
  onClose: () => void;
  onImportDataset: (dataset: YearDataset) => void;
}

const SAMPLE_SCHEMA = `[
  {
    "id": "2022-cs-001",
    "year": 2022,
    "subject": "Operating Systems",
    "topic": "Deadlock",
    "marks": 2,
    "type": "MCQ",
    "question": "Question text with inline math $O(n \\\\log n)$ and optional \`\`\`c code blocks\`\`\`.",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "answer": "B",
    "solution": "Written explanation...",
    "diagram": { "src": "./diagrams/example.svg", "alt": "Optional diagram" }
  },
  {
    "id": "2022-cs-002",
    "year": 2022,
    "subject": "TOC",
    "topic": "Closure Properties",
    "marks": 2,
    "type": "MSQ",
    "question": "Select all true statements.",
    "options": ["A", "B", "C", "D"],
    "answer": ["A", "C"],
    "solution": "Explanation..."
  },
  {
    "id": "2022-cs-003",
    "year": 2022,
    "subject": "Algorithms",
    "topic": "Graphs",
    "marks": 2,
    "type": "NAT",
    "question": "Enter the numerical value.",
    "answer": { "min": 12.4, "max": 12.6 },
    "solution": "Explanation..."
  }
]`;

export function SchemaModal({ onClose, onImportDataset }: SchemaModalProps) {
  const [rawText, setRawText] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [validation, setValidation] = useState<ValidationResult | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const runValidation = (text: string) => {
    setParseError(null);
    setValidation(null);
    if (!text.trim()) {
      setParseError('Paste a JSON array or choose a .json file first.');
      return;
    }
    try {
      const parsed: unknown = JSON.parse(text);
      const res = validateQuestionArray(parsed);
      setValidation(res);
    } catch (err) {
      setParseError(`Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setRawText(text);
      runValidation(text);
    };
    reader.readAsText(file);
  };

  const handleImport = (questions: Question[]) => {
    const years = [...new Set(questions.map((q) => q.year))].sort((a, b) => b - a);
    const primaryYear = years[0];
    onImportDataset({
      id: `custom-${primaryYear}`,
      year: primaryYear,
      label: years.length > 1 ? `Imported (${years.join(', ')})` : `${primaryYear} Imported Set`,
      source: 'Local JSON Import',
      questions,
      isCustom: true,
    });
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="JSON schema guide and validator"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>JSON Schema &amp; Local Import</h2>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            aria-label="Close modal"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>
            To add a year permanently (1987–present), save a JSON array at{' '}
            <code className="mono">public/data/years/&lt;year&gt;.json</code>, place diagram images
            in <code className="mono">public/diagrams/</code>, and register the year in{' '}
            <code className="mono">public/data/manifest.json</code>. Write or verify your own
            solutions to avoid copyright issues with third-party solution sites.
          </div>

          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--ink-muted)',
                marginBottom: 6,
              }}
            >
              Supported Schema (MCQ, MSQ, NAT + optional diagram / range)
            </div>
            <pre className="code-sample">{SAMPLE_SCHEMA}</pre>
          </div>

          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                marginBottom: 8,
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--ink-muted)',
                }}
              >
                Validate &amp; Preview a JSON File Locally
              </span>
              <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={13} /> Choose .json file
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
              </label>
            </div>
            <textarea
              className="modal-textarea"
              placeholder="Paste a JSON array of questions here..."
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
            />
          </div>

          {parseError && <div className="alert alert-error">{parseError}</div>}

          {validation && !validation.valid && (
            <div className="alert alert-error">
              <strong>Validation found {validation.errors.length} error(s):</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {validation.errors.slice(0, 8).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {validation && validation.valid && (
            <div className="alert alert-ok" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <CheckCircle2 size={16} /> Valid JSON: {validation.questions.length} question
                {validation.questions.length === 1 ? '' : 's'} ready to practice.
              </span>
              <button
                type="button"
                className="btn btn-teal btn-sm"
                onClick={() => handleImport(validation.questions)}
              >
                Load into Archive
              </button>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => runValidation(rawText)}
            >
              Validate JSON
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
