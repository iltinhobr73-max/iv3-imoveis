const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const home = process.env.QA_URL || "http://127.0.0.1:3000";
  const pages = new Set([
      "/",
      "/admin",
      "/imoveis",
      "/regioes",
      "/comparar",
      "/favoritos",
    ]),
    links = new Set(),
    errors = [],
    issues = {},
    titles = new Set();
  let count = 0,
    checks = 0;
  try {
    const p = await browser.newPage();
    await p.route("**/qa-axe.js", (route) =>
      route.fulfill({
        path: require.resolve("axe-core/axe.min.js"),
        contentType: "application/javascript",
      }),
    );
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (!r.ok() && r.status() !== 304) errors.push(r.url());
    });
    async function axe(where) {
      if (!(await p.evaluate(() => !!window.axe)))
        await p.addScriptTag({ url: home + "/qa-axe.js" });
      const vs = await p.evaluate(async () =>
        (
          await window.axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
          })
        ).violations.map((v) => [
          v.id,
          v.nodes.map((n) => n.target.join(" ")),
          v.nodes[0].failureSummary,
        ]),
      );
      checks++;
      for (let [id, nodes, summary] of vs) {
        issues[id] ??= { summary, nodes: new Set() };
        nodes.forEach((n) => issues[id].nodes.add(n));
      }
      if (vs.length) console.log(where, vs.map((v) => v[0]).join(","));
    }
    for (let width of process.env.FULL ? [320, 390, 768, 1024, 1440] : [390]) {
      await p.setViewportSize({ width, height: 850 });
      for (let path of pages) {
        await p.goto(home + path, { waitUntil: "domcontentloaded" });
        count++;
        const info = await p.evaluate(async () => {
          await document.fonts.ready;
          const missing = [];
          await Promise.all(
            [...document.querySelectorAll("img[src]")].map((i) => {
              i.loading = "eager";
              return i.decode().catch(() => missing.push(i.src));
            }),
          );
          const overlaps = [...document.querySelectorAll("article")].filter(
            (a) =>
              (() => {
                const r = document.createRange();
                r.selectNodeContents(a.querySelector("b"));
                return r.getBoundingClientRect().right;
              })() >
              a.querySelector("[data-compare]").getBoundingClientRect().left,
          ).length;
          return {
            links: [...document.links]
              .filter((a) => a.origin === location.origin)
              .map((a) => a.href),
            width: document.body.scrollWidth,
            missing,
            overlaps,
            title: document.title,
            seo:
              document.querySelectorAll("h1").length === 1 &&
              new URL(document.querySelector("link[rel=canonical]").href)
                .pathname === location.pathname &&
              !!document.querySelector("meta[name=description]")?.content,
          };
        });
        if (
          info.width > width ||
          info.missing.length ||
          info.overlaps ||
          !info.seo
        )
          errors.push([
            path,
            width,
            info.width,
            info.missing,
            info.overlaps,
            info.seo,
          ]);
        titles.add(info.title);
        for (let a of info.links) {
          links.add(a);
          if (!new URL(a).search) pages.add(new URL(a).pathname);
        }
        if (
          [390, 1440].includes(width) &&
          [
            "/",
            "/admin",
            "/imoveis",
            "/alugar",
            "/contato",
            "/financiamento",
            "/vender",
            "/comparar",
            "/favoritos",
            "/empreendimentos/vista-das-dunas-iv3-102",
            "/imoveis/casa-do-cajueiro-iv3-101",
          ].includes(path)
        ) {
          await axe(path);
          if (path === "/")
            for (let id of ["filters", "menu", "quiz", "chat", "cookies"]) {
              await p.evaluate(
                (id) => document.getElementById(id).showModal(),
                id,
              );
              await axe(id);
              await p.keyboard.press("Escape");
            }
        }
        if (!process.env.FULL && count >= 28) break;
      }
    }
    if (process.env.FULL)
      for (let href of links) {
        const r = await p.request.get(href);
        let hash = new URL(href).hash;
        if (
          !r.ok() ||
          (hash && !(await r.text()).includes('id="' + hash.slice(1) + '"'))
        )
          errors.push(href);
      }
    console.log(
      {
        count,
        checks,
        links: links.size,
        titles: titles.size,
        errors: errors.length,
      },
      errors.slice(0, 10),
    );
    for (const [k, v] of Object.entries(issues))
      console.log(k, v.summary, [...v.nodes].slice(0, 18));
    if (errors.length || Object.keys(issues).length) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
