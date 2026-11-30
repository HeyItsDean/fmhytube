function esc(str) {
  return (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function parseTimestampToSeconds(ts) {
  if (!ts) return null;
  const parts = ts.trim().split(":").map(Number);
  if (parts.some(isNaN)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function parseInlines(str) {
  let s = esc(str);

  // Timestamps [mm:ss] or @mm:ss
  s = s.replace(/(?:\[|@)(\d{1,2}:\d{2}(?::\d{2})?)(?:\])?/g, (match, ts) => {
    const sec = parseTimestampToSeconds(ts);
    if (sec !== null) {
      return `<button type="button" class="obs-ts-badge" data-seek="${sec}" title="Seek video to ${ts}"><svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg> <span>${ts}</span></button>`;
    }
    return match;
  });

  // Code: `code`
  s = s.replace(/`([^`]+)`/g, '<code class="obs-code">$1</code>');

  // Bold+Italic: ***text***
  s = s.replace(/\*\*\*([^\*]+)\*\*\*/g, '<strong class="obs-bold"><em class="obs-italic">$1</em></strong>');

  // Bold: **text** or __text__
  s = s.replace(/\*\*([^\*]+)\*\*/g, '<strong class="obs-bold">$1</strong>');
  s = s.replace(/__([^_]+)__/g, '<strong class="obs-bold">$1</strong>');

  // Italic: *text* or _text_
  s = s.replace(/(^|[^\*])\*([^\*]+)\*/g, '$1<em class="obs-italic">$2</em>');
  s = s.replace(/(^|[^_])_([^_]+)_/g, '$1<em class="obs-italic">$2</em>');

  // Strikethrough: ~~text~~
  s = s.replace(/~~([^~]+)~~/g, '<del class="obs-del">$1</del>');

  // Links: [title](url)
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s\)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="obs-link">$1 ↗</a>');

  return s;
}

function renderMarkdownToHtml(md) {
  if (!md || !md.trim()) {
    return `<div class="scratchpad-empty-hint"><p>No study notes yet.</p><p style="margin-top:6px; font-size:12px; opacity:0.8;">Click to start writing Markdown, or use <strong>+ Timestamp</strong> to mark moments.</p></div>`;
  }

  // Protect code blocks
  const codeBlocks = [];
  let text = md.replace(/```([a-z0-9_-]*)\n([\s\S]*?)```/gi, (match, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre class="scratch-code-block" data-lang="${esc(lang)}"><code>${esc(code.trim())}</code></pre>`);
    return `___CODE_BLOCK_${idx}___`;
  });

  const lines = text.split(/\r?\n/);
  const out = [];
  let inUl = false;
  let inOl = false;

  function closeLists() {
    if (inUl) { out.push("</ul>"); inUl = false; }
    if (inOl) { out.push("</ol>"); inOl = false; }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.includes("___CODE_BLOCK_")) {
      closeLists();
      out.push(line);
      continue;
    }

    if (/^(---|___|\*\*\*)\s*$/.test(line.trim())) {
      closeLists();
      out.push('<hr class="scratch-hr">');
      continue;
    }

    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      closeLists();
      const level = hMatch[1].length;
      out.push(`<div class="obs-line obs-h${level}" data-line="${i}"><span class="obs-h-text">${parseInlines(hMatch[2])}</span></div>`);
      continue;
    }

    const bqMatch = line.match(/^>\s?(.*)$/);
    if (bqMatch) {
      closeLists();
      out.push(`<blockquote class="obs-line obs-quote" data-line="${i}"><span class="obs-quote-text">${parseInlines(bqMatch[1])}</span></blockquote>`);
      continue;
    }

    // Checklist item: - [ ] or - [x]
    const taskMatch = line.match(/^[-*]\s+\[([ xX])\]\s*(.*)$/);
    if (taskMatch) {
      closeLists();
      const checked = taskMatch[1].toLowerCase() === "x";
      const content = parseInlines(taskMatch[2]);
      out.push(`<div class="obs-line obs-task ${checked ? "obs-done" : ""}" data-line="${i}"><input type="checkbox" class="obs-checkbox-widget" data-line="${i}" ${checked ? "checked" : ""} title="${checked ? "Mark incomplete" : "Mark done"}"><span class="obs-task-text ${checked ? "completed" : ""}">${content}</span></div>`);
      continue;
    }

    const ulMatch = line.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (inOl) { out.push("</ol>"); inOl = false; }
      if (!inUl) { out.push('<ul class="obs-ul">'); inUl = true; }
      out.push(`<li class="obs-li" data-line="${i}"><span class="obs-bullet-widget">•</span> <span class="obs-bullet-text">${parseInlines(ulMatch[1])}</span></li>`);
      continue;
    }

    const olMatch = line.match(/^(\d+)\.\s+(.+)$/);
    if (olMatch) {
      if (inUl) { out.push("</ul>"); inUl = false; }
      if (!inOl) { out.push('<ol class="obs-ol">'); inOl = true; }
      out.push(`<li class="obs-li" data-line="${i}"><span class="obs-num-widget">${olMatch[1]}.</span> ${parseInlines(olMatch[2])}</li>`);
      continue;
    }

    if (!line.trim()) {
      closeLists();
      out.push('<div class="obs-line obs-empty"><br></div>');
      continue;
    }

    closeLists();
    out.push(`<div class="obs-line obs-p" data-line="${i}">${parseInlines(line)}</div>`);
  }

  closeLists();

  let html = out.join("\n");
  html = html.replace(/___CODE_BLOCK_(\d+)___/g, (_, idx) => codeBlocks[Number(idx)] || "");
  return html;
}

const testInput = `# test

- test
**test**

## test

*italic*
- [ ] Read chapter 1
- [x] Watched intro [02:15]
`;

console.log(renderMarkdownToHtml(testInput));
