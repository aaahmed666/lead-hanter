import { answer, readObject } from "@/server/http";
import { assertSameSite, SESSION_COOKIE, SESSION_DAYS, join } from "@/server/team";

const cookie = (value: string, seconds: number) => ({
  "Set-Cookie": `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`,
});

export function POST(request: Request) {
  let token = "";
  return answer(
    async () => {
      assertSameSite(request);
      token = join(request.headers, await readObject(request));
      return { joined: true };
    },
    () => cookie(token, SESSION_DAYS * 86_400),
  );
}
