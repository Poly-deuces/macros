import {
  parseFoodItems,
  mergeFoodContributions,
  sortByMacro,
  filterNonZero,
  FoodContribution,
} from './foodBreakdownUtils';

describe('parseFoodItems', () => {
  it('parses meals, bullets and standalone items, skipping metadata', () => {
    const items = parseFoodItems([
      'id: day1',
      'weight: 80',
      'resting_energy: 1700',
      'active_energy: 300',
      'meal: Breakfast',
      '- Milk:250g',
      '- Oatmeal:50g',
      'meal: Lunch',
      '- Chicken:200g',
      'Apple:150g',
    ]);

    expect(items).toEqual(['Milk:250g', 'Oatmeal:50g', 'Chicken:200g', 'Apple:150g']);
  });

  it('handles empty lines and empty input', () => {
    expect(parseFoodItems([])).toEqual([]);
    expect(parseFoodItems(['meal: Breakfast'])).toEqual([]);
  });
});

describe('mergeFoodContributions', () => {
  it('merges duplicate foods case-insensitively', () => {
    const merged = mergeFoodContributions([
      { name: 'Milk', protein: 8.5, fat: 2.5, carbs: 12.5, calories: 100 },
      { name: 'milk', protein: 8.5, fat: 2.5, carbs: 12.5, calories: 100 },
      { name: 'Oatmeal', protein: 6.5, fat: 3.5, carbs: 34, calories: 190 },
    ]);

    expect(merged).toHaveLength(2);
    const milk = merged.find((m) => m.name === 'Milk');
    expect(milk).toBeDefined();
    expect(milk.protein).toBeCloseTo(17, 6);
    expect(milk.fat).toBeCloseTo(5, 6);
    expect(milk.carbs).toBeCloseTo(25, 6);
    expect(milk.calories).toBeCloseTo(200, 6);
  });

  it('is sum-preserving (consistency with totals)', () => {
    const items: FoodContribution[] = [
      { name: 'Milk', protein: 8.5, fat: 2.5, carbs: 12.5, calories: 100 },
      { name: 'Oatmeal', protein: 6.5, fat: 3.5, carbs: 34, calories: 190 },
      { name: 'milk', protein: 4.25, fat: 1.25, carbs: 6.25, calories: 50 },
      { name: 'Chicken', protein: 31, fat: 3.6, carbs: 0, calories: 165 },
    ];

    const merged = mergeFoodContributions(items);

    const sum = (key: 'protein' | 'fat' | 'carbs' | 'calories') =>
      items.reduce((acc, i) => acc + i[key], 0);
    const mergedSum = (key: 'protein' | 'fat' | 'carbs' | 'calories') =>
      merged.reduce((acc, i) => acc + i[key], 0);

    for (const key of ['protein', 'fat', 'carbs', 'calories'] as const) {
      expect(mergedSum(key)).toBeCloseTo(sum(key), 6);
    }
  });

  it('returns empty for empty input', () => {
    expect(mergeFoodContributions([])).toEqual([]);
  });
});

describe('sortByMacro', () => {
  it('sorts descending by the given macro', () => {
    const items: FoodContribution[] = [
      { name: 'A', protein: 5, fat: 1, carbs: 1, calories: 1 },
      { name: 'B', protein: 20, fat: 1, carbs: 1, calories: 1 },
      { name: 'C', protein: 10, fat: 1, carbs: 1, calories: 1 },
    ];
    const sorted = sortByMacro(items, 'protein');
    expect(sorted.map((i) => i.name)).toEqual(['B', 'C', 'A']);
  });
});

describe('filterNonZero', () => {
  it('filters out foods with zero contribution to the macro', () => {
    const items: FoodContribution[] = [
      { name: 'A', protein: 10, fat: 0, carbs: 0, calories: 1 },
      { name: 'B', protein: 0, fat: 5, carbs: 0, calories: 1 },
      { name: 'C', protein: 0, fat: 0, carbs: 0, calories: 0 },
    ];
    expect(filterNonZero(items, 'protein').map((i) => i.name)).toEqual(['A']);
    expect(filterNonZero(items, 'fat').map((i) => i.name)).toEqual(['B']);
    expect(filterNonZero(items, 'carbs')).toEqual([]);
  });
});
