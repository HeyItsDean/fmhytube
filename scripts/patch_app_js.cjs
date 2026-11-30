const fs = require('fs');

const appPath = 'd:/My Projects/heaLTUBE/js/app.js';
let app = fs.readFileSync(appPath, 'utf8');

const startMarker = '  // Markdown & Live Preview Engine (Symbols NEVER eaten)';
const endMarker = '    if (btnDeleteNotes) {\n      btnDeleteNotes.addEventListener("click", () => {\n        if (currentWatchVideo) deleteNote(currentWatchVideo.id);\n      });\n    }\n  }';

const startIdx = app.indexOf(startMarker);
const endIdx = app.indexOf(endMarker);

if (startIdx === -1 || endIdx === -1) {
  console.error('Could not find markers:', { startIdx, endIdx });
  process.exit(1);
}

const replacement = `  // ==========================================================================
  // Markdown & Live Preview Engine (Obsidian Style WYSIWYG & Tracking)
  // ==========================================================================
  let playerCurrentSeconds = 0;
  let lastProgressSaveTime = 0;
  let saveDebounceTimer = null;
  let currentNotesMarkdown = "";
  let obsidianMode = "live"; // "live" | "source"

  window.addEventListener("message", (event) => {
    try {
      const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      if (data && data.event === "infoDelivery" && data.info) {
        if (typeof data.info.currentTime === "number") {
          playerCurrentSeconds = Math.floor(data.info.currentTime);

          // Feature 1: Continuously track video progress
          if (currentWatchVideo && currentWatchVideo.id && playerCurrentSeconds >= 5) {
            const now = Date.now();
            if (now - lastProgressSaveTime > 4000) {
              lastProgressSaveTime = now;
              const dur = currentWatchVideo.duration || (data.info.duration ? Math.floor(data.info.duration) : 0);
              state.progress = state.progress || {};
              if (dur > 0 && playerCurrentSeconds / dur >= 0.95) {
                delete state.progress[currentWatchVideo.id];
              } else {
                state.progress[currentWatchVideo.id] = {
                  id: currentWatchVideo.id,
                  title: currentWatchVideo.title || "Curated Video",
                  channel: currentWatchVideo.channel || "Curated Channel",
                  thumb: currentWatchVideo.thumb || \`https://i.ytimg.com/vi/\${encodeURIComponent(currentWatchVideo.id)}/hqdefault.jpg\`,
                  duration: dur,
                  seconds: playerCurrentSeconds,
                  updatedAt: now,
                };
              }
              saveState();
            }
          }
        }
      }
    } catch {}
  });

  function parseTimestampToSeconds(ts) {
    if (!ts) return null;
    const parts = ts.trim().split(":").map(Number);
    if (parts.some(isNaN)) return null;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return null;
  }

  function formatTimestamp(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const remSec = s % 60;
    if (h > 0) {
      return \`\${h}:\${String(m).padStart(2, "0")}:\${String(remSec).padStart(2, "0")}\`;
    }
    return \`\${String(m).padStart(2, "0")}:\${String(remSec).padStart(2, "0")}\`;
  }

  function seekPlayerTo(seconds) {
    const iframe = document.getElementById("player-iframe");
    if (!iframe || !iframe.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(
        JSON.stringify({
          event: "command",
          func: "seekTo",
          args: [seconds, true],
        }),
        "*"
      );
      iframe.contentWindow.postMessage(
        JSON.stringify({
          event: "command",
          func: "playVideo",
          args: [],
        }),
        "*"
      );
      showToast(\`Jumped to \${formatTimestamp(seconds)}\`);
    } catch {}
  }

  function parseInlines(str) {
    let s = esc(str);

    // Timestamps [mm:ss] or @mm:ss -> Clickable seek button
    s = s.replace(/(?:\[|@)(\\d{1,2}:\\d{2}(?::\\d{2})?)(?:\\])?/g, (match, ts) => {
      const sec = parseTimestampToSeconds(ts);
      if (sec !== null) {
        return \`<button type="button" class="obs-ts-badge" data-seek="\${sec}" title="Seek video to \${ts}"><svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg> <span>\${ts}</span></button>\`;
      }
      return match;
    });

    // Inline code: \`code\`
    s = s.replace(/\`([^\`]+)\`/g, '<code class="obs-code">$1</code>');

    // Bold + Italic: ***text***
    s = s.replace(/\\*\\*\\*([^\\*]+)\\*\\*\\*/g, '<strong class="obs-bold"><em class="obs-italic">$1</em></strong>');

    // Bold: **text** or __text__
    s = s.replace(/\\*\\*([^\\*]+)\\*\\*/g, '<strong class="obs-bold">$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong class="obs-bold">$1</strong>');

    // Italic: *text* or _text_
    s = s.replace(/(^|[^\\*])\\*([^\\*]+)\\*/g, '$1<em class="obs-italic">$2</em>');
    s = s.replace(/(^|[^_])_([^_]+)_/g, '$1<em class="obs-italic">$2</em>');

    // Strikethrough: ~~text~~
    s = s.replace(/~~([^~]+)~~/g, '<del class="obs-del">$1</del>');

    // Links: [title](url)
    s = s.replace(
      /\\[([^\\]]+)\\]\\((https?:\\/\\/[^\\s\\)]+)\\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer" class="obs-link">$1 ↗</a>'
    );

    return s;
  }

  // True Obsidian Markdown Renderer: transforms raw Markdown into clean, rich HTML
  function renderMarkdownToHtml(md) {
    if (!md || !md.trim()) {
      return '<div class="scratchpad-empty-hint"><p>No study notes yet.</p><p style="margin-top:6px; font-size:12px; opacity:0.8;">Click anywhere to start writing Markdown, or use <strong>+ Timestamp</strong> to mark moments.</p></div>';
    }

    // Protect code blocks
    const codeBlocks = [];
    let text = md.replace(/\`\`\`([a-z0-9_-]*)\\n([\\s\\S]*?)\`\`\`/gi, (match, lang, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push(
        \`<pre class="scratch-code-block" data-lang="\${esc(lang)}"><code>\${esc(code.trim())}</code></pre>\`
      );
      return \`___CODE_BLOCK_\${idx}___\`;
    });

    const lines = text.split(/\\r?\\n/);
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

      if (/^(---|___|\\*\\*\\*)\\s*$/.test(line.trim())) {
        closeLists();
        out.push('<hr class="scratch-hr">');
        continue;
      }

      const hMatch = line.match(/^(#{1,4})\\s+(.+)$/);
      if (hMatch) {
        closeLists();
        const level = hMatch[1].length;
        out.push(\`<div class="obs-line obs-h\${level}" data-line="\${i}"><span class="obs-h-text">\${parseInlines(hMatch[2])}</span></div>\`);
        continue;
      }

      const bqMatch = line.match(/^>\\s?(.*)$/);
      if (bqMatch) {
        closeLists();
        out.push(\`<blockquote class="obs-line obs-quote" data-line="\${i}"><span class="obs-quote-text">\${parseInlines(bqMatch[1])}</span></blockquote>\`);
        continue;
      }

      // Checklist item: - [ ] or - [x]
      const taskMatch = line.match(/^[-*]\\s+\\[([ xX])\\]\\s*(.*)$/);
      if (taskMatch) {
        closeLists();
        const checked = taskMatch[1].toLowerCase() === "x";
        const content = parseInlines(taskMatch[2]);
        out.push(
          \`<div class="obs-line obs-task \${checked ? "obs-done" : ""}" data-line="\${i}"><input type="checkbox" class="obs-checkbox-widget" data-line="\${i}" \${checked ? "checked" : ""} title="\${checked ? "Mark incomplete" : "Mark done"}"><span class="obs-task-text \${checked ? "completed" : ""}">\${content}</span></div>\`
        );
        continue;
      }

      const ulMatch = line.match(/^[-*]\\s+(.+)$/);
      if (ulMatch) {
        if (inOl) { out.push("</ol>"); inOl = false; }
        if (!inUl) { out.push('<ul class="obs-ul">'); inUl = true; }
        out.push(\`<li class="obs-li" data-line="\${i}"><span class="obs-bullet-widget">•</span> <span class="obs-bullet-text">\${parseInlines(ulMatch[1])}</span></li>\`);
        continue;
      }

      const olMatch = line.match(/^(\\d+)\\.\\s+(.+)$/);
      if (olMatch) {
        if (inUl) { out.push("</ul>"); inUl = false; }
        if (!inOl) { out.push('<ol class="obs-ol">'); inOl = true; }
        out.push(\`<li class="obs-li" data-line="\${i}"><span class="obs-num-widget">\${olMatch[1]}.</span> \${parseInlines(olMatch[2])}</li>\`);
        continue;
      }

      if (!line.trim()) {
        closeLists();
        out.push('<div class="obs-line obs-empty"><br></div>');
        continue;
      }

      closeLists();
      out.push(\`<div class="obs-line obs-p" data-line="\${i}">\${parseInlines(line)}</div>\`);
    }

    closeLists();

    let html = out.join("\\n");
    html = html.replace(/___CODE_BLOCK_(\\d+)___/g, (_, idx) => codeBlocks[Number(idx)] || "");
    return html;
  }

  function setObsidianMode(mode) {
    obsidianMode = mode;
    state.obsidianMode = mode;
    saveState();

    if (mode === "source") {
      if (scratchpadLiveCanvas) scratchpadLiveCanvas.style.display = "none";
      if (scratchpadSourceArea) {
        scratchpadSourceArea.style.display = "block";
        scratchpadSourceArea.value = currentNotesMarkdown;
        scratchpadSourceArea.focus();
      }
      if (spModeLabel) spModeLabel.textContent = "Live Preview";
      if (btnSpToggleMode) {
        btnSpToggleMode.title = "Switch to Obsidian Live Preview (Ctrl+E)";
        btnSpToggleMode.classList.add("active");
      }
    } else {
      if (scratchpadSourceArea && scratchpadSourceArea.style.display !== "none") {
        currentNotesMarkdown = scratchpadSourceArea.value;
        scratchpadSourceArea.style.display = "none";
      }
      if (scratchpadLiveCanvas) {
        scratchpadLiveCanvas.style.display = "block";
        scratchpadLiveCanvas.innerHTML = renderMarkdownToHtml(currentNotesMarkdown);
      }
      if (spModeLabel) spModeLabel.textContent = "Edit Notes";
      if (btnSpToggleMode) {
        btnSpToggleMode.title = "Switch to Markdown Editor (Ctrl+E)";
        btnSpToggleMode.classList.remove("active");
      }
    }
    updateWordCount(currentNotesMarkdown);
  }

  function toggleObsidianMode() {
    setObsidianMode(obsidianMode === "live" ? "source" : "live");
  }

  function applyObsidianFormatting(action) {
    if (obsidianMode === "live") {
      setObsidianMode("source");
    }

    if (!scratchpadSourceArea) return;
    const ta = scratchpadSourceArea;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = ta.value;
    const selected = val.slice(start, end);
    let replacement = "";
    let offset = 0;
    let len = 0;

    switch (action) {
      case "bold":
        replacement = selected ? \`**\${selected}**\` : "**bold**";
        offset = 2;
        len = selected ? selected.length : 4;
        break;
      case "italic":
        replacement = selected ? \`*\${selected}*\` : "*italic*";
        offset = 1;
        len = selected ? selected.length : 6;
        break;
      case "h1": {
        const prefix = start === 0 || val[start - 1] === "\\n" ? "" : "\\n";
        replacement = \`\${prefix}# \${selected || "Heading"}\\n\`;
        offset = prefix.length + 2;
        len = (selected || "Heading").length;
        break;
      }
      case "h2": {
        const prefix = start === 0 || val[start - 1] === "\\n" ? "" : "\\n";
        replacement = \`\${prefix}## \${selected || "Section"}\\n\`;
        offset = prefix.length + 3;
        len = (selected || "Section").length;
        break;
      }
      case "task": {
        const prefix = start === 0 || val[start - 1] === "\\n" ? "" : "\\n";
        replacement = \`\${prefix}- [ ] \${selected || "Task"}\\n\`;
        offset = prefix.length + 6;
        len = (selected || "Task").length;
        break;
      }
      case "bullet": {
        const prefix = start === 0 || val[start - 1] === "\\n" ? "" : "\\n";
        replacement = \`\${prefix}- \${selected || "Item"}\\n\`;
        offset = prefix.length + 2;
        len = (selected || "Item").length;
        break;
      }
      case "quote": {
        const prefix = start === 0 || val[start - 1] === "\\n" ? "" : "\\n";
        replacement = \`\${prefix}> \${selected || "Quote"}\\n\`;
        offset = prefix.length + 2;
        len = (selected || "Quote").length;
        break;
      }
      case "code":
        replacement = selected ? "\\n\`\`\`\\n" + selected + "\\n\`\`\`\\n" : "\`code\`";
        offset = 1;
        len = selected ? selected.length : 4;
        break;
    }

    if (replacement) {
      ta.focus();
      ta.setRangeText(replacement, start, end, "select");
      ta.setSelectionRange(start + offset, start + offset + len);
      currentNotesMarkdown = ta.value;
      saveCurrentNotes();
    }
  }

  function insertTimestampAtCursor() {
    let timeSec = playerCurrentSeconds;
    if (!timeSec && videoPlaybackStartTime) {
      timeSec = Math.floor((Date.now() - videoPlaybackStartTime) / 1000);
    }
    const timeStr = formatTimestamp(timeSec);
    const insertText = \`[\${timeStr}] \`;

    if (obsidianMode === "source" && scratchpadSourceArea) {
      const pos = scratchpadSourceArea.selectionStart;
      scratchpadSourceArea.focus();
      scratchpadSourceArea.setRangeText(insertText, pos, scratchpadSourceArea.selectionEnd, "end");
      currentNotesMarkdown = scratchpadSourceArea.value;
      saveCurrentNotes();
      showToast(\`Inserted timestamp \${timeStr}\`);
      return;
    }

    const prefix = currentNotesMarkdown && !currentNotesMarkdown.endsWith("\\n") ? "\\n" : "";
    currentNotesMarkdown = (currentNotesMarkdown || "") + prefix + insertText;
    if (scratchpadSourceArea) scratchpadSourceArea.value = currentNotesMarkdown;
    if (scratchpadLiveCanvas) scratchpadLiveCanvas.innerHTML = renderMarkdownToHtml(currentNotesMarkdown);
    saveCurrentNotes();
    showToast(\`Inserted timestamp \${timeStr}\`);
  }

  function loadScratchpadForVideo(v) {
    playerCurrentSeconds = 0;
    const existing = state.notes && state.notes[v.id];
    currentNotesMarkdown = typeof existing === "string" ? existing : existing?.text || "";

    updateWordCount(currentNotesMarkdown);
    if (scratchpadSaveStatus) {
      scratchpadSaveStatus.textContent = currentNotesMarkdown.trim() ? "Saved" : "";
      scratchpadSaveStatus.classList.remove("saving");
    }
    if (notesIndicator) notesIndicator.hidden = !currentNotesMarkdown.trim();

    const mode = state.obsidianMode || "live";
    setObsidianMode(mode);
  }

  function saveCurrentNotes() {
    if (!currentWatchVideo) return;
    if (!state.notes) state.notes = {};

    const text = currentNotesMarkdown;
    if (text.trim().length > 0) {
      state.notes[currentWatchVideo.id] = {
        text,
        updatedAt: Date.now(),
        title: currentWatchVideo.title,
        channel: currentWatchVideo.channel,
        thumb: currentWatchVideo.thumb,
        category: currentWatchVideo.category,
      };
    } else {
      delete state.notes[currentWatchVideo.id];
    }

    saveState();
    if (scratchpadSaveStatus) {
      scratchpadSaveStatus.textContent = "Saved";
      scratchpadSaveStatus.classList.remove("saving");
    }
    if (notesIndicator) notesIndicator.hidden = !text.trim();
    updateWordCount(text);
    updateStudiedBadge();
  }

  function deleteNote(id) {
    if (!confirm("Are you sure you want to clear your study notes for this video?")) return;
    if (state.notes && state.notes[id]) {
      delete state.notes[id];
      saveState();
      updateStudiedBadge();
      currentNotesMarkdown = "";
      if (scratchpadSourceArea) scratchpadSourceArea.value = "";
      if (scratchpadLiveCanvas) scratchpadLiveCanvas.innerHTML = renderMarkdownToHtml("");
      if (scratchpadSaveStatus) scratchpadSaveStatus.textContent = "";
      if (notesIndicator) notesIndicator.hidden = true;
      updateWordCount("");
      showToast("Notes cleared");
      if (window.location.hash.startsWith("#/studied")) {
        renderStudiedFeed();
      }
    }
  }

  function exportNotes() {
    if (!currentWatchVideo) return;
    if (scratchpadSourceArea && scratchpadSourceArea.style.display !== "none") {
      currentNotesMarkdown = scratchpadSourceArea.value;
    }
    const content = currentNotesMarkdown.trim();
    if (!content) {
      showToast("No notes to export yet.");
      return;
    }
    const safeTitle = (currentWatchVideo.title || "study-notes")
      .replace(/[\\\\/:*?"<>|]/g, "")
      .replace(/\\s+/g, " ")
      .trim();
    const filename = \`\${safeTitle}.md\`;
    const md = \`# Study Notes: \${currentWatchVideo.title}
- **Channel**: \${currentWatchVideo.channel}
- **Category**: \${currentWatchVideo.category || "General"}
- **URL**: https://tube.suntown.town/#/v/\${currentWatchVideo.id}
- **Date**: \${new Date().toLocaleDateString()}

---

\${content}
\`;
    // 1. Copy to clipboard
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(md).catch(() => {});
    }

    // 2. Download as .md file for Obsidian vaults
    try {
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("Downloaded .md note & copied to clipboard!");
    } catch {
      showToast("Notes copied to clipboard as Markdown!");
    }
  }

  // Feature 3: Share video with current timestamp deep link
  async function shareCurrentVideo() {
    if (!currentWatchVideo) return;
    const v = currentWatchVideo;
    let shareUrl = \`\${window.location.origin}/#/v/\${encodeURIComponent(v.id)}\`;
    let toastMsg = "Video link copied to clipboard!";

    if (playerCurrentSeconds >= 10) {
      shareUrl += \`?t=\${Math.floor(playerCurrentSeconds)}\`;
      toastMsg = \`Video link copied at \${formatTimestamp(playerCurrentSeconds)}!\`;
    }

    const shareData = {
      title: v.title ? \`\${v.title} — suntube\` : "suntube Video",
      text: \`Watch "\${v.title}" on suntube\`,
      url: shareUrl,
    };

    // 1. Native Web Share API
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        showToast("Shared successfully!");
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }

    // 2. Clipboard API
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast(toastMsg);
        return;
      } catch {}
    }

    // 3. Fallback textarea copy
    try {
      const ta = document.createElement("textarea");
      ta.value = shareUrl;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) {
        showToast(toastMsg);
        return;
      }
    } catch {}

    window.prompt("Copy video link:", shareUrl);
  }

  function setupStudioScratchpad() {
    if (!tabBtnScratchpad || !tabBtnRelated) return;

    tabBtnScratchpad.addEventListener("click", () => switchStudioTab("scratchpad"));
    tabBtnRelated.addEventListener("click", () => switchStudioTab("related"));

    // Mode Toggle (Live Preview <-> Edit Mode)
    if (btnSpToggleMode) {
      btnSpToggleMode.addEventListener("click", () => toggleObsidianMode());
    }

    // Formatting Toolbar
    if (scratchpadToolbar) {
      scratchpadToolbar.addEventListener("click", (e) => {
        const btn = e.target.closest(".tb-btn[data-action]");
        if (btn) {
          const action = btn.getAttribute("data-action");
          if (action) applyObsidianFormatting(action);
        }
      });
    }

    // Live Canvas Interaction (Checkboxes & Timestamps & Click to edit)
    if (scratchpadLiveCanvas) {
      scratchpadLiveCanvas.addEventListener("click", (e) => {
        // Timestamp badge click -> seek player
        const tsBtn = e.target.closest(".obs-ts-badge");
        if (tsBtn) {
          e.preventDefault();
          e.stopPropagation();
          const sec = Number(tsBtn.getAttribute("data-seek"));
          if (!isNaN(sec)) {
            seekPlayerTo(sec);
          }
          return;
        }

        // Interactive Checklist click -> toggle - [ ] <-> - [x]
        const checkWidget = e.target.closest(".obs-checkbox-widget");
        if (checkWidget) {
          e.stopPropagation();
          const lineNum = Number(checkWidget.getAttribute("data-line"));
          const lines = currentNotesMarkdown.split(/\\r?\\n/);
          if (!isNaN(lineNum) && lineNum >= 0 && lineNum < lines.length) {
            const raw = lines[lineNum];
            if (/^([-*]\\s+\\[) \\]/.test(raw)) {
              lines[lineNum] = raw.replace(/^([-*]\\s+\\[) \\]/, "$1x]");
            } else if (/^([-*]\\s+\\[)[xX]\\]/.test(raw)) {
              lines[lineNum] = raw.replace(/^([-*]\\s+\\[)[xX]\\]/, "$1 ]");
            }
            currentNotesMarkdown = lines.join("\\n");
            if (scratchpadSourceArea) scratchpadSourceArea.value = currentNotesMarkdown;
            scratchpadLiveCanvas.innerHTML = renderMarkdownToHtml(currentNotesMarkdown);
            saveCurrentNotes();
          }
          return;
        }

        // Clicking on note content or background -> switch into Edit mode
        setObsidianMode("source");
      });
    }

    // Source Area Event Listeners
    if (scratchpadSourceArea) {
      scratchpadSourceArea.addEventListener("input", () => {
        if (scratchpadSaveStatus) {
          scratchpadSaveStatus.textContent = "Saving...";
          scratchpadSaveStatus.classList.add("saving");
        }
        currentNotesMarkdown = scratchpadSourceArea.value;
        updateWordCount(currentNotesMarkdown);
        clearTimeout(saveDebounceTimer);
        saveDebounceTimer = setTimeout(() => {
          saveCurrentNotes();
        }, 500);
      });

      scratchpadSourceArea.addEventListener("keydown", (e) => {
        // Hotkey: Ctrl+E to toggle Live Preview
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "e") {
          e.preventDefault();
          toggleObsidianMode();
          return;
        }

        // Hotkey: Ctrl+B Bold
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
          e.preventDefault();
          applyObsidianFormatting("bold");
          return;
        }

        // Hotkey: Ctrl+I Italic
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "i") {
          e.preventDefault();
          applyObsidianFormatting("italic");
          return;
        }

        // Tab: 2-space indentation
        if (e.key === "Tab") {
          e.preventDefault();
          const start = scratchpadSourceArea.selectionStart;
          const end = scratchpadSourceArea.selectionEnd;
          scratchpadSourceArea.setRangeText("  ", start, end, "end");
          currentNotesMarkdown = scratchpadSourceArea.value;
          saveCurrentNotes();
          return;
        }

        // Enter: continue checklist or list item
        if (e.key === "Enter") {
          const ta = scratchpadSourceArea;
          const pos = ta.selectionStart;
          const val = ta.value;
          const prevLineStart = val.lastIndexOf("\\n", pos - 1) + 1;
          const currentLine = val.slice(prevLineStart, pos);

          // Checklist continuation: - [ ]
          if (/^[-*]\\s+\\[ \\]\\s*/.test(currentLine)) {
            if (currentLine.trim() === "- [ ]" || currentLine.trim() === "* [ ]") {
              e.preventDefault();
              ta.setRangeText("", prevLineStart, pos, "end");
              currentNotesMarkdown = ta.value;
              saveCurrentNotes();
              return;
            }
            e.preventDefault();
            ta.setRangeText("\\n- [ ] ", pos, pos, "end");
            currentNotesMarkdown = ta.value;
            saveCurrentNotes();
            return;
          }

          // Bullet continuation: - or *
          if (/^[-*]\\s+/.test(currentLine)) {
            if (currentLine.trim() === "-" || currentLine.trim() === "*") {
              e.preventDefault();
              ta.setRangeText("", prevLineStart, pos, "end");
              currentNotesMarkdown = ta.value;
              saveCurrentNotes();
              return;
            }
            e.preventDefault();
            ta.setRangeText("\\n- ", pos, pos, "end");
            currentNotesMarkdown = ta.value;
            saveCurrentNotes();
            return;
          }
        }
      });
    }

    if (btnInsertTimestamp) {
      btnInsertTimestamp.addEventListener("click", () => insertTimestampAtCursor());
    }

    if (btnExportNotes) {
      btnExportNotes.addEventListener("click", () => exportNotes());
    }

    if (btnDeleteNotes) {
      btnDeleteNotes.addEventListener("click", () => {
        if (currentWatchVideo) deleteNote(currentWatchVideo.id);
      });
    }
  }`;

app = app.slice(0, startIdx) + replacement + app.slice(endIdx + endMarker.length);
fs.writeFileSync(appPath, app);
console.log('Successfully patched app.js scratchpad engine!');
