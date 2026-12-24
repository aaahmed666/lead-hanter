/** The same matching rules as src/scoring.py, so the page highlights exactly what the tool matched. */
const LETTERS: Record<string, string> = { أ: "ا", إ: "ا", آ: "ا", ٱ: "ا", ى: "ي", ة: "ه", ـ: "" };
const PREFIX = "[وف]?(?:لل|[بكل]?(?:ال)?)";
const SUFFIX = "(?:ي|ك|نا|ات|ها|هم|كم)?";

const foldChar = (char: string) =>
  /[\p{Mn}\p{Cf}]/u.test(char) ? "" : (LETTERS[char] ?? char.normalize("NFKC").toLowerCase());

export const normalizeArabic = (text: string) =>
  Array.from(text, foldChar).join("").split(/\s+/).filter(Boolean).join(" ");

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function phrasePattern(phrase: string): string {
  const words = normalizeArabic(phrase)
    .split(" ")
    .map((word) => {
      const stem = word.endsWith("ه") ? `${escapeRegex(word.slice(0, -1))}(?:ه|ت)` : escapeRegex(word);
      return PREFIX + stem + SUFFIX;
    });
  return `(?<![\\p{L}\\p{N}_])${words.join("\\s+")}(?![\\p{L}\\p{N}_])`;
}

export function buildMatcher(phrases: string[]): RegExp | null {
  const patterns = phrases.filter((p) => p.trim()).map(phrasePattern);
  return patterns.length ? new RegExp(patterns.join("|"), "gu") : null;
}

export interface TextPart {
  text: string;
  match: boolean;
}

/** Splits the original text into matched and plain parts, keeping its spelling and diacritics. */
export function highlightParts(text: string, matcher: RegExp | null): TextPart[] {
  if (!matcher) return [{ text, match: false }];
  let folded = "";
  const origin: number[] = [];
  let index = 0;
  for (const char of text) {
    const replacement = foldChar(char);
    folded += replacement;
    for (let i = 0; i < replacement.length; i++) origin.push(index);
    index += char.length;
  }
  origin.push(text.length);

  const parts: TextPart[] = [];
  let last = 0;
  for (const hit of folded.matchAll(matcher)) {
    const start = origin[hit.index] ?? 0;
    const end = origin[hit.index + hit[0].length] ?? text.length;
    if (start > last) parts.push({ text: text.slice(last, start), match: false });
    parts.push({ text: text.slice(start, end), match: true });
    last = end;
  }
  if (last < text.length) parts.push({ text: text.slice(last), match: false });
  return parts;
}
