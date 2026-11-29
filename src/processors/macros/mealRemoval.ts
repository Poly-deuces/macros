/**
 * Pure helpers for locating a meal/group item to remove from macros block
 * lines. Free of Obsidian/plugin imports so the exact-match logic can be
 * unit-tested in isolation.
 */

export type MealRemovalResult =
  | { status: 'removed'; updatedLines: string[]; index: number }
  | { status: 'meal-not-found' }
  | { status: 'item-not-found' };

/**
 * Locate and remove a food item from a meal/group within block lines.
 *
 * The container is matched by its full identity (name + timestamp + comment,
 * case-insensitive) and the item by its full line text (bullet content without
 * the leading "- ") plus an occurrence ordinal for byte-identical duplicates.
 * No name-only fallback is used.
 */
export function removeMealItemFromLines(
  allLines: string[],
  containerName: string,
  macroLine: string,
  occurrenceOrdinal = 0
): MealRemovalResult {
  const containerLineIndex = allLines.findIndex((line) => {
    const trimmedLine = line.trim();
    if (
      !trimmedLine.toLowerCase().startsWith('meal:') &&
      !trimmedLine.toLowerCase().startsWith('group:')
    ) {
      return false;
    }
    const extractedContainerName = trimmedLine.startsWith('meal:')
      ? trimmedLine.substring(5).trim()
      : trimmedLine.substring(6).trim();
    return extractedContainerName.toLowerCase() === containerName.toLowerCase();
  });

  if (containerLineIndex === -1) {
    return { status: 'meal-not-found' };
  }

  let seen = 0;
  for (
    let i = containerLineIndex + 1;
    i < allLines.length && allLines[i].trim().startsWith('-');
    i++
  ) {
    const itemText = allLines[i].trim().substring(1).trim();
    if (itemText === macroLine) {
      if (seen === occurrenceOrdinal) {
        const updatedLines = [...allLines];
        updatedLines.splice(i, 1);
        return { status: 'removed', updatedLines, index: i };
      }
      seen++;
    }
  }

  return { status: 'item-not-found' };
}
