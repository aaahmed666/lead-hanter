import type { Lead } from "@/types";
import { xPostId } from "./embed";
import { DRAFTS, openWith, SPECIALTY_TIPS, type DraftTopic, type ReplyKind } from "./replyDrafts";
import { httpsUrl } from "./url";

export type { ReplyKind };
export const REPLY_KINDS: ReplyKind[] = ["comment", "message"];

type Topical = Pick<Lead, "intent" | "service" | "specialty">;

function topicOf({ intent, service }: Topical): DraftTopic {
  if (intent === "club") return "club";
  if (service === "thesis") return "thesis";
  if (service === "respondents") return "respondents";
  if (service === "survey") return "data";
  if (service === "idea" || intent === "idea") return "idea";
  return intent === "writing" ? "writing" : "general";
}

/** Drafts for the kind of help asked for. A known specialty adds one that speaks about it, shown first. */
export function draftsFor(lead: Topical, kind: ReplyKind): string[] {
  const topic = topicOf(lead);
  const tip =
    topic === "club" || topic === "data" || topic === "respondents"
      ? undefined
      : SPECIALTY_TIPS[lead.specialty ?? ""];
  return tip ? [openWith(kind, tip), ...DRAFTS[topic][kind]] : DRAFTS[topic][kind];
}

/** Where the user sends the text by hand. X opens its reply box with the text already in it. */
export function replyTarget(
  lead: Pick<Lead, "platform" | "url">,
  kind: ReplyKind,
  text: string,
): string | null {
  const url = httpsUrl(lead.url);
  if (!url) return null;
  const { origin, pathname } = new URL(url);
  if (kind === "comment") {
    const id = lead.platform === "x" ? xPostId(pathname) : null;
    return id ? `https://x.com/intent/post?${new URLSearchParams({ in_reply_to: id, text })}` : url;
  }
  const account = /^\/(@?[\w.]+)\/(?:status|video|photo|post)\//.exec(pathname)?.[1];
  return account && account !== "i" ? `${origin}/${account}` : url;
}
