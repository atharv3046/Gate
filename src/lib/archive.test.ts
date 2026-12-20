import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeSessionSummary,
  evaluateAnswer,
  formatThirdsDecimal,
  formatThirdsFraction,
  formatThirdsSigned,
  parseNatInput,
} from './scoring';
import { normalizeSubject } from './subjects';
import { validateQuestionArray } from './validator';
import type { ArchiveManifest, McqQuestion, MsqQuestion, NatQuestion } from '../types';

const sampleMcq1: McqQuestion = {
  id: 't-mcq-1',
  year: 2023,
  subject: 'Operating Systems',
  rawSubject: 'Operating Systems',
  topic: 'Deadlock',
  marks: 1,
  type: 'MCQ',
  question: 'Q',
  options: ['A', 'B', 'C', 'D'],
  answer: 'B',
  solution: 'S',
};

const sampleMcq2: McqQuestion = {
  ...sampleMcq1,
  id: 't-mcq-2',
  marks: 2,
  answer: 'D',
};

const sampleMsq2: MsqQuestion = {
  id: 't-msq-2',
  year: 2023,
  subject: 'Theory of Computation',
  rawSubject: 'TOC',
  topic: 'Closure',
  marks: 2,
  type: 'MSQ',
  question: 'Q',
  options: ['A', 'B', 'C', 'D'],
  answer: ['A', 'C'],
  solution: 'S',
};

const sampleNatExact: NatQuestion = {
  id: 't-nat-exact',
  year: 2023,
  subject: 'Algorithms',
  rawSubject: 'Algorithms',
  topic: 'MST',
  marks: 2,
  type: 'NAT',
  question: 'Q',
  answer: 13,
  solution: 'S',
};

const sampleNatRange: NatQuestion = {
  id: 't-nat-range',
  year: 2024,
  subject: 'Engineering Mathematics',
  rawSubject: 'Engineering Mathematics',
  topic: 'Probability',
  marks: 2,
  type: 'NAT',
  question: 'Q',
  answer: { min: 0.22, max: 0.23 },
  solution: 'S',
};

