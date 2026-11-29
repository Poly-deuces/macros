/**
 * Minimal runtime mock for the `obsidian` package (which ships types only, no
 * runtime main). Maps to this file via jest `moduleNameMapper` so manager/module
 * code that imports `obsidian` values can run under Jest.
 */

export class TFile {
  path: string;
  constructor(path: string) {
    this.path = path;
  }
}

export class TFolder {
  path: string;
  constructor(path = '') {
    this.path = path;
  }
}

export function normalizePath(path: string): string {
  return path;
}
