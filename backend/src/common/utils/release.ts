import { readFileSync } from 'fs';
import { resolve } from 'path';

// Deployment writes this marker beside the compiled backend/packages directories.
export function readReleaseId(): string | null {
  try {
    const value: unknown = JSON.parse(readFileSync(resolve(__dirname, '../../../../release.json'), 'utf8'));
    if (value && typeof value === 'object' && 'sha' in value && typeof value.sha === 'string' && /^[a-f0-9]{40}$/.test(value.sha)) return value.sha;
  } catch { /* Local development has no release marker. */ }
  return null;
}
