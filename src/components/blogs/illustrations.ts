const covers = new Map([
  ["2025-4-20", "lake"],
  ["2025-4-13", "train"],
  ["2025-3-30", "school"],
  ["2025-4-6", "study"],
]);

export function getIllustration(slug: string) {
  const name = covers.get(slug);
  return name ? `/images/${name}.webp` : undefined;
}

// Saved covers always win; bundled illustrations are only a fallback for posts without one.
export function getPostCover(slug: string, cover?: string | null) {
  return cover || getIllustration(slug);
}
