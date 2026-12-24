import type { Coverage } from "@/types";

interface CoverageLists {
  groups: string[][];
  topics: string[];
  universities: string[];
  perRun: number;
}

/** Rebuilds the phrases of ../src/coverage.py: "(site:a OR site:b) topic university". Change both together. */
export function coverageOf(
  { groups, topics, universities, perRun }: CoverageLists,
  answered: { query: string; relevant: number }[],
): Coverage {
  const relevantBy = new Map(answered.map((item) => [item.query, item.relevant]));
  const found: Record<string, number> = {};
  let done = 0;
  for (const group of groups) {
    const sites = group.map((domain) => `site:${domain}`).join(" OR ");
    for (const university of universities)
      for (const topic of topics) {
        const relevant = relevantBy.get(`(${sites}) ${topic} ${university}`);
        if (relevant === undefined) continue;
        done += 1;
        found[university] = (found[university] ?? 0) + relevant;
      }
  }
  return {
    total: groups.length * topics.length * universities.length,
    done,
    per_run: perRun,
    platforms: groups.flat(),
    found,
  };
}
