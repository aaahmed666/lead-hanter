import i18next, { type i18n } from "i18next";
import { initReactI18next } from "react-i18next";
import ar from "./locales/ar.json";
import en from "./locales/en.json";

export type Lang = "ar" | "en";
export const toLang = (value: string | undefined): Lang => (value === "en" ? "en" : "ar");
export const dirOf = (lang: string) => (lang === "ar" ? "rtl" : "ltr");

/** One instance per page load, so a server render never shares its language with another request. */
export function createI18n(lang: Lang): i18n {
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    lng: lang,
    fallbackLng: "ar",
    initAsync: false,
    interpolation: { escapeValue: false },
    resources: { ar: { translation: ar }, en: { translation: en } },
  });
  return instance;
}
