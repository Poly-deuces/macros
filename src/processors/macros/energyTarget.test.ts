import {
  restingEnergy,
  computeAge,
  canComputeResting,
  recomputeRestingOnWeightChange,
  resolveDailyCalorieTarget,
  parseRestingEnergyLine,
  parseActiveEnergyLine,
  extractRestingEnergyFromLines,
  extractActiveEnergyFromLines,
  serializeEnergyLine,
  computeEnergyOnWeightChange,
  computeEnergyOnActiveEdit,
  EnergyParams,
  ActiveEnergyEditParams,
} from './energyTarget';

describe('restingEnergy (Mifflin–St Jeor)', () => {
  it('computes male BMR', () => {
    // 10*80 + 6.25*178 - 5*35 + 5
    expect(restingEnergy('male', 80, 178, 35)).toBeCloseTo(1742.5, 6);
  });

  it('computes female BMR', () => {
    // 10*65 + 6.25*165 - 5*30 - 161
    expect(restingEnergy('female', 65, 165, 30)).toBeCloseTo(1370.25, 6);
  });
});

describe('computeAge', () => {
  it('computes whole-year age from the block id date', () => {
    expect(computeAge('2026-11-28', '1990-01-01')).toBe(36);
    expect(computeAge('2026-11-28', '1990-12-01')).toBe(35); // birthday not yet reached
  });

  it('handles birthday boundaries', () => {
    expect(computeAge('2026-11-28', '2026-11-28')).toBe(0); // born today
    expect(computeAge('2026-03-01', '2000-02-29')).toBe(26); // leap-year birth
    expect(computeAge('2026-02-28', '2000-02-29')).toBe(25);
  });

  it('returns null for invalid or future dates', () => {
    expect(computeAge('2026-11-28', '2027-01-01')).toBeNull(); // future dob
    expect(computeAge('not-a-date', '1990-01-01')).toBeNull();
    expect(computeAge('2026-11-28', '')).toBeNull();
    expect(computeAge('', '1990-01-01')).toBeNull();
  });
});

describe('canComputeResting', () => {
  it('requires positive weight, positive height and a non-negative age', () => {
    expect(canComputeResting(80, 178, 35)).toBe(true);
    expect(canComputeResting(null, 178, 35)).toBe(false);
    expect(canComputeResting(80, 0, 35)).toBe(false);
    expect(canComputeResting(80, 178, null)).toBe(false);
    expect(canComputeResting(0, 178, 35)).toBe(false);
  });
});

describe('recomputeRestingOnWeightChange', () => {
  it('applies the linear weight term', () => {
    expect(recomputeRestingOnWeightChange(1700, 80, 80.5)).toBe(1705);
    expect(recomputeRestingOnWeightChange(1700, 80, 78)).toBe(1680);
  });

  it('keeps full floating-point precision internally', () => {
    expect(recomputeRestingOnWeightChange(1742.5, 80, 80.1)).toBe(1743.5);
  });

  it('signals re-initialisation when resting is missing or <= 0', () => {
    expect(recomputeRestingOnWeightChange(null, 80, 78)).toBeNull();
    expect(recomputeRestingOnWeightChange(0, 80, 78)).toBeNull();
    expect(recomputeRestingOnWeightChange(-10, 80, 78)).toBeNull();
    expect(recomputeRestingOnWeightChange(1700, null, 78)).toBeNull();
  });
});

describe('resolveDailyCalorieTarget', () => {
  it('manual mode always returns the manual target', () => {
    expect(resolveDailyCalorieTarget('manual', 2000, 1700, 300)).toBe(2000);
  });

  it('automatic mode sums a valid snapshot', () => {
    expect(resolveDailyCalorieTarget('automatic', 2000, 1700, 300)).toBe(2000);
    expect(resolveDailyCalorieTarget('automatic', 2000, 1700, 0)).toBe(1700); // active 0 valid
  });

  it('falls back to manual target when the snapshot is incomplete', () => {
    expect(resolveDailyCalorieTarget('automatic', 2000, null, 300)).toBe(2000);
    expect(resolveDailyCalorieTarget('automatic', 2000, 1700, null)).toBe(2000);
  });
});

