const TIME_ZONE = "Asia/Riyadh";
/** Egypt changes its clock in summer and Saudi Arabia does not. */
export const OWNER_ZONE = "Africa/Cairo";

/** The team works by Saudi time, whatever the machine is set to. yyyy-mm-dd. */
export const dayOf = (now: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, dateStyle: "short" }).format(now);

export const hourOf = (now: number, timeZone = TIME_ZONE) =>
  Number(
    new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now),
  );
