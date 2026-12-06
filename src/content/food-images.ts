// Food photos (Wikimedia Commons, see CREDITS.md), bundled so the game works offline.
const files = import.meta.glob('../assets/food/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** Photo URL for a word id like "food-hummus", if there is one. */
export function foodImage(id: string): string | undefined {
  return files[`../assets/food/${id}.webp`];
}
