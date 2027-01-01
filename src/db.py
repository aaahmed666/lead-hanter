"""التخزين في SQLite و CSV."""
import csv
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .models import Lead, QueryRun, normalize, utc_now
from .posts import post_key

COLUMNS = ("id", "platform", "text", "url", "author_hint", "published_at",
           "collected_at", "score", "intent", "status")
DETAILS = ("service", "university", "specialty", "country")
DB_COLUMNS = (*COLUMNS, "query", "availability", *DETAILS)
# أعمدة أضيفت بعد أول إصدار. ما في DECISION قرار المستخدم، من اللوحة أو من أزرار تيليجرام
DECISION = ("status", "stage_at", "assignee", "feedback", "note")
ADDED_COLUMNS = ("query", "availability", "feedback", "note", *DETAILS, "stage_at", "assignee")

# notified_at يضمن عدم ضياع نتيجة إذا فشل الإرسال أو تجاوزت الحد اليومي
SCHEMA = """
CREATE TABLE IF NOT EXISTS leads (
    id            TEXT PRIMARY KEY,
    platform      TEXT NOT NULL,
    text          TEXT NOT NULL,
    url           TEXT NOT NULL,
    author_hint   TEXT,
    published_at  TEXT,
    collected_at  TEXT NOT NULL,
    score         INTEGER DEFAULT 0,
    intent        TEXT,
    status        TEXT DEFAULT 'new',
    notified_at   TEXT
);
CREATE TABLE IF NOT EXISTS query_runs (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    run_at    TEXT NOT NULL,
    source    TEXT NOT NULL,
    query     TEXT NOT NULL,
    status    TEXT NOT NULL,
    found     INTEGER NOT NULL,
    relevant  INTEGER NOT NULL,
    ads       INTEGER NOT NULL
);
-- وسيلة تواصل كتبها الطالب بنفسه في الموقع ووافق على حفظها. منفصلة حتى تُحذف وحدها ولا تصل إلى CSV.
CREATE TABLE IF NOT EXISTS contacts (
    lead_id    TEXT PRIMARY KEY,
    contact    TEXT NOT NULL,
    created_at TEXT NOT NULL
);
-- أي رسالة في تيليجرام تخص أي طلب، فيُعرف الطلب من الرد عليها.
CREATE TABLE IF NOT EXISTS cards (
    chat_id    TEXT NOT NULL,
    message_id INTEGER NOT NULL,
    lead_id    TEXT NOT NULL,
    PRIMARY KEY (chat_id, message_id)
);
-- من يعلن أنه يقدم الخدمة، لسؤاله عن السعر. لوحة التحكم تكتب كل ما بعد collected_at.
CREATE TABLE IF NOT EXISTS providers (
    id           TEXT PRIMARY KEY,
    platform     TEXT NOT NULL,
    text         TEXT NOT NULL,
    url          TEXT NOT NULL,
    published_at TEXT,
    collected_at TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'new',
    task         TEXT,
    asked_at     TEXT,
    asked_by     TEXT,
    reminded_at  TEXT,
    price        REAL,
    days         REAL,
    note         TEXT
);
-- ما كتبناه للمعلن وما رد به، بلا وسائل تواصل. side: us أو them.
CREATE TABLE IF NOT EXISTS provider_messages (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    provider_id TEXT NOT NULL,
    at          TEXT NOT NULL,
    side        TEXT NOT NULL,
    by          TEXT,
    text        TEXT NOT NULL
);
-- جروبات تيليجرام التي فحصها groups.py: ما انضم إليه، وما تركه وسببه.
CREATE TABLE IF NOT EXISTS groups (
    username TEXT PRIMARY KEY COLLATE NOCASE,
    title    TEXT NOT NULL,
    members  INTEGER NOT NULL,
    status   TEXT NOT NULL,
    at       TEXT NOT NULL,
    note     TEXT
);
-- رسالة ضغط أحد الفريق زر إرسالها. target: طلب، أو معلن، أو محادثة كتب صاحبها لنا.
-- status: queued ثم sending ثم sent أو failed، و stopped إذا أوقف تيليجرام الإرسال.
CREATE TABLE IF NOT EXISTS outbox (
    id     INTEGER PRIMARY KEY AUTOINCREMENT,
    target TEXT NOT NULL,
    url    TEXT NOT NULL,
    task   TEXT,
    text   TEXT NOT NULL,
    by     TEXT NOT NULL,
    at     TEXT NOT NULL,
    status TEXT NOT NULL
);
-- من راسلناه بزر الإرسال ثم رد علينا. peer رقمه في تيليجرام، بلا اسم ولا رقم جوال. status في talks.py.
CREATE TABLE IF NOT EXISTS talks (
    peer    INTEGER PRIMARY KEY,
    lead_id TEXT NOT NULL,
    status  TEXT NOT NULL DEFAULT 'open',
    last_id INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS talk_messages (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    peer INTEGER NOT NULL,
    at   TEXT NOT NULL,
    side TEXT NOT NULL,
    by   TEXT,
    text TEXT NOT NULL
);
-- ما أُنجز للتقرير اليومي (done)، وما ينتظر صاحب الشركة (need) حتى يُكتب met_at.
CREATE TABLE IF NOT EXISTS work_log (
    id     INTEGER PRIMARY KEY AUTOINCREMENT,
    at     TEXT NOT NULL,
    kind   TEXT NOT NULL,
    text   TEXT NOT NULL,
    met_at TEXT
);
-- أول مرة وصل فيها الطلب إلى كل مرحلة، للتقرير. تكتبه القاعدة نفسها مهما كان من غيّر الحالة.
CREATE TABLE IF NOT EXISTS lead_stages (
    lead_id TEXT NOT NULL,
    stage   TEXT NOT NULL,
    step    INTEGER NOT NULL,
    at      TEXT NOT NULL,
    PRIMARY KEY (lead_id, stage)
);
CREATE INDEX IF NOT EXISTS idx_query_runs_query ON query_runs(query, id DESC);
CREATE INDEX IF NOT EXISTS idx_leads_score ON leads(score DESC);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
"""


