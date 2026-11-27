/**
 * Progress bar utility for creating consistent progress visualizations.
 */
import { CLASS_NAMES } from './constants';

export class ProgressBarFactory {
  static createMacroProgressBar(container: HTMLElement, value: number, macroType: string): void {
    const progressContainer = container.createDiv({ cls: CLASS_NAMES.PROGRESS.CONTAINER });

    const safeValue = Math.max(0, Math.min(100, value));
    const widthClass =
      value < 5 ? 'progress-width-5px' : `progress-width-${Math.round(safeValue / 5) * 5}`;

    const _progressBar = progressContainer.createDiv({
      cls: `${CLASS_NAMES.PROGRESS.BAR} ${macroType}-progress ${widthClass}`,
    });

    if (value < 5) {
      _progressBar.classList.add(CLASS_NAMES.PROGRESS.MICRO_VALUE);
    }
  }
}
