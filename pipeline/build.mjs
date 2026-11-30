/**
 * Kept — dataset builder (education-first)
 *
 * Corpora, all via the same MediaWiki API, no keys:
 *   en.wikipedia.org   broad, but full of discography/TV noise — gated
 *   en.wikiversity.org course material; almost every video link is teaching
 *   en.wikibooks.org   textbooks; links are usually demonstrations
 *
 * A video is kept when the pages citing it look academic, or when several
 * educational pages agree on it. Entertainment links (music videos, trailers,
 * highlights, campaign clips) are dropped outright.
 *
 * Usage:  node pipeline/build.mjs [--scale 1] [--max-videos 420]
 * Cache:  pipeline/.cache  (delete to refetch; failures are never cached)
 */

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const CACHE = path.join(ROOT, "pipeline", ".cache");
const OUT = path.join(ROOT, "data", "videos.js");
const UA = "Kept/0.2 (local education dataset build; single machine)";

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? Number(argv[i + 1]) : fallback;
};
const SCALE = arg("scale", 1);
const MAX_VIDEOS = arg("max-videos", 1200);
const DUMP = argv.includes("--dump");

const wiki = (host, n, edu = false) => ({
  host,
  prefix: "youtube.com/watch",
  requests: Math.round(n * SCALE),
  edu,
});

// Wikimedia projects, sized by how many YouTube links each one actually holds.
// Every one of these is an editorial community; a video holding a citation in
// English, German and Japanese is agreeing across three of them.
const WIKIS = [
  wiki("en.wikipedia.org", 44),
  wiki("de.wikipedia.org", 16),
  wiki("es.wikipedia.org", 16),
  wiki("fr.wikipedia.org", 14),
  wiki("ru.wikipedia.org", 14),
  wiki("ja.wikipedia.org", 12),
  wiki("zh.wikipedia.org", 12),
  wiki("pt.wikipedia.org", 12),
  wiki("it.wikipedia.org", 10),
  wiki("pl.wikipedia.org", 8),
  wiki("nl.wikipedia.org", 6),
  wiki("id.wikipedia.org", 6),
  wiki("ar.wikipedia.org", 6),
  wiki("tr.wikipedia.org", 6),
  wiki("fa.wikipedia.org", 6),
  wiki("ko.wikipedia.org", 6),
  wiki("vi.wikipedia.org", 6),
  wiki("uk.wikipedia.org", 6),
  wiki("sv.wikipedia.org", 5),
  wiki("he.wikipedia.org", 5),
  wiki("cs.wikipedia.org", 5),
  wiki("hu.wikipedia.org", 5),
  wiki("ro.wikipedia.org", 5),
  wiki("da.wikipedia.org", 4),
  wiki("fi.wikipedia.org", 4),
  wiki("no.wikipedia.org", 4),
  wiki("el.wikipedia.org", 4),
  wiki("hi.wikipedia.org", 4),
  wiki("th.wikipedia.org", 4),
  wiki("ms.wikipedia.org", 4),
  wiki("ca.wikipedia.org", 4),
  wiki("sr.wikipedia.org", 3),
  wiki("bg.wikipedia.org", 3),
  wiki("sk.wikipedia.org", 3),
  wiki("hr.wikipedia.org", 3),
  wiki("sl.wikipedia.org", 3),
  wiki("lt.wikipedia.org", 3),
  wiki("az.wikipedia.org", 3),
  wiki("kk.wikipedia.org", 3),
  wiki("ta.wikipedia.org", 3),
  wiki("te.wikipedia.org", 3),
  wiki("ml.wikipedia.org", 3),
  wiki("bn.wikipedia.org", 3),
  wiki("ur.wikipedia.org", 3),
  wiki("sq.wikipedia.org", 3),
  wiki("mk.wikipedia.org", 3),
  wiki("be.wikipedia.org", 3),
  wiki("hy.wikipedia.org", 3),
  wiki("ka.wikipedia.org", 3),
  wiki("gl.wikipedia.org", 3),
  wiki("af.wikipedia.org", 3),
  wiki("sw.wikipedia.org", 3),

  // Sister projects: course material, textbook demos, quoted speeches,
  // transcriptions and travel guides.
  wiki("en.wikiversity.org", 20, true),
  wiki("en.wikibooks.org", 8, true),
  wiki("en.wikiquote.org", 8),
  wiki("en.wikisource.org", 6),
  wiki("en.wikivoyage.org", 6),
  wiki("en.wikinews.org", 4),
  wiki("de.wikiquote.org", 3),
  wiki("fr.wikiquote.org", 3),
  wiki("es.wikiquote.org", 3),
  wiki("it.wikiquote.org", 3),
  wiki("ru.wikiquote.org", 3),
  wiki("pl.wikiquote.org", 3),
  wiki("ja.wikiquote.org", 3),

  // Embed-style links are a deliberate placement, not a stray citation.
  { host: "en.wikipedia.org", prefix: "youtube.com/embed", requests: Math.round(8 * SCALE), edu: false },
  { host: "de.wikipedia.org", prefix: "youtube.com/embed", requests: Math.round(3 * SCALE), edu: false },
  { host: "fr.wikipedia.org", prefix: "youtube.com/embed", requests: Math.round(3 * SCALE), edu: false },
  { host: "es.wikipedia.org", prefix: "youtube.com/embed", requests: Math.round(3 * SCALE), edu: false },
  { host: "ja.wikipedia.org", prefix: "youtube.com/embed", requests: Math.round(3 * SCALE), edu: false },
];

