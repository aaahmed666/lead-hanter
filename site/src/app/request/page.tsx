import { RequestForm } from "@/components/RequestForm";
import { CONTAINER } from "@/components/ui";
import { SERVICES } from "@/content/site";
import { SPECIALTIES } from "@/content/ideas";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta(
  "اطلب تدريبًا على مشروعك",
  "نموذج قصير: التخصص والجامعة والموعد وما تحتاجه. يرد المدرب على وسيلة التواصل التي تختارها.",
  "/request",
);

type Query = Promise<Record<string, string | string[] | undefined>>;

export default async function RequestPage({ searchParams }: { searchParams: Query }) {
  const query = await searchParams;
  const service = SERVICES.find((item) => item.key === query.service)?.key ?? "";
  const specialty = SPECIALTIES.find((item) => item.key === query.specialty)?.key ?? "";
  return (
    <div className={`${CONTAINER} relative max-w-3xl py-12`}>
      <h1 className="text-4xl">اطلب تدريبًا</h1>
      <p className="mt-3 mb-10 max-w-prose">دقيقتان تكفيان. الإرسال مجاني ولا يلزمك بشيء.</p>
      <RequestForm service={service} specialty={specialty} />
    </div>
  );
}
