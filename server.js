import express from "express";
import Database from "better-sqlite3";

const app = express();
const port = 3030;

app.use(express.json());

// --- Load DB ---
const ftsDb = new Database("en_jpn.db");

// --- Clean text ---
function clean(str) {
  if (!str) return "";

  // Normalize + remove invisible chars
  let s = str
    .normalize("NFKC")
    .replace(/[\u200B-\u200F\uFE00-\uFE0F\u2060-\u206F]/g, "");

  // Trim + collapse white spaces
  s = s.trim().replace(/\s+/g, " ");

  return s;
}

// --- Unique theo expr + reading ---
function uniqueByExprReading(entries) {
  const map = new Map();
  entries.forEach((e) => {
    const key = e.expr + "|" + e.reading;
    if (!map.has(key)) map.set(key, e);
  });
  return Array.from(map.values());
}

function formatDictionaryResult(dictResult) {
  if (!dictResult || dictResult.length === 0) {
    return {
      translatedText: "",
      alternatives: [],
      reading: "",
    };
  }

  const item = dictResult[0];
  const reading = item.reading || "";

  // 1) Lấy phần trước <br> (loại Anh)
  let beforeBr = (item.gloss || "")
    .replace(/\r?\n/g, "")
    .replace(/<br[\s\S]*$/i, "");

  // 2) BỎ mọi mẫu: "1." "2." "10."...
  beforeBr = beforeBr.replace(/\b\d+\.\s*/g, "");

  // 3) Tách theo dấu phẩy
  const parts = beforeBr
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const translatedText = parts[0] || "";
  const alternatives = parts.slice(1);

  return {
    translatedText,
    alternatives,
    reading,
  };
}

// --- POST /fts ---
app.post("/fts", (req, res) => {
  const { q, alternatives, source, target } = req.body;

  // 1) Check source/target
  if (source !== "en" || target !== "ja") {
    return res.status(400).json({
      error: "Only en → ja translation is supported.",
    });
  }

  const query = clean(q);
  if (!query) return res.json([]);

  const limit = Number(alternatives) || 20;

  // -----------------------------
  // 1) EXACT MATCH (chuẩn sạch)
  // -----------------------------
  const exactStmt = ftsDb.prepare(
    `SELECT rowid AS id, expr, reading, gloss 
     FROM entries 
     WHERE expr = ? 
     LIMIT ?`
  );

  const exactMatches = exactStmt.all(query, limit);

  if (exactMatches.length > 0) {
    return res.json(formatDictionaryResult(uniqueByExprReading(exactMatches)));
  }

  // // -----------------------------
  // // 2) FTS (nếu không tìm thấy exact)
  // // -----------------------------
  // const ftsStmt = ftsDb.prepare(
  //   `SELECT rowid AS id, expr, reading, gloss
  //    FROM entries
  //    WHERE expr MATCH ?
  //    LIMIT ?`
  // );

  // const ftsQuery = `${query}*`; // fuzzy
  // const results = ftsStmt.all(ftsQuery, limit);

  // return res.json(formatDictionaryResult(uniqueByExprReading(results)));
  return res.status(404).json({ error: "No results found." });
});

app.listen(port, () =>
  console.log(`Server running at http://localhost:${port}`)
);
