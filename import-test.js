const { DatabaseSync } = require("node:sqlite"),
  fs = require("fs"),
  { migrate } = require("./migrate"),
  { seed } = require("./catalog"),
  assert = require("node:assert/strict");
const db = new DatabaseSync(":memory:");
db.exec(fs.readFileSync("schema.sql", "utf8"));
const count = () => db.prepare("select count(*) n from items").get().n;
migrate(db, seed, true, false);
assert.equal(count(), 0);
assert.throws(() => migrate(db, seed, false, true));
assert.throws(() => migrate(db, [seed[0], seed[0]], true, true));
migrate(db, seed, true, true);
migrate(db, seed, true, true);
assert.equal(count(), 20);
assert.throws(() => migrate(db, [{ ...seed[0], price: 99 }], true, true));
console.log("Importação OK");
