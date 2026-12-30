"""نقطة التشغيل: جمع -> فلترة -> تقييم -> حفظ -> إرسال."""
import argparse
import json
import logging
import os
import sys

from src.availability import check_all, is_available
from src.collectors import COLLECTORS
from src.collectors.base import Collector
from src.config import ROOT, ConfigError, Secrets, load_config, load_secrets
from src.coverage import due_providers, due_youtube, hourly_due, plan_queries
from src.db import LeadStore
from src.models import Lead, QueryRun
from src.cards import format_lead
from src.notifier import send_digest
from src.platforms import PLATFORM_DOMAINS, agent_of, by_agent, only
from src.quick_add import MANUAL, SITE, AddError, add
from src.providers import offers_in
from src import alarm, bot, handoff, local_config, telegram_reader, telegram_setup
from src.scoring import evaluate, is_club, is_excluded, is_relevant

log = logging.getLogger("lead-hunter")
DATA_DIR = ROOT / "data"
LOGS_DIR = ROOT / "logs"
MAX_LOG_BYTES = 5_000_000
HANDED_OVER = 3
DB_PATH = DATA_DIR / "leads.db"
CSV_PATH = DATA_DIR / "leads.csv"
LESSONS_PATH = DATA_DIR / "lessons.md"


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="جمع الأسئلة العامة عن مشاريع التخرج")
    parser.add_argument("--source", choices=[*COLLECTORS, "all"], default="all")
    parser.add_argument("--agent", choices=sorted(set(PLATFORM_DOMAINS.values())),
                        help="وكيل منصة واحدة فقط، دون انتظار البقية")
    parser.add_argument("--dry-run", action="store_true", help="عرض النتائج دون حفظ أو إرسال")
    parser.add_argument("--interactive", action="store_true",
                        help="فتح Chrome ظاهرًا وانتظارك لحل CAPTCHA بنفسك")
    parser.add_argument("--add", action="store_true",
                        help="إضافة طلب واحد من JSON على stdin، وطباعة النتيجة JSON")
    parser.add_argument("--telegram", action="store_true",
                        help="ربط بوت Telegram؛ تستخدمه لوحة التحكم (JSON على stdin)")
    parser.add_argument("--company", action="store_true",
                        help="مع --telegram-login: حساب الشركة الذي يراسل الطلاب")
    parser.add_argument("--telegram-login", action="store_true",
                        help="دخول حساب تيليجرام مرة واحدة، لقراءة الجروبات")
    parser.add_argument("--listen", action="store_true",
                        help="قراءة جروبات تيليجرام الجامعية لحظة بلحظة")
    parser.add_argument("--bot", action="store_true",
                        help="استقبال أزرار تيليجرام والملاحظات ورسائل الطلبة")
    parser.add_argument("--handoff", action="store_true",
                        help="نقل الشغل من جهاز إلى آخر؛ تستخدمه لوحة التحكم (JSON على stdin)")
    parser.add_argument("--split-config", action="store_true",
                        help="مرة واحدة: نقل تعديلاتك من config.yaml إلى data/config.local.yaml ليسهل التحديث")
    parser.add_argument("--alarm", action="store_true", help="تجربة منبّه CAPTCHA لخمس ثوان")
    parser.add_argument("--reclassify", action="store_true",
                        help="إعادة تصنيف المحفوظ بقواعد config.yaml الحالية، دون بحث")
    return parser.parse_args(argv)


def use_utf8() -> None:
    """Windows يكتب بترميز آخر، فتضيع العربية بين اللوحة والأداة، ويقف --help."""
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")


def setup_logging() -> None:
    # طلبات الطلاب وجلسة تيليجرام: لا يقرؤها مستخدم آخر على الجهاز
    for folder in (DATA_DIR, LOGS_DIR):
        folder.mkdir(exist_ok=True)
        folder.chmod(0o700)
    path = LOGS_DIR / "app.log"
    try:
        if path.exists() and path.stat().st_size > MAX_LOG_BYTES:
            os.replace(path, LOGS_DIR / "app.log.1")
    except OSError:
        pass  # تكتب فيه نسخة أخرى الآن؛ في التشغيل القادم
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s",
        handlers=[logging.FileHandler(path, encoding="utf-8"),
                  logging.StreamHandler()])


def summarize_queries(source: str, statuses: dict[str, str], found: list[Lead],
                      relevant: list[Lead], kept: list[Lead]) -> list[QueryRun]:
    def count(leads: list[Lead], query: str) -> int:
        return sum(lead.query == query for lead in leads)
    return [QueryRun(source, query, status, count(found, query), count(kept, query),
                     count(relevant, query) - count(kept, query))
            for query, status in statuses.items()]


