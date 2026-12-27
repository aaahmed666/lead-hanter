const TIME_ZONE = "Asia/Riyadh";

/** The team works by Saudi time, whatever the machine is set to. yyyy-mm-dd. */
export const dayOf = (now: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, dateStyle: "short" }).format(now);

export const hourOf = (now: number) =>
  Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", hourCycle: "h23" }).format(now),
  );
