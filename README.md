# lead-hunter
أداة محلية تجمع الأسئلة العامة عن مشاريع التخرج وترتبها. قراءة فقط: لا ترد ولا تراسل أحدًا.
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
