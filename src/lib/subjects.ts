import type { CanonicalSubject } from '../types';

export interface SubjectDefinition {
  name: CanonicalSubject;
  short: string;
  displayLabel: string;
  aliases: string[];
}

export const SUBJECT_LIST: readonly SubjectDefinition[] = [
  {
    name: 'Algorithms',
    short: 'ALGO',
    displayLabel: 'Algorithms',
    aliases: ['algorithms', 'algo', 'daa', 'design and analysis of algorithms'],
  },
  {
    name: 'DBMS',
    short: 'DBMS',
    displayLabel: 'DBMS',
    aliases: ['dbms', 'databases', 'database management systems', 'database'],
  },
  {
    name: 'Operating Systems',
    short: 'OS',
    displayLabel: 'Operating Systems',
    aliases: ['operating systems', 'operating system', 'os'],
  },
  {
    name: 'Theory of Computation',
    short: 'TOC',
    displayLabel: 'Theory of Computation',
    aliases: ['theory of computation', 'toc', 'automata', 'formal languages'],
  },
  {
    name: 'Computer Networks',
    short: 'CN',
    displayLabel: 'Computer Networks',
    aliases: ['computer networks', 'computer network', 'cn', 'networks'],
  },
  {
    name: 'Computer Organization & Architecture',
    short: 'COA',
    displayLabel: 'Computer Org & Arch',
    aliases: [
      'computer organization & architecture',
      'computer organization and architecture',
      'computer organization',
      'coa',
      'co',
      'architecture',
    ],
  },
  {
    name: 'Digital Logic',
    short: 'DL',
    displayLabel: 'Digital Logic',
    aliases: ['digital logic', 'dl', 'dld', 'digital design'],
  },
  {
    name: 'Discrete Mathematics',
    short: 'DM',
    displayLabel: 'Discrete Math',
    aliases: ['discrete mathematics', 'discrete math', 'dm'],
  },
  {
    name: 'Engineering Mathematics',
    short: 'EM',
    displayLabel: 'Engineering Math',
    aliases: ['engineering mathematics', 'engineering math', 'eng math', 'em', 'maths'],
  },
  {
    name: 'Programming & Data Structures',
    short: 'P&DS',
    displayLabel: 'Programming & DS',
    aliases: [
      'programming & data structures',
      'programming and data structures',
      'programming/ds',
      'programming & ds',
      'pds',
      'p&ds',
      'c programming',
      'data structures',
    ],
  },
  {
    name: 'Compiler Design',
    short: 'CD',
    displayLabel: 'Compiler Design',
    aliases: ['compiler design', 'compilers', 'compiler', 'cd'],
  },
  {
    name: 'General Aptitude',
    short: 'GA',
    displayLabel: 'Aptitude',
    aliases: ['general aptitude', 'aptitude', 'ga'],
  },
] as const;

const ALIAS_MAP = new Map<string, CanonicalSubject>();
for (const def of SUBJECT_LIST) {
  ALIAS_MAP.set(def.name.toLowerCase(), def.name);
  for (const alias of def.aliases) {
    ALIAS_MAP.set(alias.toLowerCase(), def.name);
  }
}

export function normalizeSubject(input: string): CanonicalSubject | null {
  const key = input.trim().toLowerCase().replace(/\s+/g, ' ');
  return ALIAS_MAP.get(key) ?? null;
}

export function getSubjectMeta(subject: CanonicalSubject): SubjectDefinition {
  const found = SUBJECT_LIST.find((s) => s.name === subject);
  if (!found) {
    throw new Error(`Unknown canonical subject: ${subject}`);
  }
  return found;
}
