import { DEADLINES, SERVICES } from "@/content/site";
import { SPECIALTIES } from "@/content/ideas";

export const LIMITS = { university: 80, details: 2000, contact: 100 } as const;
export const MIN_DETAILS = 15;

export interface RequestForm {
  service: string;
  specialty: string;
  university: string;
  deadline: string;
  details: string;
  contact: string;
  consent: boolean;
}
export type FormField = keyof RequestForm;
export type FormErrors = Partial<Record<FormField, string>>;

export const EMPTY_FORM: RequestForm = {
  service: "",
  specialty: "",
  university: "",
  deadline: "",
  details: "",
  contact: "",
  consent: false,
};
export const FIELD_ORDER = Object.keys(EMPTY_FORM) as FormField[];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d٠-٩][\d٠-٩\s()-]{7,18}$/;
const HANDLE = /^@[\w.]{3,40}$/;
const isContact = (text: string) => EMAIL.test(text) || PHONE.test(text) || HANDLE.test(text);

/** The same rules in the page and on the server. */
export function checkForm(form: RequestForm): FormErrors {
  const errors: FormErrors = {};
  if (!SERVICES.some((service) => service.key === form.service)) errors.service = "اختر نوع المساعدة.";
  if (form.specialty !== "other" && !SPECIALTIES.some((item) => item.key === form.specialty))
    errors.specialty = "اختر التخصص، أو «تخصص آخر».";
  if (form.university.trim().length < 3) errors.university = "اكتب اسم الجامعة.";
  if (!DEADLINES.some((deadline) => deadline === form.deadline)) errors.deadline = "اختر أقرب موعد للتسليم.";
  if (form.details.trim().length < MIN_DETAILS) errors.details = "اكتب جملة أو جملتين عن المطلوب.";
  if (!isContact(form.contact.trim()))
    errors.contact = "اكتب رقم جوال، أو بريدًا إلكترونيًا، أو حسابًا يبدأ بـ @.";
  if (!form.consent) errors.consent = "الموافقة لازمة حتى نتمكن من الرد.";
  return errors;
}

/** Null unless every field has the right type and an allowed length. */
export function readForm(body: unknown): RequestForm | null {
  if (typeof body !== "object" || body === null) return null;
  const row = body as Record<string, unknown>;
  const text = ["service", "specialty", "university", "deadline", "details", "contact"] as const;
  if (typeof row.consent !== "boolean" || !text.every((key) => typeof row[key] === "string")) return null;
  const form = row as unknown as RequestForm;
  const fits = (Object.keys(LIMITS) as (keyof typeof LIMITS)[]).every(
    (key) => form[key].length <= LIMITS[key],
  );
  return fits ? form : null;
}
