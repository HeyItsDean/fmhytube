/**
 * Kept — recommendation engine
 *
 * Pure client-side. No dependencies, no server, no model download.
 *
 * Signals it uses:
 *   1. Content similarity  — TF-IDF over title, channel, topics, area and the
 *      encyclopedic prose written around each citation.
 *   2. Co-citation         — videos cited by the same article are related; this
 *      is the strongest editorial signal available and it is free.
 *   3. Convergence         — how many distinct articles cite a video, plus how
 *      many of them placed it under "External links" / "Further reading".
 *   4. Your behaviour      — likes, watch-later, watches and dismissals build a
 *      taste vector, which is blended with quality and reranked with MMR so the
 *      feed does not collapse into one area.
 */
(function (global) {
  "use strict";

  const STOP = new Set(
    ("the a an of and or to in for on with from by as at is are was were be been being this that " +
      "these those it its his her their our your you they we he she i not no but if then than so " +
      "such into over under about after before during between within without which who whom whose " +
      "what when where why how all any both each few more most other some only own same too very " +
      "can will just should now also has have had do does did would could may might must one two " +
      "first new used use using known also including include includes part other others")
      .split(" ")
      .filter(Boolean)
  );

  const tokenize = (text) => {
    const out = [];
    if (!text) return out;
    const raw = String(text).toLowerCase().split(/[^a-z0-9']+/);
    for (const w of raw) {
      if (!w || w.length < 3 || w.length > 26) continue;
      if (STOP.has(w)) continue;
      if (/^\d+$/.test(w)) continue;
      out.push(w.replace(/^'+|'+$/g, ""));
    }
    return out;
  };

  /** Attach per-item text blob used for both vectors and search. */
  function documentText(v, areaLabel) {
    const bits = [v.title, v.channel, areaLabel, v.category, v.description];
    if (v.topics && v.topics.length) bits.push(v.topics.join(" "));
    if (v.areas) bits.push(v.areas.map((a) => areaLabelFor(a)).join(" "));
    if (v.mentions) {
      for (const m of v.mentions.slice(0, 4)) {
        bits.push(m.page);
        if (m.section) bits.push(m.section);
        if (m.text) bits.push(m.text.slice(0, 260));
      }
    }
    return bits.filter(Boolean).join(" \n ");
  }

  let AREA_LABELS = {};
  const areaLabelFor = (id) => AREA_LABELS[id] || id;

  class Engine {
    constructor(data) {
      this.data = data;
      this.items = (data.videos || []).slice();
      this.byId = new Map(this.items.map((v) => [v.id, v]));
      AREA_LABELS = {};
      const catList = data.categories || data.areas || [];
      for (const a of catList) AREA_LABELS[a.id] = a.label;
      // Videos can carry areas the global taxonomy does not label.
      for (const v of this.items) {
        if (!v.area && v.categorySlug) v.area = v.categorySlug;
        for (const a of [v.area, ...(v.areas || [])]) {
          if (a && !AREA_LABELS[a]) AREA_LABELS[a] = a;
        }
      }
      this._buildVectors();
      this._buildCoCitation();
    }

    /* ------------------------------------------------------------ indexing */

    _buildVectors() {
      const N = this.items.length || 1;
      const docs = this.items.map((v) => documentText(v, areaLabelFor(v.area)));
      const tfs = docs.map((d) => {
        const m = new Map();
        for (const t of tokenize(d)) m.set(t, (m.get(t) || 0) + 1);
        return m;
      });
      const df = new Map();
      for (const tf of tfs) for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
      this.idf = new Map();
      for (const [t, d] of df) this.idf.set(t, Math.log(N / d) + 1);

      this.items.forEach((v, i) => {
        const vec = new Map();
        let norm = 0;
        for (const [t, c] of tfs[i]) {
          const w = (1 + Math.log(c)) * this.idf.get(t);
          vec.set(t, w);
          norm += w * w;
        }
        norm = Math.sqrt(norm) || 1;
        for (const [t, w] of vec) vec.set(t, w / norm);
        v._vec = vec;
      });
    }

    _buildCoCitation() {
      const byPage = new Map();
      for (const v of this.items) {
        for (const m of v.mentions || []) {
          const key = m.page;
          if (!byPage.has(key)) byPage.set(key, []);
          byPage.get(key).push(v.id);
        }
      }
      this.coCites = new Map();
      for (const ids of byPage.values()) {
        for (const a of ids) {
          for (const b of ids) {
            if (a === b) continue;
            if (!this.coCites.has(a)) this.coCites.set(a, new Map());
            const row = this.coCites.get(a);
            row.set(b, (row.get(b) || 0) + 1);
          }
        }
      }
    }

    /* ---------------------------------------------------------- primitives */

    cosine(va, vb) {
      if (!va || !vb || !va.size || !vb.size) return 0;
      const [small, large] = va.size <= vb.size ? [va, vb] : [vb, va];
      let dot = 0;
      for (const [t, w] of small) {
        const o = large.get(t);
        if (o) dot += w * o;
      }
      return dot;
    }

    contentSimilarity(a, b) {
      const A = typeof a === "string" ? this.byId.get(a) : a;
      const B = typeof b === "string" ? this.byId.get(b) : b;
      if (!A || !B) return 0;
      return this.cosine(A._vec, B._vec);
    }

    coCite(a, b) {
      const row = this.coCites.get(a);
      if (!row) return 0;
      const shared = row.get(b) || 0;
      return shared ? Math.min(1, shared / 2) : 0;
    }

    /** Blend of topical and editorial relatedness, 0..1. */
    relatedness(a, b) {
      return 0.72 * this.contentSimilarity(a, b) + 0.28 * this.coCite(a, b);
    }

    areaOf(v) {
      return v.area;
    }

    /* ------------------------------------------------------------- profile */

    /**
     * Taste vector + area weights from behaviour.
     * weights: like 1.0, later 0.6, watch 0.35, dismiss -0.9
     */
    buildProfile(state) {
      const vec = new Map();
      const areas = new Map();
      const liked = [];
      const terms = new Map(); // token -> accumulated weight, for "why" strings
      const add = (v, w, kind) => {
        if (!v) return;
        for (const [t, x] of v._vec) {
          vec.set(t, (vec.get(t) || 0) + x * w);
          terms.set(t, (terms.get(t) || 0) + x * w);
        }
        areas.set(v.area, (areas.get(v.area) || 0) + w);
        if (kind === "like") liked.push(v);
      };

      for (const id of state.likes || []) {
        const v = this.byId.get(id);
        if (v) add(v, 1, "like");
      }
      for (const id of state.later || []) add(this.byId.get(id), 0.6, "later");
      for (const id of (state.history || []).slice(0, 60)) add(this.byId.get(id), 0.35, "watch");
      for (const id of state.dismissed || []) add(this.byId.get(id), -0.9, "dismiss");
      for (const [areaId, w] of Object.entries(state.tunedAreas || {})) {
        for (const v of this.items) {
          if (v.area !== areaId) continue;
          add(v, 0.28 * w, "tune");
        }
        areas.set(areaId, (areas.get(areaId) || 0) + 1.4 * w);
      }

      let norm = 0;
      for (const w of vec.values()) norm += w * w;
      norm = Math.sqrt(norm) || 1;
      for (const [t, w] of vec) vec.set(t, w / norm);

      const size =
        (state.likes || []).length +
        (state.later || []).length * 0.6 +
        Math.min(30, (state.history || []).length) * 0.3 +
        Object.keys(state.tunedAreas || {}).length * 1.2;

      return { vec, areas, liked, terms, size };
    }

    /* ------------------------------------------------------------ scoring */

    /** Raw relevance for a candidate given a profile, 0..1-ish. */
    relevance(v, profile) {
      if (!profile || !profile.size) return 0;
      let s = this.cosine(profile.vec, v._vec);
      // Editorial agreement with things you explicitly liked.
      let boost = 0;
      for (const l of profile.liked.slice(-6)) boost = Math.max(boost, this.coCite(l.id, v.id));
      return s + 0.18 * boost;
    }

    /**
     * Rank candidates.
     * opts: profile, exclude(Set), lambda (diversity), limit, areaFilter,
     *       minQuality, seenPenalty
     */
    rank(candidatesOrOpts, maybeOpts) {
      let candidates, opts;
      if (Array.isArray(candidatesOrOpts)) {
        candidates = candidatesOrOpts;
        opts = maybeOpts || {};
      } else if (candidatesOrOpts && (candidatesOrOpts.vec || candidatesOrOpts.liked)) {
        candidates = this.items;
        opts = Object.assign({}, maybeOpts, { profile: candidatesOrOpts });
      } else {
        candidates = this.items;
        opts = candidatesOrOpts || {};
      }

      const isSingleArea = Boolean(opts?.areaFilter) || new Set(candidates.map((v) => v.area)).size <= 1;

      const {
        profile,
        exclude = new Set(),
        limit = opts?.count || 60,
        lambda = opts?.diversity || 0.32,
        areaFilter = null,
        maxPerArea = opts?.maxPerArea || (isSingleArea ? Infinity : 16),
        maxPerChannel = opts?.maxPerChannel || (isSingleArea ? 8 : 4),
        minQuality = 0,
        seen = new Map(),
      } = opts || {};

      const pool = candidates.filter(
        (v) => !exclude.has(v.id) && v.quality >= minQuality && (!areaFilter || v.area === areaFilter)
      );
      if (!pool.length) return [];

      const scored = pool.map((v) => {
        const rel = this.relevance(v, profile);
        const seenCount = seen.get(v.id) || 0;
        // Repeat exposure fades an item so fresh videos bubble up on refresh
        const fatigue = 1 / (1 + 0.75 * seenCount);
        // Light exploration jitter ensures varied discovery across refreshes
        const jitter = 0.85 + 0.3 * Math.random();
        return { v, rel, fatigue, jitter };
      });

      const maxRel = Math.max(1e-6, ...scored.map((s) => s.rel));
      for (const s of scored) {
        const relN = s.rel / maxRel; // normalise so quality is not swamped
        const baseScore = profile && profile.size ? 0.6 * relN + 0.4 * s.v.quality : s.v.quality;
        s.score = baseScore * s.fatigue * s.jitter;
      }

      // Pre-sort candidates by score and prune to top pool for fast MMR
      scored.sort((a, b) => b.score - a.score);
      const poolCeiling = Math.min(scored.length, Math.max(limit * 3, 240));
      const remaining = scored.slice(0, poolCeiling);

      // MMR: relevance vs. novelty inside the feed
      const picked = [];
      const areaCount = new Map();
      const channelCount = new Map();

      while (picked.length < limit && remaining.length) {
        let best = -1;
        let bestVal = -Infinity;
        const recentPicked = picked.length > 10 ? picked.slice(-10) : picked;

        for (let i = 0; i < remaining.length; i++) {
          const cand = remaining[i];
          const areaKey = cand.v.area;
          if ((areaCount.get(areaKey) || 0) >= maxPerArea) continue;
          if ((channelCount.get(cand.v.channel) || 0) >= maxPerChannel) continue;
          let redundancy = 0;
          for (const p of recentPicked)
            redundancy = Math.max(redundancy, 0.65 * this.contentSimilarity(p, cand.v) + 0.35 * this.coCite(p.id, cand.v.id));
          const val = cand.score - lambda * redundancy;
          if (val > bestVal) {
            bestVal = val;
            best = i;
          }
        }

        // If constraints were too tight, relax area/channel caps to backfill up to limit
        if (best < 0) {
          for (let i = 0; i < remaining.length; i++) {
            const cand = remaining[i];
            let redundancy = 0;
            for (const p of recentPicked)
              redundancy = Math.max(redundancy, 0.65 * this.contentSimilarity(p, cand.v) + 0.35 * this.coCite(p.id, cand.v.id));
            const val = cand.score - lambda * redundancy;
            if (val > bestVal) {
              bestVal = val;
              best = i;
            }
          }
        }

        if (best < 0) break;
        const chosen = remaining.splice(best, 1)[0];
        areaCount.set(chosen.v.area, (areaCount.get(chosen.v.area) || 0) + 1);
        channelCount.set(chosen.v.channel, (channelCount.get(chosen.v.channel) || 0) + 1);
        picked.push(chosen.v);
        if (picked.length > 500) break;
      }
      return picked;
    }

    /* --------------------------------------------------------- search API */

    search(query, opts) {
      const { limit = 40, area = null } = opts || {};
      const q = (query || "").trim();
      if (!q) {
        return this.items
          .filter((v) => !area || v.area === area)
          .sort((a, b) => b.quality - a.quality)
          .slice(0, limit);
      }

      // Concept bridges: the gap between how people ask and how the corpus
      // words things. Tiny and hand-written, but enough that a topic word finds
      // videos whose text never uses that exact word.
      const BRIDGES = {
        acoustics: ["sound", "music", "instrument", "audio"],
        sound: ["acoustics", "audio", "music", "instrument"],
        proof: ["mathematics", "mathematical", "theorem", "logic"],
        math: ["mathematics", "mathematical", "theorem"],
        maths: ["mathematics", "mathematical", "theorem"],
        fermentation: ["beer", "bread", "food", "cooking"],
        cooking: ["food", "chef", "recipe", "kitchen"],
        baking: ["bread", "food"],
        coffee: ["espresso", "food"],
        space: ["astronomy", "planet", "rocket", "nasa"],
        quantum: ["physics", "particle"],
        brain: ["psychology", "neuroscience", "mind"],
        mind: ["psychology", "philosophy", "consciousness"],
        money: ["economics", "finance", "market", "bank"],
        economy: ["economics", "market", "finance"],
        war: ["military", "battle", "history"],
        knots: ["knot", "rope"],
        rope: ["knot", "sailing", "rigging"],
        guitar: ["music", "instrument"],
        piano: ["music", "instrument"],
        singing: ["music", "voice"],
        photography: ["camera", "photograph"],
        drawing: ["art", "paint", "illustration"],
        animation: ["film", "animated"],
        bird: ["birds", "nature"],
        plants: ["plant", "nature", "wildlife"],
        medicine: ["health", "medical", "disease"],
        medieval: ["history"],
        language: ["linguistics", "words"],
        writing: ["literature", "author"],
        dance: ["performance", "music"],
        chess: ["sport", "game"],
        secrets: ["cryptography", "security"]
      };

      const base = tokenize(q);
      const terms = new Set(base);
      for (const t of base) for (const alt of BRIDGES[t] || []) terms.add(alt);

      // Prefix fallback: "architect" should reach "architecture".
      for (const t of Array.from(terms)) {
        if (this.idf.has(t) || t.length < 4) continue;
        let added = 0;
        for (const known of this.idf.keys()) {
          if (known.startsWith(t) && known !== t) {
            terms.add(known);
            if (++added >= 3) break;
          }
        }
      }

      const qvec = new Map();
      for (const t of terms) qvec.set(t, this.idf.get(t) || Math.log(this.items.length) + 1);

      const lower = q.toLowerCase();
      const areaHit = this.areas().find(
        (a) => a.id === lower || a.label.toLowerCase().includes(lower)
      );
      const scored = [];

      for (const v of this.items) {
        if (area && v.area !== area) continue;
        let s = this.cosine(qvec, v._vec);
        const title = v.title.toLowerCase();
        const channel = v.channel.toLowerCase();
        if (title.includes(lower)) s += 0.5;
        if (channel.includes(lower)) s += 0.3;
        if (areaHit && v.area === areaHit.id) s += 0.18;
        for (const t of terms) {
          if (title.includes(t)) s += 0.09;
          for (const m of v.mentions || []) {
            if (m.page.toLowerCase().includes(t)) s += 0.05;
          }
        }
        if (s > 0.02) scored.push({ v, s });
      }
      scored.sort((a, b) => b.s - a.s);
      return scored.slice(0, limit).map((x) => x.v);
    }

    /* ---------------------------------------------------------- explaining */

    /** Human-readable reasons, strongest first. */
    why(v, profile) {
      const out = [];
      if (profile && profile.size) {
        let bestLike = null;
        let bestScore = 0;
        for (const l of profile.liked.slice(-12)) {
          const s = this.relatedness(l, v);
          if (s > bestScore) {
            bestScore = s;
            bestLike = l;
          }
        }
        if (bestLike && bestScore > 0.16) out.push(`Because you liked “${bestLike.title}”`);
        else if (profile.areas.get(v.area) > 0.5)
          out.push(`You keep saving ${areaLabelFor(v.area)}`);
      }
      if (v.cites >= 4) out.push(`Cited by ${v.cites} encyclopedia pages`);
      else out.push(`Cited by ${v.cites} page${v.cites === 1 ? "" : "s"}`);
      if (v.extlinks > 0)
        out.push(
          `Filed under External links in ${v.extlinks} of them — a recommendation, not a footnote`
        );
      if ((v.areas || []).length >= 2)
        out.push(`Bridges ${v.areas.map(areaLabelFor).slice(0, 3).join(" and ")}`);
      const section = (v.mentions || []).find((m) => m.section);
      if (section) out.push(`Listed in “${section.section}” on ${section.page}`);
      return out;
    }

    /** Short label for a card badge. */
    badge(v) {
      if (v.cites >= 8) return { text: "cornerstone", tone: "gold" };
      if (v.extlinks >= 2) return { text: "widely recommended", tone: "teal" };
      if ((v.areas || []).length >= 3) return { text: "cross-disciplinary", tone: "violet" };
      if (v.cites <= 3) return { text: "deep cut", tone: "brick" };
      return { text: "cited", tone: "muted" };
    }

    areas() {
      const counts = new Map();
      for (const v of this.items) counts.set(v.area, (counts.get(v.area) || 0) + 1);
      return (this.data.areas || [])
        .map((a) => ({ ...a, count: counts.get(a.id) || 0 }))
        .filter((a) => a.count > 0)
        .sort((a, b) => b.count - a.count);
    }

    stats() {
      const areas = this.areas();
      const cites = this.items.reduce((n, v) => n + v.cites, 0);
      return {
        videos: this.items.length,
        areas: areas.length,
        citations: cites,
        medium: this.items.filter((v) => (v.channel || "").length > 0).length,
      };
    }
  }

  global.Kept = { Engine, tokenize, areaLabelFor };
})(window);
