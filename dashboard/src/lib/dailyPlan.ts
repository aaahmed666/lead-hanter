import type { TaskKind } from "@/types";

export interface PlannedTask {
  id: string;
  kind: TaskKind;
  title: string;
  /** Everything the task needs, in order. */
  steps: string[];
}

// The team's own work texts, in Arabic like the reply drafts, so they are not translated.
const EVERY_DAY: PlannedTask[] = [
  {
    id: "requests-first",
    kind: "requests",
    title: "رد على الطلبات الجديدة",
    steps: [
      "افتح صفحة «اليوم» وجروب «طلبات آخر نسخة»",
      "استلم الطلب باسمك قبل ما ترد، عشان مايردش اتنين على نفس الطالب",
      "انسخ الرد المقترح وعدّله حسب كلام الطالب",
      "حدّث حالة الطلب بعد الرد",
    ],
  },
  {
    id: "search-groups",
    kind: "requests",
    title: "دوّر على عملاء في الجروبات",
    steps: [
      "3 جروبات فيسبوك: ابحث بكلمة «مشروع تخرج» ثم «استبيان» ورتّب بالأحدث",
      "بحث تيليجرام العام: «ابي احد يسوي»",
      "أضف كل طلب جديد من «أضف طلبًا رأيته»",
      "مفيش إعلانات في الجروبات: الرد على طلب صريح بس",
    ],
  },
  {
    id: "join-groups",
    kind: "requests",
    title: "اشترك في 5 جروبات جديدة",
    steps: [
      "Claude بيشترك كل يوم في 5 جروبات طلابية سعودية، موزعة على المنصات",
      "اللي محتاج موافقة على شروط أو إجابة أسئلة بينزل هنا كمهمة ليك",
      "لو Claude مش مفتوح النهارده، اكتبله: اشترك في جروبات اليوم",
    ],
  },
  {
    id: "ask-prices",
    kind: "requests",
    title: "اسأل مقدمي الخدمة عن أسعارهم",
    steps: [
      "افتح صفحة «الأسعار»: لحد 10 رسايل في اليوم بينكم",
      "انسخ الرسالة وافتح الإعلان وابعتها بنفسك، وبعدها دوس «أرسلتها»",
      "الصق كل رد في صفحة «الأسعار» عشان السعر يتحسب",
    ],
  },
  {
    id: "messages",
    kind: "replies",
    title: "رد على الرسايل والتعليقات",
    steps: ["واتساب الشركة", "رسايل وتعليقات فيسبوك وتيك توك وإكس", "رسايل تيليجرام"],
  },
  {
    id: "follow-up",
    kind: "replies",
    title: "تابع اللي ماردّش من يومين",
    steps: ["افتح صفحة «المتابعة»", "ابعت تذكير واحد لطيف لكل طالب", "حدّث المرحلة: اتفقنا أو اعتذر"],
  },
  {
    id: "prepare",
    kind: "content",
    title: "جهّز محتوى بكرة",
    steps: ["اكتب النص مع Claude", "جهّز التصميم أو الريل", "واحد منكم يراجعه قبل النشر"],
  },
];

const reel = (title: string): PlannedTask => ({
  id: "publish",
  kind: "content",
  title: `انشر ريل: ${title}`,
  steps: [
    "فيديو طولي 15 لـ30 ثانية",
    "نص على الشاشة وصوت سعودي",
    "وصف قصير",
    "تيك توك وفيسبوك",
    "ابعت الرابط في الجروب",
  ],
});
const post = (title: string, where: string): PlannedTask => ({
  id: "publish",
  kind: "content",
  title: `انشر بوست: ${title}`,
  steps: ["نص باللهجة السعودية", "صورة بألوان الشركة", where, "ابعت الرابط في الجروب"],
});

/** By weekday, from Sunday. */
const BY_WEEKDAY: PlannedTask[] = [
  reel("3 أسئلة تسألك إياها لجنة المناقشة"),
  post("كيف تختار فكرة مشروع تخرج في 10 دقايق؟", "إكس وتيليجرام"),
  post("قائمة مراجعة قبل تسليم المشروع", "تيليجرام وفيسبوك"),
  reel("غلطة في الاستبيان تخرّب التحليل كله"),
  post("وش أصعب جزء في مشروعك؟", "إكس وتيليجرام"),
  {
    id: "review",
    kind: "review",
    title: "راجع أرقام الأسبوع",
    steps: ["افتح صفحة «التقرير»", "كام طلب وصل وكام رد وكام عميل", "أنهي منصة وأنهي بوست جابوا أكتر"],
  },
  {
    id: "week-content",
    kind: "content",
    title: "جهّز أفكار الأسبوع الجاي",
    steps: ["ريلين و3 بوستات", "عدّل العناوين حسب أسئلة الطلاب الأسبوع ده"],
  },
];

/** `day` is yyyy-mm-dd. */
export const planFor = (day: string): PlannedTask[] => {
  const ofWeekday = BY_WEEKDAY[new Date(`${day}T00:00:00Z`).getUTCDay()];
  return ofWeekday ? [...EVERY_DAY, ofWeekday] : EVERY_DAY;
};
