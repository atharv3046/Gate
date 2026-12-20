import {
  OPTION_KEYS,
  type DiagramAsset,
  type NatRange,
  type OptionKey,
  type Question,
} from '../types';
import { normalizeSubject } from './subjects';

export interface ValidationResult {
  valid: boolean;
  questions: Question[];
  errors: string[];
  warnings: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionKey(value: unknown): value is OptionKey {
  return typeof value === 'string' && (OPTION_KEYS as readonly string[]).includes(value);
}

function parseDiagram(raw: unknown, prefix: string, errors: string[]): DiagramAsset | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'string') {
    if (!raw.trim()) {
      errors.push(`${prefix}: "diagram" string cannot be empty.`);
      return undefined;
    }
    return { src: raw.trim(), alt: 'Question diagram' };
  }
  if (!isRecord(raw) || typeof raw.src !== 'string' || !raw.src.trim()) {
    errors.push(`${prefix}: "diagram" must be a path string or an object with non-empty "src".`);
    return undefined;
  }
  return {
    src: raw.src.trim(),
    alt: typeof raw.alt === 'string' && raw.alt.trim() ? raw.alt.trim() : 'Question diagram',
    caption: typeof raw.caption === 'string' && raw.caption.trim() ? raw.caption.trim() : undefined,
  };
}

function parseNatAnswer(raw: unknown): number | NatRange | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  if (
    isRecord(raw) &&
    typeof raw.min === 'number' &&
    typeof raw.max === 'number' &&
    Number.isFinite(raw.min) &&
    Number.isFinite(raw.max) &&
    raw.min <= raw.max
  ) {
    return { min: raw.min, max: raw.max };
  }
  return null;
}

