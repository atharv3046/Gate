export type QuestionType = 'MCQ' | 'MSQ' | 'NAT';

export type OptionKey = 'A' | 'B' | 'C' | 'D';

export const OPTION_KEYS: readonly OptionKey[] = ['A', 'B', 'C', 'D'];

export type CanonicalSubject =
  | 'Algorithms'
  | 'DBMS'
  | 'Operating Systems'
  | 'Theory of Computation'
  | 'Computer Networks'
  | 'Computer Organization & Architecture'
  | 'Digital Logic'
  | 'Discrete Mathematics'
  | 'Engineering Mathematics'
  | 'Programming & Data Structures'
  | 'Compiler Design'
  | 'General Aptitude';

export interface DiagramAsset {
  src: string;
  alt: string;
  caption?: string;
}

export interface NatRange {
  min: number;
  max: number;
}

export interface BaseQuestion {
  id: string;
  year: number;
  paperLabel?: string;
  section?: 'GA' | 'CS';
  questionNumber?: number;
  subject: CanonicalSubject;
  rawSubject: string;
  topic: string;
  marks: 1 | 2;
  question: string;
  solution: string;
  questionImage?: DiagramAsset;
  diagram?: DiagramAsset;
  mta?: boolean;
  searchText?: string;
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  source?: string;
  videoUrl?: string;
}

export interface McqQuestion extends BaseQuestion {
  type: 'MCQ';
  options: [string, string, string, string] | string[];
  answer: OptionKey;
}

export interface MsqQuestion extends BaseQuestion {
  type: 'MSQ';
  options: [string, string, string, string] | string[];
  answer: OptionKey[];
}

export interface NatQuestion extends BaseQuestion {
  type: 'NAT';
  answer: number | NatRange;
  natAlternatives?: NatRange[];
  tolerance?: number;
}

export type Question = McqQuestion | MsqQuestion | NatQuestion;

export interface ManifestYearEntry {
  year: number;
  id?: string;
  file: string;
  label?: string;
  source?: string;
}

export interface ArchiveManifest {
  schemaVersion: number;
  title: string;
  note?: string;
  years: ManifestYearEntry[];
}

export interface YearDataset {
  id: string;
  year: number;
  label: string;
  source: string;
  questions: Question[];
  isCustom?: boolean;
}

export type UserAnswer =
  | { type: 'MCQ'; value: OptionKey }
  | { type: 'MSQ'; value: OptionKey[] }
  | { type: 'NAT'; raw: string; value: number };

export interface EvaluationResult {
  questionId: string;
  type: QuestionType;
  marks: 1 | 2;
  status: 'correct' | 'wrong' | 'skipped';
  /** Exact score delta in integer thirds of a mark (+6 = +2, -2 = -2/3, -1 = -1/3). */
  scoreThirds: number;
  /** Exact negative penalty applied in integer thirds (0 or negative). */
  penaltyThirds: number;
}

export interface BucketStats {
  label: string;
  total: number;
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  maxThirds: number;
  scoreThirds: number;
  penaltyThirds: number;
  accuracyPct: number;
}

export interface SessionSummary {
  total: number;
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  maxThirds: number;
  scoreThirds: number;
  penaltyThirds: number;
  accuracyPct: number;
  byType: Record<QuestionType, BucketStats>;
  bySubject: BucketStats[];
}

export interface QuizSessionConfig {
  title: string;
  subtitle: string;
  questions: Question[];
}
