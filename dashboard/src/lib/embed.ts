import type { Lead } from "@/types";
import { httpsUrl } from "./url";

export interface Embed {
  src: string;
  /** Height before the platform reports the real one. */
  height: number;
}

const HEIGHT = { MIN: 120, MAX: 1400 } as const;
const X_POST = /\/status\/(\d{15,20})/;

export const xPostId = (url: string) => X_POST.exec(url)?.[1] ?? null;

/** The address of the platform's own embed page, which shows the post exactly as it was published. */
export function embedOf(
  lead: Pick<Lead, "platform" | "url">,
  lang: string,
  theme: "light" | "dark",
): Embed | null {
  const safe = httpsUrl(lead.url);
  if (!safe) return null;
  const url = new URL(safe);
  const path = url.pathname;
  const find = (pattern: RegExp) => pattern.exec(path)?.[1];
  let id: string | null | undefined;
  switch (lead.platform) {
    case "x":
      id = xPostId(path);
      return id
        ? {
            src: `https://platform.twitter.com/embed/Tweet.html?id=${id}&theme=${theme}&lang=${lang}&dnt=true`,
            height: 320,
          }
        : null;
    case "instagram":
      id = find(/^\/(?:[\w.]+\/)?((?:p|reel|tv)\/[\w-]+)/);
      return id ? { src: `https://www.instagram.com/${id}/embed/captioned/`, height: 640 } : null;
    case "tiktok":
      id = find(/\/(?:video|photo)\/(\d+)/);
      return id ? { src: `https://www.tiktok.com/embed/v2/${id}?lang=${lang}`, height: 740 } : null;
    case "youtube":
      id = url.searchParams.get("v") ?? find(/^\/(?:shorts|embed|live)\/([\w-]+)/);
      return id && /^[\w-]{6,20}$/.test(id)
        ? { src: `https://www.youtube-nocookie.com/embed/${id}`, height: 320 }
        : null;
    case "telegram":
      id = find(/^\/(?:s\/)?(\w{4,}\/\d+)$/);
      return id ? { src: `https://t.me/${id}?embed=1&dark=${theme === "dark" ? 1 : 0}`, height: 280 } : null;
    case "facebook":
      // Facebook refuses to embed what is posted inside a group.
      return !path.startsWith("/groups/") &&
        /\/(?:posts|videos|photos|permalink|reel)\b|story_fbid/.test(url.href)
        ? {
            src: `https://www.facebook.com/plugins/post.php?show_text=true&width=500&href=${encodeURIComponent(url.href)}`,
            height: 560,
          }
        : null;
    case "linkedin":
      id = find(/activity-(\d{15,20})/);
      return id
        ? { src: `https://www.linkedin.com/embed/feed/update/urn:li:activity:${id}`, height: 560 }
        : null;
    case "reddit":
      id = find(/^\/(r\/\w+\/comments\/\w+)/);
      return id ? { src: `https://embed.reddit.com/${id}/?embed=true&theme=${theme}`, height: 320 } : null;
    case "threads":
      id = find(/^\/(@[\w.]+\/post\/[\w-]+)/);
      return id ? { src: `https://www.threads.com/${id}/embed`, height: 480 } : null;
    default:
      return null;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Each platform reports its height in its own shape. Anything else is ignored. */
export function heightFromMessage(data: unknown): number | null {
  let message = data;
  if (typeof data === "string") {
    try {
      message = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (!isRecord(message)) return null;
  const x = message["twttr.embed"];
  const params = isRecord(x) && Array.isArray(x.params) ? x.params[0] : null;
  const height = [params, message.details, message]
    .map((part) => isRecord(part) && Number(part.height))
    .find(Boolean);
  return height && Number.isFinite(height)
    ? Math.min(HEIGHT.MAX, Math.max(HEIGHT.MIN, Math.ceil(height)))
    : null;
}
