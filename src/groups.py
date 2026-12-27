"""ينضم إلى جروبات الطلاب السعودية العامة في تيليجرام، ليقرأها telegram_reader. بحساب المستخدم وبطلبه.

ينضم فقط: لا يكتب، ولا يطلب موافقة مشرف، ولا يجيب عن أسئلة بوت تحقق. عدد قليل متفرق في اليوم، ويتوقف إذا رفض تيليجرام.
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path

from telethon.errors import (ChannelsTooMuchError, FloodWaitError, InviteRequestSentError, PeerFloodError, RPCError,
                             UserAlreadyParticipantError)

from .classify import country_of, university_of
from .db import LeadStore
from .matching import contains_any

log = logging.getLogger(__name__)
SAUDI = timezone(timedelta(hours=3))
CHECK_SECONDS = 10 * 60
BETWEEN_SEARCHES = 20


def why_not(chat, config: dict) -> str | None:
    """سبب ترك الجروب مما يظهر في نتيجة البحث، و None إذا كان مناسبًا."""
    settings, title = config["group_joiner"], getattr(chat, "title", "") or ""
    if not getattr(chat, "username", None) or not getattr(chat, "megagroup", False):
        return "ليس جروبًا عامًا"
    if any(getattr(chat, flag, False) for flag in ("scam", "fake", "restricted")):
        return "محظور أو احتيالي"
    if getattr(chat, "join_request", False):
        return "يحتاج موافقة مشرف"
    if contains_any(title, settings["skip_words"]):
        return "ليس للطلاب"
    university = university_of(title, "", config)
    if country_of(title, university, config) != "sa":
        return "ليس سعوديًا"
    if not contains_any(title, config["telegram_reader"]["group_words"]):
        return "لا يقرؤه القارئ"
    if (getattr(chat, "participants_count", None) or 0) < settings["min_members"]:
        return "صغير"
    return None


def searches(config: dict) -> list[str]:
    settings = config["group_joiner"]
    names = [name for name in config["universities"] if not contains_any(name, settings["skip_words"])]
    return [form.format(name) for form in settings["searches"] for name in names]


class Joiner:
    def __init__(self, client, config: dict, db_path: Path, csv_path: Path, on_joined=None):
        self.client, self.config, self.settings = client, config, config["group_joiner"]
        self.paths, self.on_joined = (db_path, csv_path), on_joined

    def _store(self, use):
        store = LeadStore(*self.paths)
        try:
            return use(store)
        finally:
            store.close()

    def is_due(self, now: datetime) -> bool:
        local = now.astimezone(SAUDI)
        start, end = self.settings["hours"]
        if not start <= local.hour < end:
            return False
        midnight = local.replace(hour=0, minute=0, second=0, microsecond=0)
        today = self._store(lambda store: store.groups_since(midnight.astimezone(timezone.utc)))
        if any(group["status"] == "stopped" for group in today):
            return False
        joined = [group["at"] for group in today if group["status"] == "joined"]
        if len(joined) >= self.settings["per_day"]:
            return False
        return not joined or now - datetime.fromisoformat(max(joined)) >= timedelta(
            minutes=self.settings["gap_minutes"])

    async def _is_active(self, chat, now: datetime) -> bool:
        async for message in self.client.iter_messages(chat, limit=1):
            return now - message.date <= timedelta(days=self.settings["active_days"])
        return False

    async def candidates(self, words: str, now: datetime):
        """المناسب من نتيجة بحث واحدة، الأكبر أولًا. ما استُبعد يُحفظ حتى لا يُفحص كل مرة."""
        found = await self.client.search_groups(words)
        for chat in sorted(found, key=lambda one: getattr(one, "participants_count", None) or 0, reverse=True):
            name = getattr(chat, "username", None)
            if not name or not getattr(chat, "left", True) or self._store(lambda store: store.knows_group(name)):
                continue
            reason = why_not(chat, self.config)
            if not reason and not await self._is_active(chat, now):
                reason = "لا كلام فيه"
            if reason:
                self._save(chat, "skipped", now, reason)
            else:
                yield chat

    def _save(self, chat, status: str, now: datetime, note: str | None = None) -> None:
        self._store(lambda store: store.save_group(
            chat.username, chat.title, getattr(chat, "participants_count", None) or 0, status, now, note))

    async def join(self, chat, now: datetime) -> bool:
        """True عند الانضمام. رفض تيليجرام يوقف المحاولة إلى الغد."""
        try:
            await self.client.join_group(chat)
        except UserAlreadyParticipantError:
            self._save(chat, "member", now)
            return False
        except InviteRequestSentError:
            self._save(chat, "pending", now)
            return False
        except (FloodWaitError, PeerFloodError, ChannelsTooMuchError) as exc:
            log.warning("groups: أوقف تيليجرام الانضمام اليوم: %s", type(exc).__name__)
            self._save(chat, "stopped", now, type(exc).__name__)
            return False
        except RPCError as exc:
            self._save(chat, "skipped", now, type(exc).__name__)
            return False
        self._save(chat, "joined", now)
        log.info("groups: انضم إلى جروب جديد")
        return True

    async def join_one(self, now: datetime) -> bool:
        words = searches(self.config)
        start = self._store(lambda store: store.count_groups()) % len(words)  # لا يبدأ كل يوم من الجامعة نفسها
        for query in (words[start:] + words[:start])[:self.settings["searches_per_try"]]:
            async for chat in self.candidates(query, now):
                joined = await self.join(chat, now)
                if joined and self.on_joined:
                    await self.on_joined(chat)
                return joined
            await asyncio.sleep(BETWEEN_SEARCHES)
        return False

    async def run(self) -> None:
        """يعمل ما دام القارئ يعمل. خطؤه لا يوقف القراءة."""
        while True:
            now = datetime.now(timezone.utc)
            try:
                if self.settings["per_day"] and self.is_due(now):
                    await self.join_one(now)
            except FloodWaitError as exc:  # من البحث نفسه
                log.warning("groups: يطلب تيليجرام الانتظار %d ثانية", exc.seconds)
                await asyncio.sleep(exc.seconds)
            except Exception:
                log.exception("groups: تعذر البحث عن جروب")
            await asyncio.sleep(CHECK_SECONDS)