# بعد _add_missing_columns، لأن stage_at عمود أضيف لاحقًا.
# الرجوع إلى مرحلة سابقة تصحيح لضغطة خطأ، فتُحذف المراحل بعدها. والاستبعاد لا يمحو ما حدث.
_STEP = "CASE {}.status WHEN 'replied' THEN 0 WHEN 'interested' THEN 1 WHEN 'agreed' THEN 2 WHEN 'done' THEN 3 END"
STAGE_LOG = f"""
CREATE TRIGGER IF NOT EXISTS log_stage AFTER UPDATE OF status ON leads
WHEN NEW.status IS NOT OLD.status AND NEW.status <> 'ignored'
BEGIN
    DELETE FROM lead_stages WHERE lead_id = NEW.id AND step > COALESCE({_STEP.format('NEW')}, -1);
    INSERT OR IGNORE INTO lead_stages
        SELECT NEW.id, NEW.status, {_STEP.format('NEW')}, COALESCE(NEW.stage_at, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
        WHERE {_STEP.format('NEW')} IS NOT NULL;
END;
INSERT OR IGNORE INTO lead_stages
    SELECT id, status, {_STEP.format('leads')}, stage_at FROM leads
    WHERE {_STEP.format('leads')} IS NOT NULL AND stage_at IS NOT NULL;
"""


