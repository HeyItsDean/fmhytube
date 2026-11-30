const fs = require('fs');

function esc(str) {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function parseInlines(str) {
  let s = esc(str);
  s = s.replace(/(?:\[|@)(\d{1,2}:\d{2}(?::\d{2})?)(?:\])?/g, (match, ts) => {
    return `<button type="button" class="obs-ts-badge" data-ts="${ts}"><svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg> <span>${ts}</span></button>`;
  });
  s = s.replace(/`([^`]+)`/g, '<code class="obs-code">$1</code>');
  s = s.replace(/\*\*\*([^\*]+)\*\*\*/g, '<strong class="obs-bold"><em class="obs-italic">$1</em></strong>');
  s = s.replace(/\*\*([^\*]+)\*\*/g, '<strong class="obs-bold">$1</strong>');
  s = s.replace(/(^|[^\*])\*([^\*]+)\*/g, '$1<em class="obs-italic">$2</em>');
  s = s.replace(/~~([^~]+)~~/g, '<del class="obs-del">$1</del>');
  return s;
}

function renderMarkdownToHtml(md) {
  if (!md || !md.trim()) {
    return `<div class="obs-line obs-p"><br></div>`;
  }
  const lines = md.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      out.push(`<div class="obs-line obs-h${hMatch[1].length}" data-type="h${hMatch[1].length}"><span class="obs-content">${parseInlines(hMatch[2])}</span></div>`);
      continue;
    }
    const taskMatch = line.match(/^[-*]\s+\[([ xX])\]\s*(.*)$/);
    if (taskMatch) {
      const checked = taskMatch[1].toLowerCase() === 'x';
      out.push(`<div class="obs-line obs-task" data-type="task"><input type="checkbox" class="obs-checkbox-widget" ${checked ? 'checked' : ''} /><span class="obs-content ${checked ? 'obs-checked' : ''}">${parseInlines(taskMatch[2])}</span></div>`);
      continue;
    }
    const liMatch = line.match(/^[-*]\s+(.+)$/);
    if (liMatch) {
      out.push(`<div class="obs-line obs-li" data-type="li"><span class="obs-bullet">•</span> <span class="obs-content">${parseInlines(liMatch[1])}</span></div>`);
      continue;
    }
    const bqMatch = line.match(/^>\s?(.*)$/);
    if (bqMatch) {
      out.push(`<div class="obs-line obs-quote" data-type="quote"><span class="obs-content">${parseInlines(bqMatch[1])}</span></div>`);
      continue;
    }
    if (!line.trim()) {
      out.push(`<div class="obs-line obs-empty" data-type="p"><br></div>`);
      continue;
    }
    out.push(`<div class="obs-line obs-p" data-type="p"><span class="obs-content">${parseInlines(line)}</span></div>`);
  }
  return out.join('\n');
}

// In-browser DOM to Markdown serializer
function serializeDomNode(node) {
  if (!node) return "";
  if (node.nodeType === 3) { // TEXT_NODE
    return node.nodeValue || "";
  }
  if (node.nodeType !== 1) return ""; // ELEMENT_NODE only

  const tag = node.tagName.toUpperCase();
  const cls = node.className || "";

  // Timestamp badge button
  if (tag === "BUTTON" && cls.includes("obs-ts-badge")) {
    const ts = node.getAttribute("data-ts") || node.textContent.trim();
    return `[${ts}]`;
  }

  // Bullet bullet symbol or checkbox widget
  if (cls.includes("obs-bullet") || tag === "INPUT") {
    return "";
  }

  // Inline styling tags
  if (tag === "STRONG" || tag === "B" || cls.includes("obs-bold")) {
    return `**${serializeChildren(node)}**`;
  }
  if (tag === "EM" || tag === "I" || cls.includes("obs-italic")) {
    return `*${serializeChildren(node)}*`;
  }
  if (tag === "DEL" || tag === "S" || cls.includes("obs-del")) {
    return `~~${serializeChildren(node)}~~`;
  }
  if (tag === "CODE" || cls.includes("obs-code")) {
    return `\`${serializeChildren(node)}\``;
  }
  if (tag === "A") {
    const href = node.getAttribute("href") || "";
    return `[${serializeChildren(node)}](${href})`;
  }
  if (tag === "BR") {
    return "\n";
  }

  // Block line items
  if (cls.includes("obs-line")) {
    const type = node.getAttribute("data-type") || "";
    let content = "";
    const contentSpan = node.querySelector(".obs-content");
    if (contentSpan) {
      content = serializeChildren(contentSpan);
    } else {
      content = serializeChildren(node);
    }

    if (type === "h1" || cls.includes("obs-h1")) return `# ${content.trim()}`;
    if (type === "h2" || cls.includes("obs-h2")) return `## ${content.trim()}`;
    if (type === "h3" || cls.includes("obs-h3")) return `### ${content.trim()}`;
    if (type === "li" || cls.includes("obs-li")) return `- ${content.trim()}`;
    if (type === "task" || cls.includes("obs-task")) {
      const isChecked = node.querySelector(".obs-checkbox-widget")?.checked;
      return `- [${isChecked ? "x" : " "}] ${content.trim()}`;
    }
    if (type === "quote" || cls.includes("obs-quote")) return `> ${content.trim()}`;
    return content;
  }

  return serializeChildren(node);
}

function serializeChildren(node) {
  let text = "";
  for (let child of node.childNodes) {
    text += serializeDomNode(child);
  }
  return text;
}

function serializeLiveCanvasToMarkdown(canvasEl) {
  const lines = [];
  const lineEls = canvasEl.querySelectorAll(".obs-line");
  if (lineEls.length > 0) {
    lineEls.forEach((el) => {
      lines.push(serializeDomNode(el));
    });
  } else {
    // Plain text or unformatted nodes
    return canvasEl.innerText.replace(/\r\n/g, "\n");
  }
  return lines.join("\n");
}

console.log('Serializer logic defined successfully');
