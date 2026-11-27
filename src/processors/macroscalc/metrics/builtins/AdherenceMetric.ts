import { MacroscalcMetric, MetricValue, MetricData, MetricConfig } from '../MetricsRegistry';
import { MetricsCalculator } from '../MetricsCalculator';
import { Setting } from 'obsidian';
import { t } from '../../../../lang/I18nManager';

/**
 * Calorie-only adherence metric. Since daily protein/fat/carbs targets were
 * removed, this metric now tracks adherence to the daily calorie target only.
 */
export class AdherenceMetric implements MacroscalcMetric {
  id = 'adherence';
  name = t('metrics.adherence.name');
  description = t('metrics.adherence.description');
  category = 'adherence' as const;
  defaultEnabled = false;
  configurable = true;

  getConfigUI() {
    return {
      render: (
        container: HTMLElement,
        config: Record<string, unknown>,
        onChange: (config: Record<string, unknown>) => void
      ) => {
        new Setting(container)
          .setName(t('metrics.adherence.calorieTolerance'))
          .setDesc(t('metrics.adherence.calorieToleranceDesc'))
          .addSlider((slider) => {
            slider
              .setLimits(5, 25, 5)
              .setValue((config.calorieTolerance as number) || 10)
              .onChange((value) => {
                config.calorieTolerance = value;
                onChange(config);
              });
          });
      },
      getDefaultConfig: () => ({ calorieTolerance: 10 }),
    };
  }

  calculate(data: MetricData & { configs?: MetricConfig[] }): MetricValue[] {
    const results: MetricValue[] = [];
    const { breakdown, targets } = data;

    let config = { calorieTolerance: 10 };

    if (data.configs) {
      const adherenceConfig = data.configs.find((c) => c.id === 'adherence');
      if (adherenceConfig && adherenceConfig.settings) {
        config = {
          calorieTolerance: (adherenceConfig.settings.calorieTolerance as number) || 10,
        };
      }
    }

    if (breakdown.length === 0) return results;

    // Prepare data sorted by date for streak calculations.
    const sortedData = breakdown
      .map((item) => {
        const match = item.id.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (match) {
          const date = new Date(parseInt(match[1]), parseInt(match[2]) - 1, parseInt(match[3]));
          return { date, calories: item.totals.calories };
        }
        return null;
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    const calorieData = breakdown.map((item) => ({ value: item.totals.calories }));

    const calorieAdherence = MetricsCalculator.calculateAdherencePercentage(
      calorieData,
      targets.calories,
      config.calorieTolerance
    );

    const calorieStreak = MetricsCalculator.calculateStreak(
      sortedData.map((item) => ({ value: item.calories })),
      targets.calories,
      config.calorieTolerance
    );

    const longestCalorieStreak = MetricsCalculator.calculateLongestStreak(
      sortedData.map((item) => ({ date: item.date, value: item.calories })),
      targets.calories,
      config.calorieTolerance
    );

    results.push({
      label: t('metrics.adherence.calorieAdherence'),
      value: `${MetricsCalculator.formatValue(calorieAdherence, 0)}%`,
      subtext: t('metrics.adherence.withinTolerance', {
        tolerance: config.calorieTolerance.toString(),
      }),
      tooltip: t('metrics.adherence.calorieAdherenceTooltip', {
        percent: MetricsCalculator.formatValue(calorieAdherence, 1),
        tolerance: config.calorieTolerance.toString(),
        target: targets.calories.toString(),
        days: breakdown.length.toString(),
      }),
    });

    results.push({
      label: t('metrics.adherence.calorieStreak'),
      value: calorieStreak.toString(),
      subtext: calorieStreak === 1 ? t('metrics.adherence.day') : t('metrics.adherence.days'),
      tooltip: t('metrics.adherence.calorieStreakTooltipWithTolerance', {
        streak: calorieStreak.toString(),
        target: targets.calories.toString(),
        tolerance: config.calorieTolerance.toString(),
      }),
    });

    results.push({
      label: t('metrics.adherence.longestCalorieStreak'),
      value: longestCalorieStreak.length.toString(),
      subtext:
        longestCalorieStreak.length > 0 &&
        longestCalorieStreak.startDate &&
        longestCalorieStreak.endDate
          ? longestCalorieStreak.length === 1
            ? MetricsCalculator.formatDate(longestCalorieStreak.startDate)
            : MetricsCalculator.formatDateRange(
                longestCalorieStreak.startDate,
                longestCalorieStreak.endDate
              )
          : t('metrics.adherence.noStreak'),
      tooltip:
        longestCalorieStreak.length > 0 &&
        longestCalorieStreak.startDate &&
        longestCalorieStreak.endDate
          ? t('metrics.adherence.longestCalorieStreakTooltip', {
              streak: longestCalorieStreak.length.toString(),
              target: targets.calories.toString(),
              tolerance: config.calorieTolerance.toString(),
              dateRange: MetricsCalculator.formatDateRange(
                longestCalorieStreak.startDate,
                longestCalorieStreak.endDate
              ),
            })
          : t('metrics.adherence.noStreakTooltip', {
              target: targets.calories.toString(),
              tolerance: config.calorieTolerance.toString(),
            }),
    });

    return results;
  }
}
