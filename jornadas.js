const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const server = require("node:child_process").spawn(
  process.execPath,
  ["server.js"],
  {
    env: {
      ...process.env,
      MODE: "demo",
      PORT: "3199",
      TEST_DB: "memory",
      ADMIN_PASSWORD: "",
    },
  },
);
const base = "http://127.0.0.1:3199";
let browser;
(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const errors = [];
  for (const width of [390, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 900 },
    });
    page.setDefaultTimeout(4500);
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    const go = async (path) => {
      await page.goto(base + path);
      await check();
    };
    const check = async () => {
      assert(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
        page.url(),
      );
    };
    const shot = async (k) => {
      await check();
      if (process.env.SHOTS)
        await page.screenshot({ path: "../j" + width + "-" + k + ".jpg" });
    };
    const click = async (s) => {
      await page.locator(s).first().click();
      await page.waitForLoadState("load");
    };
    await go("/");
    assert.equal(await page.evaluate(() => window.dataLayer), undefined);
    await page.evaluate(() => localStorage.setItem("iv3-consent", "yes"));
    for (const [
      id,
      shortcut,
      regex,
    ] of /** @type {Array<[number,string,RegExp]>} */ ([
      [1, "[data-short=flat]", /Apartamento/],
      [2, "[data-short=family]", /Eusébio/],
      [3, '.categories a[href="/lotes"]', /Lote/],
      [4, "[data-short=pool]", /Piscina/],
      [5, '.hero a[href="/vender"]', /venda/],
      [6, "[data-short=rent]", /IPTU/],
      [7, null, /Vista das Dunas/],
    ])) {
      await go(
        shortcut
          ? "/"
          : "/empreendimentos/vista-das-dunas-iv3-102?utm_source=instagram&utm_campaign=mar&fbclid=teste",
      );
      let actions = 0;
      if (shortcut) {
        await click(shortcut);
        actions++;
        if (id !== 5) {
          await page.waitForSelector("article a");
          if (id === 6) {
            await page.locator("article").first().scrollIntoViewIfNeeded();
            await shot("rents");
          }
          await click("article a");
          actions++;
        }
      }
      await shot(id);
      assert.match(await page.innerText("main"), regex);
      console.log(width, id, actions);
      if (id === 5) {
        assert.equal(await page.locator("#lead label").count(), 5);
        await page.fill("[name=place]", "Teste");
      } else {
        await click(".decision .talk");
        const msg = await page.inputValue("#msg");
        assert.match(msg, /IV3-/);
        assert.doesNotMatch(msg, /utm_|fbclid/);
        if (id === 7) {
          assert.match(msg, /Instagram/);
          await shot("chat");
        }
        if (id === 3) assert.match(msg, /reajustes/);
        if (id === 6) assert.match(msg, /garantias/);
        await page.keyboard.press("Escape");
        if (id === 1) {
          await click('.decision a[href^="/financiamento"]');
          assert.equal(
            await page.locator("#calc input").first().inputValue(),
            "476000",
          );
          await click(".finance .moreType");
        }
        if (id === 3) {
          await click('a[href="#condicoes"]');
          assert(await page.isVisible("#condicoes[open]"));
        }
        if (id === 7) {
          await click(".decision .visit");
          assert.match(
            await page.inputValue("[name=campaign]"),
            /instagram.*mar/,
          );
          assert.match(await page.inputValue("[name=origin]"), /IV3-102/);
          await shot("visit");
        } else continue;
      }
      await page.fill("[name=name]", "Teste");
      await page.fill("[name=phone]", "+55 (85) 90000-0000");
      await page.check("[name=consent]");
      await click("#lead button");
      await page.waitForURL("**/contato?ok=1");
      assert(
        await page.evaluate(
          (e) => window.dataLayer.some((x) => x.event === e),
          id === 5 ? "submit_owner_property" : "request_visit",
        ),
      );
    }
    await go("/imoveis?type=Casa&max=1");
    await click("#noBudget");
    assert.match(page.url(), /type=Casa/);
    assert(await page.isVisible("article"));
    await click("[data-open=quiz]");
    await page.selectOption("[name=objetivo]", "Alugar");
    await click("#guide .dark");
    await click("#early");
    assert.match(page.url(), /purpose=Alugar/);
    await go("/imoveis/casa-do-cajueiro-iv3-101");
    await click(".decision .talk");
    await click("#fallback");
    assert.match(await page.inputValue("[name=origin]"), /IV3-101/);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("Jornadas OK");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    server.kill();
  });
