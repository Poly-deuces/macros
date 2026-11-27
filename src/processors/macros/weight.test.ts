import {
  WEIGHT_PREFIX,
  isMetadataLine,
  isWeightLine,
  parseBodyWeight,
  parseWeightLine,
  extractWeightFromLines,
  serializeWeightLine,
  isValidBodyWeight,
  seedWeightIfMissing,
  formatGramsPerKg,
} from './weight';

describe('parseBodyWeight (strict validation)', () => {
  it.each(['80', '80.5', '0.5', '100'])('accepts "%s"', (raw) => {
    expect(parseBodyWeight(raw)).toBe(Number(raw));
  });

  it('accepts a plain number input', () => {
    expect(parseBodyWeight(72.5)).toBe(72.5);
  });

  it.each([
    '',
    '   ',
    '0',
    '00',
    '-5',
    '+5',
    'abc',
    '80.',
    '.5',
    '8e1',
    '80 kg',
    '80,5',
    'NaN',
    'Infinity',
    '-Infinity',
    '1e309', // overflows to Infinity
  ])('rejects "%s"', (raw) => {
    expect(parseBodyWeight(raw)).toBeNull();
  });

  it('rejects null/undefined', () => {
    expect(parseBodyWeight(null)).toBeNull();
    expect(parseBodyWeight(undefined)).toBeNull();
  });

  it('rejects non-finite numeric inputs', () => {
    expect(parseBodyWeight(NaN)).toBeNull();
    expect(parseBodyWeight(Infinity)).toBeNull();
    expect(parseBodyWeight(-Infinity)).toBeNull();
  });
});

describe('metadata classification', () => {
  it('recognises id: and weight: as metadata', () => {
    expect(isMetadataLine('id: 2026-11-28')).toBe(true);
    expect(isMetadataLine('weight: 80')).toBe(true);
    expect(isMetadataLine('WEIGHT: 80')).toBe(true);
    expect(isMetadataLine('Milk:250g')).toBe(false);
    expect(isMetadataLine('meal: Breakfast')).toBe(false);
    expect(isMetadataLine('- Milk:250g')).toBe(false);
  });

  it('isWeightLine only matches weight:', () => {
    expect(isWeightLine('weight: 80')).toBe(true);
    expect(isWeightLine('weight:80')).toBe(true);
    expect(isWeightLine('id: day1')).toBe(false);
    expect(isWeightLine('Milk:250g')).toBe(false);
  });
});

describe('parseWeightLine / extractWeightFromLines', () => {
  it('parses a weight line', () => {
    expect(parseWeightLine('weight: 80.5')).toBe(80.5);
    expect(parseWeightLine('weight:80')).toBe(80);
  });

  it('returns null for invalid or non-weight lines', () => {
    expect(parseWeightLine('weight: 0')).toBeNull();
    expect(parseWeightLine('weight: abc')).toBeNull();
    expect(parseWeightLine('id: day1')).toBeNull();
  });

  it('extracts the first valid weight, ignoring food lines', () => {
    const lines = ['meal: Breakfast', '- Milk:250g', 'weight: 80.5', 'Oatmeal:50g'];
    expect(extractWeightFromLines(lines)).toBe(80.5);
  });

  it('returns null when no weight present', () => {
    expect(extractWeightFromLines(['meal: Breakfast', '- Milk:250g'])).toBeNull();
  });
});

describe('serializeWeightLine', () => {
  it('emits a single clean weight line', () => {
    expect(serializeWeightLine(80.5)).toBe(`${WEIGHT_PREFIX} 80.5`);
  });
});

describe('isValidBodyWeight', () => {
  it('accepts positive finite numbers', () => {
    expect(isValidBodyWeight(80)).toBe(true);
    expect(isValidBodyWeight(0.5)).toBe(true);
  });

  it('rejects null/undefined/zero/negative/non-finite', () => {
    expect(isValidBodyWeight(null)).toBe(false);
    expect(isValidBodyWeight(undefined)).toBe(false);
    expect(isValidBodyWeight(0)).toBe(false);
    expect(isValidBodyWeight(-1)).toBe(false);
    expect(isValidBodyWeight(NaN)).toBe(false);
    expect(isValidBodyWeight(Infinity)).toBe(false);
  });
});

describe('seedWeightIfMissing (lazy snapshot)', () => {
  it('seeds weight when missing and default is valid', () => {
    expect(seedWeightIfMissing(['meal: Breakfast'], 75)).toEqual(['weight: 75', 'meal: Breakfast']);
  });

  it('does not seed when default is null/invalid', () => {
    expect(seedWeightIfMissing(['meal: Breakfast'], null)).toEqual(['meal: Breakfast']);
    expect(seedWeightIfMissing(['meal: Breakfast'], 0)).toEqual(['meal: Breakfast']);
  });

  it('never duplicates or overwrites an existing snapshot', () => {
    const lines = ['weight: 80', 'meal: Breakfast'];
    expect(seedWeightIfMissing(lines, 90)).toBe(lines); // same reference, unchanged
  });
});

describe('formatGramsPerKg', () => {
  it('formats two decimals', () => {
    expect(formatGramsPerKg(150, 75)).toBe('2.00');
    expect(formatGramsPerKg(100, 80)).toBe('1.25');
  });

  it('returns null for invalid weights', () => {
    expect(formatGramsPerKg(150, null)).toBeNull();
    expect(formatGramsPerKg(150, 0)).toBeNull();
    expect(formatGramsPerKg(150, NaN)).toBeNull();
  });
});
