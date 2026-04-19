const fs = require("fs/promises");
const path = require("path");
const { parse } = require("csv-parse/sync");

/** Display order for rank sections (shared with layoutBuilder). */
const VALID_RANK_ORDER = ["S", "A", "B", "C", "L", "START"];
const VALID_RANKS = new Set(VALID_RANK_ORDER);

function normalizeRank(input) {
  if (input == null) return null;
  const value = String(input).trim().toUpperCase();
  return VALID_RANKS.has(value) ? value : null;
}

/** Legacy: id,title,rank,num,change — New: id,package,name,num,RANK,change */
function resolveTitle(row) {
  const title = String(row.title ?? "").trim();
  if (title) return title;
  const name = String(row.name ?? "").trim();
  if (name) return name;
  return String(row.package ?? "").trim();
}

function resolveRankColumn(row) {
  return row.rank ?? row.RANK ?? row.Rank;
}

function sanitizeNum(input) {
  const n = Number.parseInt(String(input ?? "").trim(), 10);
  if (Number.isNaN(n) || n < 0) return null;
  return n;
}

function sanitizeChange(input) {
  const raw = String(input ?? "").trim();
  if (raw === "1") return 1;
  if (raw === "0" || raw === "") return 0;
  return null;
}

async function readCardsCsv(csvPath, logger = console) {
  const absoluteCsvPath = path.resolve(csvPath);
  const csvText = await fs.readFile(absoluteCsvPath, "utf8");

  const rows = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true
  });

  const cards = [];
  let invalidRows = 0;

  rows.forEach((row, index) => {
    const lineNo = index + 2;
    const id = String(row.id ?? "").trim();
    const title = resolveTitle(row);
    const rank = normalizeRank(resolveRankColumn(row));
    const num = sanitizeNum(row.num);
    const change = sanitizeChange(row.change);

    const valid = Boolean(id) && Boolean(title) && Boolean(rank) && num !== null && change !== null;

    if (!valid) {
      invalidRows += 1;
      logger.warn(`[warn] Invalid CSV row skipped at line ${lineNo}`);
      return;
    }

    cards.push({
      id,
      title,
      rank,
      num,
      change
    });
  });

  return { cards, invalidRows };
}

module.exports = {
  readCardsCsv,
  VALID_RANK_ORDER
};
