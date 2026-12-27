import texts from "./replyDrafts.json";

export type ReplyKind = "comment" | "message";
export type DraftTopic = "idea" | "data" | "respondents" | "thesis" | "writing" | "general" | "club";

/** One useful remark per specialty, by its key in config.yaml. */
export const SPECIALTY_TIPS: Record<string, string | undefined> = texts.tips;

export const openWith = (kind: ReplyKind, tip: string) => texts.openers[kind].replace("{tip}", tip);

/**
 * Drafts for the user to edit and send. They are in Arabic in both interface languages, because the students
 * read Arabic. They avoid gendered forms, say openly that training is offered, and never offer to do the work.
 * The texts are in a JSON file because `../src/cards.py` puts them on the Telegram cards too.
 */
export const DRAFTS: Record<DraftTopic, Record<ReplyKind, string[]>> = texts.drafts;
