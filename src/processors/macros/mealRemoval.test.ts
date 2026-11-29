import { removeMealItemFromLines } from './mealRemoval';

describe('removeMealItemFromLines', () => {
  it('removes a normal food name', () => {
    const lines = ['meal: Breakfast', '- Milk:250g', '- Oatmeal:50g'];
    const result = removeMealItemFromLines(lines, 'Breakfast', 'Milk:250g');
    expect(result.status).toBe('removed');
    if (result.status === 'removed') {
      expect(result.updatedLines).toEqual(['meal: Breakfast', '- Oatmeal:50g']);
    }
  });

  it('removes a food name with a numeric prefix', () => {
    const lines = ['meal: Breakfast', '- 12000229 Skinny Low Fat Milk:250g', '- Oatmeal:50g'];
    const result = removeMealItemFromLines(lines, 'Breakfast', '12000229 Skinny Low Fat Milk:250g');
    expect(result.status).toBe('removed');
    if (result.status === 'removed') {
      expect(result.updatedLines).toEqual(['meal: Breakfast', '- Oatmeal:50g']);
    }
  });

  it('removes a USDA food name containing punctuation', () => {
    const lines = ['meal: Breakfast', '- Milk, Low Fat (1%):250g'];
    const result = removeMealItemFromLines(lines, 'Breakfast', 'Milk, Low Fat (1%):250g');
    expect(result.status).toBe('removed');
  });

  it('locates the meal correctly when metadata lines precede it', () => {
    const lines = [
      'weight: 80',
      'resting_energy: 1700',
      'active_energy: 300',
      'meal: Breakfast',
      '- Milk:250g',
    ];
    const result = removeMealItemFromLines(lines, 'Breakfast', 'Milk:250g');
    expect(result.status).toBe('removed');
    if (result.status === 'removed') {
      expect(result.updatedLines).toContain('weight: 80');
      expect(result.updatedLines).toContain('resting_energy: 1700');
      expect(result.updatedLines).toContain('active_energy: 300');
      expect(result.updatedLines).not.toContain('- Milk:250g');
    }
  });

  it('removes the correct duplicate via occurrence ordinal', () => {
    const lines = ['meal: Breakfast', '- Milk:250g', '- Oatmeal:50g', '- Milk:250g'];
    const result = removeMealItemFromLines(lines, 'Breakfast', 'Milk:250g', 1);
    expect(result.status).toBe('removed');
    if (result.status === 'removed') {
      expect(result.updatedLines).toEqual(['meal: Breakfast', '- Milk:250g', '- Oatmeal:50g']);
    }
  });

  it('returns item-not-found when the item is absent from the meal', () => {
    const lines = ['meal: Breakfast', '- Oatmeal:50g'];
    expect(removeMealItemFromLines(lines, 'Breakfast', 'Milk:250g').status).toBe('item-not-found');
  });

  it('returns meal-not-found when the meal is absent', () => {
    const lines = ['meal: Lunch', '- Milk:250g'];
    expect(removeMealItemFromLines(lines, 'Breakfast', 'Milk:250g').status).toBe('meal-not-found');
  });
});
