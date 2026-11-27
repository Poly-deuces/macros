import { toNonNegativeNumber, validateNutrition } from './NutritionValidator';

describe('toNonNegativeNumber', () => {
  it('distinguishes zero from missing', () => {
    expect(toNonNegativeNumber(0)).toBe(0);
    expect(toNonNegativeNumber('0')).toBe(0);
    expect(toNonNegativeNumber(null)).toBeNull();
    expect(toNonNegativeNumber(undefined)).toBeNull();
    expect(toNonNegativeNumber('')).toBeNull();
  });

  it('rejects negatives, non-finite and malformed values', () => {
    expect(toNonNegativeNumber(-1)).toBeNull();
    expect(toNonNegativeNumber(NaN)).toBeNull();
    expect(toNonNegativeNumber(Infinity)).toBeNull();
    expect(toNonNegativeNumber('abc')).toBeNull();
    expect(toNonNegativeNumber('1.5.2')).toBeNull();
  });

  it('accepts numeric strings', () => {
    expect(toNonNegativeNumber('12.5')).toBe(12.5);
    expect(toNonNegativeNumber(12.5)).toBe(12.5);
  });
});

describe('validateNutrition', () => {
  it('returns null for missing fields and preserves genuine zeros', () => {
    const result = validateNutrition({
      name: 'Milk',
      calories: 0,
      protein: null,
      fat: 0,
      carbs: 12,
    });

    expect(result.name).toBe('Milk');
    expect(result.calories).toBe(0); // genuine zero
    expect(result.protein).toBeNull(); // missing
    expect(result.fat).toBe(0);
    expect(result.carbs).toBe(12);
  });

  it('converts kJ to kcal', () => {
    const result = validateNutrition({
      calories: 418.4,
      energy_unit: 'kJ',
      protein: 10,
      fat: 5,
      carbs: 20,
    });
    expect(result.calories).toBeCloseTo(100, 1);
  });

  it('normalises serving units', () => {
    expect(validateNutrition({ serving_unit: 'gram' }).servingUnit).toBe('g');
    expect(validateNutrition({ serving_unit: 'ml' }).servingUnit).toBe('ml');
    expect(validateNutrition({ serving_unit: 'fl oz' }).servingUnit).toBe('fl_oz');
    expect(validateNutrition({ serving_unit: 'Cup' }).servingUnit).toBe('cup');
    expect(validateNutrition({ serving_unit: null }).servingUnit).toBeNull();
  });

  it('filters micronutrients to the canonical whitelist', () => {
    const result = validateNutrition({
      micronutrients: { sodium: 100, bogus: 5, calcium: -3, iron: 0 },
    });
    expect(result.micronutrients.sodium).toBe(100);
    expect(result.micronutrients.iron).toBe(0); // genuine zero kept
    expect(result.micronutrients.calcium).toBeUndefined(); // negative dropped
    expect(result.micronutrients.bogus).toBeUndefined(); // not whitelisted
  });

  it('reports missing core fields', () => {
    const result = validateNutrition({ name: 'X', calories: 1, protein: 1, fat: 1 });
    expect(result.missingCoreFields).toContain('carbs');
    expect(result.missingCoreFields).not.toContain('name');
  });

  it('emits an Atwater warning only when inconsistent', () => {
    const consistent = validateNutrition({ calories: 100, protein: 10, fat: 2, carbs: 11 }); // 4*10+9*2+4*11=102
    expect(consistent.warnings).toHaveLength(0);

    const inconsistent = validateNutrition({ calories: 500, protein: 10, fat: 2, carbs: 11 });
    expect(inconsistent.warnings.some((w) => w.includes('Atwater'))).toBe(true);
  });

  it('never fabricates: missing everything yields null fields and full missingCoreFields', () => {
    const result = validateNutrition({});
    expect(result.name).toBeNull();
    expect(result.calories).toBeNull();
    expect(result.missingCoreFields).toEqual([
      'name',
      'serving',
      'calories',
      'protein',
      'fat',
      'carbs',
    ]);
  });
});
