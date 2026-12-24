import { handleOwner, readObject } from "@/server/http";
import { readTeam, removeMember, saveMember } from "@/server/team";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => handleOwner(request, readTeam);

export const POST = (request: Request) =>
  handleOwner(request, async () => saveMember((await readObject(request)).name));

export const DELETE = (request: Request) =>
  handleOwner(request, async () => removeMember((await readObject(request)).name));
