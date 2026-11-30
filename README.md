# fmhytube

**A curated, distraction-free YouTube client and recommendation engine.**

Instead of optimizing for addictive watch time, clickbait thumbnails, or algorithmic rage, **fmhytube** recommends exclusively from a vetted roster of 500+ world-class educational, cultural, and artisan channels across 24 distinct categories.

- **Authentic YouTube UI**: Familiar dark/light interface, sticky horizontal category filter chips, collapsible sidebar, responsive video grid, and a cinema watch modal.
- **Client-Side Recommender**: Powered by TF-IDF vector similarity, MMR diversity reranking, and local taste profiles based on your likes, saves, and watch history.
- **Privacy First**: Zero accounts, zero cookies, zero surveillance. All bookmarks and preferences stay in your browser (`localStorage`).
- **Zero Build Step**: Native ES modules and pure CSS. Run immediately via static server or double-click `index.html`.

---

## Quick Start

```bash
# Start local server (http://127.0.0.1:4173)
node serve.mjs

# Re-run or update channel ingestion
node pipeline/ingest.mjs
```

---

## 24 Curated Categories

The channel roster originates from the vetted [YouTube Channels Directory](https://docs.google.com/spreadsheets/d/1xZm5BcQTYJx8sfSuqHExHtIOPtSfod8beHKtYzp8DxE/edit?pli=1&gid=0#gid=0):

| Category | Examples |
| --- | --- |
| 👨‍💻 **Coding / Software / AI** | freeCodeCamp, CS50, Hussein Nasser, Acerola |
| 🧩 **Maths / Engineering** | 3Blue1Brown, Project Farm, Branch Education, Animagraffs |
| 🧪 **Physics / Chemistry / Space** | PBS Space Time, MIT OpenCourseWare, Khan Academy, Angela Collier |
| 🧠 **Edutainment** | Kurzgesagt, CGP Grey, Tom Scott, Be Smart |
| ✍️ **Video Essays** | LEMMiNO, Defunctland, Down The Rabbit Hole, Ahoy |
| 🏛️ **History / Mythology** | Fall of Civilizations, Kings and Generals, Timeline, Epic History TV |
| 🎨 **Art / Music / Design** | Great Art Explained, Deep Cuts, 8-bit Music Theory |
| 👔 **Business / Law** | LegalEagle, How Money Works, Legal Mindset |
| 🧠 **Philosophy / Psychology** | exurb1a, Philosophy Tube, Alex O'Connor |
| 🍽️ **Food & Drink** | Ethan Chlebowski, James Hoffmann, Tasting History with Max Miller |
| 🛠️ **Craft / Restore** | Dad how do I, Stuff Made Here, I did a thing, Kyle Royer |
| 🖥️ **Tech News / Hardware** | Gamers Nexus, Digital Foundry, Bringus Studios |
| 🎮 **Gaming / Challenges** | Northernlion, Josh Strife Hayes, Alpharad, DarkViperAU |
| ♟️ **Game Design / Essays** | Skill Up, Summoning Salt, VaatiVidya, Karl Jobst |
| 🌍 **Travel / Socioculture** | Abroad in Japan, shiey, Billy Moore |
| 🏅 **Sports** | TIFO Football, DrDaveBilliards, Rick's F1 Addiction |
| 🚗 **Automobiles / Aviation** | ChrisFix, Flightradar24, Air Safety Institute |
| 📌 **Misc & Curiosities** | LockPickingLawyer, Jelle's Marble Runs, Atomic Shrimp |

---

## Architecture

- `pipeline/ingest.mjs`: Resolves channel metadata and pulls recent videos via public YouTube RSS XML feeds.
- `pipeline/channels_resolved.json`: Cached channel IDs, handles, and avatars.
- `data/videos.js`: Indexed video dataset containing 1,600+ high-quality entries with view counts, dates, descriptions, and category metadata.
- `js/engine.js`: Pure client-side TF-IDF similarity, user profile modeling, and MMR diversity reranking.
- `js/app.js`: Application controller, category routing, watch player, and local storage management.
- `styles.css`: High-fidelity YouTube layout with responsive grid, drawer navigation, and light/dark theme.

---

## Recommendation Algorithm

### 1. Video Quality Score (0.0 – 13.5)

$$
\text{Quality} = M_{\text{tier}} \times (0.60 \cdot S_{\text{rigor}} + 0.40 \cdot S_{\text{duration}}) \times 10
$$

- **Scholarly Rigor ($S_{\text{rigor}}$)**: $\min(1.0,\; 0.10 + P_{\text{sources}} + P_{\text{bib}} + P_{\text{chapters}})$
  - $+0.45$ Primary Source Links (`doi.org`, `arxiv.org`, `jstor.org`, `nature.com`, `ncbi.nlm.nih.gov`, `.edu`, `.gov`)
  - $+0.30$ Bibliography / Sources / References / Further Reading section
  - $+0.25$ Timestamped chapters
- **Duration & Depth ($S_{\text{duration}}$)**, for duration $D$ in minutes:

$$
S_{\text{duration}} = \begin{cases}
0.15 \times \left(\frac{D}{8}\right) & D < 8\text{ min} \\
0.50 + 0.45 \times \left(\frac{D - 8}{17}\right) & 8 \le D < 25\text{ min} \\
1.00 & 25 \le D \le 75\text{ min} \\
0.90 - 0.20 \times \left(\frac{D - 75}{105}\right) & 75 < D \le 180\text{ min} \\
0.50 & D > 180\text{ min}
\end{cases}
$$

- **Creator Pedigree Multiplier ($M_{\text{tier}}$)**: `1.35×` (Tier 1: Academic Institutions & Magnum Opus Essayists), `1.00×` (Tier 2: High-Craft Independent Research), `0.70×` (Tier 3: Broad Infotainment / General Edutainment).

### 2. Client-Side Feed Ranking (TF-IDF + MMR)

$$
w_{t,d} = \frac{(1 + \ln \text{tf}_{t,d}) \cdot \left(\ln \frac{N}{\text{df}_t} + 1\right)}{\|\mathbf{v}_d\|_2}
$$

$$
\text{MMR}(i) = \text{score}(i) - \lambda \cdot \max_{j \in S} \cos(\mathbf{v}_i, \mathbf{v}_j)
$$

---

## Support

Donations are very appreciated. They help upgrade the Cloudflare subscription and support more visitors comfortably without having to optimize too hard. Any monthly surplus helps cover living needs, and anything beyond that goes to charities.

[![Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/suntown)
