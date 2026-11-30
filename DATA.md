# DATA.md — heaLTUBE Architecture & Dataset Reference

## What the dataset is

`data/videos.js` exports:

```js
window.KEPT_DATA = {
  generated: "2026-11-02T…",
  source: "Complete Uncapped Curated Channel Roster (Google Sheets, 570 channels) via YouTube RSS",
  categories: [ { id, label, icon, count } ],
  areas:      [ { id, label, icon, count } ], // backward compatibility with engine
  videos:     [ video, … ]                    // sorted by quality descending
};
```

### Video Record Fields

| field | type | meaning |
| --- | --- | --- |
| `id` | string | YouTube video ID, 11 chars |
| `title` | string | Video title (Shorts and noise stripped) |
| `channel` | string | Channel display name |
| `channelId` | string | Canonical YouTube Channel ID (`UC...`) |
| `channelHandle` | string | Channel handle (e.g. `@3blue1brown`) |
| `channelAvatar` | string | Channel circular profile image URL |
| `thumb` | string | `https://i.ytimg.com/vi/<id>/hqdefault.jpg` |
| `published` | string | ISO timestamp of publication |
| `views` | number | Public view count from RSS media statistics |
| `description` | string | Cleaned description snippet |
| `category` | string | Category name from Google Sheet |
| `categorySlug` | string | URL-safe slug for filtering (e.g. `coding-software-ai`) |
| `categoryIcon` | string | Clean category emoji/icon |
| `quality` | number | Combined log view count + recency score |

### Quality Scoring Formula

```
quality = 0.70 · log10(max(10, views)) + 0.30 · max(0, 1 - ageDays / 365)
```

- **Views Term**: Reflects proven community authority and reception.
- **Recency Term**: Freshness bonus decaying linearly over 1 year.
- **MMR Reranking**: Balances topical relevance against novelty on client side.

---

## The Channel Ingestion Pipeline

`pipeline/ingest.mjs`:
1. Reads `pipeline/channels_by_category.json` (570 channels from Google Sheets).
2. Resolves channel IDs, handles, and avatars into persistent cache `pipeline/channels_resolved.json`.
3. Fetches each channel's public XML feed (`https://www.youtube.com/feeds/videos.xml?channel_id=UC...`) with 6 parallel workers.
4. Filters out YouTube Shorts automatically (`#shorts` in title/desc or vertical endpoints).
5. Writes the complete uncapped catalog to `data/videos.js`.
