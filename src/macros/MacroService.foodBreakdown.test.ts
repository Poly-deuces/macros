jest.mock('../utils', () => {
  const per100: Record<string, { cal: number; p: number; f: number; c: number }> = {
    milk: { cal: 40, p: 3.4, f: 1, c: 5 },
    oatmeal: { cal: 380, p: 13, f: 7, c: 68 },
    chicken: { cal: 165, p: 31, f: 3.6, c: 0 },
    apple: { cal: 52, p: 0.3, f: 0.2, c: 14 },
  };
  return {
    parseGrams: (s: string) => {
      const m = s.match(/([\d.]+)/);
      return m ? parseFloat(m[1]) : null;
    },
    processNutritionalData: (_app: unknown, file: { name: string }, grams: number | null) => {
      const key = file.name.replace(/\.md$/, '').toLowerCase();
      const data = per100[key];
      if (!data) return null;
      const scale = (grams ?? 100) / 100;
      return {
        name: file.name.replace(/\.md$/, ''),
        serving: `${grams ?? 100}g`,
        calories: data.cal * scale,
        protein: data.p * scale,
        fat: data.f * scale,
        carbs: data.c * scale,
      };
    },
  };
});

import { MacroService } from './MacroService';
import { mergeFoodContributions } from '../processors/macrospc/foodBreakdownUtils';

function makeService(): MacroService {
  const known = ['milk', 'oatmeal', 'chicken', 'apple'];
  const plugin = {
    app: {},
    dataManager: {
      findFoodFile: (query: string) => {
        const lower = query.trim().toLowerCase();
        return known.includes(lower) ? { name: `${lower}.md` } : null;
      },
    },
    logger: { debug: () => {}, warn: () => {}, error: () => {}, log: () => {} },
  };
  return MacroService.init(plugin as never);
}

async function assertConsistent(lines: string[]): Promise<void> {
  const svc = makeService();
  const totals = await svc.calculateMacrosFromLinesAsync(lines);
  const breakdown = svc.calculateFoodBreakdownFromLines(lines);

  const sumProtein = breakdown.reduce((a, f) => a + f.protein, 0);
  const sumFat = breakdown.reduce((a, f) => a + f.fat, 0);
  const sumCarbs = breakdown.reduce((a, f) => a + f.carbs, 0);

  expect(sumProtein).toBeCloseTo(totals.protein, 1);
  expect(sumFat).toBeCloseTo(totals.fat, 1);
  expect(sumCarbs).toBeCloseTo(totals.carbs, 1);
}

describe('calculateFoodBreakdownFromLines consistency', () => {
  it('matches totals for a block with meals, bullets, standalone items and metadata', async () => {
    await assertConsistent([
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
  });

  it('aggregates duplicate foods across meals', async () => {
    const lines = [
      'meal: Breakfast',
      '- Milk:250g',
      'meal: Dinner',
      '- Milk:100g',
      '- Chicken:150g',
    ];
    await assertConsistent(lines);

    const svc = makeService();
    const breakdown = svc.calculateFoodBreakdownFromLines(lines);
    const milk = breakdown.find((f) => f.name.toLowerCase() === 'milk');
    expect(milk).toBeDefined();
    // 250g + 100g = 350g of milk => 3.4 * 3.5 = 11.9g protein
    expect(milk.protein).toBeCloseTo(11.9, 6);
  });

  it('handles empty data', async () => {
    await assertConsistent([]);
    await assertConsistent(['meal: Breakfast']);
  });

  it('matches totals across multiple blocks (multi-id)', async () => {
    const blockA = ['meal: Breakfast', '- Milk:250g', '- Oatmeal:50g'];
    const blockB = ['meal: Lunch', '- Chicken:200g', 'Apple:150g'];

    const svc = makeService();
    const combined = await svc.calculateMacrosFromLinesAsync([...blockA, ...blockB]);
    const merged = mergeFoodContributions([
      ...svc.calculateFoodBreakdownFromLines(blockA),
      ...svc.calculateFoodBreakdownFromLines(blockB),
    ]);

    expect(merged.reduce((a, f) => a + f.protein, 0)).toBeCloseTo(combined.protein, 1);
    expect(merged.reduce((a, f) => a + f.fat, 0)).toBeCloseTo(combined.fat, 1);
    expect(merged.reduce((a, f) => a + f.carbs, 0)).toBeCloseTo(combined.carbs, 1);
  });
});
