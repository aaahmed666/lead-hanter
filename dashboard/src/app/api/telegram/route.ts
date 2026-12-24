import { handle, readObject } from "@/server/http";
import { parseTelegramStep, runTelegramStep } from "@/server/telegram";

export const POST = (request: Request) =>
  handle(request, async () => runTelegramStep(parseTelegramStep(await readObject(request))));
