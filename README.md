# CSV Lottery Image Generator

Generate a lottery/prize lineup image (`JPG`) from a CSV file and card images.

This project uses:

- Node.js
- HTML template rendering
- Puppeteer screenshot export

## Project Structure

```text
project/
  images/
    {id}.png | {id}.jpg | {id}.jpeg
  csv/
    cards.csv
  output/
    result.jpg
  templates/
    layout.html
  src/
    generate.js
    csvReader.js
    layoutBuilder.js
  package.json
```

## Requirements

- Node.js 18+
- npm

## Install

```bash
npm install
```

## Input Data

### 1) CSV (`csv/cards.csv`)

Required columns:

- `id`
- `title`
- `rank`
- `num`
- `change`

Example:

```csv
id,title,rank,num,change
20911,拡張パック 超電ブレイカー ドンファン PSA,S,3,0
20874,拡張パック 超電ブレイカー ドグラー,A,1,1
20873,拡張パック 超電ブレイカー タマザラシ,A,1,0
```

### 2) Card Images (`images/{id}.png` or `.jpg` / `.jpeg`)

The script matches `id` from CSV to an image file. It looks for, in order:

1. `{id}.png`
2. `{id}.jpg`
3. `{id}.jpeg`

Examples:

- `images/20911.png`
- `images/20874.jpg`

If no matching file exists, that card is skipped with a warning.

## Run

```bash
node src/generate.js
```

Output:

- `output/result.jpg`

## Upload Screen (CSV + Multiple Images)

Start web screen:

```bash
npm start
```

Open:

- `http://localhost:3000`

Screen features:

- Upload 1 CSV file
- Upload multiple card images (`.png`, `.jpg`, or `.jpeg`)
- Generate image with one click
- Preview generated `output/result.jpg`

## Render Rules

### Rank Sections

Cards are grouped by:

- `S賞`
- `A賞`
- `B賞`
- `C賞`

If a rank has no cards, the section is hidden.

### Card Layout

- **S賞**: 1列（1行に1枚・中央寄せ）
- **A賞**: 3列（1行に最大3枚、次の行へ折り返し）
- **B賞 / C賞**: 4列（1行に最大4枚、次の行へ折り返し）

カード画像は**列幅いっぱいの幅**に合わせ、**高さは元画像のアスペクト比のまま自動**（切り抜きなし）。

There is no max card count per rank.

### Card Labels

- Top-right: `×num` (shown only when `num > 1`)
- Bottom-left:
  - show `PSA10` if `title` contains `PSA`
  - show `発送のみ` if `change == 1`
  - show both if both rules match

### Footer Notes

Footer text is configurable in `src/generate.js`:

```js
footerLines: [
  "※カードの状態は画像をご確認ください",
  "※発送のみの商品があります"
]
```

## Error Handling

- Invalid CSV rows are skipped.
- Missing image files are skipped.
- Warnings are printed in console logs.

## Customization

- Edit `templates/layout.html` for style/layout changes.
- Edit `src/generate.js` for:
  - output path
  - viewport width
  - footer text

