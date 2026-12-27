# lead-hunter
أداة محلية تجمع الأسئلة العامة عن مشاريع التخرج وترتبها. لا ترد ولا تراسل أحدًا. وتنضم وحدها إلى جروبات تيليجرام العامة للطلاب لتقرأها، ويوقف ذلك `group_joiner.per_day: 0` في `config.yaml`.
1. ثبّت Python 3.11+ و Google Chrome، ثم: `python3.12 -m venv .venv && source .venv/bin/activate && pip install -r requirements.lock` (نسخ مثبّتة ومجرّبة؛ `requirements.txt` للترقية)
2. انسخ `.env.example` إلى `.env` وأضف `YOUTUBE_API_KEY` (من Google Cloud Console) و `TELEGRAM_BOT_TOKEN` (من BotFather) و `TELEGRAM_CHAT_ID`.
3. عدّل الكلمات المفتاحية في `config.yaml` إذا أردت.
4. جرّب دون حفظ أو إرسال: `python main.py --source youtube --dry-run`
5. شغّل يوميًا: `python main.py --interactive` (يفتح Chrome وينتظرك إذا ظهرت CAPTCHA؛ بدونها يتخطى المحرك). النتائج في `data/` والأخطاء في `logs/app.log`.
   منصة واحدة فقط: `python main.py --interactive --agent x`. وكلاء المنصات ومواعيدهم في `search_agents` داخل `config.yaml`.
6. لوحة المتابعة: راجع `dashboard/README.md`. منها تربط تيليجرام وتشغّل البحث التلقائي.
7. لقراءة جروبات تيليجرام الجامعية لحظة بلحظة: افتح https://my.telegram.org للحصول على `api_id` و`api_hash`، ثم `python main.py --telegram-login` مرة واحدة. بعدها تشغّل اللوحة القارئ وحدها. لا يقرأ المحادثات الخاصة، ولا يرسل شيئًا بحسابك، ولا يحفظ أسماء. ملف `data/telegram.session` يفتح حسابك فلا تشاركه.

إذا ظهرت CAPTCHA على Mac: صوت منبّه، ووميض على الشاشة، ونافذة البحث تأتي إلى المقدمة. يسكت المنبّه بمجرد أن تحرك الماوس فيها، وأنت من يحلها. وتصلك رسالة على تيليجرام، فتحلها عن بعد إذا كان الجهاز في مكان آخر. المهلة 10 دقائق. جرّبه: `python main.py --alarm`
بعد تغيير الكلمات أو قواعد الترتيب، أعد ترتيب المحفوظ: `python main.py --reclassify`

## التشغيل بضغطة

| | Mac | Windows |
|---|---|---|
| تشغيل اللوحة والبحث | `start-mac.command` | `start-windows.cmd` |
| رابط للموبايل أو لزميل | `share-mac.command` | `share-windows.cmd` |
| التشغيل مع فتح الجهاز | `autostart-mac.command` (وللإلغاء: `autostart-mac.command off`). يراقب اللوحة ورابطها كل دقيقة ويعيد ما توقف | `autostart-windows.cmd` (وللإلغاء: `autostart-windows.cmd off`) |

يحتاج الجهاز إلى Node 22 وPython 3.12 وChrome، وإلى `cloudflared` للرابط. الباقي يُثبَّت وحده أول مرة. امنع الجهاز من السكون ما دام يبحث.

## نقل الشغل بين جهازين

جهاز واحد فقط يعمل في كل وقت.

1. أول مرة: انسخ `.env` إلى الجهاز الثاني بفلاشة، لا برسالة، وشغّل عليه `python main.py --telegram-login` (على Windows: `.venv\Scripts\python main.py --telegram-login`). لا تنسخ `data/telegram.session`.
2. على الجهاز الأول: صفحة البحث، ثم «انقل الشغل». ثم «نزّل ملف النقل». يتوقف البحث والحفظ هنا.
3. على الجهاز الثاني: افتح صفحة البحث واختر الملف في «استلم الشغل من ملف الجهاز الآخر». الطلبات والكلمات والمهام تنتقل، والمفاتيح وروابط الفريق لا تنتقل.

الملف فيه بيانات الطلبات، فلا ترفعه في مكان عام. للرجوع، انقل الشغل من الجهاز الثاني بالطريقة نفسها.
