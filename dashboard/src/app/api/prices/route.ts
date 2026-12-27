import { handle, readObject } from "@/server/http";
import { changeProvider, parseAction, readPrices } from "@/server/providersRepo";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => handle(request, readPrices);

export const PATCH = (request: Request) =>
  handle(request, async ({ name }) => changeProvider(parseAction(await readObject(request)), name));
