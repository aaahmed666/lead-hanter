"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { PlatformIcon } from "@/components/PlatformIcon";
import { Tabs } from "@/components/ui/Tabs";
import { formatNumber } from "@/lib/format";
import { platformTabs } from "@/lib/leads";

interface PlatformTabsProps {
  value: string;
  counts: Record<string, number>;
  panelId: string;
  onChange: (platform: string) => void;
}

export function PlatformTabs({ value, counts, panelId, onChange }: PlatformTabsProps) {
  const { t, i18n } = useTranslation();
  const options = useMemo(
    () =>
      platformTabs(counts, value).map((tab) => ({
        value: tab.platform,
        label:
          tab.platform === "all"
            ? t("leads.platform.all")
            : t(`platform.${tab.platform}`, { defaultValue: tab.platform }),
        count: formatNumber(tab.count, i18n.language),
        icon: <PlatformIcon platform={tab.platform} />,
      })),
    [counts, i18n.language, t, value],
  );
  return (
    <Tabs
      label={t("leads.platform.label")}
      value={value}
      options={options}
      panelId={panelId}
      onChange={onChange}
    />
  );
}
