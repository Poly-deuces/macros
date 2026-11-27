/**
 * Body-weight snapshot helpers for `macros` code blocks.
 *
 * Pure functions with no Obsidian/plugin imports so they can be unit-tested in
 * isolation. A macros block may carry an optional `weight:` metadata line that
 * stores the day's body weight (in kg) as a snapshot, independent of the global
 * default in settings.
 */

export const WEIGHT_PREFIX = 'weight:';

/** Matches a complete, positive decimal number (e.g. "80", "80.5"). */
const FULL_NUMBER_RE = /^\d+(\.\d+)?$/;

/**
 * Returns true when a line is block metadata (`id:` / `weight:` /
 * `resting_energy:` / `active_energy:`) rather than a food record. Used by every
 * parser entry point to keep metadata out of the food pipeline.
 */
export function isMetadataLine(line: string): boolean {
  const lower = line.trim().toLowerCase();
  return (
    lower.startsWith('id:') ||
    lower.startsWith('weight:') ||
    lower.startsWith('resting_energy:') ||
    lower.startsWith('active_energy:')
  );
}

/** True when a line is specifically a `weight:` metadata line. */
export function isWeightLine(line: string): boolean {
  return line.trim().toLowerCase().startsWith('weight:');
}

/**
 * Strictly validate a raw body-weight value.
 *
 * Rejects empty strings, partial numbers ("80.", ".5"), zero, negatives, NaN and
 * Infinity. Accepts only a complete positive decimal (integer or fractional).
 */
export function parseBodyWeight(raw: string | number | null | undefined): number | null {
  if (raw == null) return null;
  const value = typeof raw === 'number' ? String(raw) : raw.trim();
  if (!FULL_NUMBER_RE.test(value)) return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  if (num <= 0) return null;
  return num;
}

/** Parse a single `weight:` line into a kg number, or null when invalid/absent. */
export function parseWeightLine(line: string): number | null {
  if (!isWeightLine(line)) return null;
  const raw = line.trim().substring(WEIGHT_PREFIX.length).trim();
  return parseBodyWeight(raw);
}

/** Extract the first valid body-weight snapshot from a block's lines. */
export function extractWeightFromLines(lines: string[]): number | null {
  for (const line of lines) {
    if (!isWeightLine(line)) continue;
    const weight = parseWeightLine(line);
    if (weight !== null) return weight;
  }
  return null;
}

/** Serialize a weight snapshot line (always a single, clean `weight:` line). */
export function serializeWeightLine(kg: number): string {
  return `${WEIGHT_PREFIX} ${kg}`;
}

/** True when a kg value is usable for grams-per-kg math. */
export function isValidBodyWeight(kg: number | null | undefined): kg is number {
  return typeof kg === 'number' && Number.isFinite(kg) && kg > 0;
}

/**
 * Seed a `weight:` snapshot into a list of block lines when it is missing and a
 * valid default is available. Used by the write-back paths that create a "daily
 * snapshot" on the first real data write. Returns the input unchanged when no
 * seeding is needed (so a null default never writes, and an existing snapshot is
 * never duplicated).
 */
export function seedWeightIfMissing(
  lines: string[],
  defaultKg: number | null | undefined
): string[] {
  if (!isValidBodyWeight(defaultKg)) return lines;
  if (lines.some((l) => isWeightLine(l))) return lines;
  return [serializeWeightLine(defaultKg), ...lines];
}

/**
 * Format grams-per-kg with two decimals, or null when the weight is unusable
 * (missing, zero, negative, NaN or Infinity).
 */
export function formatGramsPerKg(grams: number, kg: number | null | undefined): string | null {
  if (!isValidBodyWeight(kg)) return null;
  return (grams / kg).toFixed(2);
}
