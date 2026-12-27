import type { ProviderAction } from "@/types/providers";
import { isTelegramReady } from "./env";
import { askPython } from "./python";

/** The team's group follows each conversation. The change is saved already, so a failure here is only logged. */
export async function showInGroup(change: ProviderAction, by: string): Promise<void> {
  const answer = change.action === "quoted" ? change.answer : undefined;
  if (!answer && !isTelegramReady()) return;
  try {
    const step = { step: "talk", id: change.id, by, answer, fresh: change.action === "asked" };
    await askPython("--telegram", step, ["telegram_not_ready"], "telegram_failed");
  } catch (error) {
    console.error("the conversation was not shown in the group:", error);
  }
}
