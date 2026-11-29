jest.mock('../core/api', () => ({ fetchFatSecretMicronutrients: jest.fn() }));
jest.mock('../core/search', () => ({}));
jest.mock('../core/openFoodFacts', () => ({}));
jest.mock('../utils/nutritionUtils', () => ({ processNutritionalData: jest.fn(() => null) }));
jest.mock('../utils/nutrition/micronutrients', () => ({
  MICRONUTRIENT_KEYS: [],
  MICRONUTRIENT_MAP: {},
  formatMicroAmount: () => '',
}));

import { DataManager } from './DataManager';
import { removeMealItemFromLines } from '../processors/macros/mealRemoval';

type FakeVault = {
  getMarkdownFiles: () => { path: string }[];
  cachedRead: (file: { path: string }) => Promise<string>;
  modify: (file: { path: string }, content: string) => Promise<void>;
  _files: Map<string, string>;
};

function makeVault(files: Record<string, string>): FakeVault {
  const map = new Map<string, string>(Object.entries(files));
  return {
    getMarkdownFiles: () => [...map.keys()].map((path) => ({ path })),
    cachedRead: async (file) => map.get(file.path) ?? '',
    modify: async (file, content) => {
      map.set(file.path, content);
    },
    _files: map,
  };
}

function makeDataManager(vault: FakeVault): DataManager {
  const plugin = {
    app: {
      vault,
      metadataCache: { trigger: jest.fn() },
    },
    settings: { storageFolder: 'Nutrition', defaultBodyWeightKg: null },
    logger: { debug: jest.fn(), warn: jest.fn(), error: jest.fn(), log: jest.fn() },
  };
  return new DataManager(plugin as never);
}

function blockContent(fileContent: string, id: string): string {
  const safeId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = fileContent.match(
    new RegExp('```\\s*macros\\s+id:\\s*' + safeId + '\\s*\\n([\\s\\S]*?)```', 'm')
  );
  return match ? match[1] : '';
}

const DAY1 = '```macros\nid: 2026-11-28\nmeal: Breakfast\n- Milk:250g\n- Oatmeal:50g\n```';
const DAY2 = '```macros\nid: 2026-11-29\nmeal: Breakfast\n- Milk:250g\n- Oatmeal:50g\n```';

describe('DataManager deletion targets the correct block by ID', () => {
  it('removes a food from the second block and leaves the first block unchanged', async () => {
    const vault = makeVault({ 'day.md': `${DAY1}\n\n${DAY2}\n` });
    const dm = makeDataManager(vault);

    // 1. Locate the correct block by its exact ID.
    const context = await dm.getDocumentContext('2026-11-29');
    expect(context).not.toBeNull();

    // 2. Compute the item removal.
    const result = removeMealItemFromLines(context.allLines, 'Breakfast', 'Milk:250g', 0);
    expect(result.status).toBe('removed');
    if (result.status !== 'removed') return;

    // 3. Write back to the correct block.
    const ok = await dm.updateMacrosBlock('2026-11-29', result.updatedLines);
    expect(ok).toBe(true);

    const content = vault._files.get('day.md');
    // First block is untouched.
    expect(blockContent(content, '2026-11-28')).toBe(
      'meal: Breakfast\n- Milk:250g\n- Oatmeal:50g\n'
    );
    // Second block lost the item.
    expect(blockContent(content, '2026-11-29')).toBe('meal: Breakfast\n- Oatmeal:50g\n');
  });

  it('removes a food that only exists in the second block', async () => {
    const day1 = '```macros\nid: 2026-11-28\nmeal: Breakfast\n- Oatmeal:50g\n```';
    const day2 = '```macros\nid: 2026-11-29\nmeal: Breakfast\n- Milk:250g\n```';
    const vault = makeVault({ 'day.md': `${day1}\n\n${day2}\n` });
    const dm = makeDataManager(vault);

    const context = await dm.getDocumentContext('2026-11-29');
    const result = removeMealItemFromLines(context.allLines, 'Breakfast', 'Milk:250g', 0);
    expect(result.status).toBe('removed');
    if (result.status !== 'removed') return;

    const ok = await dm.updateMacrosBlock('2026-11-29', result.updatedLines);
    expect(ok).toBe(true);

    const content = vault._files.get('day.md');
    expect(blockContent(content, '2026-11-29')).toBe('meal: Breakfast\n');
    expect(blockContent(content, '2026-11-28')).toContain('- Oatmeal:50g');
  });

  it('returns null context and leaves the file unchanged for a nonexistent ID', async () => {
    const vault = makeVault({ 'day.md': `${DAY1}\n\n${DAY2}\n` });
    const dm = makeDataManager(vault);

    const context = await dm.getDocumentContext('2020-01-01');
    expect(context).toBeNull();

    const ok = await dm.updateMacrosBlock('2020-01-01', ['meal: Breakfast']);
    expect(ok).toBe(false);

    // File unchanged.
    expect(vault._files.get('day.md')).toBe(`${DAY1}\n\n${DAY2}\n`);
  });
});
