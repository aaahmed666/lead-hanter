import Link from "next/link";
import { notFound } from "next/navigation";
import { IdeaList } from "@/components/IdeaList";
import { CONTAINER, RequestLink } from "@/components/ui";
import { SPECIALTIES, specialtyBySlug } from "@/content/ideas";
import { pageMeta } from "@/lib/seo";

type Params = Promise<{ specialty: string }>;
export const dynamicParams = false;
export const generateStaticParams = () => SPECIALTIES.map(({ slug }) => ({ specialty: slug }));

export async function generateMetadata({ params }: { params: Params }) {
  const item = specialtyBySlug((await params).specialty);
  if (!item) return {};
  return pageMeta(
    `أفكار مشاريع تخرج ${item.name}`,
    `أفكار مشاريع تخرج ${item.name} قابلة للتنفيذ، مثل: ${item.ideas[0]!.title}، و${item.ideas[1]!.title}.`,
    `/project-ideas/${item.slug}`,
  );
}

export default async function SpecialtyPage({ params }: { params: Params }) {
  const item = specialtyBySlug((await params).specialty);
  if (!item) notFound();
  return (
    <article className={`${CONTAINER} max-w-3xl py-12`}>
      <p>
        <Link href="/project-ideas" className="text-petrol underline">
          كل التخصصات
        </Link>
      </p>
      <h1 className="mt-2 text-4xl">أفكار مشاريع تخرج {item.name}</h1>
      <p className="mt-4 mb-8">{item.intro}</p>
      <h2 className="sr-only">الأفكار</h2>
      <IdeaList ideas={item.ideas} />
      <div className="my-10 rounded-md bg-wash p-6">
        <h2 className="text-xl">قبل اعتماد الفكرة</h2>
        <p className="mt-1">{item.advice}</p>
      </div>
      <RequestLink query={`?service=idea&specialty=${item.key}`}>ناقش فكرة مع مدرب</RequestLink>
    </article>
  );
}
