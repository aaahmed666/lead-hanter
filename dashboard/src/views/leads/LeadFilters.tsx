"use client";

import { Search } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Card } from "@/components/ui/Card";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup";
import { DEBOUNCE_MS } from "@/lib/constants";
import {
  AGE_FILTERS,
  ASSIGNEE_FILTERS,
  LEAD_KINDS,
  LEAD_SORTS,
  LEAD_VIEWS,
  SERVICE_FILTERS,
} from "@/lib/leads";
import { useViewer } from "@/providers/ViewerProvider";
import type { LeadFilters as Filters } from "@/types";
import { DetailFilters } from "./DetailFilters";

interface LeadFiltersProps {
  filters: Filters;
  universities: string[];
  specialties: string[];
  onChange: (change: Partial<Filters>) => void;
}

export function LeadFilters({ filters, universities, specialties, onChange }: LeadFiltersProps) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(onChange);
  const views = useMemo(() => LEAD_VIEWS.map((value) => ({ value, label: t(`leads.view.${value}`) })), [t]);
  const kinds = useMemo(() => LEAD_KINDS.map((value) => ({ value, label: t(`leads.kind.${value}`) })), [t]);
  const ages = useMemo(() => AGE_FILTERS.map((value) => ({ value, label: t(`leads.age.${value}`) })), [t]);

  const sorts = useMemo(() => LEAD_SORTS.map((value) => ({ value, label: t(`leads.sort.${value}`) })), [t]);
  const services = useMemo(
    () => SERVICE_FILTERS.map((value) => ({ value, label: t(`service.${value}`) })),
    [t],
  );

  const { team } = useViewer();
  const assignees = useMemo(
    () => ASSIGNEE_FILTERS.map((value) => ({ value, label: t(`team.filter.${value}`) })),
    [t],
  );

  // The timer must use the filters as they are when it fires, not when the key was pressed.
  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);
  // Typing is ahead of the address; anything else (Back, Clear) moves the address first.
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = filters.q;
  }, [filters.q]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const search = (value: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => latest.current({ q: value.trim() }), DEBOUNCE_MS.SEARCH);
  };

  return (
    <Card className="flex flex-wrap items-end gap-x-8 gap-y-5 p-4 sm:p-6">
      <ChoiceGroup
        label={t("leads.kind.label")}
        value={filters.kind}
        options={kinds}
        onChange={(kind) => onChange({ kind })}
      />
      <ChoiceGroup
        label={t("service.label")}
        value={filters.service}
        options={services}
        onChange={(service) => onChange({ service })}
      />
      <ChoiceGroup
        label={t("leads.view.label")}
        value={filters.view}
        options={views}
        onChange={(view) => onChange({ view })}
      />
      {team && (
        <ChoiceGroup
          label={t("team.filter.label")}
          value={filters.assignee}
          options={assignees}
          onChange={(assignee) => onChange({ assignee })}
        />
      )}
      <ChoiceGroup
        label={t("leads.age.label")}
        value={filters.age}
        options={ages}
        onChange={(age) => onChange({ age })}
      />
      <ChoiceGroup
        label={t("leads.sort.label")}
        value={filters.sort}
        options={sorts}
        onChange={(sort) => onChange({ sort })}
      />
      <label className="w-full sm:w-72">
        <span className="mb-2 block text-xs text-soft">{t("leads.searchLabel")}</span>
        <span className="relative block">
          <Search aria-hidden className="absolute start-3 top-3 size-4 text-soft" />
          <input
            ref={input}
            type="search"
            defaultValue={filters.q}
            maxLength={100}
            onChange={(event) => search(event.target.value)}
            className="min-h-10 w-full rounded-lg border border-line bg-sheet ps-9 pe-3"
          />
        </span>
      </label>
      <DetailFilters
        filters={filters}
        universities={universities}
        specialties={specialties}
        onChange={onChange}
      />
    </Card>
  );
}