def gather(source: str, config: dict, secrets: Secrets,
           runs: list[QueryRun] | None = None) -> list[Lead]:
    """نتائج مرتبطة بالموضوع، مقيّمة وبلا تكرار. تُضاف إحصاءات كل صيغة إلى runs."""
    unique: dict[str, Lead] = {}
    for name in (COLLECTORS if source == "all" else [source]):
        collector = COLLECTORS[name](config, secrets)
        try:
            for lead in collect(name, collector, config, runs):
                unique.setdefault(lead.id, lead)
        finally:
            collector.close()
    return list(unique.values())


def collect(name: str, collector: Collector, config: dict, runs: list[QueryRun] | None = None,
            save_ads: bool = False) -> list[Lead]:
    found = collector.run()
    relevant = [lead for lead in found
                if is_relevant(lead.text, config["keywords"]) or is_club(lead.text, config)]
    kept = [lead for lead in relevant if is_club(lead.text, config)
            or not is_excluded(lead.text, config.get("exclude_keywords") or [])]
    if save_ads:
        save_offers(found, config)
    log.info("%s: %d مجموعة، %d مرتبطة بالموضوع، %d إعلان مستبعد",
             name, len(found), len(relevant), len(relevant) - len(kept))
    if runs is not None:
        runs.extend(summarize_queries(name, collector.query_status, found, relevant, kept))
    unique: dict[str, Lead] = {}
    for lead in kept:
        evaluate(lead, config)
        unique.setdefault(lead.id, lead)
    return list(unique.values())


def save_offers(found: list[Lead], config: dict) -> int:
    offers = offers_in(found, config)
    if not offers:
        return 0
    store = LeadStore(DB_PATH, CSV_PATH)
    try:
        return store.save_providers(offers)
    finally:
        store.close()


def find_providers(collector: Collector, config: dict) -> list[QueryRun]:
    """بعد طلبات الطلبة، لا قبلها."""
    collector.config = {**config, "search_queries": config["provider_queries"]}
    found = collector.run()
    log.info("مقدمو الخدمة: %d نتيجة، %d معلن جديد", len(found), save_offers(found, config))
    return summarize_queries("providers", collector.query_status, found, [], [])


def run_agents(config: dict, secrets: Secrets) -> list[QueryRun]:
    """كل وكيل يحفظ ويرسل حين ينتهي، فلا ينتظر الطلب القوي بقية المنصات."""
    every_run: list[QueryRun] = []
    collector = COLLECTORS["search_engine"](config, secrets)
    try:
        for agent, queries in by_agent(config):
            runs: list[QueryRun] = []
            collector.config = {**config, "search_queries": queries}
            leads = collect("search_engine", collector, config, runs, save_ads=True)
            log.info("وكيل %s: %d صيغة، %d نتيجة مناسبة", agent or "عام", len(queries), len(leads))
            save_and_notify(drop_unavailable(leads, config), config, secrets, runs, recheck=False)
            every_run += runs
        if config.get("provider_queries"):
            runs = find_providers(collector, config)
            save_and_notify([], config, secrets, runs, recheck=False)
    finally:
        collector.close()
    return every_run


def engines_refused(runs: list[QueryRun]) -> bool:
    """لوحة التحكم تنتظر قبل البحث التالي إذا فشل هذا، فلا يتكرر CAPTCHA بلا توقف."""
    statuses = [run.status for run in runs if run.source == "search_engine"]
    return bool(statuses) and "ok" not in statuses


def successful_runs() -> dict[str, str]:
    if not DB_PATH.exists():
        return {}
    store = LeadStore(DB_PATH, CSV_PATH)
    try:
        return store.last_success()
    finally:
        store.close()


def drop_unavailable(leads: list[Lead], config: dict) -> list[Lead]:
    check_all(leads)
    # نص X الأصلي وصل الآن، وقد يخالف مقتطف محرك البحث
    available = [evaluate(lead, config) for lead in leads if is_available(lead)]
    if len(available) < len(leads):
        log.info("استُبعد %d منشور محذوف أو خاص", len(leads) - len(available))
    return available


def recheck_all() -> None:
    store = LeadStore(DB_PATH, CSV_PATH)
    try:
        recheck_saved(store)
    finally:
        store.close()


def recheck_saved(store: LeadStore) -> None:
    saved = store.to_recheck()
    check_all(saved)
    store.save_availability(saved)


def preview(leads: list[Lead], config: dict) -> None:
    store = LeadStore(DB_PATH, CSV_PATH) if DB_PATH.exists() else None
    if store:
        leads = [lead for lead in leads if not store.find(lead)]
        store.close()
    top = sorted((lead for lead in leads if lead.score >= config["min_score"]),
                 key=lambda lead: lead.score, reverse=True)[:config["max_notifications"]]
    print(f"\nتجربة: {len(leads)} نتيجة جديدة، {len(top)} للعرض. لم يُحفظ أو يُرسل شيء.\n")
    for lead in top:
        print(f"{format_lead(lead)}\n{lead.url}\n")