describe('scoring engine (exact integer-thirds arithmetic)', () => {
  it('scores MCQ 1-mark and 2-mark with -1/3 and -2/3 penalties', () => {
    expect(evaluateAnswer(sampleMcq1, { type: 'MCQ', value: 'B' }).scoreThirds).toBe(3);
    expect(evaluateAnswer(sampleMcq1, { type: 'MCQ', value: 'A' }).scoreThirds).toBe(-1);
    expect(evaluateAnswer(sampleMcq2, { type: 'MCQ', value: 'D' }).scoreThirds).toBe(6);
    expect(evaluateAnswer(sampleMcq2, { type: 'MCQ', value: 'A' }).scoreThirds).toBe(-2);
    expect(evaluateAnswer(sampleMcq2).status).toBe('skipped');
  });

  it('scores MSQ strictly by set equality with zero negative marking', () => {
    expect(evaluateAnswer(sampleMsq2, { type: 'MSQ', value: ['C', 'A'] }).status).toBe('correct');
    const partial = evaluateAnswer(sampleMsq2, { type: 'MSQ', value: ['A'] });
    expect(partial.status).toBe('wrong');
    expect(partial.scoreThirds).toBe(0);
    expect(partial.penaltyThirds).toBe(0);

    const extra = evaluateAnswer(sampleMsq2, { type: 'MSQ', value: ['A', 'B', 'C'] });
    expect(extra.status).toBe('wrong');
    expect(extra.scoreThirds).toBe(0);
  });

  it('scores NAT scalars and ranges with zero negative marking', () => {
    expect(evaluateAnswer(sampleNatExact, { type: 'NAT', raw: '13.0', value: 13 }).status).toBe('correct');
    const wrong = evaluateAnswer(sampleNatExact, { type: 'NAT', raw: '12', value: 12 });
    expect(wrong.status).toBe('wrong');
    expect(wrong.scoreThirds).toBe(0);

    expect(evaluateAnswer(sampleNatRange, { type: 'NAT', raw: '0.22', value: 0.22 }).status).toBe('correct');
    expect(evaluateAnswer(sampleNatRange, { type: 'NAT', raw: '0.225', value: 0.225 }).status).toBe('correct');
    expect(evaluateAnswer(sampleNatRange, { type: 'NAT', raw: '0.24', value: 0.24 }).status).toBe('wrong');

    const withTol: NatQuestion = { ...sampleNatExact, answer: 7.2, tolerance: 0.05 };
    expect(evaluateAnswer(withTol, { type: 'NAT', raw: '7.24', value: 7.24 }).status).toBe('correct');
    expect(evaluateAnswer(withTol, { type: 'NAT', raw: '7.3', value: 7.3 }).status).toBe('wrong');
  });

  it('formats exact thirds without floating-point drift', () => {
    expect(formatThirdsDecimal(-1)).toBe('−0.33');
    expect(formatThirdsDecimal(-2)).toBe('−0.67');
    expect(formatThirdsDecimal(-3)).toBe('−1.00');
    expect(formatThirdsSigned(6)).toBe('+2.00');
    expect(formatThirdsFraction(5)).toBe('1⅔');
    expect(formatThirdsFraction(-1)).toBe('−⅓');
    expect(formatThirdsFraction(0)).toBe('0');
  });

  it('parses valid numeric NAT inputs and rejects junk', () => {
    expect(parseNatInput('42')).toBe(42);
    expect(parseNatInput(' -3.14 ')).toBe(-3.14);
    expect(parseNatInput('.5')).toBe(0.5);
    expect(parseNatInput('')).toBeNull();
    expect(parseNatInput('-')).toBeNull();
    expect(parseNatInput('12abc')).toBeNull();
    expect(parseNatInput('1/3')).toBeNull();
  });

  it('computes accurate session summary by type and subject', () => {
    const qs = [sampleMcq1, sampleMcq2, sampleMsq2, sampleNatExact];
    const evals = {
      [sampleMcq1.id]: evaluateAnswer(sampleMcq1, { type: 'MCQ', value: 'A' }), // -1/3
      [sampleMcq2.id]: evaluateAnswer(sampleMcq2, { type: 'MCQ', value: 'D' }), // +2
      [sampleMsq2.id]: evaluateAnswer(sampleMsq2, { type: 'MSQ', value: ['A'] }), // 0 (wrong)
      // NAT skipped -> 0
    };
    const summary = computeSessionSummary(qs, evals);
    expect(summary.total).toBe(4);
    expect(summary.attempted).toBe(3);
    expect(summary.correct).toBe(1);
    expect(summary.wrong).toBe(2);
    expect(summary.skipped).toBe(1);
    expect(summary.maxThirds).toBe(21); // 7 marks
    expect(summary.scoreThirds).toBe(5); // 2 - 1/3 = 5/3
    expect(summary.penaltyThirds).toBe(-1);
    expect(summary.byType.MCQ.penaltyThirds).toBe(-1);
    expect(summary.byType.MSQ.penaltyThirds).toBe(0);
    expect(summary.byType.NAT.skipped).toBe(1);
  });
});

describe('subject normalization', () => {
  it('maps prompt aliases to canonical subjects', () => {
    expect(normalizeSubject('OS')).toBe('Operating Systems');
    expect(normalizeSubject('TOC')).toBe('Theory of Computation');
    expect(normalizeSubject('CN')).toBe('Computer Networks');
    expect(normalizeSubject('COA')).toBe('Computer Organization & Architecture');
    expect(normalizeSubject('Programming/DS')).toBe('Programming & Data Structures');
    expect(normalizeSubject('Discrete Math')).toBe('Discrete Mathematics');
    expect(normalizeSubject('Engineering Math')).toBe('Engineering Mathematics');
    expect(normalizeSubject('Aptitude')).toBe('General Aptitude');
    expect(normalizeSubject('Unknown Subject')).toBeNull();
  });
});

