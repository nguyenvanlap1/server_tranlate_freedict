import fs from "fs";
import Database from "better-sqlite3";
import dict from "./dict.json" assert { type: "json" };

// --- Hàm clean chữ ---
function clean(str) {
  return (
    str
      ?.normalize("NFKC")
      .replace(/[\u200B-\u200F\uFE00-\uFE0F\u2060-\u206F]/g, "") || ""
  );
}

// --- Hàm tạo n-gram kết hợp 1-gram và 2-gram ---
function ngrams(str) {
  const res = [];
  const s = clean(str);
  for (let n of [1, 2]) {
    for (let i = 0; i <= s.length - n; i++) {
      res.push(s.slice(i, i + n));
    }
  }
  return res;
}

// --- Tạo SQLite ---
const db = new Database("dict.db");

// Tạo bảng entry
db.exec(`  
  CREATE TABLE IF NOT EXISTS entries (  
    id INTEGER PRIMARY KEY,  
    expr TEXT,  
    reading TEXT,  
    gloss TEXT  
  );   `);

// Tạo bảng ngrams
db.exec(`  
  CREATE TABLE IF NOT EXISTS ngrams (  
    ngram TEXT,  
    entry_id INTEGER  
  );   `);

db.exec(`CREATE INDEX IF NOT EXISTS idx_ngram ON ngrams(ngram);`);

// --- Chèn dữ liệu ---
const insertEntry = db.prepare(
  `INSERT INTO entries(expr, reading, gloss) VALUES(?, ?, ?)`
);
const insertNgram = db.prepare(
  `INSERT INTO ngrams(ngram, entry_id) VALUES(?, ?)`
);

const insertEntryTxn = db.transaction(() => {
  dict.forEach((item) => {
    const expr = clean(item[0]);
    const reading = clean(item[1]);
    const gloss = JSON.stringify(item[5] || "");

    const info = insertEntry.run(expr, reading, gloss);
    const entryId = info.lastInsertRowid;

    const ngList = [...ngrams(expr), ...ngrams(reading)];
    ngList.forEach((ng) => insertNgram.run(ng, entryId));
  });
});

insertEntryTxn();
console.log("SQLite DB created with 1+2 grams!");

// --- Hàm search ---
function search(query) {
  const q = clean(query);
  if (!q) return [];

  const qNgrams = ngrams(q);
  if (qNgrams.length === 0) return [];

  // Lấy entry_id + số ký tự match
  const idCounts = {}; // {entry_id: matchLength}
  qNgrams.forEach((ng) => {
    const rows = db
      .prepare(`SELECT entry_id FROM ngrams WHERE ngram = ?`)
      .all(ng);
    rows.forEach((r) => {
      if (!idCounts[r.entry_id]) idCounts[r.entry_id] = 0;
      idCounts[r.entry_id] += ng.length; // cộng độ dài ký tự n-gram
    });
  });

  // Lấy entry và tính số ký tự dư thừa
  const scored = Object.entries(idCounts).map(([id, matchLength]) => {
    const entry = db.prepare(`SELECT * FROM entries WHERE id = ?`).get(id);
    const entryLen = entry.expr.length;
    const extraLength = entryLen - matchLength;
    return { entry, matchLength, extraLength };
  });

  // Sắp xếp: matchLength giảm dần, extraLength tăng dần (ít dư hơn)
  scored.sort((a, b) => {
    if (b.matchLength !== a.matchLength) return b.matchLength - a.matchLength;
    return a.extraLength - b.extraLength;
  });

  return scored.map((s) => s.entry);
}

// --- Test ---
console.log(search("にほん").slice(0, 10));
console.log(search("日本").slice(0, 10));
console.log(search("日").slice(0, 10));
