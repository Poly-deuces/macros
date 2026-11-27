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
  it('captures metadata (weight + energy) verbatim, never as food', () => {
    const structure = parseMacrosContent(
      'weight: 80\nresting_energy: 1700\nactive_energy: 300\nmeal: Breakfast\n- Milk:250g\nOatmeal:50g'
    );

    expect(structure.metadata).toEqual([
      'weight: 80',
      'resting_energy: 1700',
      'active_energy: 300',
    ]);
    expect(structure.individualItems.has('weight')).toBe(false);
    expect(structure.individualItems.has('resting_energy')).toBe(false);
    expect(structure.individualItems.has('active_energy')).toBe(false);
    expect([...structure.meals.keys()]).toEqual(['Breakfast']);
    expect(structure.individualItems.get('Oatmeal')).toBe(50);
  });

  it('captures id: metadata and skips it as food', () => {
    const structure = parseMacrosContent('id: day1\nmeal: Breakfast\n- Milk:250g');
    expect(structure.metadata).toEqual(['id: day1']);
    expect(structure.individualItems.has('id')).toBe(false);
  });

  it('preserves metadata order and duplicates verbatim', () => {
    const structure = parseMacrosContent('weight: 80\nweight: 79\nmeal: Breakfast');
    expect(structure.metadata).toEqual(['weight: 80', 'weight: 79']);
  });
});

describe('mergeMacrosStructures', () => {
  it('preserves metadata and merges new items', () => {
    const existing: MacrosStructure = {
      meals: new Map([['Breakfast', new Map([['Milk', 250]])]]),
      individualItems: new Map(),
      metadata: ['weight: 80', 'resting_energy: 1700', 'active_energy: 300'],
    };
    const merged = mergeMacrosStructures(existing, individual('Oatmeal', 50));

    expect(merged.metadata).toEqual(['weight: 80', 'resting_energy: 1700', 'active_energy: 300']);
    expect(merged.individualItems.get('Oatmeal')).toBe(50);
  });

  it('carries empty metadata through when the block has none', () => {
    const existing: MacrosStructure = {
      meals: new Map(),
      individualItems: new Map(),
      metadata: [],
    };
    const merged = mergeMacrosStructures(existing, individual('Oatmeal', 50));
    expect(merged.metadata).toEqual([]);
  });
});

describe('generateMacrosContent', () => {
  const base: MacrosStructure = {
    meals: new Map([['Breakfast', new Map([['Milk', 250]])]]),
    individualItems: new Map([['Oatmeal', 50]]),
    metadata: [],
  };

  it('preserves existing metadata regardless of the global default', () => {
    const structure: MacrosStructure = {
      ...base,
      metadata: ['weight: 80', 'resting_energy: 1700', 'active_energy: 300'],
    };
    const out = generateMacrosContent(structure, 90);

    expect(out).toContain('weight: 80');
    expect(out).not.toContain('weight: 90');
    expect(out).toContain('resting_energy: 1700');
    expect(out).toContain('active_energy: 300');
  });

  it('seeds the global weight default when the block has no weight line', () => {
    const structure: MacrosStructure = { ...base, metadata: ['resting_energy: 1700'] };
    const out = generateMacrosContent(structure, 75);
    expect(out).toContain('weight: 75');
    expect(out).toContain('resting_energy: 1700');
  });

  it('omits the weight line when no snapshot and default is null/invalid', () => {
    expect(generateMacrosContent(base, null)).not.toContain('weight:');
    expect(generateMacrosContent(base, 0)).not.toContain('weight:');
  });

  it('emits metadata first, then meals and items', () => {
    const structure: MacrosStructure = { ...base, metadata: ['weight: 82.5'] };
    const out = generateMacrosContent(structure, 90);
    const lines = out.split('\n');
    expect(lines[0]).toBe('weight: 82.5');
    expect(lines).toContain('meal:Breakfast');
    expect(lines).toContain('- Milk:250g');
    expect(lines).toContain('Oatmeal:50g');
  });
});

describe('full add-food round-trip preserves all metadata', () => {
  it('weight + energy snapshots survive parse → merge → generate', () => {
    const existing = parseMacrosContent(
      'weight: 80\nresting_energy: 1700\nactive_energy: 300\nmeal: Breakfast\n- Milk:250g'
    );
    const merged = mergeMacrosStructures(existing, individual('Oatmeal', 50));
    const out = generateMacrosContent(merged, 90);

    expect(out).toContain('weight: 80');
    expect(out).toContain('resting_energy: 1700');
    expect(out).toContain('active_energy: 300');
    expect(out).toContain('meal:Breakfast');
    expect(out).toContain('- Milk:250g');
    expect(out).toContain('Oatmeal:50g');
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
