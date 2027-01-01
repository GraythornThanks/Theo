/** Combining categories narrows the list, e.g. chicken + soup means chicken soups. */
export function matchesSelectedTags(recipeTags: string[], selectedTags: string[]): boolean {
  return selectedTags.every(tag => recipeTags.includes(tag));
}

export function filterMenu<T extends { title: string; tags: string[] }>(
  recipes: T[], selectedTags: string[], keyword: string,
): T[] {
  const query = keyword.trim().toLowerCase();
  return recipes.filter(recipe =>
    matchesSelectedTags(recipe.tags, selectedTags) &&
    (!query || recipe.title.toLowerCase().includes(query) ||
      recipe.tags.some(tag => tag.toLowerCase().includes(query))),
  );
}
