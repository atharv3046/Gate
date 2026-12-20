import type { ArchiveManifest, YearDataset } from '../types';
import { validateQuestionArray } from './validator';

export interface LoadedArchive {
  manifest: ArchiveManifest;
  datasets: YearDataset[];
  loadErrors: string[];
}

export async function loadArchive(): Promise<LoadedArchive> {
  const res = await fetch('./data/manifest.json');
  if (!res.ok) {
    throw new Error(`Failed to load archive manifest (${res.status} ${res.statusText}).`);
  }

  const manifest = (await res.json()) as ArchiveManifest;
  const datasets: YearDataset[] = [];
  const loadErrors: string[] = [];

  await Promise.all(
    manifest.years.map(async (entry) => {
      try {
        const yearRes = await fetch(entry.file);
        if (!yearRes.ok) {
          loadErrors.push(`Could not load ${entry.file} (${yearRes.status}).`);
          return;
        }
        const rawJson: unknown = await yearRes.json();
        const result = validateQuestionArray(rawJson);
        if (!result.valid) {
          loadErrors.push(
            `Validation failed for ${entry.year} (${entry.file}): ${result.errors[0]}`
          );
          return;
        }
        datasets.push({
          id: entry.id ?? String(entry.year),
          year: entry.year,
          label: entry.label ?? `${entry.year} Set`,
          source: entry.source ?? 'JSON Archive',
          questions: result.questions,
        });
      } catch (err) {
        loadErrors.push(
          `Error loading ${entry.file}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    })
  );

  datasets.sort((a, b) => b.year - a.year);

  return { manifest, datasets, loadErrors };
}