class LeadStore:
    def __init__(self, db_path: Path | str, csv_path: Path):
        self.csv_path = csv_path
        self.conn = sqlite3.connect(db_path)
        self.conn.row_factory = sqlite3.Row
        # معاملة واحدة تنتهي في _add_missing_columns، فلا تقرأ اللوحة قاعدة جديدة ناقصة الأعمدة
        self.conn.executescript("BEGIN;" + SCHEMA)
        self._add_missing_columns()
        if not self.conn.execute("SELECT 1 FROM sqlite_master WHERE name = 'log_stage'").fetchone():
            self.conn.executescript(STAGE_LOG)

    def close(self) -> None:
        self.conn.close()

    def _add_missing_columns(self) -> None:
        existing = {row["name"] for row in self.conn.execute("PRAGMA table_info(leads)")}
        with self.conn:
            for column in ADDED_COLUMNS:
                if column not in existing:
                    self.conn.execute(f"ALTER TABLE leads ADD COLUMN {column} TEXT")

    def save_runs(self, runs: list[QueryRun]) -> None:
        run_at = utc_now()
        with self.conn:
            self.conn.executemany(
                """INSERT INTO query_runs (run_at, source, query, status, found, relevant, ads)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                [(run_at, r.source, r.query, r.status, r.found, r.relevant, r.ads) for r in runs])

    def last_success(self) -> dict[str, str]:
        """آخر مرة أجاب فيها محرك البحث عن كل صيغة؛ المحجوبة لا تُحسب."""
        return dict(self.conn.execute(
            "SELECT query, MAX(run_at) FROM query_runs WHERE status = 'ok' GROUP BY query").fetchall())

    def exists(self, lead_id: str) -> bool:
        return self.conn.execute("SELECT 1 FROM leads WHERE id = ?", (lead_id,)).fetchone() is not None

    def save_new(self, leads: list[Lead]) -> list[Lead]:
        """يحفظ الجديد فقط. فشل كتابة CSV يلغي الإدخال في القاعدة ليبقيا متطابقين."""
        leads = self._unseen_posts(leads)
        sql = (f"INSERT OR IGNORE INTO leads ({', '.join(DB_COLUMNS)}) "
               f"VALUES ({', '.join('?' * len(DB_COLUMNS))})")
        with self.conn:
            added = [lead for lead in leads
                     if self.conn.execute(sql, [getattr(lead, c) for c in DB_COLUMNS]).rowcount == 1]
            if added:
                self._append_csv(added)
        return added

    def find(self, lead: Lead) -> str | None:
        """معرّف النتيجة نفسها إن كانت محفوظة، برابط المنشور، أو بالنص إذا لُصق بلا رابط."""
        if self.exists(lead.id):
            return lead.id
        key = post_key(lead.platform, lead.url)
        text = normalize(lead.text)
        rows = self.conn.execute("SELECT id, url, text FROM leads WHERE platform = ?", (lead.platform,))
        return next((row["id"] for row in rows if (post_key(lead.platform, row["url"]) == key if key
                                                   else normalize(row["text"]) == text)), None)

    def save_contact(self, lead_id: str, contact: str) -> None:
        with self.conn:
            self.conn.execute("INSERT OR REPLACE INTO contacts VALUES (?, ?, ?)", (lead_id, contact, utc_now()))

    def has_contact(self, lead_id: str) -> bool:
        return self.conn.execute("SELECT 1 FROM contacts WHERE lead_id = ?", (lead_id,)).fetchone() is not None

    def all_leads(self) -> list[Lead]:
        return [self._to_lead(row) for row in self.conn.execute("SELECT * FROM leads ORDER BY rowid")]

    def save_evaluation(self, leads: list[tuple[str, Lead]]) -> None:
        """يحدّث التصنيف وحده، ثم يعيد كتابة CSV ليبقى مطابقًا."""
        columns = ("score", "intent", *DETAILS)
        sql = f"UPDATE leads SET {', '.join(f'{c} = ?' for c in columns)} WHERE id = ?"
        with self.conn:
            self.conn.executemany(sql, [[*(getattr(lead, c) for c in columns), key] for key, lead in leads])
        self.rewrite_csv()

    def rewrite_csv(self) -> None:
        self.csv_path.unlink(missing_ok=True)
        self._append_csv(self.all_leads())

    def _unseen_posts(self, leads: list[Lead]) -> list[Lead]:
        """محرك البحث يغيّر المقتطف بين صيغة وأخرى، فلا يكفي النص لمعرفة المكرر."""
        seen = {post_key(*row) for row in self.conn.execute("SELECT platform, url FROM leads")}
        unseen = []
        for lead in leads:
            key = post_key(lead.platform, lead.url)
            if key is None or key not in seen:
                unseen.append(lead)
                seen.add(key)
        return unseen

    def pending(self, min_score: int, limit: int, max_age_days: int) -> list[Lead]:
        cutoff = (datetime.now(timezone.utc) - timedelta(days=max_age_days)).isoformat(timespec="seconds")
        rows = self.conn.execute(
            """SELECT * FROM leads
               WHERE notified_at IS NULL AND status = 'new' AND intent <> 'mention' AND score >= ? AND (country IS NULL OR country = 'sa') AND collected_at >= ?
                     AND COALESCE(availability, 'ok') = 'ok'
                     AND COALESCE(feedback, 'good') = 'good'
               ORDER BY score DESC, collected_at DESC LIMIT ?""",
            (min_score, cutoff, limit))
        return [self._to_lead(row) for row in rows]

    def to_recheck(self) -> list[Lead]:
        """ما قد تفتحه لاحقًا؛ ما رددت عليه أو استبعدته لا يحتاج إلى فحص."""
        rows = self.conn.execute(
            """SELECT * FROM leads WHERE status IN ('new', 'reviewed')
               AND COALESCE(feedback, 'good') = 'good'""")
        return [self._to_lead(row) for row in rows]

    def save_availability(self, leads: list[Lead]) -> None:
        with self.conn:
            self.conn.executemany("UPDATE leads SET availability = ?, text = ? WHERE id = ?",
                                  [(lead.availability, lead.text, lead.id) for lead in leads])

    def mark_notified(self, leads: list[Lead]) -> None:
        with self.conn:
            self.conn.executemany("UPDATE leads SET notified_at = ? WHERE id = ?",
                                  [(utc_now(), lead.id) for lead in leads])

    def get(self, lead_id: str) -> tuple[Lead, dict] | None:
        """الطلب، وما قرره المستخدم فيه."""
        row = self.conn.execute("SELECT * FROM leads WHERE id = ?", (lead_id,)).fetchone()
        return (self._to_lead(row), {c: row[c] for c in DECISION}) if row else None

    def decide(self, lead_id: str, **values: str | None) -> None:
        if not set(values) <= set(DECISION):
            raise ValueError("عمود غير معروف")
        with self.conn:
            self.conn.execute(f"UPDATE leads SET {', '.join(f'{c} = ?' for c in values)} WHERE id = ?",
                              [*values.values(), lead_id])

    def provider(self, provider_id: str) -> dict | None:
        row = self.conn.execute("SELECT * FROM providers WHERE id = ?", (provider_id,)).fetchone()
        return dict(row) if row else None

    def answer_provider(self, provider_id: str, task: str | None, by: str, text: str = "") -> bool:
        """أرسل المستخدم text، أو استبعد المعلن إذا كانت task فارغة. False إذا سبقه زميله."""
        with self.conn:
            if task is None:
                sql, values = "UPDATE providers SET status = 'closed'", ()
            else:
                sql = "UPDATE providers SET status = 'asked', task = ?, asked_at = ?, asked_by = ?"
                values = (task, utc_now(), by)
            done = self.conn.execute(f"{sql} WHERE id = ? AND status = 'new'", (*values, provider_id)).rowcount == 1
            if done and task is not None:
                self._insert_message(provider_id, "us", text, by)
            return done

    def _insert_message(self, provider_id: str, side: str, text: str, by: str | None) -> None:
        self.conn.execute("INSERT INTO provider_messages (provider_id, at, side, by, text) VALUES (?, ?, ?, ?, ?)",
                          (provider_id, utc_now(), side, by, text))

    def add_message(self, provider_id: str, side: str, text: str, by: str | None = None) -> None:
        with self.conn:
            self._insert_message(provider_id, side, text, by)

    def messages(self, provider_id: str) -> list[dict]:
        return [dict(row) for row in self.conn.execute(
            "SELECT at, side, by, text FROM provider_messages WHERE provider_id = ? ORDER BY id", (provider_id,))]

    def stop_provider(self, provider_id: str) -> bool:
        """لا متابعة معه بعد الآن. سعره إن وُجد يبقى محسوبًا. False إذا كانت متوقفة من قبل."""
        with self.conn:
            return self.conn.execute("UPDATE providers SET status = 'closed' WHERE id = ? AND status IN ('asked', 'quoted')",
                                     (provider_id,)).rowcount == 1

    def resume_provider(self, provider_id: str) -> bool:
        with self.conn:
            return self.conn.execute(
                """UPDATE providers SET status = CASE WHEN price IS NULL THEN 'asked' ELSE 'quoted' END
                   WHERE id = ? AND status = 'closed' AND asked_at IS NOT NULL""", (provider_id,)).rowcount == 1

    def note_provider(self, provider_id: str, note: str) -> None:
        with self.conn:
            self.conn.execute("UPDATE providers SET note = ? WHERE id = ?", (note, provider_id))

    def save_card(self, chat_id: str, message_id: int, lead_id: str) -> None:
        with self.conn:
            self.conn.execute("INSERT OR REPLACE INTO cards VALUES (?, ?, ?)", (str(chat_id), message_id, lead_id))

    def lead_of_card(self, chat_id: str, message_id: int) -> str | None:
        row = self.conn.execute("SELECT lead_id FROM cards WHERE chat_id = ? AND message_id = ?",
                                (str(chat_id), message_id)).fetchone()
        return row["lead_id"] if row else None

    def cards_of(self, lead_id: str) -> list[tuple[str, int]]:
        return [tuple(row) for row in self.conn.execute(
            "SELECT chat_id, message_id FROM cards WHERE lead_id = ?", (lead_id,))]

    def has_card(self, lead_id: str) -> bool:
        return self.conn.execute("SELECT 1 FROM cards WHERE lead_id = ?", (lead_id,)).fetchone() is not None

    def queue_send(self, target: str, text: str, by: str, url: str = "", task: str | None = None,
                   status: str = "queued") -> int | None:
        """None إذا كانت له رسالة في الطريق، أو وصله النص نفسه: ضغطتان لا ترسلان مرتين."""
        with self.conn:
            done = self.conn.execute(
                """INSERT INTO outbox (target, url, task, text, by, at, status) SELECT ?, ?, ?, ?, ?, ?, ?
                   WHERE NOT EXISTS (SELECT 1 FROM outbox WHERE target = ?
                                     AND (status IN ('queued', 'sending') OR (status = 'sent' AND text = ?)))""",
                (target, url, task, text, by, utc_now(), status, target, text))
            return done.lastrowid if done.rowcount == 1 else None

    def next_send(self, auto_before: str = "9", to_students: bool = False) -> dict | None:
        """الأقدم، بعد حجزه حتى لا يُرسل مرتين إذا توقف القارئ في منتصفه."""
        with self.conn:
            row = self.conn.execute(
                """UPDATE outbox SET status = 'sending'
                   WHERE id = (SELECT MIN(id) FROM outbox WHERE status = 'queued' AND (by <> 'auto' OR at <= ?)
                               AND (target NOT LIKE 'provider:%') = ?)
                   RETURNING *""", (auto_before, to_students)).fetchone()
        return dict(row) if row else None

    def stopped_since(self, since: datetime) -> bool:
        """أوقف تيليجرام الإرسال لأي من الطلاب أو المعلنين: قد يكون الحسابان رقمًا واحدًا."""
        return self.conn.execute("SELECT 1 FROM outbox WHERE status = 'stopped' AND at >= ?",
                                 (since.astimezone(timezone.utc).isoformat(timespec="seconds"),)).fetchone() is not None

    def log_work(self, kind: str, text: str) -> int:
        with self.conn:
            return self.conn.execute("INSERT INTO work_log (at, kind, text) VALUES (?, ?, ?)",
                                     (utc_now(), kind, text)).lastrowid

    def meet_need(self, need_id: int) -> bool:
        with self.conn:
            return self.conn.execute("UPDATE work_log SET met_at = ? WHERE id = ? AND kind = 'need' AND met_at IS NULL",
                                     (utc_now(), need_id)).rowcount == 1

    def interrupted_sends(self, by_account: bool) -> list[dict]:
        """ما توقف في منتصفه: بحساب المستخدم، أو بالبوت ورابطه فارغ."""
        return [dict(row) for row in self.conn.execute(
            "SELECT * FROM outbox WHERE status = 'sending' AND (url <> '') = ?", (by_account,))]

    def end_send(self, send_id: int, status: str) -> None:
        with self.conn:
            self.conn.execute("UPDATE outbox SET status = ? WHERE id = ?", (status, send_id))

    def sent_since(self, since: datetime, to_students: bool = False) -> tuple[int, bool]:
        """ما خرج من أحد الحسابين، وهل أوقفه تيليجرام."""
        rows = self.conn.execute("SELECT CASE WHEN target LIKE 'talk:%' AND status = 'sent' THEN 'reply' ELSE status END AS status "
                                 "FROM outbox WHERE at >= ? AND url <> '' AND (target NOT LIKE 'provider:%') = ?",
                                 (since.astimezone(timezone.utc).isoformat(timespec="seconds"), to_students)).fetchall()
        statuses = [row["status"] for row in rows]
        return statuses.count("sent"), "stopped" in statuses

    def waiting_asks(self) -> int:
        return self.conn.execute("""SELECT COUNT(*) FROM outbox WHERE target LIKE 'provider:%'
                                    AND status IN ('queued', 'sending')""").fetchone()[0]

    def has_queued(self, target: str) -> bool:
        return self.conn.execute("SELECT 1 FROM outbox WHERE target = ? AND status IN ('queued', 'sending')",
                                 (target,)).fetchone() is not None

    def open_talk(self, peer: int, lead_id: str, text: str, by: str, sent_id: int) -> None:
        """شخص واحد له محادثة واحدة، ولو كتب أكثر من طلب. من أوقفناه يبقى موقوفًا."""
        with self.conn:
            self.conn.execute("""INSERT INTO talks (peer, lead_id, last_id) VALUES (?, ?, ?)
                                 ON CONFLICT (peer) DO UPDATE SET lead_id = excluded.lead_id""",
                              (peer, lead_id, sent_id))
        self.say(peer, text, by)

    def talk(self, peer: int) -> dict | None:
        row = self.conn.execute("SELECT * FROM talks WHERE peer = ?", (peer,)).fetchone()
        return dict(row) if row else None

    def active_talks(self) -> list[dict]:
        return [dict(row) for row in self.conn.execute("SELECT * FROM talks WHERE status <> 'stopped'")]

    def set_talk(self, peer: int, status: str) -> None:
        with self.conn:
            self.conn.execute("UPDATE talks SET status = ? WHERE peer = ?", (status, peer))

    def _insert_talk_message(self, peer: int, side: str, by: str | None, text: str) -> None:
        self.conn.execute("INSERT INTO talk_messages (peer, at, side, by, text) VALUES (?, ?, ?, ?, ?)",
                          (peer, utc_now(), side, by, text))

    def say(self, peer: int, text: str, by: str) -> None:
        with self.conn:
            self._insert_talk_message(peer, "us", by, text)

    def hear(self, peer: int, message_id: int, text: str) -> bool:
        """False إذا سُجلت من قبل."""
        with self.conn:
            is_new = self.conn.execute("UPDATE talks SET last_id = ? WHERE peer = ? AND last_id < ?",
                                       (message_id, peer, message_id)).rowcount == 1
            if is_new:
                self._insert_talk_message(peer, "them", None, text)
            return is_new

    def has_sent(self, peer: int, text: str) -> bool:
        """هل خرج هذا النص من زر أو من رد تلقائي، أو هو في الطريق."""
        return self.conn.execute("""SELECT 1 FROM outbox WHERE text = ? AND status IN ('sending', 'sent')
                                    AND (target = ? OR target = (SELECT lead_id FROM talks WHERE peer = ?))""",
                                 (text, f"talk:{peer}", peer)).fetchone() is not None

    def talk_messages(self, peer: int) -> list[dict]:
        return [dict(row) for row in self.conn.execute(
            "SELECT at, side, by, text FROM talk_messages WHERE peer = ? ORDER BY id", (peer,))]

    def save_providers(self, ads: list[tuple[str, Lead]]) -> int:
        """المعلن مرة واحدة مهما كرر إعلانه."""
        with self.conn:
            return sum(self.conn.execute(
                """INSERT OR IGNORE INTO providers (id, platform, text, url, published_at, collected_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (key, ad.platform, ad.text, ad.url, ad.published_at, ad.collected_at)).rowcount for key, ad in ads)

    def knows_group(self, username: str) -> bool:
        return self.conn.execute("SELECT 1 FROM groups WHERE username = ? AND status <> 'stopped'",
                                 (username,)).fetchone() is not None

    def count_groups(self) -> int:
        return self.conn.execute("SELECT COUNT(*) FROM groups").fetchone()[0]

    def groups_since(self, since: datetime) -> list[dict]:
        rows = self.conn.execute("SELECT * FROM groups WHERE at >= ?",
                                 (since.astimezone(timezone.utc).isoformat(timespec="seconds"),))
        return [dict(row) for row in rows]

    def save_group(self, username: str, title: str, members: int, status: str, at: datetime,
                   note: str | None = None) -> None:
        with self.conn:
            self.conn.execute("INSERT OR REPLACE INTO groups VALUES (?, ?, ?, ?, ?, ?)",
                              (username, title, members, status,
                               at.astimezone(timezone.utc).isoformat(timespec="seconds"), note))

    def _append_csv(self, leads: list[Lead]) -> None:
        is_new = not self.csv_path.exists() or self.csv_path.stat().st_size == 0
        # BOM في بداية الملف حتى يعرض Excel العربية صحيحة
        with self.csv_path.open("a", newline="", encoding="utf-8-sig" if is_new else "utf-8") as f:
            writer = csv.writer(f)
            if is_new:
                writer.writerow(COLUMNS)
            writer.writerows([_csv_safe(getattr(lead, c)) for c in COLUMNS] for lead in leads)

    @staticmethod
    def _to_lead(row: sqlite3.Row) -> Lead:
        lead = Lead(**{c: row[c] for c in DB_COLUMNS if c != "id"})
        lead.id = row["id"]
        return lead


def _csv_safe(value):
    """يمنع Excel من تنفيذ نص منشور كمعادلة."""
    return "'" + value if isinstance(value, str) and value.startswith(("=", "+", "-", "@")) else value
