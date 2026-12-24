"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup";
import { COUNTRY_FILTERS } from "@/lib/leads";
import type { LeadFilters } from "@/types";

interface DetailFiltersProps {
  filters: LeadFilters;
  universities: string[];
  specialties: string[];
  onChange: (change: Partial<LeadFilters>) => void;
}

/** The value from the address stays listed even when no lead has it, so it can be switched off. */
const withSelected = (values: string[], selected: string) => [...new Set(["all", ...values, selected])];

/** The longer lists, folded away until one of them is in use. */
export function DetailFilters({ filters, universities, specialties, onChange }: DetailFiltersProps) {
  const { t } = useTranslation();
  const { country, university, specialty } = filters;
  const inUse = country !== "all" || university !== "all" || specialty !== "all";
  const countries = useMemo(
    () => COUNTRY_FILTERS.map((value) => ({ value, label: t(`leads.country.${value}`) })),
    [t],
  );
  const universityOptions = useMemo(
    () =>
      withSelected(universities, university).map((value) => ({
        value,
        label: value === "all" ? t("leads.details.all") : value,
      })),
    [t, universities, university],
  );
  const specialtyOptions = useMemo(
    () =>
      withSelected(specialties, specialty).map((value) => ({
        value,
        label: value === "all" ? t("leads.details.all") : t(`specialty.${value}`, { defaultValue: value }),
      })),
    [specialties, specialty, t],
  );
  return (
    <details className="w-full" open={inUse || undefined}>
      <summary className="min-h-8 cursor-pointer text-soft hover:text-ink">
        {t("leads.details.title")}
      </summary>
      <div className="mt-4 flex flex-col gap-5">
        <ChoiceGroup
          label={t("leads.details.country")}
          value={country}
          options={countries}
          onChange={(value) => onChange({ country: value })}
        />
        <ChoiceGroup
          label={t("leads.details.university")}
          value={university}
          options={universityOptions}
          onChange={(value) => onChange({ university: value })}
        />
        <ChoiceGroup
          label={t("leads.details.specialty")}
          value={specialty}
          options={specialtyOptions}
          onChange={(value) => onChange({ specialty: value })}
        />
      </div>
    </details>
  );
}