describe('metadata parsing', () => {
  it('parses active_energy with 0 as a legal value', () => {
    expect(parseActiveEnergyLine('active_energy: 0')).toBe(0);
    expect(parseActiveEnergyLine('active_energy: 300')).toBe(300);
    expect(parseActiveEnergyLine('active_energy: abc')).toBeNull();
    expect(parseActiveEnergyLine('active_energy: -100')).toBeNull();
  });

  it('parses resting_energy as strictly positive', () => {
    expect(parseRestingEnergyLine('resting_energy: 1700')).toBe(1700);
    expect(parseRestingEnergyLine('resting_energy: 0')).toBeNull();
    expect(parseRestingEnergyLine('resting_energy: abc')).toBeNull();
  });

  it('extracts snapshots from lines', () => {
    const lines = ['weight: 80', 'resting_energy: 1700', 'active_energy: 0', 'meal: Breakfast'];
    expect(extractRestingEnergyFromLines(lines)).toBe(1700);
    expect(extractActiveEnergyFromLines(lines)).toBe(0);
  });

  it('serializes energy lines', () => {
    expect(serializeEnergyLine('resting_energy', 1700)).toBe('resting_energy: 1700');
    expect(serializeEnergyLine('active_energy', 0)).toBe('active_energy: 0');
  });
});

function weightParams(overrides: Partial<EnergyParams>): EnergyParams {
  return {
    mode: 'automatic',
    sex: 'male',
    heightCm: 178,
    dateOfBirth: '1990-01-01',
    defaultActiveEnergy: 400,
    blockId: '2026-11-28',
    wOld: 80,
    restingOld: 1700,
    activeOld: 300,
    ...overrides,
  };
}

describe('computeEnergyOnWeightChange', () => {
  it('auto mode recomputes resting linearly and preserves active energy', () => {
    const r = computeEnergyOnWeightChange(weightParams({}), 80.5);
    expect(r.resting).toBe(1705);
    expect(r.active).toBe(300);
  });

  it('preserves active energy of 0 on weight change', () => {
    const r = computeEnergyOnWeightChange(weightParams({ activeOld: 0 }), 81);
    expect(r.resting).toBe(1710);
    expect(r.active).toBe(0);
  });

  it('manual mode leaves energy untouched', () => {
    const r = computeEnergyOnWeightChange(weightParams({ mode: 'manual' }), 85);
    expect(r.resting).toBeNull();
    expect(r.active).toBeNull();
  });

  it('initialises from the full formula when resting is missing and params are complete', () => {
    const r = computeEnergyOnWeightChange(
      weightParams({ restingOld: null, activeOld: null, wOld: null }),
      80
    );
    // age = 36 (2026-11-28 - 1990-01-01), male, 80kg, 178cm
    expect(r.resting).toBeCloseTo(restingEnergy('male', 80, 178, 36), 6);
    expect(r.active).toBe(400); // default active energy
  });

  it('preserves an existing active energy during re-initialisation', () => {
    const r = computeEnergyOnWeightChange(
      weightParams({ restingOld: 0, activeOld: 250, wOld: 80 }),
      80
    );
    expect(r.resting).toBeCloseTo(restingEnergy('male', 80, 178, 36), 6);
    expect(r.active).toBe(250);
  });

  it('returns null resting/active when params are incomplete', () => {
    const r = computeEnergyOnWeightChange(
      weightParams({ restingOld: null, activeOld: null, heightCm: 0, wOld: null }),
      80
    );
    expect(r.resting).toBeNull();
    expect(r.active).toBeNull();
  });
});

function activeParams(overrides: Partial<ActiveEnergyEditParams>): ActiveEnergyEditParams {
  return {
    mode: 'automatic',
    sex: 'male',
    heightCm: 178,
    dateOfBirth: '1990-01-01',
    blockId: '2026-11-28',
    weightKg: 80,
    restingOld: 1700,
    ...overrides,
  };
}

describe('computeEnergyOnActiveEdit', () => {
  it('always writes the user active energy', () => {
    expect(computeEnergyOnActiveEdit(activeParams({}), 500).active).toBe(500);
    expect(computeEnergyOnActiveEdit(activeParams({}), 0).active).toBe(0);
  });

  it('does not re-initialise resting when a valid snapshot exists', () => {
    expect(computeEnergyOnActiveEdit(activeParams({}), 500).resting).toBeNull();
  });

  it('initialises resting when missing and params are complete', () => {
    const r = computeEnergyOnActiveEdit(activeParams({ restingOld: null }), 500);
    expect(r.resting).toBeCloseTo(restingEnergy('male', 80, 178, 36), 6);
  });

  it('manual mode never initialises resting', () => {
    expect(
      computeEnergyOnActiveEdit(activeParams({ mode: 'manual', restingOld: null }), 500).resting
    ).toBeNull();
  });

  it('leaves resting null when params are incomplete', () => {
    const r = computeEnergyOnActiveEdit(activeParams({ restingOld: null, heightCm: 0 }), 500);
    expect(r.resting).toBeNull();
  });
});
