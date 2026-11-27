import {
  parseMacrosContent,
  mergeMacrosStructures,
  generateMacrosContent,
  parseItemText,
  MacrosStructure,
  NewItemsStructure,
} from './macrosContent';

function individual(foodName: string, quantity: number): NewItemsStructure {
  return { meals: new Map(), individualItems: new Map([[foodName, quantity]]) };
}

describe('parseMacrosContent', () => {
  it('recognises weight: as metadata, never as a food record', () => {
    const structure = parseMacrosContent('weight: 80\nmeal: Breakfast\n- Milk:250g\nOatmeal:50g');

    expect(structure.weight).toBe(80);
    expect(structure.individualItems.has('weight')).toBe(false);
    expect([...structure.meals.keys()]).toEqual(['Breakfast']);
    expect(structure.individualItems.get('Oatmeal')).toBe(50);
  });

  it('skips other metadata (id:) and returns null weight when absent', () => {
    const structure = parseMacrosContent('id: day1\nmeal: Breakfast\n- Milk:250g');

    expect(structure.weight).toBeNull();
    expect(structure.individualItems.has('id')).toBe(false);
  });

  it('keeps the first valid weight when multiple weight lines exist', () => {
    const structure = parseMacrosContent('weight: 80\nweight: 79\nmeal: Breakfast');
    expect(structure.weight).toBe(80);
  });
});

describe('mergeMacrosStructures', () => {
  it('preserves the existing snapshot and merges new items', () => {
    const existing: MacrosStructure = {
      meals: new Map([['Breakfast', new Map([['Milk', 250]])]]),
      individualItems: new Map(),
      weight: 80,
    };
    const merged = mergeMacrosStructures(existing, individual('Oatmeal', 50));

    expect(merged.weight).toBe(80);
    expect(merged.individualItems.get('Oatmeal')).toBe(50);
  });

  it('carries null weight through when the block has no snapshot', () => {
    const existing: MacrosStructure = {
      meals: new Map(),
      individualItems: new Map(),
      weight: null,
    };
    const merged = mergeMacrosStructures(existing, individual('Oatmeal', 50));
    expect(merged.weight).toBeNull();
  });
});

describe('generateMacrosContent', () => {
  const base: MacrosStructure = {
    meals: new Map([['Breakfast', new Map([['Milk', 250]])]]),
    individualItems: new Map([['Oatmeal', 50]]),
    weight: null,
  };

  it('preserves an existing snapshot regardless of the global default', () => {
    const structure: MacrosStructure = { ...base, weight: 80 };
    const out = generateMacrosContent(structure, 90);

    expect(out).toContain('weight: 80');
    expect(out).not.toContain('weight: 90');
  });

  it('seeds the global default when the block has no snapshot', () => {
    const out = generateMacrosContent(base, 75);
    expect(out).toContain('weight: 75');
  });

  it('omits the weight line when no snapshot and default is null/invalid', () => {
    expect(generateMacrosContent(base, null)).not.toContain('weight:');
    expect(generateMacrosContent(base, 0)).not.toContain('weight:');
  });

  it('emits exactly one weight line, positioned first (after id:)', () => {
    const structure: MacrosStructure = { ...base, weight: 82.5 };
    const out = generateMacrosContent(structure, 90);

    const weightLines = out.split('\n').filter((l) => l.toLowerCase().startsWith('weight:'));
    expect(weightLines).toEqual(['weight: 82.5']);
    expect(out.indexOf('weight:')).toBe(0);
  });
});

describe('full add-food round-trip preserves weight', () => {
  it('existing snapshot survives parse → merge → generate', () => {
    const existing = parseMacrosContent('weight: 80\nmeal: Breakfast\n- Milk:250g');
    const merged = mergeMacrosStructures(existing, individual('Oatmeal', 50));
    const out = generateMacrosContent(merged, 90);

    expect(out).toContain('weight: 80');
    expect(out).toContain('meal:Breakfast');
    expect(out).toContain('- Milk:250g');
    expect(out).toContain('Oatmeal:50g');
  });

  it('two independent blocks keep independent snapshots', () => {
    const day1 = parseMacrosContent('weight: 70\nmeal: Breakfast\n- Milk:250g');
    const day2 = parseMacrosContent('weight: 90\nmeal: Lunch\n- Rice:200g');

    expect(day1.weight).toBe(70);
    expect(day2.weight).toBe(90);

    // Changing the default must not affect either snapshot.
    const out1 = generateMacrosContent(mergeMacrosStructures(day1, individual('Oatmeal', 50)), 99);
    const out2 = generateMacrosContent(mergeMacrosStructures(day2, individual('Bread', 40)), 99);
    expect(out1).toContain('weight: 70');
    expect(out2).toContain('weight: 90');
  });
});

describe('parseItemText', () => {
  it('parses quantity with and without g suffix', () => {
    expect(parseItemText('Milk:250g')).toEqual({ foodName: 'Milk', quantity: 250 });
    expect(parseItemText('Oatmeal:50')).toEqual({ foodName: 'Oatmeal', quantity: 50 });
  });

  it('defaults to 100g when no quantity', () => {
    expect(parseItemText('Apple')).toEqual({ foodName: 'Apple', quantity: 100 });
  });
});
