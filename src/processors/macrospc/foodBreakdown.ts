import type MacrosPlugin from '../../main';
import { t } from '../../lang/I18nManager';
import { DOMUtils } from '../../utils';
import { FoodContribution, MacroKey, sortByMacro, filterNonZero } from './foodBreakdownUtils';

/**
 * Renders the "Food Contribution Breakdown" — three collapsible modules
 * (protein / fat / carbs), each showing a 100% stacked bar when collapsed and a
 * per-food list when expanded.
 */

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const raw = hex.replace('#', '');
  const r = parseInt(raw.slice(0, 2), 16) / 255;
  const g = parseInt(raw.slice(2, 4), 16) / 255;
  const b = parseInt(raw.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

/** Produce a lightness variant of a base hex color for a ranked food. */
function lightnessVariant(hex: string, index: number, total: number): string {
  const { h, s } = hexToHsl(hex);
  const maxL = 70;
  const minL = 38;
  const factor = total <= 1 ? 0 : index / (total - 1);
  const adjusted = Math.round(maxL - factor * (maxL - minL));
  return `hsl(${Math.round(h)}, ${Math.round(s)}%, ${adjusted}%)`;
}

function renderModule(
  plugin: MacrosPlugin,
  container: HTMLElement,
  macro: MacroKey,
  label: string,
  baseColor: string,
  totalMacro: number,
  breakdown: FoodContribution[]
): void {
  const module = container.createDiv({ cls: 'food-breakdown-module' });

  const header = module.createDiv({ cls: 'food-breakdown-module-header' });
  const dot = header.createSpan({ cls: 'food-breakdown-dot' });
  DOMUtils.setCSSProperty(dot, '--dot-color', baseColor);
  header.createSpan({ cls: 'food-breakdown-label', text: label });
  const toggle = header.createSpan({ cls: 'food-breakdown-toggle', text: '▶' });

  const entries = sortByMacro(filterNonZero(breakdown, macro), macro);

  if (entries.length === 0 || totalMacro <= 0) {
    module.createDiv({ cls: 'food-breakdown-empty', text: t('charts.noFoodData') });
    return;
  }

  // 100% stacked bar (always visible).
  const stackedBar = module.createDiv({ cls: 'food-breakdown-stacked-bar' });
  entries.forEach((entry, i) => {
    const pct = totalMacro > 0 ? (entry[macro] / totalMacro) * 100 : 0;
    const segment = stackedBar.createDiv({ cls: 'food-breakdown-stacked-segment' });
    DOMUtils.setCSSProperty(segment, '--segment-width', `${pct}%`);
    DOMUtils.setCSSProperty(
      segment,
      '--segment-color',
      lightnessVariant(baseColor, i, entries.length)
    );
    segment.setAttribute('title', `${entry.name}: ${entry[macro].toFixed(1)}g`);
  });

  // Per-food list (hidden when collapsed).
  const body = module.createDiv({ cls: 'food-breakdown-body macros-u-hidden' });
  entries.forEach((entry, i) => {
    const pct = totalMacro > 0 ? (entry[macro] / totalMacro) * 100 : 0;
    const row = body.createDiv({ cls: 'food-breakdown-row' });
    row.createDiv({ cls: 'food-breakdown-name', text: entry.name });
    row.createDiv({
      cls: 'food-breakdown-value',
      text: `${entry[macro].toFixed(1)}g (${pct.toFixed(0)}%)`,
    });
    const barWrap = row.createDiv({ cls: 'food-breakdown-bar-wrap' });
    const bar = barWrap.createDiv({ cls: 'food-breakdown-bar' });
    DOMUtils.setCSSProperty(bar, '--bar-width', `${Math.min(100, pct)}%`);
    DOMUtils.setCSSProperty(bar, '--bar-color', lightnessVariant(baseColor, i, entries.length));
  });

  plugin.registerDomListener(header, 'click', () => {
    const wasHidden = body.hasClass('macros-u-hidden');
    body.toggleClass('macros-u-hidden', !wasHidden);
    toggle.textContent = wasHidden ? '▼' : '▶';
  });
}

export function renderFoodContributionBreakdown(
  plugin: MacrosPlugin,
  container: HTMLElement,
  breakdown: FoodContribution[],
  colors: { protein: string; fat: string; carbs: string }
): void {
  container.createDiv({ cls: 'food-breakdown-title', text: t('charts.foodBreakdown') });

  const totalProtein = breakdown.reduce((a, f) => a + f.protein, 0);
  const totalFat = breakdown.reduce((a, f) => a + f.fat, 0);
  const totalCarbs = breakdown.reduce((a, f) => a + f.carbs, 0);

  const modules: Array<{ macro: MacroKey; label: string; color: string; total: number }> = [
    {
      macro: 'protein',
      label: t('table.headers.protein'),
      color: colors.protein,
      total: totalProtein,
    },
    { macro: 'fat', label: t('table.headers.fat'), color: colors.fat, total: totalFat },
    { macro: 'carbs', label: t('table.headers.carbs'), color: colors.carbs, total: totalCarbs },
  ];

  for (const mod of modules) {
    renderModule(plugin, container, mod.macro, mod.label, mod.color, mod.total, breakdown);
  }
}