export function validateQuestionArray(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const questions: Question[] = [];

  if (!Array.isArray(raw)) {
    return {
      valid: false,
      questions: [],
      errors: ['Root JSON value must be an array of question objects.'],
      warnings: [],
    };
  }

  if (raw.length === 0) {
    return {
      valid: false,
      questions: [],
      errors: ['JSON array is empty. Add at least one question object.'],
      warnings: [],
    };
  }

  const seenIds = new Set<string>();

  raw.forEach((entry, index) => {
    const label = `Item #${index + 1}`;
    if (!isRecord(entry)) {
      errors.push(`${label}: expected a JSON object.`);
      return;
    }

    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!id) {
      errors.push(`${label}: missing non-empty string "id".`);
      return;
    }
    if (seenIds.has(id)) {
      errors.push(`${label} (${id}): duplicate question "id".`);
      return;
    }
    seenIds.add(id);

    const prefix = `${label} (${id})`;

    const year = entry.year;
    if (typeof year !== 'number' || !Number.isInteger(year) || year < 1987 || year > 2100) {
      errors.push(`${prefix}: "year" must be an integer between 1987 and 2100.`);
      return;
    }

    if (typeof entry.subject !== 'string' || !entry.subject.trim()) {
      errors.push(`${prefix}: missing non-empty string "subject".`);
      return;
    }
    const normalizedSubject = normalizeSubject(entry.subject);
    if (!normalizedSubject) {
      errors.push(
        `${prefix}: unrecognized subject "${entry.subject}". Use one of the 12 GATE CSE subjects (e.g. "Operating Systems", "DBMS", "TOC", "General Aptitude").`
      );
      return;
    }

    const topic = typeof entry.topic === 'string' && entry.topic.trim() ? entry.topic.trim() : 'General';
    if (topic === 'General' && entry.topic === undefined) {
      warnings.push(`${prefix}: missing "topic"; defaulted to "General".`);
    }

    if (entry.marks !== 1 && entry.marks !== 2) {
      errors.push(`${prefix}: "marks" must be 1 or 2.`);
      return;
    }

    if (entry.type !== 'MCQ' && entry.type !== 'MSQ' && entry.type !== 'NAT') {
      errors.push(`${prefix}: "type" must be "MCQ", "MSQ", or "NAT".`);
      return;
    }

    if (typeof entry.question !== 'string' || !entry.question.trim()) {
      errors.push(`${prefix}: missing non-empty string "question".`);
      return;
    }

    const solution =
      typeof entry.solution === 'string' && entry.solution.trim()
        ? entry.solution
        : 'No written solution provided yet.';
    if (typeof entry.solution !== 'string' || !entry.solution.trim()) {
      warnings.push(`${prefix}: missing "solution" text.`);
    }

    const diagram = parseDiagram(entry.diagram, prefix, errors);
    const questionImage = parseDiagram(entry.questionImage, prefix, errors);
    const source = typeof entry.source === 'string' && entry.source.trim() ? entry.source.trim() : undefined;
    const paperLabel = typeof entry.paperLabel === 'string' && entry.paperLabel.trim() ? entry.paperLabel.trim() : undefined;
    const section: 'GA' | 'CS' | undefined = entry.section === 'GA' || entry.section === 'CS' ? entry.section : undefined;
    const questionNumber =
      typeof entry.questionNumber === 'number' && Number.isInteger(entry.questionNumber)
        ? entry.questionNumber
        : undefined;
    const mta = entry.mta === true ? true : undefined;
    const searchText = typeof entry.searchText === 'string' && entry.searchText.trim() ? entry.searchText.trim() : undefined;
    const videoUrl =
      typeof entry.videoUrl === 'string' && /^https?:\/\//i.test(entry.videoUrl.trim())
        ? entry.videoUrl.trim()
        : undefined;
    const difficulty: 'Easy' | 'Medium' | 'Hard' | undefined =
      entry.difficulty === 'Easy' || entry.difficulty === 'Medium' || entry.difficulty === 'Hard'
        ? entry.difficulty
        : undefined;

    const base = {
      id,
      year,
      paperLabel,
      section,
      questionNumber,
      subject: normalizedSubject,
      rawSubject: entry.subject.trim(),
      topic,
      marks: entry.marks as 1 | 2,
      question: entry.question,
      solution,
      questionImage,
      diagram,
      mta,
      searchText,
      difficulty,
      source,
      videoUrl,
    };

    if (entry.type === 'MCQ') {
      if (!Array.isArray(entry.options) || entry.options.length !== 4 || !entry.options.every((o) => typeof o === 'string')) {
        errors.push(`${prefix}: MCQ requires an "options" array of exactly 4 strings.`);
        return;
      }
      if (!isOptionKey(entry.answer)) {
        errors.push(`${prefix}: MCQ "answer" must be "A", "B", "C", or "D".`);
        return;
      }
      questions.push({ ...base, type: 'MCQ', options: entry.options, answer: entry.answer });
      return;
    }

    if (entry.type === 'MSQ') {
      if (!Array.isArray(entry.options) || entry.options.length !== 4 || !entry.options.every((o) => typeof o === 'string')) {
        errors.push(`${prefix}: MSQ requires an "options" array of exactly 4 strings.`);
        return;
      }
      if (!Array.isArray(entry.answer) || entry.answer.length === 0 || !entry.answer.every(isOptionKey)) {
        errors.push(`${prefix}: MSQ "answer" must be a non-empty array of option keys (e.g. ["A", "C"]).`);
        return;
      }
      const uniqueKeys = [...new Set(entry.answer)].sort() as OptionKey[];
      questions.push({ ...base, type: 'MSQ', options: entry.options, answer: uniqueKeys });
      return;
    }

    const natAnswer = parseNatAnswer(entry.answer);
    if (natAnswer === null) {
      errors.push(`${prefix}: NAT "answer" must be a finite number or { "min": number, "max": number }.`);
      return;
    }
    const tolerance =
      typeof entry.tolerance === 'number' && Number.isFinite(entry.tolerance) && entry.tolerance >= 0
        ? entry.tolerance
        : undefined;
    const natAlternatives =
      Array.isArray(entry.natAlternatives)
        ? entry.natAlternatives
            .map((r) => parseNatAnswer(r))
            .filter((r): r is NatRange => typeof r === 'object' && r !== null)
        : undefined;

    questions.push({
      ...base,
      type: 'NAT',
      answer: natAnswer,
      natAlternatives: natAlternatives && natAlternatives.length > 0 ? natAlternatives : undefined,
      tolerance,
    });
  });

  return {
    valid: errors.length === 0,
    questions,
    errors,
    warnings,
  };
}
