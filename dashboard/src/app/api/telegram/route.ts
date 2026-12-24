import { handleOwner, readObject } from "@/server/http";
import { parseTelegramStep, runTelegramStep } from "@/server/telegram";

export const POST = (request: Request) =>
  handleOwner(request, async () => runTelegramStep(parseTelegramStep(await readObject(request))));
