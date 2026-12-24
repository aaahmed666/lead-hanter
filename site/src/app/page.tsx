import Link from "next/link";
import { Planner } from "@/components/Planner";
import { CONTAINER, RequestLink } from "@/components/ui";
import { FAQ, SERVICES, SITE_NAME } from "@/content/site";
import { jsonLd, pageMeta } from "@/lib/seo";

export const metadata = {
  ...pageMeta(
    "تدريب على مشاريع التخرج والبحث",
    "تدريب لطلبة الجامعات السعودية على مشروع التخرج والاستبيان ورسالة الماجستير: خطة أسبوعية وشرح ومراجعة حتى المناقشة.",
    "/",
  ),
  // The layout's title template covers the pages below it, not this one.
  title: { absolute: `${SITE_NAME} | تدريب على مشاريع التخرج والبحث` },
};

const STEPS = [
  ["يصف الطالب المطلوب", "نموذج قصير فيه التخصص والموعد وأين وصل المشروع."],
  ["نتفق على خطة", "مكالمة أو محادثة تحدد المطلوب والجلسات والتكلفة قبل أي عمل."],
  ["نعمل أسبوعًا بأسبوع", "شرح ومراجعة لما ينجزه الطالب، مع مهمة واضحة لكل أسبوع."],
  ["نتدرب على المناقشة", "عرض تجريبي وأسئلة تشبه أسئلة اللجنة."],
] as const;

/** Invented to show the format, and said so on the page. Replace with real work only with the student's consent. */
const EXAMPLE = [
  ["الأسبوع 1", "مقابلة أمين المستودع، وكتابة خمس مشكلات في الإجراء الحالي"],
  ["الأسبوع 2", "مخطط قاعدة البيانات، ومراجعته مع المدرب"],
  ["الأسبوع 3", "شاشة إضافة الأصناف تعمل ببيانات حقيقية"],
  ["الأسبوع 4", "فصل المتطلبات مكتوب، والملاحظات عليه منفّذة"],
] as const;

const FAQ_DATA = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map(({ q, a }) => ({
    "@type": "Question",
    name: q,
    acceptedAnswer: { "@type": "Answer", text: a },
  })),
};

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(FAQ_DATA)} />
      <section className="border-b border-line bg-sheet">
        <div className={`${CONTAINER} flex flex-col gap-10 py-12 sm:py-16`}>
          <div className="flex max-w-3xl flex-col gap-4">
            <h1 className="text-4xl font-bold sm:text-5xl">مشروع التخرج، مقسوم على الأسابيع الباقية</h1>
            <p className="max-w-prose text-lg">
              تدريب لطلبة الجامعات السعودية على المشروع والاستبيان والرسالة. الخطة معنا، والعمل عملك، وتدخل
              المناقشة وأنت تعرف كل سطر فيه.
            </p>
            <div>
              <RequestLink>اطلب تدريبًا</RequestLink>
            </div>
          </div>
          <Planner />
        </div>
      </section>

      <section className={`${CONTAINER} py-14`}>
        <h2 className="text-3xl">بماذا نساعد</h2>
        <dl className="mt-6">
          {SERVICES.map(({ key, label, text }) => (
            <div
              key={key}
              className="grid gap-x-8 border-t border-line py-5 last:border-b sm:grid-cols-[14rem_1fr]"
            >
              <dt className="text-lg font-semibold">
                <Link href={`/request?service=${key}`} className="text-petrol underline underline-offset-4">
                  {label}
                </Link>
              </dt>
              <dd className="max-w-prose">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bg-wash">
        <div className={`${CONTAINER} grid gap-12 py-14 md:grid-cols-2`}>
          <div>
            <h2 className="text-3xl">كيف يسير التدريب</h2>
            <ol className="mt-6 flex list-decimal flex-col gap-5 ps-6 marker:font-semibold marker:text-petrol">
              {STEPS.map(([title, text]) => (
                <li key={title} className="ps-2">
                  <h3 className="text-lg">{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="self-start rounded-md bg-sheet p-6">
            <h2 className="text-xl">مثال توضيحي: أول أربعة أسابيع</h2>
            <p className="text-soft">مشروع افتراضي لنظام مخزون، يوضح شكل الخطة ولا يمثل عميلًا حقيقيًا.</p>
            <dl className="mt-4">
              {EXAMPLE.map(([week, task]) => (
                <div key={week} className="border-t border-line py-3">
                  <dt className="font-semibold">{week}</dt>
                  <dd>{task}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className={`${CONTAINER} py-14`}>
        <h2 className="text-3xl">أدوات مجانية</h2>
        <ul className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-3">
          <li>
            <Link
              href="/project-ideas"
              className="text-lg font-semibold text-petrol underline underline-offset-4"
            >
              أفكار مشاريع حسب التخصص
            </Link>
            <p>ستون فكرة قابلة للتنفيذ في اثني عشر تخصصًا.</p>
          </li>
          <li>
            <Link
              href="/sample-size"
              className="text-lg font-semibold text-petrol underline underline-offset-4"
            >
              حاسبة حجم العينة
            </Link>
            <p>كم ردًا يحتاج الاستبيان، مع طريقة الحساب للمنهجية.</p>
          </li>
          <li>
            <Link
              href="/guides/spss-survey-analysis"
              className="text-lg font-semibold text-petrol underline underline-offset-4"
            >
              دليل تحليل الاستبيان
            </Link>
            <p>من تجهيز البيانات في SPSS إلى كتابة النتيجة.</p>
          </li>
        </ul>
      </section>

      <section className={`${CONTAINER} pb-4`}>
        <h2 className="text-3xl">أسئلة متكررة</h2>
        <div className="mt-6">
          {FAQ.map(({ q, a }) => (
            <details key={q} className="border-t border-line py-4 last:border-b">
              <summary className="text-lg font-medium">{q}</summary>
              <p className="mt-2 max-w-prose">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
