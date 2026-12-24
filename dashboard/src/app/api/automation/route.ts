import { readAutomation, saveAutomation } from "@/server/automation";
import { handle, readObject } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => handle(request, readAutomation);

export const PUT = (request: Request) =>
  handle(request, async () => saveAutomation(await readObject(request)));
