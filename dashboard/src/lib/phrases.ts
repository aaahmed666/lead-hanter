import { normalizeArabic } from "./arabic";
import { LIMITS } from "./constants";

export type PhraseError = "required" | "too_long" | "duplicate";

export function checkPhrase(value: string, others: string[]): PhraseError | null {
  const phrase = value.trim();
  if (!phrase) return "required";
  if (phrase.length > LIMITS.PHRASE) return "too_long";
  return others.some((other) => normalizeArabic(other) === normalizeArabic(phrase)) ? "duplicate" : null;
}
