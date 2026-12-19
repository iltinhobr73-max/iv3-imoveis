const assert = require("node:assert/strict"),
  { chromium } = require("playwright"),
  calc = require("./public/calc"),
  { spawn } = require("node:child_process");
const base = "http://127.0.0.1:3197",
  pwd = require("crypto").randomUUID();
const server = spawn(process.execPath, ["server.js"], {
  env: {
    ...process.env,
    TEST_DB: "memory",
    PORT: "3197",
    MODE: "demo",
    ADMIN_PASSWORD: pwd,
  },
  stdio: "inherit",
});
let browser;
(async () => {
  assert.deepEqual(calc(120, 0, 12, 0, "Price"), [10, 10, 120]);
  assert(
    Math.abs(
      calc(100000, 0, 12, 100 * (1.01 ** 12 - 1), "Price")[0] - 8884.88,
    ) < 0.01,
  );
  assert(
    Math.abs(calc(120000, 0, 12, 100 * (1.01 ** 12 - 1), "SAC")[2] - 127800) <
      0.01,
  );
  assert.throws(() => calc(100, 101, 12, 4, "SAC"));
  browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } }),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(3500);
  const go = async (r) => {
    assert.equal((await p.goto(base + r)).status(), 200, r);
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth), r);
  };
  const click = (s) => p.locator(s).first().click(),
    has = async (s) => assert(await p.locator(s).first().isVisible(), s);
  await go("/");
  await p.fill("[name=q]:visible", "Eusebio");
  await p.selectOption(".fields select", "Casa");
  await click(".fields .dark");
  await click("article a");
  await click("[data-img]");
  await click("#next");
  await p.keyboard.press("Escape");
  await click(".split .talk");
  await has("#chat");
  assert((await p.inputValue("#msg")).includes("IV3-101"));
  await go("/empreendimentos/vista-das-dunas-iv3-102?utm_source=teste");
  await click(".split .talk");
  await has("#chat");
  await go("/lotes");
  await click(".range");
  await p.fill("[name=area]", "300");
  await click("#filters .dark");
  assert.equal(await p.locator("article").count(), 4);
  await click("article a");
  await has("details[open]");
  await go("/imoveis");
  for (let i = 0; i < 3; i++) {
    await p.locator("[data-save]").nth(i).click();
    await p.locator("[data-compare]").nth(i).click();
  }
  await p.reload();
  await click("#compare");
  assert.equal(await p.locator("tr:first-child td:visible").count(), 3);
  await go("/favoritos");
  assert.equal(await p.locator("article:visible").count(), 3);
  await go("/vender");
  for (let [k, v] of Object.entries({
    name: "Teste",
    phone: "00000000000",
    place: "Teste",
  }))
    await p.fill("[name=" + k + "]", v);
  await p.check("[name=consent]");
  await click(".sheet button");
  await p.waitForURL("**/contato?ok=1");
  await go("/imoveis?q=zzzz");
  assert.equal(await p.locator("article").count(), 0);
  await click("text=Limpar filtros");
  await has("article");
  await click("[data-open=quiz]");
  await p.selectOption("[name=objetivo]", "Construir");
  for (let i = 0; i < 6; i++) await click("#guide .dark");
  assert.equal(await p.locator("article").count(), 5);
  assert.equal(
    (
      await p.request.post(base + "/admin", {
        headers: { origin: base },
        form: { id: "x" },
      })
    ).status(),
    403,
  );
  await go("/admin");
  await p.fill("[name=password]", pwd);
  await click(".sheet button");
  await has("details");
  const { seed } = require("./catalog");
  const sample = { ...seed[0] };
  for (let status of ["Rascunho", "Disponível", "Disponível", "Arquivado"]) {
    sample.price += 1;
    const res = await p.request.post(base + "/admin", {
      headers: { origin: base },
      form: {
        ...sample,
        original: status === "Rascunho" ? "" : "TEST",
        id: "TEST",
        status,
        photos: "1,2",
        features: "Piscina",
      },
    });
    assert.equal(res.status(), 200);
    await go("/imoveis?q=TEST");
    assert.equal(
      await p.locator("article").count(),
      status === "Disponível" ? 1 : 0,
    );
    if (status === "Disponível")
      assert(
        (await p.innerText("article")).includes(
          sample.price.toLocaleString("pt-BR"),
        ),
      );
  }
  await go("/contato");
  await click(".panel .talk");
  await has('#chat a[href="/contato"]');
  for (let r of "comprar alugar casas apartamentos lotes comerciais lancamentos investir financiamento regioes regioes/eusebio regioes/eusebio/coite sobre equipe privacidade termos".split(
    " ",
  ))
    await go("/" + r);
  assert.deepEqual(errors, []);
  console.log("OK");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    server.kill();
    await browser?.close();
  });
