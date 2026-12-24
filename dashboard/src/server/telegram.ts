import type { TelegramStep } from "@/types";
import { ApiError } from "./http";
import { askPython } from "./python";

const REFUSALS = [
  "telegram_token_invalid",
  "telegram_unreachable",
  "telegram_start_missing",
  "telegram_not_ready",
];
const MAX_VALUE = 100;

export function parseTelegramStep({ step, token, code }: Record<string, unknown>): TelegramStep {
  const isValue = (value: unknown): value is string => typeof value === "string" && value.length <= MAX_VALUE;
  if (step === "token" && isValue(token)) return { step, token };
  if (step === "start" && isValue(code)) return { step, code };
  if (step === "test") return { step };
  throw new ApiError(422, "invalid_body");
}

/** The token goes one way, into .env. No answer ever contains it. */
export async function runTelegramStep(step: TelegramStep): Promise<{ bot?: string; code?: string }> {
  const { bot, code } = await askPython("--telegram", step, REFUSALS, "telegram_failed");
  return {
    bot: typeof bot === "string" ? bot : undefined,
    code: typeof code === "string" ? code : undefined,
  };
}
