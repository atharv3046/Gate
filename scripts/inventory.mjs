import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const papersDir = path.join(root, 'raw', 'papers');
const keysDir = path.join(root, 'raw', 'keys');

function listPdfs(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.pdf'))
    .sort();
}

function checkEof(filePath) {
  const size = fs.statSync(filePath).size;
  const readLen = Math.min(1024, size);
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(readLen);
    fs.readSync(fd, buf, 0, readLen, size - readLen);
    return buf.includes(Buffer.from('%%EOF'));
  } finally {
    fs.closeSync(fd);
  }
}

function parseYearSet(filename) {
  const yearMatch = filename.match(/(19\d{2}|20\d{2})/);
  const year = yearMatch ? Number(yearMatch[1]) : null;
  const setMatch = filename.match(/cs[-_\s]?([123])(?!\d)/i);
  const set = setMatch ? `CS${setMatch[1]}` : null;
  return { year, set };
}

const EMBEDDED_FULL_KEYS = new Set([
  'CS2012.pdf',
  'CS2014.pdf',
  'CS2016.pdf',
  'CS2 2017.pdf',
  'CS2018.pdf',
  'CS2020.pdf',
]);
const EMBEDDED_PARTIAL_KEYS = new Set(['CS2015.pdf']);

const papers = listPdfs(papersDir);
const keys = listPdfs(keysDir);

const keyTokens = new Set(
  keys.map((k) => {
    const { year, set } = parseYearSet(k);
    return year ? `${year}-${set ?? 'SINGLE'}` : k.toLowerCase();
  })
);

console.log(`Papers in raw/papers/: ${papers.length}`);
console.log(`Keys   in raw/keys/:   ${keys.length}\n`);

const yearsFound = new Set();
const issues = [];

for (const name of papers) {
  const fp = path.join(papersDir, name);
  const sizeMb = (fs.statSync(fp).size / (1024 * 1024)).toFixed(2);
  const eofOk = checkEof(fp);
  const { year, set } = parseYearSet(name);
  if (year) yearsFound.add(year);

  const expectedKeyToken = year ? `${year}-${set ?? 'SINGLE'}` : null;
  const hasSeparateKey = expectedKeyToken ? keyTokens.has(expectedKeyToken) : false;

  const statusFlags = [];
  if (!eofOk) {
    statusFlags.push('CORRUPT/NO-EOF');
    issues.push(`${name}: missing %%EOF marker (file may be truncated — re-download)`);
  }
  if (hasSeparateKey) {
    statusFlags.push('separate-key');
  } else if (EMBEDDED_FULL_KEYS.has(name)) {
    statusFlags.push('embedded-key');
  } else if (EMBEDDED_PARTIAL_KEYS.has(name)) {
    statusFlags.push('partial-key (NAT only)');
  } else {
    statusFlags.push('no-key');
  }

  console.log(
    `  ${name.padEnd(16)} ${sizeMb.padStart(6)} MB  ${(set ?? 'SINGLE').padEnd(6)}  ${statusFlags.join(' | ')}`
  );
}

const missingYears = [];
for (let y = 2007; y <= 2025; y++) {
  if (!yearsFound.has(y)) missingYears.push(y);
}

console.log(`\nMissing years (2007-2025): ${missingYears.length ? missingYears.join(', ') : 'None'}`);
if (issues.length) {
  console.log('\nIntegrity warnings:');
  for (const msg of issues) console.log(`  - ${msg}`);
}