/* ------------------------------------------------------------------ utils */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hash = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 16);

async function cached(key, fn) {
  const file = path.join(CACHE, key + ".json");
  try {
    const hit = JSON.parse(await fs.readFile(file, "utf8"));
    if (hit !== null) return hit;
  } catch {}
  const value = await fn();
  if (value === null || value === undefined) return null; // never cache a failure
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(file, JSON.stringify(value));
  return value;
}

async function getJSON(url, tries = 6) {
  let lastErr = new Error("request failed");
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" } });
      if (res.ok) return await res.json();
      if (res.status === 404) return null;
      if (res.status === 429 || res.status === 503) {
        const retryAfter = Number(res.headers.get("retry-after")) || 0;
        await sleep(Math.min(20_000, Math.max(retryAfter * 1000, 1500 * 2 ** attempt)));
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
      await sleep(700 * (attempt + 1));
    }
  }
  throw lastErr;
}

/* ---------------------------------------------------------------- harvest */

async function harvest(source) {
  const rows = [];
  let cont = null;
  for (let req = 0; req < source.requests; req++) {
    const params = new URLSearchParams({
      action: "query",
      list: "exturlusage",
      euquery: source.prefix,
      euprotocol: "https",
      eulimit: "500",
      eunamespace: "0",
      format: "json",
      formatversion: "2",
    });
    if (cont) params.set("eucontinue", cont);
    const url = `https://${source.host}/w/api.php?${params}`;
    let data = null;
    try {
      data = await cached("eu-" + hash(url), () => getJSON(url));
    } catch (err) {
      console.log(`  ${source.host}: ${err.message} — stopping stream`);
      break;
    }
    const batch = data?.query?.exturlusage ?? [];
    if (!batch.length) break;
    for (const row of batch) rows.push({ ...row, wiki: source.host, edu: source.edu });
    console.log(`  ${source.host} ${source.prefix}: +${batch.length} (running ${rows.length})`);
    if (!data.continue?.eucontinue) break;
    cont = data.continue.eucontinue;
    // Wikimedia throttles bursts from one IP; stay under it rather than
    // burning retries.
    await sleep(550);
  }
  return rows;
}

