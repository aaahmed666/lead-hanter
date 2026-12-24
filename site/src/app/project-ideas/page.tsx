import Link from "next/link";
import { IdeaGenerator } from "@/components/IdeaGenerator";
import { CONTAINER } from "@/components/ui";
import { SPECIALTIES } from "@/content/ideas";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta(
  "أفكار مشاريع تخرج حسب التخصص",
  "اختر تخصصك ونوع العمل لتظهر أفكار مشاريع تخرج يمكن تنفيذها في فصل واحد، مع ما تحتاجه كل فكرة.",
  "/project-ideas",
);

export default function ProjectIdeasPage() {
  return (
    <div className={`${CONTAINER} py-12`}>
      <h1 className="text-4xl">أفكار مشاريع تخرج</h1>
      <p className="mt-3 mb-10 max-w-prose">
        أفكار ضيقة عن قصد، حتى تنتهي في الوقت المتاح. عدّل المدينة أو الجهة لتصبح فكرتك.
      </p>
      <IdeaGenerator />
      <h2 className="mt-16 text-2xl">كل الأفكار في صفحة لكل تخصص</h2>
      <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
        {SPECIALTIES.map(({ slug, name }) => (
          <li key={slug}>
            <Link
              href={`/project-ideas/${slug}`}
              className="flex min-h-11 items-center text-petrol underline"
            >
              أفكار مشاريع تخرج {name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