describe('schema validator', () => {
  it('rejects duplicate IDs, invalid marks, bad answer keys, and inverted NAT ranges', () => {
    const invalid = [
      { id: '1', year: 2023, subject: 'OS', topic: 'T', marks: 3, type: 'MCQ', question: 'Q', options: ['a', 'b', 'c', 'd'], answer: 'A', solution: 'S' },
      { id: '2', year: 2023, subject: 'OS', topic: 'T', marks: 1, type: 'MCQ', question: 'Q', options: ['a', 'b', 'c', 'd'], answer: 'E', solution: 'S' },
      { id: '3', year: 2023, subject: 'OS', topic: 'T', marks: 2, type: 'MSQ', question: 'Q', options: ['a', 'b', 'c', 'd'], answer: [], solution: 'S' },
      { id: '4', year: 2023, subject: 'OS', topic: 'T', marks: 2, type: 'NAT', question: 'Q', answer: { min: 10, max: 5 }, solution: 'S' },
      { id: '4', year: 2023, subject: 'OS', topic: 'T', marks: 1, type: 'NAT', question: 'Q', answer: 5, solution: 'S' },
    ];
    const res = validateQuestionArray(invalid);
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(4);
  });
});

describe('bundled public/data archive integrity (uploaded PDFs)', () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  const manifestPath = path.join(publicDir, 'data', 'manifest.json');

  it('validates manifest, every extracted paper JSON (65 Qs each), and every cropped question PNG', () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as ArchiveManifest;
    expect(manifest.years.length).toBe(9);

    let totalQuestions = 0;
    const allTypes = new Set<string>();

    for (const entry of manifest.years) {
      const filePath = path.join(publicDir, entry.file.replace(/^\.\//, ''));
      expect(fs.existsSync(filePath), `Missing paper JSON: ${filePath}`).toBe(true);
      const raw: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const result = validateQuestionArray(raw);
      expect(result.valid, `${entry.file} failed: ${result.errors.join('; ')}`).toBe(true);
      expect(result.questions.length, `${entry.file} should contain 65 questions`).toBe(65);
      totalQuestions += result.questions.length;

      for (const q of result.questions) {
        allTypes.add(q.type);
        expect(q.questionImage, `${q.id} missing questionImage`).toBeTruthy();
        if (q.questionImage) {
          const imgPath = path.join(publicDir, q.questionImage.src.replace(/^\.\//, ''));
          expect(fs.existsSync(imgPath), `Missing crop PNG: ${imgPath}`).toBe(true);
          expect(fs.statSync(imgPath).size, `Empty crop PNG: ${imgPath}`).toBeGreaterThan(500);
        }
        if (q.diagram) {
          const diagramPath = path.join(publicDir, q.diagram.src.replace(/^\.\//, ''));
          expect(fs.existsSync(diagramPath), `Missing diagram: ${diagramPath}`).toBe(true);
        }
      }
    }

    expect(totalQuestions).toBe(585);
    expect(allTypes.has('MCQ')).toBe(true);
    expect(allTypes.has('NAT')).toBe(true);
  });

  it('scores MTA (Marks to All) and NAT OR alternatives properly', () => {
    const mtaQ: McqQuestion = {
      ...sampleMcq1,
      id: 't-mta',
      mta: true,
    };
    expect(evaluateAnswer(mtaQ, { type: 'MCQ', value: 'D' }).status).toBe('correct');
    expect(evaluateAnswer(mtaQ, { type: 'MCQ', value: 'D' }).scoreThirds).toBe(3);

    const natOr: NatQuestion = {
      ...sampleNatExact,
      id: 't-nat-or',
      marks: 1,
      answer: { min: 13.3, max: 13.3 },
      natAlternatives: [
        { min: 13.3, max: 13.3 },
        { min: 13.5, max: 13.5 },
      ],
    };
    expect(evaluateAnswer(natOr, { type: 'NAT', raw: '13.3', value: 13.3 }).status).toBe('correct');
    expect(evaluateAnswer(natOr, { type: 'NAT', raw: '13.5', value: 13.5 }).status).toBe('correct');
    expect(evaluateAnswer(natOr, { type: 'NAT', raw: '13.4', value: 13.4 }).status).toBe('wrong');
  });
});
