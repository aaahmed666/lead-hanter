import pytest

from src.models import Lead, redact
from src.scoring import classify_intent, evaluate, is_excluded, is_relevant, is_request


@pytest.mark.parametrize("text, expected", [
    ("ابي حد يسويلي مشروع تخرج", 9),                              # 5 طلب + 2 شخص + 2 مشروع
    ("محتاج حد يساعدني ضروري في مشروع التخرج بمقابل", 10),
    ("ابي فكرة مشروع تخرج", 7),
    ("ابي احد يسوي مشروع تخرج نظم معلومات", 10),                  # التخصص يزيد الدرجة
    ("احتاج ردود على استبيان مشروع تخرج ضروري", 4),               # يريد من يملأ، لا من يساعد
    ("عندي استبيان احتاج فزعتكم", 1),
    ("محتاجة مساعدة في تحليل استبيان رسالة الماجستير", 9),
    ("خلصنا مشروع التخرج اليوم", 1),
])
def test_score_follows_the_request_not_its_length(config, text, expected):
    assert evaluate(Lead("x", text, "u"), config).score == expected


@pytest.mark.parametrize("text, intent", [
    ("عندكم فكرة حلوة", "idea"),
    ("ما أعرف أحلل، أحتاج تحليل spss للاستبيان", "data"),
    ("تنسيق المراجع بنظام APA", "writing"),
    ("متى نسلم المشروع", "general"),
    ("ساعدوني في فكرتي", "idea"),
    ("مراجعة قبل الاختبار", "general"),                         # ليست "مراجع"
])
def test_intent(config, text, intent):
    assert classify_intent(text, config["intents"]) == intent


@pytest.mark.parametrize("text, relevant", [
    ("ابغى مشروع تخرج", True), ("لمشروع التخرج", True), ("مشروعي للتخرج", True),
    ("شرح رائع شكرا", False), ("مشروع تجاري مربح", False),
])
def test_relevance(config, text, relevant):
    assert is_relevant(text, config["keywords"]) is relevant


def test_evaluate_sets_fields(config):
    lead = evaluate(Lead("youtube", "مين يساعدني في تحليل بيانات مشروع التخرج؟", "u"), config)
    assert (lead.intent, lead.service, lead.score) == ("data", "survey", 9)


@pytest.mark.parametrize("secret", [
    "0551234567", "+966 55 123 4567", "٠٥٥١٢٣٤٥٦٧", "a.b@mail.com", "@some_user", "wa.me/966551234567"])
def test_personal_data_removed(secret):
    assert redact(f"تواصل {secret} الان") == "تواصل [محذوف] الان"


def test_academic_year_kept():
    assert redact("دفعة 2025-2026") == "دفعة 2025-2026"


# نصوص ظهرت فعلًا في نتائج البحث
@pytest.mark.parametrize("text, excluded", [
    ("محتارة في فكرة مشروع تخرجك وقرب الوقت؟ جربي النظام الآن عبر موقعنا", True),
    ("عندك فكرة تطبيق مشروع تخرج؟ نوفر لك خدمة تصميم وبرمجة", True),
    ("البرمجيات السعيدة: مع 200 فكرة تحصل على دليل مشروع التخرج", True),
    ("مشروع تخرج.خطة بحث.متابعة وكتابة جميع الأعمال كافة التخصصات", True),
    ("مشروع تخرج رسائل ماجستير حل واجبات بحث تخرج", True),
    ("نساعد الطلاب في جميع التخصصات لتحويل افكارهم الى مشاريع تخرج", True),
    ("بحوث تخرج تقارير دقة في المواعيد", True),
    ("عاوز افكار مشروع تخرج يجدعااان computer engineering", False),
    ("فكرة مشروع تخرج يولاد الحلال", False),
    ("هل إيجاد فكرة مشروع تخرج حقيقة أم وهم", False),
    ("طلاب سنة رابعة اللي أخذوا مشروع تخرج 1 بدي أسألكوا نزلوا المشروع ضمن النتائج ولا لأ؟", False),
    ("مين يساعدني في مشروع التخرج؟", False),
])
def test_service_ads_excluded(config, text, excluded):
    assert is_excluded(text, config["exclude_keywords"]) is excluded


# منشورات حقيقية وجدتها الأداة، راجعتها يدويًا
@pytest.mark.parametrize("text, asks", [
    ("عاوز افكار مشروع تخرج يجدعااان computer engineering", True),
    ("محتاجة استشارات صغيرة فيما يخص فكرة مشروع التخرج", True),
    ("محتاج حد ai يساعدني في مشروع التخرج بمقابل", True),
    ("ابي احد يشرح لي تحليل البيانات", True),
    ("حد معاه بحث مشروع تخرج لكلية تربية حتي لو بمقابل مادي ؟؟", True),
    ("ومحتاجه حد يساعدنى و يعمل معايا مشروع التخرج", True),
    ("احد يعرف مكتب زين لمشروع التخرج؟", True),
    ("ابي حد يسويلي مشروع تخرج", True),
    ("اللي يسوي مشروع تخرج يتواصل معي يا اخوان", True),
    ("عندي بحث تخرج واحتاج فيه مشاركين لتعبئة استبيان", True),
    ("عندي بحث تخرج وحابه ٥٠ عينه من الأولاد", True),
    ("نأمل منكم التكرم بالمشاركة في تعبئة الاستبيان", True),
    ("تخصصي في الحاسب بس معرف وش لازم اسوي مشروع تخرج", True),
    ("السلام عليكم تعرفون احد يسوي بحث النهج كويس ؟", True),
    ("تخبرون لي احد يسوي لي بحث او مشروع ؟", True),
    ("عندي استبيان تبع رسالتي بالماستر اقدر انشره هنا بالقروب؟", True),
    ("احتاج دعمكم في تعبئة استبيان بحث الماجستير", True),
    ("شفت واحد يسوي مشروع تخرجه بنفسه", False),
    ("احد قدر ينزل مشروع تخرج؟", False),
    ("كم الساعات الي المفروض تكون باقي لي عشان اقدر انزل مشروع التخرج؟", False),
    ("اللي حاب يسوي cv بنظام ATS وتكاليف يتواصل معاي ب اسعار كويسه", False),
    ("حاسه مشروع التخرج اكبر مني محتاجه أعيط تعبت من الحيره", False),
    ("رسميا تم الانتهاء من مشروع تخرج ١", False),
    ("شاهد لحظة مناقشة مشروع التخرج في كلية الهندسة", False),
    ("سويت منصة تعطيك فوق 100 فكرة مشروع تخرج", False),
    ("هل تعبت من تراكم المهام؟ هل يقف مشروع التخرج عائقا؟ تواصل معنا", False),
    ("طلعت مو مانهوا مشروع تخرج بس تجنن", False)])
def test_only_a_real_request_counts(config, text, asks):
    assert is_request(text, config["requests"]) is asks
    assert (evaluate(Lead("x", text, "u"), config).intent != "mention") is asks


@pytest.mark.parametrize("ad", ["محتاج مساعدة بحث تخرجك؟ نوفرلك مصادر", "أقدّم لك خدمة بحثية متكاملة", "حل تكاليف وبرامج"])
def test_ads_found_by_review_are_excluded(config, ad):
    assert is_excluded(ad, config["exclude_keywords"])
