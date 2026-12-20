# Extraction & Housekeeping Scripts

- `inventory.mjs` — Scans `raw/papers/` and `raw/keys/`, checks PDF `%%EOF` integrity, lists missing years (`2007–2026`), and checks paper-to-key pairing:

  ```bash
  node scripts/inventory.mjs
  ```

## Planned Pipeline (`PDF → images/text → JSON`)

1. Put official question paper PDFs in `raw/papers/` (gitignored).
2. Put matching official final answer key PDFs in `raw/keys/` (gitignored), naming them consistently (e.g. `CS1 2024 Key.pdf`, `CS2 2024 Key.pdf`, `CS2023 Key.pdf`).
3. Render cropped question images (or diagram crops) into `public/questions/<year>-<set>/q01.png`, or extract selectable text + LaTeX into `public/data/years/<year>.json` (or `<year>-cs1.json`) and register them in `public/data/manifest.json`.
4. Note: `CS2007–CS2011`, `CS2019`, and `CS1 2021` are image-only/scanned PDFs, so they require OCR / vision transcription or cropped question PNGs rather than plain text extraction.
