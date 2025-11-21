import fs from "fs";
import Database from "better-sqlite3";

// --- Load JSON dictionary ---
const dict = JSON.parse(fs.readFileSync("./eng-ja.json", "utf-8"));

// --- Tạo SQLite ---
const db = new Database("en_jpn.db");

// Tạo FTS5 table
db.exec(`
  CREATE VIRTUAL TABLE IF NOT EXISTS entries USING fts5(
    expr,    -- tiếng Anh
    reading, -- tiếng Nhật
    gloss    -- nghĩa đầy đủ
  );
`);

// --- Hàm clean ---
function clean(str) {
  return (
    str
      ?.normalize("NFKC")
      .replace(/[\u200B-\u200F\uFE00-\uFE0F\u2060-\u206F]/g, "") || ""
  );
}

// --- Chèn dữ liệu vào FTS5 ---
const insert = db.prepare(
  `INSERT INTO entries(expr, reading, gloss) VALUES(?, ?, ?)`
);
const insertTxn = db.transaction(() => {
  for (const key in dict) {
    if (!key || key.startsWith("##") || key.startsWith("00")) continue;
    const value = dict[key];
    // value là 1 string đầy đủ kiểu:
    // "3D printer //…// <n><br />3Dプリンター<br />(printing)…"
    // Ta tách reading và gloss bằng regex hoặc <br />
    let reading = "";
    let gloss = "";

    // tách reading: giữa <br /> đầu tiên và từ khóa <br />(?)
    const brIndex = value.indexOf("<br />");
    if (brIndex !== -1) {
      reading = value.slice(0, brIndex).trim();
      gloss = value.slice(brIndex + 6).trim(); // phần còn lại làm gloss
    } else {
      gloss = value;
    }

    insert.run(clean(key), reading, gloss);
  }
});
insertTxn();
console.log("FTS5 SQLite DB created!");

// --- Hàm search ---
function search(query, exact = true, limit = 20) {
  const q = clean(query);
  if (!q) return [];
  const stmt = db.prepare(
    `SELECT rowid AS id, expr, reading, gloss FROM entries WHERE expr MATCH ? LIMIT ?`
  );
  const ftsQuery = exact ? `"${q}"` : `${q}*`;
  return stmt.all(ftsQuery, limit);
}

// --- Test search ---
console.log("Search results for '3D printer':");
console.log(search("3D printer"));

console.log("Search results for 'Chronicles':");
console.log(search("Chronicles"));

console.log("Partial search for 'Chron':");
console.log(search("Reading", false));
