const fs = require('fs');

function parseTimestampToSeconds(ts) { return null; }
function renderInlineMarkdown(text) {
  let s = (text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  s = s.replace(/\*\*([^\*]+)\*\*/g, '<strong class="obs-bold">$1</strong>');
  s = s.replace(/(^|[^\*])\*([^\*]+)\*/g, '$1<em class="obs-italic">$2</em>');
  return s;
}

function renderLineToHtml(rawText, idx) {
  const trimmed = (rawText || "").trim();
  if (!trimmed) {
    return `<div class="obs-line obs-empty" data-line-idx="${idx}"><br></div>`;
  }
  let m = rawText.match(/^(#)\s+(.*)$/);
  if (m) {
    return `<div class="obs-line obs-h1" data-line-idx="${idx}"><span class="obs-h-text">${renderInlineMarkdown(m[2])}</span></div>`;
  }
  m = rawText.match(/^(##)\s+(.*)$/);
  if (m) {
    return `<div class="obs-line obs-h2" data-line-idx="${idx}"><span class="obs-h-text">${renderInlineMarkdown(m[2])}</span></div>`;
  }
  m = rawText.match(/^([-*])\s+(.*)$/);
  if (m) {
    return `<div class="obs-line obs-bullet" data-line-idx="${idx}"><span class="obs-bullet-widget">•</span><span class="obs-bullet-text">${renderInlineMarkdown(m[2])}</span></div>`;
  }
  return `<div class="obs-line obs-p" data-line-idx="${idx}">${renderInlineMarkdown(rawText)}</div>`;
}

console.log('Line 0 (# test):', renderLineToHtml('# test', 0));
console.log('Line 1 (- test):', renderLineToHtml('- test', 1));
console.log('Line 2 (**test**):', renderLineToHtml('**test**', 2));
console.log('Line 3 (## test):', renderLineToHtml('## test', 3));
console.log('Line 4 (*italic*):', renderLineToHtml('*italic*', 4));
