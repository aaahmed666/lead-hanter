import { handleOwner } from "@/server/http";
import { askPython } from "@/server/python";

/** Plays the CAPTCHA alarm for five seconds, so the user knows it and can set the volume. */
export const POST = (request: Request) =>
  handleOwner(request, () => askPython("--alarm", {}, [], "alarm_failed"));
