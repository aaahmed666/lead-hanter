import type { Idea, WorkKind } from "@/content/ideas";

export const IDEAS_SHOWN = 3;

/** The next ideas of the asked kind, going round so that pressing again always shows others. */
export function pickIdeas(ideas: Idea[], kind: WorkKind | "any", turn: number): Idea[] {
  const matching = ideas.filter((idea) => kind === "any" || idea.kind === kind);
  const start = turn * IDEAS_SHOWN;
  return Array.from(
    { length: Math.min(IDEAS_SHOWN, matching.length) },
    (_, index) => matching[(start + index) % matching.length]!,
  );
}
