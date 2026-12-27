import { handle, readObject } from "@/server/http";
import { changeProvider, parseAction, readPrices } from "@/server/providersRepo";
import { showInGroup } from "@/server/providerTalk";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => handle(request, readPrices);

export const PATCH = (request: Request) =>
  handle(request, async ({ name }) => {
    const change = parseAction(await readObject(request));
    const page = changeProvider(change, name);
    void showInGroup(change, name);
    return page;
  });
