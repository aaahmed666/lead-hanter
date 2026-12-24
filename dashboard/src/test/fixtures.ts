import type { Lead } from "@/types";

export const makeLead = (over: Partial<Lead> = {}): Lead => ({
  id: "x-1",
  platform: "x",
  text: "ابي فكرة مشروع تخرج",
  url: "https://x.com/a/status/1",
  published_at: "2026-12-20T10:00:00+00:00",
  collected_at: "2026-12-22T10:00:00+00:00",
  score: 5,
  intent: "idea",
  status: "new",
  query: null,
  feedback: null,
  note: null,
  availability: null,
  service: "idea",
  university: null,
  specialty: null,
  country: null,
  stage_at: null,
  contact: null,
  ...over,
});
