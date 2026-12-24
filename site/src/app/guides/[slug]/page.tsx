import { notFound } from "next/navigation";
import { CONTAINER, RequestLink } from "@/components/ui";
import { GUIDES, guideBySlug } from "@/content/guides";
import { pageMeta } from "@/lib/seo";

type Params = Promise<{ slug: string }>;
export const dynamicParams = false;
export const generateStaticParams = () => GUIDES.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: { params: Params }) {
  const guide = guideBySlug((await params).slug);
  return guide ? pageMeta(guide.title, guide.description, `/guides/${guide.slug}`) : {};
}

export default async function GuidePage({ params }: { params: Params }) {
  const guide = guideBySlug((await params).slug);
  if (!guide) notFound();
  return (
    <article className={`${CONTAINER} max-w-3xl py-12`}>
      <h1 className="text-4xl">{guide.title}</h1>
      <p className="mt-4 text-lg">{guide.intro}</p>
      {guide.sections.map(({ heading, paragraphs, list }) => (
        <section key={heading} className="mt-10">
          <h2 className="text-2xl">{heading}</h2>
          {paragraphs.map((text) => (
            <p key={text} className="mt-3">
              {text}
            </p>
          ))}
          {list && (
            <ul className="mt-3 flex list-disc flex-col gap-2 ps-6 marker:text-petrol">
              {list.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <div className="mt-12">
        <RequestLink query={guide.slug.startsWith("spss") ? "?service=survey" : "?service=project"}>
          اطلب تدريبًا على هذه الخطوات
        </RequestLink>
      </div>
    </article>
  );
}
