import { handle, readObject } from "@/server/http";
import { parseChange, readSearchConfig, saveSearchConfig } from "@/server/searchConfig";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => handle(request, readSearchConfig);

export const PUT = (request: Request) =>
  handle(request, async () => saveSearchConfig(parseChange(await readObject(request))));
