import Link from "next/link";
import type { ReactNode } from "react";
import { NAV, SITE_NAME } from "@/content/site";
import { CONTAINER } from "./ui";

export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-2">
        انتقل إلى المحتوى
      </a>
      <header className="border-b border-line bg-sheet">
        <div className={`${CONTAINER} flex flex-wrap items-center gap-x-8 gap-y-1 py-3`}>
          <Link href="/" className="text-lg font-bold text-petrol">
            {SITE_NAME}
          </Link>
          <nav
            aria-label="الصفحات"
            className="order-last -mx-2 flex w-full flex-wrap sm:order-none sm:w-auto"
          >
            {NAV.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className="flex min-h-11 items-center px-2 text-sm hover:text-petrol sm:px-3"
              >
                {label}
              </Link>
            ))}
          </nav>
          <Link
            href="/request"
            className="flex min-h-11 items-center font-medium text-petrol underline ms-auto"
          >
            اطلب تدريبًا
          </Link>
        </div>
      </header>
      <main id="content">{children}</main>
      <footer className="mt-20 border-t border-line bg-sheet">
        <div
          className={`${CONTAINER} flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-8 text-sm text-soft`}
        >
          <p>{SITE_NAME}: تدريب على مشاريع التخرج والبحث. العمل يبقى عمل الطالب.</p>
          <nav aria-label="روابط أخرى" className="flex flex-wrap gap-x-6">
            <Link href="/guides/graduation-project-plan" className="flex min-h-11 items-center underline">
              خطة مشروع التخرج
            </Link>
            <Link href="/privacy" className="flex min-h-11 items-center underline">
              الخصوصية
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
