export const CONFIDENCES = [
  { value: 90, z: 1.645 },
  { value: 95, z: 1.96 },
  { value: 99, z: 2.576 },
] as const;
export type Confidence = (typeof CONFIDENCES)[number]["value"];
export const MARGINS = [3, 5, 7, 10] as const;

/** Cochran's formula with p = 0.5, the most cautious case, corrected for a known population. */
export function sampleSize(population: number | null, confidence: Confidence, margin: number): number {
  const z = CONFIDENCES.find((item) => item.value === confidence)?.z ?? 1.96;
  const infinite = (z * z * 0.25) / (margin / 100) ** 2;
  return Math.ceil(population === null ? infinite : infinite / (1 + (infinite - 1) / population));
}

/** Arabic digits too, because phones type them. Null when it is not a whole number above zero. */
export function parsePopulation(text: string): number | null {
  const latin = text.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[,٬\s]/g, "");
  return /^\d{1,10}$/.test(latin) && Number(latin) > 0 ? Number(latin) : null;
}
