const fs = require("fs/promises");
const path = require("path");

const { VALID_RANK_ORDER } = require("./csvReader");
const RANK_ORDER = VALID_RANK_ORDER;

function escapeHtml(input) {
    return String(input)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

/** S=1列 / A=3列 / B・C=4列（画像は幅100%・高さは自動） */
function gridClassForRank(rank) {
    return `rank-${String(rank).toLowerCase()}`;
}

function buildCardMarkup(card) {
    const labelParts = [];
    if (card.change === 1) {
        labelParts.push(`<div class="card-label card-label--shipping">${escapeHtml("発送のみ")}</div>`);
    }
    if (card.title.includes("PSA")) {
        labelParts.push(`<div class="card-label card-label--psa">${escapeHtml("PSA10")}</div>`);
    }

    const numBadge = card.num > 1 ? `<div class="card-num">×${card.num}</div>` : "";
    const labelsHtml = labelParts.join("");

    return `
    <article class="card">
      ${numBadge}
      <img class="card-image" src="${card.imageSrc}" alt="${escapeHtml(card.title)}" />
      <div class="card-labels">${labelsHtml}</div>
    </article>
  `;
}

function buildRankSection(rank, cards) {
    if (cards.length === 0) return "";
    const gridClass = gridClassForRank(rank);
    const cardHtml = cards.map((card) => buildCardMarkup(card)).join("\n");

    return `
    <section class="rank-section" data-rank="${escapeHtml(rank)}">
      <div class="rank-wrapper">
        <h2 class="rank-title"><span class="rank-title-text">${rank}</span>賞<span class="small-text">の</span>ラインナップ</h2>
        <p class="rank-title-description">${rank} PRIZE LINEUP</p>
      </div>
      <div class="cards-grid ${gridClass}">
        ${cardHtml}
      </div>
    </section>
  `;
}

function groupByRank(cards) {
    const groups = Object.fromEntries(RANK_ORDER.map((r) => [r, []]));
    cards.forEach((card) => {
        if (groups[card.rank]) groups[card.rank].push(card);
    });
    return groups;
}

async function buildHtml({ templatePath, cards, footerTitle, footerLines }) {
    const template = await fs.readFile(path.resolve(templatePath), "utf8");
    const rankGroups = groupByRank(cards);
    const sections = RANK_ORDER.map((rank) => buildRankSection(rank, rankGroups[rank])).join("\n");
    const titleBlock =
        footerTitle != null && String(footerTitle).trim() !== ""
            ? `<div class="footer-notes-title">${escapeHtml(footerTitle)}</div>`
            : "";
    const footerBody = footerLines.map((line) => `<div class="footer-notes-line">${escapeHtml(line)}</div>`).join("\n");
    const footer = titleBlock + footerBody;

    return template
        .replace("{{CONTENT}}", sections)
        .replace("{{FOOTER}}", footer);
}

module.exports = {
    buildHtml
};