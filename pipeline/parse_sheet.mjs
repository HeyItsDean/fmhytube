import fs from "node:fs";

const csv = fs.readFileSync("pipeline/channels.csv", "utf8");

function parseCSV(text) {
  const lines = [];
  let row = [""];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '"') {
      if (inQuotes && next === '"') {
        row[row.length - 1] += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === "," && !inQuotes) {
      row.push("");
    } else if ((c === "\r" || c === "\n") && !inQuotes) {
      if (c === "\r" && next === "\n") i++;
      lines.push(row);
      row = [""];
    } else {
      row[row.length - 1] += c;
    }
  }
  if (row.length > 1 || row[0] !== "") lines.push(row);
  return lines;
}

const rows = parseCSV(csv);
const headers = rows[0].map((h) => h.trim());

const categories = {};
for (let col = 1; col < headers.length; col++) {
  const cat = headers[col];
  if (!cat) continue;
  categories[cat] = [];
  for (let r = 1; r < rows.length; r++) {
    const val = (rows[r][col] || "").trim();
    if (val && !categories[cat].includes(val)) {
      categories[cat].push(val);
    }
  }
}

let total = 0;
for (const [cat, list] of Object.entries(categories)) {
  console.log(`${cat}: ${list.length} channels (e.g. ${list.slice(0, 3).join(", ")})`);
  total += list.length;
}
console.log(`\nTotal channel entries: ${total}`);

fs.writeFileSync("pipeline/channels_by_category.json", JSON.stringify(categories, null, 2));
console.log("Saved pipeline/channels_by_category.json");
