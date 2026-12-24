import { SampleSizeCalculator } from "@/components/SampleSizeCalculator";
import { CONTAINER, RequestLink } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta(
  "حاسبة حجم العينة للاستبيان",
  "احسب عدد الردود التي يحتاجها استبيان مشروع التخرج أو الرسالة حسب المجتمع ومستوى الثقة وهامش الخطأ، مع المعادلة.",
  "/sample-size",
);

export default function SampleSizePage() {
  return (
    <div className={`${CONTAINER} py-12`}>
      <h1 className="text-4xl">كم ردًا يحتاج الاستبيان؟</h1>
      <p className="mt-3 mb-10 max-w-prose">
        95% ثقة مع هامش خطأ 5% هو الاختيار الأكثر استخدامًا في مشاريع التخرج.
      </p>
      <SampleSizeCalculator />
      <section className="mt-16 max-w-prose">
        <h2 className="text-2xl">كيف حُسب الرقم</h2>
        <p className="mt-2">
          بمعادلة كوكران، مع افتراض نسبة 50% لأنها تعطي أكبر عينة، ثم تصحيح النتيجة إذا كان حجم المجتمع
          معروفًا:
        </p>
        <p dir="ltr" className="my-4 rounded-md bg-wash p-4 text-center">
          n₀ = z² × 0.25 ÷ e² , n = n₀ ÷ (1 + (n₀ − 1) ÷ N)
        </p>
        <p>
          الرقم يناسب العينة العشوائية. إذا وُزّع الاستبيان في القروبات فالعينة متاحة وليست عشوائية، ويُذكر ذلك
          في حدود الدراسة. اختبارات المقارنة بين المجموعات قد تحتاج حسابًا آخر لقوة الاختبار.
        </p>
        <h2 className="mt-8 text-2xl">كم أوزع؟</h2>
        <p className="mt-2 mb-8">
          وزّع أكثر من المطلوب، لأن بعض الردود ناقص. إذا كنت تتوقع أن يكتمل نصفها، فوزّع ضعف العدد.
        </p>
        <RequestLink query="?service=survey">اطلب مساعدة في الاستبيان</RequestLink>
      </section>
    </div>
  );
}
