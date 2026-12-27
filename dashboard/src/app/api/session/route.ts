import { audit } from "@/server/audit";
import { answer, readObject, watched } from "@/server/http";
import { assertSameSite, SESSION_COOKIE, SESSION_DAYS, join } from "@/server/team";

const cookie = (value: string, seconds: number) => ({
  "Set-Cookie": `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`,
});

export function POST(request: Request) {
  let token = "";
  return answer(
    () =>
      watched(
        request,
        () => "unknown",
        async () => {
          assertSameSite(request);
          token = join(request.headers, await readObject(request));
          audit(request, "member", "joined");
          return { joined: true };
        },
      ),
    () => cookie(token, SESSION_DAYS * 86_400),
  );
}
