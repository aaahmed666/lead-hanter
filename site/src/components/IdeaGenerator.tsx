"use client";

import { useState } from "react";
import { SPECIALTIES, type WorkKind } from "@/content/ideas";
import { IDEAS_SHOWN, pickIdeas } from "@/lib/ideas";
import { IdeaList } from "./IdeaList";
import { Choices, outlineClass, RequestLink } from "./ui";

const SPECIALTY_OPTIONS = SPECIALTIES.map(({ key, name }) => ({ value: key, label: name }));
const KIND_OPTIONS = [
  { value: "any", label: "أي نوع" },
  { value: "build", label: "تصميم وتنفيذ" },
  { value: "study", label: "دراسة وتحليل" },
] as const;

export function IdeaGenerator() {
  const [key, setKey] = useState(SPECIALTIES[0]!.key);
  const [kind, setKind] = useState<WorkKind | "any">("any");
  const [turn, setTurn] = useState(0);
  const specialty = SPECIALTIES.find((item) => item.key === key) ?? SPECIALTIES[0]!;
  const total = specialty.ideas.filter((idea) => kind === "any" || idea.kind === kind).length;
  return (
    <div className="flex flex-col gap-6">
      <Choices
        name="specialty"
        label="التخصص"
        value={key}
        options={SPECIALTY_OPTIONS}
        onChange={(value) => {
          setKey(value);
          setTurn(0);
        }}
      />
      <Choices
        name="kind"
        label="نوع العمل"
        value={kind}
        options={KIND_OPTIONS}
        onChange={(value) => {
          setKind(value);
          setTurn(0);
        }}
      />
      <div aria-live="polite">
        <h2 className="sr-only">أفكار مقترحة</h2>
        <IdeaList ideas={pickIdeas(specialty.ideas, kind, turn)} />
      </div>
      <div className="flex flex-wrap gap-3">
        {total > IDEAS_SHOWN && (
          <button type="button" className={outlineClass} onClick={() => setTurn(turn + 1)}>
            أفكار أخرى
          </button>
        )}
        <RequestLink query={`?service=idea&specialty=${key}`}>ناقش فكرة مع مدرب</RequestLink>
      </div>
    </div>
  );
}