const ID_RE =
  /(?:youtube\.com\/(?:watch\?(?:[^"'\s<>|\]]*?&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i;

/* ------------------------------------------------------- page enrichment */

const NOISE_CATEGORY = [
  /^Webarchive template/i, /^CS1 /i, /^Articles with /i, /^Use (dmy|mdy)/i,
  /^All articles /i, /^Short description /i, /^Official website /i, /^Commons category/i,
  /^Wikipedia /i, /^Good articles$/i, /^Featured articles$/i, /^Living people$/i,
  /^AC with /i, /^Pages /i, /^\d{4}$/, /^[A-Z][a-z]+ \d{4}$/,
];

function cleanCategories(cats) {
  const out = [];
  for (const raw of cats) {
    const c = raw.replace(/^Category:/, "").replace(/_/g, " ").trim();
    if (!c || c.length > 60) continue;
    if (NOISE_CATEGORY.some((re) => re.test(c))) continue;
    if (out.length < 12) out.push(c);
  }
  return out;
}

function flatten(text) {
  return text
    .replace(/<ref[^>]*\/>/gi, " ")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, " ")
    .replace(/\{\{(?:cite|citation|sfn)[\s\S]*?\}\}/gi, " ")
    .replace(/\{\{[^{}]*\}\}/g, " ")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'{2,}/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

const RECOMMEND_SECTION =
  /external links|further reading|documentar|interview|lecture|talks?\b|video|media|filmed|speech|performance|discograph|see also|resources|course|lesson|readings/i;

function sectionAt(text, index) {
  const before = text.slice(0, index);
  const headings = [...before.matchAll(/^(={2,4})\s*(.+?)\s*\1\s*$/gm)];
  return headings.length ? headings[headings.length - 1][2] : "";
}

function contextAt(text, index) {
  const slice = text.slice(Math.max(0, index - 420), Math.min(text.length, index + 260));
  return flatten(slice).slice(0, 420);
}

/** Locate a video in raw wikitext; templates hide the URL but keep the id. */
function findVideoIndex(content, id) {
  const urlRe = new RegExp(
    "youtu(?:\\.be/|\\.com/(?:watch\\?(?:[^\\s<>|\\]]*?&)?v=|embed/|shorts/))" + id,
    "i"
  );
  const byUrl = content.search(urlRe);
  if (byUrl >= 0) return byUrl;
  return content.indexOf(id);
}

async function fetchPages(host, titles) {
  const pages = [];
  const batches = [];
  for (let i = 0; i < titles.length; i += 18) batches.push(titles.slice(i, i + 18));
  const failed = [];

  const runBatch = async (batch) => {
    const params = new URLSearchParams({
      action: "query",
      prop: "revisions|categories",
      titles: batch.join("|"),
      rvprop: "content",
      rvslots: "main",
      cllimit: "max",
      clshow: "!hidden",
      redirects: "1",
      format: "json",
      formatversion: "2",
    });
    const url = `https://${host}/w/api.php?${params}`;
    const data = await cached("pg-" + hash(url), () => getJSON(url));
    if (!data?.query?.pages) return false;
    for (const p of data.query.pages) {
      const content = p.revisions?.[0]?.slots?.main?.content ?? "";
      pages.push({
        wiki: host,
        title: p.title,
        content: content.length > 400_000 ? content.slice(0, 400_000) : content,
        categories: cleanCategories((p.categories ?? []).map((c) => c.title)),
      });
    }
    return true;
  };

  for (const batch of batches) {
    try {
      if (!(await runBatch(batch))) failed.push(batch);
    } catch {
      failed.push(batch);
    }
    console.log(`  pages ${pages.length}/${titles.length}`);
    await sleep(220);
  }
  if (failed.length) {
    console.log(`  retrying ${failed.length} batches`);
    await sleep(2000);
    for (const batch of failed) {
      try {
        await runBatch(batch);
      } catch {}
      await sleep(350);
    }
    console.log(`  pages ${pages.length}/${titles.length} after retry`);
  }
  return pages;
}

/* -------------------------------------------------------------- area model */

const AREAS = [
  { id: "music", label: "Music", blurb: "Theory, performance, instruments and the people who play them.",
    keys: ["music","album","band","song","composer","guitar","piano","jazz","orchestra","singer","hip hop","opera","drum","violin","symphon","record label","musician","choir","soundtrack"] },
  { id: "film", label: "Film & Television", blurb: "Cinema craft, animation, documentary and the moving image.",
    keys: ["film","cinema","television","animation","screenwriter","director","actor","actress","documentary film","movie","series","episode","cinematograph"] },
  { id: "history", label: "History", blurb: "The long record, and the arguments about what it means.",
    keys: ["history","historical","century","war","empire","dynasty","archaeolog","ancient","medieval","revolution","treaty","battle","civilization","holocaust","colonial"] },
  { id: "science", label: "Science", blurb: "Physics, chemistry, biology and the labs behind the headlines.",
    keys: ["science","physics","chemistry","biology","quantum","astronom","genetic","evolution","neuroscience","cell","molecul","particle","cosmolog","geolog","research"] },
  { id: "math", label: "Mathematics", blurb: "Proof, intuition and the problems people chase for decades.",
    keys: ["mathematic","theorem","number theory","geometry","topology","algebra","calculus","statistic","probability","cryptograph","logic"] },
  { id: "computing", label: "Computing", blurb: "Software, hardware, networks and the culture around them.",
    keys: ["comput","software","programming","algorithm","internet","cryptocurrenc","operating system","video game","artificial intelligence","machine learning","database","free software","web"] },
  { id: "making", label: "Craft & Engineering", blurb: "Things built by hand, and the machines that build them.",
    keys: ["engineer","machine","tool","woodwork","metalwork","manufactur","architect","construction","design","industrial","fabricat","pottery","glass","textile","sewing","blacksmith","knot","rope","rigging","sail","survival","camping","bushcraft","leather"] },
  { id: "art", label: "Art & Photography", blurb: "Painting, sculpture, images and how people make them.",
    keys: ["art","paint","sculpture","photograph","illustrat","museum","gallery","drawing","ceramic","printmaking","graphic design","typograph","comics","manga"] },
  { id: "food", label: "Food & Drink", blurb: "Cooking, technique, and what ends up on the table.",
    keys: ["food","cook","cuisine","restaurant","chef","recipe","wine","beer","coffee","bread","agricultur","culinary","beverage","baking","ferment"] },
  { id: "nature", label: "Nature & Earth", blurb: "Animals, weather, oceans and the planet's machinery.",
    keys: ["animal","bird","plant","species","ecolog","climate","ocean","geograph","forest","wildlife","insect","fish","mammal","volcan","weather","conservation"] },
  { id: "body", label: "Health & Body", blurb: "Medicine, movement and the strange machine you live in.",
    keys: ["medic","health","disease","anatomy","surgery","exercise","nutrition","psycholog","psychiatr","hospital","vaccine","physiolog","sleep","disability"] },
  { id: "society", label: "Society & Politics", blurb: "Power, cities, law, and how people organise themselves.",
    keys: ["politic","societ","law","legal","government","election","citizen","human rights","military","religion","criminal","police","immigration","urban","activism","journalism","media"] },
  { id: "business", label: "Business & Economics", blurb: "Money, markets, work and the institutions around them.",
    keys: ["econom","business","finance","bank","trade","company","market","labour","labor","industr","entrepreneur","investment","tax","currency"] },
  { id: "words", label: "Language & Literature", blurb: "Writing, speech, translation and how language works.",
    keys: ["language","linguist","literature","novel","poet","writer","author","book","translat","writing","grammar","alphabet","essay","philosoph"] },
  { id: "ideas", label: "Philosophy & Ideas", blurb: "Arguments that outlive the people making them.",
    keys: ["philosoph","ethic","theolog","consciousness","metaphysic","epistemolog","ideolog","moral","existential","aesthetic","rationalis"] },
  { id: "sport", label: "Sport & Play", blurb: "Competition, games and the bodies that do the work.",
    keys: ["sport","football","cricket","olympic","athlet","chess","racing","basketball","tennis","boxing","golf","cycling","swimming","rugby","baseball","poker"] },
];

function scoreArea(text) {
  const hay = " " + text.toLowerCase() + " ";
  let best = null;
  let bestScore = 0;
  for (const area of AREAS) {
    let s = 0;
    for (const k of area.keys) if (hay.includes(k)) s += k.length > 7 ? 2 : 1;
    if (s > bestScore) {
      bestScore = s;
      best = area.id;
    }
  }
  return bestScore ? best : null;
}

/* ------------------------------------------------------------- education */

/** Pages that are about teaching, research or a discipline. */
const ACADEMIC =
  /universit|college|institute|school|academ|research|scientist|science|physics|chemistr|biolog|mathematic|econom|philosoph|engineer|medic|linguist|histor|astronom|geolog|theor|lecture|course|curriculum|educat|seminar|textbook|museum|library|archive|encyclopedia|tutorial|lesson|craft|technique|anatomy|geography|architecture|linguistics|psycholog|music theory|acoustics/i;

/** Narrow on purpose: pages that exist to catalogue entertainment. */
const MEDIA_STRICT =
  /television series|television seasons|television show|albums|songs|singles|video games|record labels|discograph|animated series|film series/i;

/** Prose that reads like teaching rather than a discography entry. */
const TEACHING =
  /\b(lecture|lectures|seminar|course|class|lesson|tutorial|explains?|explained|demonstrat\w*|talks? about|introduc\w*|overview|documentary|interview|discusses|teaches|walkthrough|how to|guide|analysis|history of)\b/i;

/** Hard noise: entertainment, promotion, sport results, campaign clips. */
const NOISE_CHANNEL =
  /vevo$|vevo\b|- ?topic$|^topic$|records$|^universal music|^sony music|^warner music|entertainment$|productions$|studios?$|^smtown|^jyp|^hybe|k-?pop/i;

/** Residual non-teaching formats that slip past the section gate. */
const NOISE_TITLE =
  /webtoon|official channel|welcome service|trailer|tries to save|live stream|full video|behind the scenes|gameplay|official (?:music )?video|\bmv\b|feat\.|eurovision|national selection|\blyrics?\b|\bremix\b|\bost\b|\bwwe\b/i;
const NOISE_TEXT =
  /(\(|\b)(official (music |hd )?video|music video|lyric video|lyrics?|official audio|full album|teaser trailer|official trailer|gameplay|let's play|unboxing|reaction|highlights|full match|all goals|x factor|the voice uk|britain'?s got talent|american idol|press conference|election ad|campaign ad|full episode|episode \d|season \d|discography|behind the scenes)\b/i;

/* -------------------------------------------------------------------- main */

async function main() {
  console.log("1/5 harvesting");
  const rows = [];
  for (const source of WIKIS) rows.push(...(await harvest(source)));
  console.log(`  raw link occurrences: ${rows.length}`);

  const byVideo = new Map();
  const pagesByVideo = new Map();
  for (const row of rows) {
    const m = (row.url || "").match(ID_RE);
    if (!m) continue;
    const id = m[1];
    if (!byVideo.has(id)) {
      byVideo.set(id, { id, pages: new Set() });
      pagesByVideo.set(id, new Map());
    }
    if (!byVideo.get(id).pages.has(row.wiki + "|" + row.title)) {
      byVideo.get(id).pages.add(row.wiki + "|" + row.title);
      pagesByVideo.get(id).set(row.wiki + "|" + row.title, { wiki: row.wiki, title: row.title, edu: row.edu });
    }
  }
  console.log(`2/5 ${byVideo.size} distinct videos across ${new Set(rows.map((r) => r.wiki + r.title)).size} pages`);

  const candidates = [...byVideo.values()]
    .sort((a, b) => b.pages.size - a.pages.size)
    .slice(0, Math.min(MAX_VIDEOS * 2, 4000));
  console.log(`  candidates: ${candidates.length} (multi-cited: ${candidates.filter((c) => c.pages.size >= 2).length})`);

  console.log("3/5 fetching page context + categories");
  const byWiki = new Map();
  for (const cand of candidates) {
    for (const p of pagesByVideo.get(cand.id).values()) {
      if (!byWiki.has(p.wiki)) byWiki.set(p.wiki, new Set());
      byWiki.get(p.wiki).add(p.title);
    }
  }
  const pageByKey = new Map();
  for (const [wiki, titles] of byWiki) {
    console.log(`  ${wiki}: ${titles.size} pages`);
    for (const page of await fetchPages(wiki, [...titles])) {
      pageByKey.set(wiki + "|" + page.title, page);
    }
  }
  console.log(`  usable pages: ${pageByKey.size}`);

  console.log("4/5 resolving metadata + education gate");
  const videos = [];
  const rejected = { noise: 0, uneducational: 0, entertainment: 0, noMetadata: 0, noMentions: 0 };
  const queue = [...candidates];
  const dump = [];
  const workers = Array.from({ length: 10 }, async () => {
    while (queue.length) {
      const cand = queue.shift();
      const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
        "https://www.youtube.com/watch?v=" + cand.id
      )}&format=json`;
      let meta = null;
      try {
        meta = await cached("oe-" + cand.id, () => getJSON(url, 3));
      } catch {
        rejected.noMetadata++;
        continue;
      }
      if (!meta?.title) {
        rejected.noMetadata++;
        continue;
      }

      const mentions = [];
      const areas = new Set();
      let extlinks = 0;
      let academicPages = 0;
      let teachingHits = 0;
      let sources = new Set();

      for (const [key, p] of pagesByVideo.get(cand.id)) {
        const page = pageByKey.get(key);
        if (!page) continue;
        const area = scoreArea([p.title, ...page.categories].join(" "));
        if (area) areas.add(area);
        const idx = findVideoIndex(page.content, cand.id);
        if (idx < 0) continue;
        const section = sectionAt(page.content, idx);
        const text = contextAt(page.content, idx);
        if (RECOMMEND_SECTION.test(section)) extlinks++;

        const cats = page.categories.join(" ");
        const academic = !MEDIA_STRICT.test(cats) && ACADEMIC.test(p.title + " " + cats);
        const teaching = TEACHING.test(text + " " + section);
        if (academic) academicPages++;
        if (teaching) teachingHits++;

        mentions.push({ page: p.title, wiki: p.wiki, area, section, text, academic, teaching });
        sources.add(p.wiki);
      }
      if (!mentions.length) {
        rejected.noMentions++;
        continue;
      }

      if (DUMP) {
        dump.push({
          id: cand.id,
          title: meta.title,
          channel: meta.author_name ?? "",
          area: scoreArea(meta.title + " " + (meta.author_name ?? "")) ?? Array.from(areas)[0] ?? "culture",
          cites: new Set(mentions.map((m) => m.wiki + m.page)).size,
          academic: academicPages,
          teaching: teachingHits,
          extlinks,
          eduWiki: mentions.filter((m) => m.wiki !== "en.wikipedia.org").length,
          sections: Array.from(new Set(mentions.map((m) => m.section))).slice(0, 4),
          text: (mentions[0] && mentions[0].text ? mentions[0].text.slice(0, 240) : "")
        });
        continue;
      }

      // Education gate: academic pages first, teaching prose second.
      // Academic page, plus either teaching prose or a resource placement.
      // The area exclusion, title denylist and channel cap handle the rest,
      // so this can stay generous enough to give the feed some breadth.
      // A video has to be cited as teaching material somewhere: an academic
      // page, teaching prose, a deliberate resource slot, or a placement on
      // Wikiversity / Wikibooks, whose links are course material by design.
      // Cross-wiki agreement alone is not enough — it is how the pop singles
      // got in.
      const eduProject = mentions.some((m) => /wikiversity|wikibooks/.test(m.wiki));
      const gate = academicPages >= 1 || teachingHits >= 1 || extlinks >= 1 || eduProject;
      if (!gate) {
        rejected.uneducational++;
        continue;
      }

      const primary = scoreArea(meta.title + " " + (meta.author_name ?? "")) ?? [...areas][0] ?? "culture";

      // In this corpus, music/film/sport citations are overwhelmingly
      // discographies, TV listings and results pages. Not what this is for.
      if (primary === "music" || primary === "film" || primary === "sport") {
        rejected.entertainment++;
        continue;
      }
      const blob = [meta.title, meta.author_name, ...mentions.map((m) => m.text)].join(" ");
      const noise =
        NOISE_TEXT.test(blob) ||
        NOISE_CHANNEL.test(meta.author_name ?? "") ||
        NOISE_TITLE.test(meta.title + " " + (meta.author_name ?? ""));
      if (noise) {
        rejected.noise++;
        continue;
      }

      videos.push({
        id: cand.id,
        title: meta.title.replace(/\s*\((?:Official )?(?:Music )?Video\)\s*$/i, "").trim(),
        channel: meta.author_name ?? "Unknown",
        thumb: `https://i.ytimg.com/vi/${cand.id}/mqdefault.jpg`,
        area: primary,
        areas: areas.size ? [...areas] : [primary],
        cites: new Set(mentions.map((m) => m.wiki + m.page)).size,
        extlinks,
        academic: academicPages,
        sources: [...sources],
        mentions: mentions.slice(0, 5),
      });
      if (videos.length % 25 === 0) console.log(`  kept ${videos.length}`);
    }
  });
  await Promise.all(workers);

  if (DUMP) {
    await fs.writeFile(path.join(ROOT, "pipeline", "candidates.json"), JSON.stringify(dump));
    console.log("dumped " + dump.length + " candidates with mentions");
    return;
  }
  console.log(`  rejected: ${JSON.stringify(rejected)}`);

  const seen = new Set();
  const unique = videos.filter((v) => {
    const key = v.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  console.log(`5/5 scoring ${unique.length} videos`);
  const maxCites = Math.max(1, ...unique.map((v) => v.cites));
  const maxExt = Math.max(1, ...unique.map((v) => v.extlinks));
  const maxAreas = Math.max(1, ...unique.map((v) => v.areas.length));
  const maxAcad = Math.max(1, ...unique.map((v) => v.academic));
  for (const v of unique) {
    // Academic placement and deliberate resource filing count for more than
    // raw citation volume: a news clip gets cited a lot, a lecture gets cited
    // on purpose.
    const q =
      0.26 * (Math.log1p(v.cites) / Math.log1p(maxCites)) +
      0.26 * (Math.log1p(v.extlinks) / Math.log1p(maxExt)) +
      0.14 * (Math.log1p(v.areas.length) / Math.log1p(maxAreas)) +
      0.34 * (Math.log1p(v.academic) / Math.log1p(maxAcad));
    // A teaching cue in the title or an institution behind the channel is the
    // difference between a lecture and a news clip that happens to be cited on
    // a political article. Boost it; do not drop the rest.
    const teachCue =
      /lecture|seminar|course|documentary|explains?|how to|introduction to|tutorial|lesson|\btalk\b|interview|museum|archive|explained/i;
    const channelCue =
      /university|college|institute|academy|\bted\b|ted-ed|pbs|nasa|numberphile|computerphile|veritasium|kurzgesagt|crash ?course|mit\b|stanford|oxford|cambridge|smithsonian|bbc|npr|siemens|max planck/i;
    const boost = teachCue.test(v.title) || channelCue.test(v.channel) ? 0.14 : 0;
    v.quality = Math.round(Math.min(1, q + boost) * 1000) / 1000;
    v.topics = [...new Set(v.mentions.map((m) => m.section).filter(Boolean))].slice(0, 4);
  }
  unique.sort((a, b) => b.quality - a.quality);

  const areaCounts = {};
  for (const v of unique) areaCounts[v.area] = (areaCounts[v.area] ?? 0) + 1;

  const payload = {
    generated: new Date().toISOString(),
    source:
      "Citation graphs of Wikimedia projects in 50+ languages, including Wikiversity, Wikibooks, Wikiquote, Wikisource, Wikivoyage and Wikinews (list=exturlusage) + YouTube oEmbed, education-gated",
    note: "cites = distinct pages linking the video; academic = pages that look like teaching/research; extlinks = pages that filed it under External links, resources, Further reading or a media section.",
    areas: AREAS.map(({ id, label, blurb }) => ({ id, label, blurb, count: areaCounts[id] ?? 0 })),
    videos: unique,
  };

  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(
    OUT,
    `// generated by pipeline/build.mjs — do not edit by hand\nwindow.KEPT_DATA = ${JSON.stringify(payload)};\n`
  );

  console.log(`\ndone: ${unique.length} videos -> ${path.relative(ROOT, OUT)}`);
  console.log(
    "areas: " +
      Object.entries(areaCounts)
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) => `${k}:${n}`)
        .join(" ")
  );
  for (const v of unique.slice(0, 15))
    console.log(`  ${v.cites}x acad=${v.academic} [${v.area}] ${v.title} — ${v.channel}`);
}

main().catch((err) => {
  console.error("build failed:", err);
  process.exit(1);
});
