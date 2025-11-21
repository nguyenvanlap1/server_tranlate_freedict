import fs from "fs";

const folder = "./JMdict_english";

// Lấy danh sách tất cả file có dạng term_bank_*.json
const files = fs
  .readdirSync(folder)
  .filter((f) => f.startsWith("term_bank_") && f.endsWith(".json"));

console.log("Found", files.length, "files");

// Gộp dữ liệu
let dict = [];

files.forEach((file) => {
  const data = JSON.parse(fs.readFileSync(`${folder}/${file}`, "utf8"));
  dict = dict.concat(data);
});

fs.writeFileSync("dict.json", JSON.stringify(dict, null, 2));

console.log("=> Done! Created dict.json");
