/**
 * Daily calorie-target helpers for `macros` code blocks.
 *
 * Pure functions with no Obsidian/plugin imports so they can be unit-tested in
 * isolation. A macros block may carry `resting_energy` (kcal, BMR) and
 * `active_energy` (kcal, >= 0) snapshots; in "automatic" mode the daily target
 * is their sum, otherwise the fixed manual target is used.
 */

export type Sex = 'male' | 'female';
export type CalorieTargetMode = 'manual' | 'automatic';

export const RESTING_ENERGY_KEY = 'resting_energy';
export const ACTIVE_ENERGY_KEY = 'active_energy';

/** Mifflin–St Jeor resting (basal) energy, in kcal. */
export function restingEnergy(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === 'male' ? base + 5 : base - 161;
}

interface DateParts {
  y: number;
  m: number;
  d: number;
}

function parseDateParts(s: string | null | undefined): DateParts | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec((s ?? '').trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

/** Whole-year age of `dob` at `dateId`, or null when either date is invalid/future. */
export function computeAge(
  dateId: string | null | undefined,
  dob: string | null | undefined
): number | null {
  const id = parseDateParts(dateId);
  const birth = parseDateParts(dob);
  if (!id || !birth) return null;
  const before =
    birth.y > id.y ||
    (birth.y === id.y && (birth.m > id.m || (birth.m === id.m && birth.d > id.d)));
  if (before) return null; // future birth date
  let age = id.y - birth.y;
  if (id.m < birth.m || (id.m === birth.m && id.d < birth.d)) age--;
  return age;
}

export function canComputeResting(
  weightKg: number | null | undefined,
  heightCm: number | null | undefined,
  age: number | null | undefined
): boolean {
  return (
    typeof weightKg === 'number' &&
    weightKg > 0 &&
    typeof heightCm === 'number' &&
    heightCm > 0 &&
    typeof age === 'number' &&
    age >= 0
  );
}

/**
 * Recompute resting energy after a weight change using Mifflin's linear weight
 * term (coefficient 10). Returns null when there is no valid previous resting
 * snapshot, signalling the caller to (re)initialise via the full formula.
 */
export function recomputeRestingOnWeightChange(
  restingOld: number | null,
  wOld: number | null,
  wNew: number
): number | null {
  if (restingOld === null || restingOld <= 0 || wOld === null) return null;
  return restingOld + 10 * (wNew - wOld);
}

/** Resolve the effective daily calorie target for a single block. */
export function resolveDailyCalorieTarget(
  mode: CalorieTargetMode,
  manualTarget: number,
  resting: number | null,
  active: number | null
): number {
  if (mode === 'manual') return manualTarget;
  if (resting !== null && active !== null) return resting + active;
  return manualTarget; // incomplete snapshot / invalid params → fall back
}

// ---------------------------------------------------------------------------
// Metadata parsing / serialisation
// ---------------------------------------------------------------------------

export function isRestingEnergyLine(line: string): boolean {
  return line.trim().toLowerCase().startsWith('resting_energy:');
}

export function isActiveEnergyLine(line: string): boolean {
  return line.trim().toLowerCase().startsWith('active_energy:');
}

function parseNumberAfterPrefix(line: string, prefix: string): number | null {
  const trimmed = line.trim();
  if (!trimmed.toLowerCase().startsWith(prefix)) return null;
  const raw = trimmed.substring(prefix.length).trim();
  if (!/^\d+(\.\d+)?$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Parse a `resting_energy:` line (must be > 0). */
export function parseRestingEnergyLine(line: string): number | null {
  const n = parseNumberAfterPrefix(line, 'resting_energy:');
  return n !== null && n > 0 ? n : null;
}

/** Parse an `active_energy:` line (0 is a valid value, null only when missing). */
export function parseActiveEnergyLine(line: string): number | null {
  return parseNumberAfterPrefix(line, 'active_energy:');
}

export function extractRestingEnergyFromLines(lines: string[]): number | null {
  for (const line of lines) {
    const v = parseRestingEnergyLine(line);
    if (v !== null) return v;
  }
  return null;
}

export function extractActiveEnergyFromLines(lines: string[]): number | null {
  for (const line of lines) {
    if (!isActiveEnergyLine(line)) continue;
    const v = parseActiveEnergyLine(line);
    if (v !== null) return v;
  }
  return null;
}

export function serializeEnergyLine(
  key: typeof RESTING_ENERGY_KEY | typeof ACTIVE_ENERGY_KEY,
  value: number
): string {
  return `${key}: ${value}`;
}

// ---------------------------------------------------------------------------
// Energy-update computation (pure, unit-tested)
// ---------------------------------------------------------------------------

export interface EnergyParams {
  mode: CalorieTargetMode;
  sex: Sex;
  heightCm: number;
  dateOfBirth: string;
  defaultActiveEnergy: number;
  blockId: string;
  wOld: number | null;
  restingOld: number | null;
  activeOld: number | null;
}

export interface EnergyUpdate {
  /** null = do not write this line. */
  resting: number | null;
  /** null = do not write this line. */
  active: number | null;
}

/** Compute the resting/active snapshot after the user edits the block weight. */
export function computeEnergyOnWeightChange(p: EnergyParams, wNew: number): EnergyUpdate {
  if (p.mode === 'manual') {
    return { resting: null, active: null }; // manual mode: leave energy untouched
  }

  const age = computeAge(p.blockId, p.dateOfBirth);

  let resting: number | null = null;
  if (p.restingOld !== null && p.restingOld > 0 && p.wOld !== null) {
    resting = p.restingOld + 10 * (wNew - p.wOld);
  } else if (canComputeResting(wNew, p.heightCm, age)) {
    resting = restingEnergy(p.sex, wNew, p.heightCm, age);
  }

  let active: number | null = null;
  if (p.activeOld !== null) {
    active = p.activeOld; // preserve existing (including 0)
  } else if (resting !== null) {
    active = p.defaultActiveEnergy; // only initialise active when resting computed
  }

  return { resting, active };
}

export interface ActiveEnergyEditParams {
  mode: CalorieTargetMode;
  sex: Sex;
  heightCm: number;
  dateOfBirth: string;
  blockId: string;
  weightKg: number | null;
  restingOld: number | null;
}

/** Compute the snapshot after the user edits the active energy (or resets it). */
export function computeEnergyOnActiveEdit(
  p: ActiveEnergyEditParams,
  activeNew: number
): EnergyUpdate {
  let resting: number | null = null;
  if (p.mode === 'automatic' && (p.restingOld === null || p.restingOld <= 0)) {
    const age = computeAge(p.blockId, p.dateOfBirth);
    if (canComputeResting(p.weightKg, p.heightCm, age)) {
      resting = restingEnergy(p.sex, p.weightKg, p.heightCm, age);
    }
  }
  return { resting, active: activeNew };
}