def save_and_notify(leads: list[Lead], config: dict, secrets: Secrets,
                    runs: list[QueryRun] | None = None, recheck: bool = True) -> None:
    DATA_DIR.mkdir(exist_ok=True)
    store = LeadStore(DB_PATH, CSV_PATH)
    try:
        if recheck:
            recheck_saved(store)
        added = store.save_new(leads)
        store.save_runs(runs or [])
        pending = store.pending(config["min_score"], config["max_notifications"], config["max_age_days"])
        sent = send_digest(pending, secrets, store) if pending else 0
        log.info("انتهى: %d نتيجة جديدة، %d أُرسلت", len(added), sent)
    finally:
        store.close()


def add_one(raw: str, config: dict, secrets: Secrets) -> dict:
    DATA_DIR.mkdir(exist_ok=True)
    store = LeadStore(DB_PATH, CSV_PATH)
    try:
        data = json.loads(raw)
        result = add(data if isinstance(data, dict) else {}, config, store)
        if data.get("source") == SITE and result["result"] == "added":
            send_digest([lead for lead in store.all_leads() if lead.id == result["id"]], secrets, store)
        return result
    except AddError as exc:
        return {"error": str(exc)}
    finally:
        store.close()


def link_telegram(data: dict) -> dict:
    store = LeadStore(DB_PATH, CSV_PATH)
    try:
        return telegram_setup.run(data, load_secrets(), store=store)
    finally:
        store.close()


def reclassify(config: dict) -> int:
    """لا يغيّر الحالة ولا التقييم ولا الملاحظات."""
    store = LeadStore(DB_PATH, CSV_PATH)
    try:
        updated = []
        for lead in store.all_leads():
            key, added_by_hand = lead.id, lead.query in (MANUAL, SITE)
            if lead.query != SITE:  # ما اختاره الطالب في النموذج لا يُستبدل
                lead.service = lead.university = lead.specialty = lead.country = None
            updated.append((key, evaluate(lead, config, is_known_request=added_by_hand)))
        store.save_evaluation(updated)
        return len(updated)
    finally:
        store.close()


def main(argv: list[str] | None = None) -> int:
    use_utf8()
    args = parse_args(argv)
    setup_logging()
    try:
        if args.split_config:
            return local_config.split(ROOT / "config.yaml")
        if args.handoff:
            print(json.dumps(handoff.run(json.loads(sys.stdin.read()), DATA_DIR, ROOT / "config.yaml")))
            return 0
        config = load_config()
        if args.add:
            print(json.dumps(add_one(sys.stdin.read(), config, load_secrets()), ensure_ascii=False))
            return 0
        if args.telegram:
            print(json.dumps(link_telegram(json.loads(sys.stdin.read()))))
            return 0
        if args.telegram_login:
            return telegram_reader.login(load_secrets(), company=args.company)
        if not args.alarm and not args.reclassify and handoff.handed_over_at(DATA_DIR):
            log.warning("الشغل منقول إلى جهاز آخر. استلمه من صفحة البحث في اللوحة أولًا")
            return HANDED_OVER
        if args.listen:
            return telegram_reader.listen(config, load_secrets(), DB_PATH, CSV_PATH)
        if args.bot:
            return bot.run(load_secrets(), DB_PATH, CSV_PATH, LESSONS_PATH)
        if args.alarm:
            print(json.dumps(alarm.try_alarm()))
            return 0
        if args.reclassify:
            log.info("أُعيد تصنيف %d نتيجة", reclassify(config))
            return 0
        config["search_engine"]["interactive"] = args.interactive
        last_success = successful_runs()
        recheck = not args.agent and hourly_due(config, last_success)
        if args.agent:
            config = only(config, args.agent)
        config["search_engine"]["fresh_queries"] = config["search_queries"]
        config["search_queries"] = plan_queries(config, last_success)
        config["provider_queries"] = [query for query in due_providers(config, last_success)
                                      if args.agent in (None, agent_of(query))]
        if not args.dry_run:
            config["youtube_keywords"] = due_youtube(config, last_success)
        secrets = load_secrets()
        runs: list[QueryRun] = []
        if args.dry_run or args.source == "youtube":
            leads = drop_unavailable(gather(args.source, config, secrets, runs), config)
            if args.dry_run:
                preview(leads, config)
            else:
                save_and_notify(leads, config, secrets, runs, recheck)
        else:
            if args.source == "all" and args.agent in (None, "youtube"):
                save_and_notify(drop_unavailable(gather("youtube", config, secrets, runs), config),
                                config, secrets, runs, recheck=False)
            runs += run_agents(config, secrets)
            if recheck:  # بعد التنبيهات: فحص المحفوظ قد يطول
                recheck_all()
        if engines_refused(runs):
            log.warning("لم يُجب أي محرك بحث في هذا التشغيل")
            return 1
    except ConfigError as exc:
        log.error("%s", exc)
        return 2
    except Exception:
        log.exception("فشل التشغيل")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
