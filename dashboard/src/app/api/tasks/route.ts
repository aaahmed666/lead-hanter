import { handle, readObject } from "@/server/http";
import { addTask, markTask, readBoard, removeTask } from "@/server/tasks";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => handle(request, () => readBoard());

export const POST = (request: Request) => handle(request, async () => addTask(await readObject(request)));

export const PATCH = (request: Request) =>
  handle(request, async ({ name }) => markTask(await readObject(request), name));

export const DELETE = (request: Request) =>
  handle(request, async () => removeTask(await readObject(request)));
