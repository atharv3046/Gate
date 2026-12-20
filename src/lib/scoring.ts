import type {
  BucketStats,
  EvaluationResult,
  OptionKey,
  Question,
  QuestionType,
  SessionSummary,
  UserAnswer,
} from '../types';

/**
 * All score arithmetic is performed in integer thirds of a mark:
 *   +1 mark   = +3 thirds
 *   +2 marks  = +6 thirds
 *   MCQ -1/3  = -1 third
 *   MCQ -2/3  = -2 thirds
 * This avoids IEEE-754 rounding drift completely.
 */
export function getNegativePenaltyThirds(question: Pick<Question, 'type' | 'marks'>): number {
  if (question.type !== 'MCQ') return 0;
  return question.marks === 1 ? -1 : -2;
}

export function formatThirdsDecimal(thirds: number): string {
  if (thirds === 0) return '0.00';
  const sign = thirds < 0 ? '−' : '';
  const value = Math.abs(thirds) / 3;
  return `${sign}${value.toFixed(2)}`;
}

export function formatThirdsSigned(thirds: number): string {
  if (thirds === 0) return '0.00';
  const sign = thirds > 0 ? '+' : '−';
  const value = Math.abs(thirds) / 3;
  return `${sign}${value.toFixed(2)}`;
}

export function formatThirdsFraction(thirds: number): string {
  if (thirds === 0) return '0';
  const sign = thirds < 0 ? '−' : '';
  const abs = Math.abs(thirds);
  const whole = Math.floor(abs / 3);
  const rem = abs % 3;
  if (rem === 0) return `${sign}${whole}`;
  const frac = rem === 1 ? '⅓' : '⅔';
  return whole > 0 ? `${sign}${whole}${frac}` : `${sign}${frac}`;
}

export function parseNatInput(raw: string): number | null {
  const cleaned = raw.trim();
  if (cleaned === '' || cleaned === '-' || cleaned === '+' || cleaned === '.') {
    return null;
  }
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function isOptionSetEqual(a: readonly OptionKey[], b: readonly OptionKey[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== setB.size) return false;
  for (const item of setA) {
    if (!setB.has(item)) return false;
  }
  return true;
}

export function evaluateAnswer(question: Question, response?: UserAnswer): EvaluationResult {
  if (!response) {
    return {
      questionId: question.id,
      type: question.type,
      marks: question.marks,
      status: 'skipped',
      scoreThirds: 0,
      penaltyThirds: 0,
    };
  }

  let isCorrect = false;

  if (question.mta) {
    isCorrect = true;
  } else if (question.type === 'MCQ' && response.type === 'MCQ') {
    isCorrect = response.value === question.answer;
  } else if (question.type === 'MSQ' && response.type === 'MSQ') {
    isCorrect = isOptionSetEqual(response.value, question.answer);
  } else if (question.type === 'NAT' && response.type === 'NAT') {
    const val = response.value;
    if (question.natAlternatives && question.natAlternatives.length > 0) {
      isCorrect = question.natAlternatives.some(
        (r) => val >= r.min - 1e-12 && val <= r.max + 1e-12
      );
    } else if (typeof question.answer === 'number') {
      const tol = question.tolerance ?? 1e-6;
      isCorrect = Math.abs(val - question.answer) <= tol + 1e-12;
    } else {
      isCorrect = val >= question.answer.min - 1e-12 && val <= question.answer.max + 1e-12;
    }
  }

  if (isCorrect) {
    return {
      questionId: question.id,
      type: question.type,
      marks: question.marks,
      status: 'correct',
      scoreThirds: question.marks * 3,
      penaltyThirds: 0,
    };
  }

  const penalty = getNegativePenaltyThirds(question);
  return {
    questionId: question.id,
    type: question.type,
    marks: question.marks,
    status: 'wrong',
    scoreThirds: penalty,
    penaltyThirds: penalty,
  };
}

export function formatCorrectAnswer(question: Question): string {
  if (question.mta) return 'Marks to All (MTA)';
  if (question.type === 'MCQ') return question.answer;
  if (question.type === 'MSQ') return [...question.answer].sort().join(', ');
  if (question.natAlternatives && question.natAlternatives.length > 0) {
    return question.natAlternatives
      .map((r) => (Math.abs(r.min - r.max) < 1e-9 ? `${r.min}` : `${r.min} to ${r.max}`))
      .join(' OR ');
  }
  if (typeof question.answer === 'number') {
    if (question.tolerance && question.tolerance > 0) {
      return `${question.answer} (±${question.tolerance})`;
    }
    return String(question.answer);
  }
  return `${question.answer.min} to ${question.answer.max}`;
}

export function formatUserAnswer(response?: UserAnswer): string {
  if (!response) return 'Not attempted';
  if (response.type === 'MCQ') return response.value;
  if (response.type === 'MSQ') return [...response.value].sort().join(', ');
  return response.raw.trim() || String(response.value);
}

function emptyBucket(label: string): BucketStats {
  return {
    label,
    total: 0,
    attempted: 0,
    correct: 0,
    wrong: 0,
    skipped: 0,
    maxThirds: 0,
    scoreThirds: 0,
    penaltyThirds: 0,
    accuracyPct: 0,
  };
}

function addResultToBucket(bucket: BucketStats, result: EvaluationResult): void {
  bucket.total += 1;
  bucket.maxThirds += result.marks * 3;
  bucket.scoreThirds += result.scoreThirds;
  bucket.penaltyThirds += result.penaltyThirds;

  if (result.status === 'skipped') {
    bucket.skipped += 1;
  } else {
    bucket.attempted += 1;
    if (result.status === 'correct') {
      bucket.correct += 1;
    } else {
      bucket.wrong += 1;
    }
  }

  bucket.accuracyPct = bucket.attempted > 0 ? Math.round((bucket.correct / bucket.attempted) * 100) : 0;
}

export function computeSessionSummary(
  questions: readonly Question[],
  evaluations: Readonly<Record<string, EvaluationResult>>
): SessionSummary {
  const byType: Record<QuestionType, BucketStats> = {
    MCQ: emptyBucket('MCQ'),
    MSQ: emptyBucket('MSQ'),
    NAT: emptyBucket('NAT'),
  };

  const subjectMap = new Map<string, BucketStats>();
  const overall = emptyBucket('Overall');

  for (const q of questions) {
    const res = evaluations[q.id] ?? evaluateAnswer(q);
    addResultToBucket(overall, res);
    addResultToBucket(byType[q.type], res);

    let subBucket = subjectMap.get(q.subject);
    if (!subBucket) {
      subBucket = emptyBucket(q.subject);
      subjectMap.set(q.subject, subBucket);
    }
    addResultToBucket(subBucket, res);
  }

  const bySubject = [...subjectMap.values()].sort((a, b) => a.label.localeCompare(b.label));

  return {
    total: overall.total,
    attempted: overall.attempted,
    correct: overall.correct,
    wrong: overall.wrong,
    skipped: overall.skipped,
    maxThirds: overall.maxThirds,
    scoreThirds: overall.scoreThirds,
    penaltyThirds: overall.penaltyThirds,
    accuracyPct: overall.accuracyPct,
    byType,
    bySubject,
  };
}
