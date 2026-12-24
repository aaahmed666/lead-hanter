import { CONTAINER } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta("الخصوصية", "ما الذي يُحفظ من نموذج الطلب، ولماذا، وكيف يُحذف.", "/privacy");

export default function PrivacyPage() {
  return (
    <article className={`${CONTAINER} flex max-w-3xl flex-col gap-4 py-12`}>
      <h1 className="text-4xl">الخصوصية</h1>
      <h2 className="mt-4 text-2xl">ما الذي يُحفظ</h2>
      <p>ما تكتبه في نموذج الطلب فقط: نوع المساعدة، والتخصص، والجامعة، والموعد، والتفاصيل، ووسيلة التواصل.</p>
      <h2 className="mt-4 text-2xl">لماذا</h2>
      <p>
        للرد على الطلب. يطّلع عليه المدرب ومن يعمل معه في الرد فقط. لا تُنشر البيانات ولا تُباع ولا تُستخدم في
        رسائل دعائية.
      </p>
      <h2 className="mt-4 text-2xl">أين وكم تبقى</h2>
      <p>
        تبقى على خادم الموقع حتى ينقلها المدرب إلى جهازه، ثم تُحذف من الخادم. اطلب حذفها من جهاز المدرب في أي
        وقت بالرد على رسالته.
      </p>
      <h2 className="mt-4 text-2xl">التتبع</h2>
      <p>
        لا يستخدم الموقع ملفات تعريف ارتباط ولا أدوات تحليل أو إعلانات. الأدوات المجانية تعمل داخل المتصفح ولا
        ترسل شيئًا.
      </p>
    </article>
  );
}
