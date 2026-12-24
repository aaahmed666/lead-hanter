import Link from "next/link";
import { CONTAINER, outlineClass } from "@/components/ui";

export default function NotFound() {
  return (
    <div className={`${CONTAINER} flex flex-col items-start gap-4 py-20`}>
      <h1 className="text-4xl">الصفحة غير موجودة</h1>
      <p>ربما تغيّر الرابط. ابدأ من الصفحة الرئيسية أو من أفكار المشاريع.</p>
      <Link href="/" className={outlineClass}>
        الصفحة الرئيسية
      </Link>
    </div>
  );
}
