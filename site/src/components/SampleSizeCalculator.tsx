"use client";

import { useState } from "react";
import { CONFIDENCES, MARGINS, parsePopulation, sampleSize, type Confidence } from "@/lib/sampleSize";
import { Choices, FIELD, FieldError } from "./ui";

const CONFIDENCE_OPTIONS = CONFIDENCES.map(({ value }) => ({
  value: String(value) as `${Confidence}`,
  label: `${value}%`,
}));
const MARGIN_OPTIONS = MARGINS.map((value) => ({ value: String(value), label: `${value}%` }));

export function SampleSizeCalculator() {
  const [text, setText] = useState("");
  const [confidence, setConfidence] = useState<Confidence>(95);
  const [margin, setMargin] = useState("5");
  const population = parsePopulation(text);
  const invalid = text.trim() !== "" && population === null;
  return (
    <div className="grid gap-8 md:grid-cols-[1fr_18rem]">
      <div className="flex flex-col gap-6">
        <div>
          <label htmlFor="population" className="mb-2 block font-medium">
            عدد أفراد المجتمع (اتركه فارغًا إذا كان غير معروف)
          </label>
          <input
            id="population"
            inputMode="numeric"
            dir="ltr"
            className={`${FIELD} text-end`}
            value={text}
            maxLength={14}
            aria-invalid={invalid}
            aria-describedby={invalid ? "population-error" : undefined}
            onChange={(event) => setText(event.target.value)}
          />
          <FieldError
            id="population-error"
            message={invalid ? "اكتب عددًا صحيحًا أكبر من صفر، مثل 1200." : undefined}
          />
        </div>
        <Choices
          name="confidence"
          label="مستوى الثقة"
          value={`${confidence}`}
          options={CONFIDENCE_OPTIONS}
          onChange={(value) => setConfidence(Number(value) as Confidence)}
        />
        <Choices
          name="margin"
          label="هامش الخطأ"
          value={margin}
          options={MARGIN_OPTIONS}
          onChange={setMargin}
        />
      </div>
      <div role="status" className="self-start rounded-md bg-marker p-6">
        <p>العينة المطلوبة</p>
        <p className="text-5xl font-bold tabular-nums">
          {invalid ? "؟" : sampleSize(population, confidence, Number(margin))}
        </p>
        <p>ردًا مكتملًا على الأقل</p>
      </div>
    </div>
  );
}
