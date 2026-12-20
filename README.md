# GATE CSE Archive

A static, zero-backend React + TypeScript quiz web app for practicing GATE CSE questions stored as plain JSON files — deployable directly to Vercel, Netlify, or GitHub Pages.

> **Copyright notice:** The bundled 2023 (20 Qs) and 2024 (6 Qs) datasets are **original, mathematically verified GATE-CSE-style practice questions** with original written explanations. They are labeled as `Original Practice` so you can safely extend or replace them with your own transcribed official papers (1987–present) and self-written explanations.

## Features (v1)

- **Practice by Year** (`public/data/years/<year>.json`) and **Practice by Subject** across all 12 GATE CSE subjects (`Algorithms`, `DBMS`, `Operating Systems`, `Theory of Computation`, `Computer Networks`, `Computer Organization & Architecture`, `Digital Logic`, `Discrete Mathematics`, `Engineering Mathematics`, `Programming & Data Structures`, `Compiler Design`, `General Aptitude`).
- **Combined Session Builder** to filter by Year, Subject, and Question Type (`MCQ`, `MSQ`, `NAT`).
- **Full GATE Question Types & Exact Marking:**
  - `MCQ`: Single correct choice, negative marking of `−1/3` (1-mark) and `−2/3` (2-mark).
  - `MSQ`: Multi-select exact match, **no negative marking**.
  - `NAT`: Numerical input (scalar, scalar with `tolerance`, or `{ min, max }` range), **no negative marking**.
  - Scores are computed internally in **integer thirds** so there is zero floating-point drift when summing `1/3` and `2/3` penalties.
- **Instant Feedback & Solutions:** Wrong answers automatically expand the written solution; correct answers keep it behind a toggle button.
- **Math, Code & Diagrams:**
  - Inline (`$...$`) and display (`$$...$$`) LaTeX rendered with **KaTeX**.
  - Fenced C code blocks highlighted via **highlight.js**.
  - Separate SVG/PNG diagrams loaded from `public/diagrams/` with click-to-zoom lightbox.
- **Session Summary:** Final score (decimal + exact fraction), accuracy %, negative penalty total, breakdown by question type and by subject, filterable question-by-question review, and `Retry Wrong` mode.
- **Built-in JSON Schema Guide & Local Validator:** Click **Schema & Import** in the header to inspect the format, validate a local `.json` file, and load it immediately into the archive for practice.
- **Light / Dark theme** toggle and keyboard shortcuts (`A–D` / `1–4` select, `Enter` check, `←` / `→` navigate).

## Directory Layout

```text
gate/
  raw/
    papers/            # Official question paper PDFs (gitignored)
    keys/              # Official answer key PDFs (gitignored)
    INVENTORY.md       # Local audit of papers, missing sets, and keys
  scripts/
    inventory.mjs      # Checks raw/papers & raw/keys pairing and PDF %%EOF integrity
  public/
    data/
      manifest.json    # Registers available year JSON files loaded at runtime
      years/           # 2023.json, 2024.json, ...
    diagrams/          # SVG/PNG diagrams for text-based questions
    questions/         # Reserved for cropped question PNGs (e.g. 2024-cs1/q01.png)
  src/
    components/        # HomeView, QuizView, SummaryView, SchemaModal, MathText, DiagramFigure
    lib/               # scoring, subjects, validator, dataLoader, tests
```

Run the local PDF & answer key inventory anytime:

```bash
node scripts/inventory.mjs
```

## Running Locally

```bash
pnpm install
pnpm dev
```

Verify types, run unit + archive integrity tests, and build for production:

```bash
pnpm test
pnpm build
```

## Adding More Years (1987–Present)

1. Save a JSON array at `public/data/years/2022.json`.
2. Place any diagram SVGs/PNGs under `public/diagrams/` and reference them with `"./diagrams/<file>"`.
3. Add an entry to `public/data/manifest.json`:

```json
{
  "year": 2022,
  "file": "./data/years/2022.json",
  "label": "GATE CSE 2022",
  "source": "Self-transcribed"
}
```

### Question JSON Schema

```json
{
  "id": "2023-cs-001",
  "year": 2023,
  "subject": "Operating Systems",
  "topic": "Deadlock",
  "marks": 2,
  "type": "MCQ",
  "question": "Question text with $O(n \\log n)$ and optional ```c code```.",
  "options": ["A", "B", "C", "D"],
  "answer": "B",
  "solution": "Written explanation...",
  "diagram": {
    "src": "./diagrams/example.svg",
    "alt": "Accessible diagram description",
    "caption": "Fig. 1 — Optional caption"
  }
}
```

- For `MSQ`: set `"type": "MSQ"` and `"answer": ["A", "C"]`.
- For `NAT`: omit `"options"`, set `"type": "NAT"`, and set `"answer"` to a number (e.g. `13`), optionally with `"tolerance": 0.01`, or a range object `{ "min": 0.22, "max": 0.23 }`.
- Optional fields: `"difficulty"` (`"Easy" | "Medium" | "Hard"`), `"source"`, `"videoUrl"`.

## Hosting

Because `vite.config.ts` sets `base: './'`, the static `dist/` folder works on **Vercel**, **Netlify**, and **GitHub Pages** subpaths with zero server configuration.

## Planned Later Additions (v2)

- User accounts and cloud progress sync (Firebase Auth / Supabase Auth + Firestore/Postgres)
- Bookmarks and persistent attempted/wrong lists
- Topic filters and difficulty tags
- Timed mock-test mode (3-hour GATE timer + mark-for-review state)
- Full-text search and longitudinal per-subject analytics
