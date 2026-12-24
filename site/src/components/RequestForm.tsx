"use client";

import { useRef, useState, type FormEvent } from "react";
import { DEADLINES, SERVICES } from "@/content/site";
import { SPECIALTIES } from "@/content/ideas";
import {
  checkForm,
  EMPTY_FORM,
  FIELD_ORDER,
  LIMITS,
  type FormErrors,
  type RequestForm as Form,
} from "@/lib/requestForm";
import { Choices, FIELD, FieldError, primaryClass } from "./ui";

const SERVICE_OPTIONS = SERVICES.map(({ key, label }) => ({ value: key as string, label }));
const SPECIALTY_OPTIONS = [
  ...SPECIALTIES.map(({ key, name }) => ({ value: key, label: name })),
  { value: "other", label: "تخصص آخر" },
];
const DEADLINE_OPTIONS = DEADLINES.map((value) => ({ value: value as string, label: value }));
const FAILURES: Record<string, string> = {
  too_many: "وصلت عدة طلبات من هذا الجهاز. أعد المحاولة بعد ساعة.",
  invalid: "بعض الحقول غير مقبولة. راجعها ثم أعد الإرسال.",
  network: "انقطع الاتصال ولم يُرسل الطلب. ما كتبته محفوظ هنا، أعد المحاولة.",
};
const DEFAULT_FAILURE = "لم يُحفظ الطلب الآن. ما كتبته محفوظ هنا، أعد المحاولة بعد دقائق.";

async function send(form: Form, website: string): Promise<string> {
  try {
    const response = await fetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, website }),
    });
    if (response.ok) return "saved";
    return ((await response.json().catch(() => null)) as { code?: string } | null)?.code ?? "unavailable";
  } catch {
    return "network";
  }
}

export function RequestForm({ service, specialty }: { service: string; specialty: string }) {
  const [form, setForm] = useState<Form>({ ...EMPTY_FORM, service, specialty });
  const [errors, setErrors] = useState<FormErrors>({});
  const [state, setState] = useState<"editing" | "sending" | "saved">("editing");
  const [failure, setFailure] = useState<string | null>(null);
  const formElement = useRef<HTMLFormElement>(null);

  const set = (change: Partial<Form>) => {
    setForm((current) => ({ ...current, ...change }));
    setErrors((current) => ({
      ...current,
      ...Object.fromEntries(Object.keys(change).map((key) => [key, undefined])),
    }));
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === "sending") return;
    const website = String(new FormData(event.currentTarget).get("website") ?? "");
    const found = checkForm(form);
    setErrors(found);
    setFailure(null);
    const first = FIELD_ORDER.find((field) => found[field]);
    if (first) return formElement.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    setState("sending");
    const code = await send(form, website);
    if (code === "saved") return setState("saved");
    setState("editing");
    setFailure(FAILURES[code] ?? DEFAULT_FAILURE);
  };

  if (state === "saved")
    return (
      <div role="status" className="rounded-md bg-marker p-6 sm:p-8">
        <h2 className="text-2xl">وصل الطلب</h2>
        <p className="mt-2 max-w-prose">
          سيرد المدرب على وسيلة التواصل التي كتبتها. جهّز وصف المشروع من الجامعة إن وُجد.
        </p>
      </div>
    );
  const describe = (field: keyof Form) => ({
    "aria-invalid": Boolean(errors[field]),
    "aria-describedby": errors[field] ? `${field}-error` : undefined,
  });
  return (
    <form ref={formElement} onSubmit={submit} noValidate className="flex flex-col gap-8">
      <Choices
        name="service"
        label="نوع المساعدة"
        value={form.service}
        options={SERVICE_OPTIONS}
        error={errors.service}
        onChange={(value) => set({ service: value })}
      />
      <Choices
        name="specialty"
        label="التخصص"
        value={form.specialty}
        options={SPECIALTY_OPTIONS}
        error={errors.specialty}
        onChange={(value) => set({ specialty: value })}
      />
      <div>
        <label htmlFor="university" className="mb-2 block font-medium">
          الجامعة
        </label>
        <input
          id="university"
          name="university"
          className={FIELD}
          value={form.university}
          maxLength={LIMITS.university}
          {...describe("university")}
          onChange={(event) => set({ university: event.target.value })}
        />
        <FieldError id="university-error" message={errors.university} />
      </div>
      <Choices
        name="deadline"
        label="أقرب موعد للتسليم"
        value={form.deadline}
        options={DEADLINE_OPTIONS}
        error={errors.deadline}
        onChange={(value) => set({ deadline: value })}
      />
      <div>
        <label htmlFor="details" className="mb-2 block font-medium">
          ما المطلوب، وأين وصلت؟
        </label>
        <textarea
          id="details"
          name="details"
          rows={5}
          className={FIELD}
          value={form.details}
          maxLength={LIMITS.details}
          {...describe("details")}
          onChange={(event) => set({ details: event.target.value })}
        />
        <FieldError id="details-error" message={errors.details} />
      </div>
      <div>
        <label htmlFor="contact" className="mb-2 block font-medium">
          كيف نرد عليك؟
        </label>
        <input
          id="contact"
          name="contact"
          dir="ltr"
          className={`${FIELD} text-end`}
          value={form.contact}
          maxLength={LIMITS.contact}
          {...describe("contact")}
          onChange={(event) => set({ contact: event.target.value })}
        />
        <p className="mt-1 text-sm text-soft">رقم واتساب، أو بريد إلكتروني، أو حساب تيليجرام يبدأ بـ @.</p>
        <FieldError id="contact-error" message={errors.contact} />
      </div>
      <div>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="consent"
            className="mt-2 size-5 shrink-0 accent-petrol"
            checked={form.consent}
            {...describe("consent")}
            onChange={(event) => set({ consent: event.target.checked })}
          />
          <span>أوافق على حفظ ما كتبته واستخدام وسيلة التواصل للرد على هذا الطلب فقط.</span>
        </label>
        <FieldError id="consent-error" message={errors.consent} />
      </div>
      <div aria-hidden className="absolute -start-[9999px] top-0">
        <label>
          اترك هذا الحقل فارغًا
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {failure && (
        <p role="alert" className="font-medium text-alert">
          {failure}
        </p>
      )}
      <button
        type="submit"
        disabled={state === "sending"}
        aria-busy={state === "sending"}
        className={`${primaryClass} self-start`}
      >
        {state === "sending" ? "يُرسل الطلب" : "أرسل الطلب"}
      </button>
    </form>
  );
}
