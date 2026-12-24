import type { Idea } from "@/content/ideas";

const KIND = { build: "تصميم وتنفيذ", study: "دراسة وتحليل" } as const;

export const IdeaList = ({ ideas }: { ideas: Idea[] }) => (
  <ul className="flex flex-col">
    {ideas.map((idea) => (
      <li key={idea.title} className="border-t border-line py-5 last:border-b">
        <h3 className="text-lg">{idea.title}</h3>
        <p className="max-w-prose">{idea.detail}</p>
        <p className="text-sm text-soft">{KIND[idea.kind]}</p>
      </li>
    ))}
  </ul>
);
