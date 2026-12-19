const fs = require("node:fs"),
  ejs = require("ejs"),
  { execFileSync } = require("node:child_process");
for (const dir of [".", "public"])
  for (const f of fs.readdirSync(dir)) {
    const path = dir + "/" + f;
    if (f.endsWith(".js")) execFileSync(process.execPath, ["--check", path]);
    if (f.endsWith(".ejs"))
      ejs.compile(fs.readFileSync(path, "utf8"), { filename: path });
  }
console.log("JS e EJS OK");
