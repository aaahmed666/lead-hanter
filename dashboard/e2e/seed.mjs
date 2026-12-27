// Builds e2e/.data: a small config.yaml and leads.db with one lead per browser project for the tests that write.
import { chmodSync, cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("./.data/", import.meta.url));
rmSync(dir, { recursive: true, force: true });
mkdirSync(`${dir}data`, { recursive: true });
writeFileSync(
  `${dir}config.yaml`,
  `# e2e
keywords: ["مشروع تخرج"]
search_queries:
  - 'site:x.com ابي فكرة مشروع تخرج'
  - 'site:tiktok.com "مشروع تخرج"'
  - "remove desktop"
  - "remove mobile"
exclude_keywords: ["نوفر لك"]
club_keywords: ["نادي طلابي"]
coverage_topics: ["نادي طلابي"]
platform_groups: [["x.com", "instagram.com"]]
search_agents: { x: { every_hours: 1 }, tiktok: { every_hours: 2 } }
coverage_queries_per_run: 1
universities: ["جامعة الملك سعود", "جامعة جدة"]
scoring: { project: ["مشروع تخرج"], help: ["محتاج حد", "ابي احد"], urgency: ["ضروري"], paid: ["بمقابل"] }
requests: { want: ["محتاج"], need: ["حد"], direct: [], never: [] }
intents: { idea: ["فكرة"] }
services: { respondents: ["تعبئة"], analysis: ["تحليل"], survey: ["استبيان"], thesis: ["ماجستير"] }
specialties: { is: ["نظم معلومات"] }
min_score: 7
max_notifications: 10
max_age_days: 30
youtube: {}
search_engine: {}
`,
);
// A copy of the real Python tool, so adding a request is tested through it. Its folder is this one, so it writes
// here only, and the wrapper lets nothing but --add and --handoff through: a test must never open Chrome or search.
const tool = fileURLToPath(new URL("../../", import.meta.url));
cpSync(`${tool}src`, `${dir}src`, { recursive: true });
cpSync(`${tool}main.py`, `${dir}main.py`);
mkdirSync(`${dir}.venv/bin`, { recursive: true });
writeFileSync(
  `${dir}.venv/bin/python`,
  `#!/bin/sh\n[ "$2" = "--add" ] || [ "$2" = "--handoff" ] || exit 0\nexec "${tool}.venv/bin/python" "$@"\n`,
);
chmodSync(`${dir}.venv/bin/python`, 0o755);
writeFileSync(`${dir}data/share.json`, JSON.stringify({ url: "http://team.localhost:3011" }));
const db = new DatabaseSync(`${dir}data/leads.db`);
db.exec(`CREATE TABLE leads (id TEXT PRIMARY KEY, platform TEXT, text TEXT, url TEXT, published_at TEXT, collected_at TEXT,
  score INTEGER, intent TEXT, status TEXT, query TEXT, feedback TEXT, note TEXT, availability TEXT, service TEXT,
  university TEXT, specialty TEXT, country TEXT, stage_at TEXT, assignee TEXT, author_hint TEXT, notified_at TEXT);
  CREATE TABLE contacts (lead_id TEXT PRIMARY KEY, contact TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE query_runs (id INTEGER PRIMARY KEY, run_at TEXT, source TEXT, query TEXT, status TEXT, found INT, relevant INT, ads INT);`);
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
const add = db.prepare(
  `INSERT INTO leads (id, platform, text, url, published_at, collected_at, score, intent, status, query, service)
   VALUES (?, 'x', ?, ?, ?, ?, 5, 'idea', 'new', ?, 'idea')`,
);
const lead = (id, text, days) =>
  add.run(
    id,
    text,
    `https://x.com/a/status/${id}`,
    daysAgo(days),
    daysAgo(0),
    "site:x.com ابي فكرة مشروع تخرج",
  );
lead("fresh", "محتاج حد يساعدني في مشروع التخرج ضروري", 2);
lead("old", `مشروع تخرج قديم ${"كلمةطويلةجدا".repeat(20)}`, 90);
for (const project of ["desktop", "mobile"]) lead(`rate-${project}`, `مشروع تخرج للتقييم ${project}`, 40);
for (let i = 0; i < 18; i++) lead(`more-${i}`, `مشروع تخرج رقم ${i}`, 100 + i);
lead("club", "نادي طلابي للهندسة", 5);
db.exec("UPDATE leads SET intent = 'club', platform = 'instagram' WHERE id = 'club'");
lead("gone", "مشروع تخرج محذوف", 3);
db.exec("UPDATE leads SET availability = 'gone' WHERE id = 'gone'");
// Requests of their own for the pages of the four phases.
const change = (id, values) =>
  db
    .prepare(
      `UPDATE leads SET ${Object.keys(values)
        .map((key) => `${key} = ?`)
        .join(", ")} WHERE id = ?`,
    )
    .run(...Object.values(values), id);
lead("thesis", "طالبة ماجستير نظم معلومات", 200);
change("thesis", { service: "thesis", university: "جامعة جدة", specialty: "is", country: "sa" });
for (const project of ["desktop", "mobile"]) {
  lead(`due-${project}`, `طالب ينتظر التذكير ${project}`, 150);
  change(`due-${project}`, { status: "replied", stage_at: daysAgo(3), feedback: "good" });
  lead(`stage-${project}`, `طلب للمراحل ${project}`, 150);
  lead(`team-${project}`, `طلب للفريق ${project}`, 150);
}
db.prepare("INSERT INTO query_runs VALUES (1, ?, 'search_engine', ?, 'ok', 0, 0, 0)").run(
  daysAgo(1),
  'site:tiktok.com "مشروع تخرج"',
);
db.exec(`CREATE TABLE providers (id TEXT PRIMARY KEY, platform TEXT NOT NULL, text TEXT NOT NULL, url TEXT NOT NULL,
  published_at TEXT, collected_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', task TEXT, asked_at TEXT,
  asked_by TEXT, reminded_at TEXT, price REAL, days REAL, note TEXT)`);
db.exec(`CREATE TABLE provider_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, provider_id TEXT NOT NULL,
  at TEXT NOT NULL, side TEXT NOT NULL, by TEXT, text TEXT NOT NULL)`);
for (const project of ["desktop", "mobile"])
  db.prepare("INSERT INTO providers (id, platform, text, url, collected_at) VALUES (?, 'x', ?, ?, ?)").run(
    `ask-${project}`,
    `تصميم بوربوينت ${project}`,
    `https://x.com/b/status/${project}`,
    daysAgo(0),
  );
db.close();
