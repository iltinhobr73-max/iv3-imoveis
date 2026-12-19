const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { spawn } = require("node:child_process"),
  { randomUUID } = require("node:crypto"),
  { chromium } = require("playwright"),
  { seed, filter } = require("./catalog"),
  sharp = require("sharp");
const pwd = randomUUID(),
  cwd = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "iv3-qa-"));
for (const name of ["public", "schema.sql"])
  fs.symlinkSync(path.resolve(name), path.join(cwd, name));
const input = {
  ...seed[0],
  photos: "1",
  features: "Piscina",
  id: "QA-1",
  name: "Controle local",
};
const contact = {
  origin: "contato",
  name: "Auditoria local",
  phone: "00000000000",
  consent: "on",
};
async function verify(live, browser) {
  const port = live ? "3194" : "3193",
    base = "http://127.0.0.1:" + port;
  const server = spawn(process.execPath, [path.resolve("server.js")], {
    cwd,
    env: {
      ...process.env,
      ADMIN_PASSWORD: pwd,
      HOST: "127.0.0.1",
      MODE: live ? "live" : "demo",
      PORT: port,
      SITE_URL: live ? "https://iv3.example" : "",
      TEST_DB: "memory",
    },
    stdio: "inherit",
  });
  const p = await browser.newPage(),
    api = p.request;
  const post = (route, form, headers = {}) =>
    api.post(base + route, {
      headers: { origin: base, ...headers },
      form,
      maxRedirects: 0,
    });
  const get = (route) => api.get(base + route, { maxRedirects: 0 });
  try {
    for (let i = 0; i < 60; i++) {
      try {
        await get("/robots.txt");
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    const home = await get("/"),
      map = await (await get("/sitemap.xml")).text(),
      robots = await (await get("/robots.txt")).text();
    assert.equal(home.status(), 200);
    if (live) {
      assert(!(await home.text()).includes("IV3-101"));
      assert(
        !map.includes("cajueiro") &&
          map.includes("https://iv3.example/imoveis"),
      );
      assert(!home.headers()["x-robots-tag"]);
      assert.match(robots, /Disallow: \/admin/);
      assert.equal((await get("/projeto.zip")).status(), 404);
      await p.goto(base + "/");
      await p.click("header .talk");
      const u = new URL(await p.getAttribute("#wa", "href"));
      assert.equal(u.origin, "https://wa.me");
      assert.equal(u.pathname, "/5585989564931");
      assert(u.searchParams.get("text").includes("Olá"));
      console.log("Instância comercial descartável e link WhatsApp OK");
      return;
    }
    assert.match(home.headers()["x-robots-tag"], /noindex/);
    assert(!map.includes("<loc>"));
    assert(robots.endsWith("Disallow: /"));
    for (const r of ["/admin", "/settings", "/import", "/photo"])
      assert.equal((await post(r, { id: "QA" })).status(), 403);
    for (const route of [
      "/demo.db",
      "/live.db",
      "/.env",
      "/server.js",
      "/schema.sql",
      "/admin.ejs",
      "/imoveis/inexistente",
      "/contato?visita=1&ref=zz",
    ])
      assert.equal((await get(route)).status(), 404);
    assert.equal(
      (await post("/login", { password: "incorreta" })).status(),
      401,
    );
    assert.equal(
      (
        await post("/contato", contact, { origin: "https://example.invalid" })
      ).status(),
      403,
    );
    for (let fields of [
      { consent: "" },
      { name: " " },
      { phone: "123" },
      { origin: "vender" },
      { trap: "bot" },
    ])
      assert.equal(
        (await post("/contato", { ...contact, ...fields })).status(),
        400,
      );
    assert(
      !(await (await get("/contato?ok=1")).text()).includes('id="received"'),
    );
    assert.equal((await post("/contato", contact)).status(), 303);
    assert(
      (await (await get("/contato?ok=1")).text()).includes('id="received"'),
    );
    assert(
      !(await (await get("/contato?ok=1")).text()).includes('id="received"'),
    );
    assert(!(await (await get("/admin")).text()).includes(contact.name));
    const login = await post("/login", { password: pwd });
    assert.equal(login.status(), 302);
    assert.match(login.headers()["set-cookie"], /HttpOnly/);
    assert.match(login.headers()["set-cookie"], /SameSite=Strict/);
    const admin = await get("/admin");
    assert.equal(admin.headers()["cache-control"], "no-store");
    assert((await admin.text()).includes(contact.name));
    assert.equal(
      (await post("/admin", { lead: "1", status: "Visita agendada" })).status(),
      302,
    );
    assert.equal(
      (await post("/admin", { lead: "1", status: "Teste" })).status(),
      400,
    );
    assert.equal(
      (
        await post("/settings", {
          team: "Teste interno",
          reviews: "",
          address: "",
        })
      ).status(),
      302,
    );
    assert((await (await get("/equipe")).text()).includes("Teste interno"));
    const upload = (data) =>
      api.post(base + "/photo", {
        headers: { origin: base, "content-type": "image/jpeg" },
        data,
      });
    assert.equal((await upload(Buffer.from("invalido"))).status(), 400);
    const pic = await upload(fs.readFileSync("public/1.jpg"));
    assert.equal(pic.status(), 200);
    const photos = await pic.text(),
      row = { ...input, photos };
    for (let fields of [
      { rooms: "1.5" },
      { suites: "99" },
      { price: "-1" },
      { price: "1.001" },
    ])
      assert.equal((await post("/admin", { ...row, ...fields })).status(), 400);
    for (let status of ["Rascunho", "Disponível", "Arquivado"]) {
      assert.equal(
        (
          await post("/admin", {
            ...row,
            status,
            original: status === "Rascunho" ? "" : "QA-1",
          })
        ).status(),
        302,
      );
      assert.equal(
        (await get("/" + photos)).status(),
        status === "Disponível" ? 200 : 404,
      );
      assert.equal((await post("/admin", row)).status(), 409);
    }
    const rows = JSON.stringify([{ ...seed[0], id: "IMPORT-1" }]);
    for (const apply of ["no", "yes", "yes"])
      assert.equal((await post("/import", { rows, apply })).status(), 200);
    assert((await (await get("/admin")).text()).includes("IMPORT-1"));
    assert.equal((await post("/admin", { exit: "1" })).status(), 302);
    assert(!(await (await get("/admin")).text()).includes(contact.name));
    assert.equal(
      (await get("/imovel/?finalidade=locacao")).headers().location,
      "/imoveis?purpose=Alugar",
    );
    await p.goto(base + "/imoveis");
    await p.evaluate(() => localStorage.setItem("iv3-favoritos", "quebrado"));
    await p.reload();
    for (let i = 0; i < 4; i++)
      await p.locator("[data-compare]").nth(i).click();
    assert.equal(
      await p.evaluate(
        () => JSON.parse(localStorage.getItem("iv3-comparar")).length,
      ),
      3,
    );
    await p.click("article a");
    await p.click("[data-img]");
    const src = () => p.getAttribute("#viewer img", "src"),
      initial = await src();
    await p.keyboard.press("ArrowRight");
    assert.notEqual(await src(), initial);
    await p.keyboard.press("ArrowLeft");
    assert.equal(await src(), initial);
    await p.keyboard.press("Escape");
    assert(!(await p.isVisible("#viewer")));
    console.log(
      "Permissões, formulários, mídia, importação, saída, comparação, galeria OK",
    );
  } finally {
    await p.close();
    server.kill();
  }
}
(async () => {
  for (let pic of fs
    .readdirSync("public")
    .filter((n) => /\.(jpg|webp)$/.test(n)))
    await sharp(path.join("public", pic)).raw().toBuffer();
  for (let x of seed)
    for (let n of x.photos) assert(fs.existsSync("public/" + n + ".jpg"));
  for (let q of [
    { q: "eusebio", type: "Casa", purpose: "Comprar" },
    { area: 250, until: 400, f: ["Piscina", "Varanda"] },
    { type: "Lote", price: 100000, max: 200000 },
    { rooms: 3, suites: 1, baths: 2, parking: 2 },
    { purpose: "Alugar", city: "Fortaleza" },
  ]) {
    const result = filter(seed, q);
    assert(result.length);
    for (let x of result)
      assert(
        Object.entries(q).every(([k, v]) =>
          k === "q"
            ? x.city === "Eusébio"
            : k === "f"
              ? v.every((f) => x.features.includes(f))
              : k === "max"
                ? x.price <= v
                : k === "until"
                  ? x.area <= v
                  : typeof v === "number"
                    ? x[k] >= v
                    : x[k] === v,
        ),
      );
  }
  console.log("Imagens e filtros OK");
  const b = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    await verify(false, b);
    await verify(true, b);
  } finally {
    await b.close();
    fs.rmSync(cwd, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
