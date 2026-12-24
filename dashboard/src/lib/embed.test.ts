import { describe, expect, it } from "vitest";
import { SERVICES, type Intent } from "@/types";
import { SPECIALTY_TIPS } from "./replyDrafts";
import { embedOf, heightFromMessage } from "./embed";
import { draftsFor, REPLY_KINDS, replyTarget } from "./replies";

describe("embedOf", () => {
  it.each([
    [
      "x",
      "https://x.com/i/status/2130662825278231027",
      "platform.twitter.com/embed/Tweet.html?id=2130662825278231027",
    ],
    [
      "instagram",
      "https://www.instagram.com/reel/DfFQQJPCAdn/",
      "instagram.com/reel/DfFQQJPCAdn/embed/captioned/",
    ],
    [
      "tiktok",
      "https://www.tiktok.com/@a/video/7719810798415072530",
      "tiktok.com/embed/v2/7719810798415072530",
    ],
    ["youtube", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "youtube-nocookie.com/embed/dQw4w9WgXcQ"],
    ["telegram", "https://t.me/s/club/12", "t.me/club/12?embed=1"],
    ["facebook", "https://www.facebook.com/a/posts/b/1/", "plugins/post.php"],
    [
      "linkedin",
      "https://www.linkedin.com/posts/a_b-activity-7123456789012345678-x",
      "urn:li:activity:7123456789012345678",
    ],
    ["reddit", "https://www.reddit.com/r/saudi/comments/abc/title/", "embed.reddit.com/r/saudi/comments/abc"],
    ["threads", "https://www.threads.com/@a/post/Dx1", "threads.com/@a/post/Dx1/embed"],
  ])("%s", (platform, url, part) => expect(embedOf({ platform, url }, "ar", "dark")?.src).toContain(part));

  it.each([
    ["x", "https://x.com/club"],
    ["telegram", "https://t.me/s/club?before=1097"],
    ["facebook", "https://www.facebook.com/groups/1/permalink/2/"],
    ["snapchat", "https://www.snapchat.com/add/a"],
    ["x", "javascript:alert(1)//status/2130662825278231027"],
  ])("none for %s %s", (platform, url) => expect(embedOf({ platform, url }, "ar", "light")).toBeNull());
});

it("reads the height each platform reports, within limits", () => {
  expect(heightFromMessage({ "twttr.embed": { params: [{ height: 411.2 }] } })).toBe(412);
  expect(heightFromMessage('{"type":"MEASURE","details":{"height":700}}')).toBe(700);
  expect(heightFromMessage({ height: 99999 })).toBe(1400);
  for (const junk of ["x", null, 5, {}, { height: "a" }]) expect(heightFromMessage(junk)).toBeNull();
});

it("every draft fits its place", () => {
  const topics = [
    ...(["idea", "writing", "general", "club"] satisfies Intent[]).map((intent) => ({
      intent,
      service: null,
      specialty: null,
    })),
    ...SERVICES.map((service) => ({ intent: "general" as const, service, specialty: null })),
    ...Object.keys(SPECIALTY_TIPS).map((specialty) => ({
      intent: "general" as const,
      service: "project" as const,
      specialty,
    })),
  ];
  for (const topic of topics)
    for (const kind of REPLY_KINDS) {
      const drafts = draftsFor(topic, kind);
      expect(drafts.length).toBeGreaterThan(1);
      if (kind === "comment") for (const draft of drafts) expect(draft.length).toBeLessThanOrEqual(280);
    }
});

it("drafts follow the service first, and speak about a known specialty", () => {
  const first = (over: object) =>
    draftsFor({ intent: "general", service: "project", specialty: null, ...over }, "message")[0];
  expect(first({ service: "thesis" })).toContain("الماجستير");
  expect(first({ service: "survey", specialty: "is" })).toContain("SPSS");
  expect(first({ service: "respondents", specialty: "is" })).toContain("كم ردًا بقي");
  expect(first({ specialty: "is" })).toContain("نظم المعلومات");
  expect(first({ specialty: "unknown" })).toBe(first({}));
});

it("replyTarget opens the post when the account is unknown", () => {
  const lead = { platform: "x", url: "https://x.com/i/status/2130662825278231027" };
  expect(replyTarget(lead, "message", "")).toBe(lead.url);
  expect(replyTarget({ platform: "x", url: "javascript:1" }, "comment", "")).toBeNull();
});
