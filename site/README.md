# الموقع العام
خدمات، وأفكار مشاريع، وحاسبة حجم العينة، وأدلة، ونموذج طلب. يحتاج Node 22.13 أو أحدث و pnpm.

```bash
cp .env.example .env      # ضع SITE_TOKEN طويلًا، ونفس القيمة في ../.env مع SITE_URL
pnpm install && pnpm build && pnpm start   # http://localhost:3020
```

- الاسم في `NEXT_PUBLIC_SITE_NAME`، والنصوص والخدمات في `src/content/`. أعد `pnpm build` بعد أي تغيير.
- الطلب يُحفظ في `data/requests.db`، ثم تسحبه اللوحة كل دقيقة وتحذفه من هنا.
- الفحص: `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`

## النشر
- استضافة فيها Node وقرص دائم (VPS مثلًا). لا تصلح الاستضافة بدون خادم (serverless): الطلبات تُحفظ في ملف وستضيع.
- اضبط `NEXT_PUBLIC_SITE_URL` على عنوان https قبل البناء. قبلها لا تظهر الصفحات في محركات البحث.
- ضعه خلف proxy يضيف `X-Forwarded-For` (مثل Caddy أو nginx): حد الطلبات لكل زائر يعتمد عليه.
- ثم ضع `SITE_URL` في `../.env` على نفس العنوان.
- أضف أعمالًا حقيقية بموافقة أصحابها فقط. المثال الموجود مكتوب عليه أنه توضيحي.
