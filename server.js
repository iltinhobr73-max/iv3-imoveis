const express = require("express"),
  app = express(),
  { DatabaseSync } = require("node:sqlite"),
  { randomUUID } = require("crypto"),
  { seed, slug, types, features, filter } = require("./catalog"),
  icons = require("lucide");
const preview=process.env.PUBLIC_PREVIEW==="1"||process.env.VERCEL==="1";
const demo = preview ||  process.env.MODE !== "live";
if (!["live", "demo", undefined].includes(process.env.MODE))
  throw Error("MODE inválido");
if (
  !demo &&
  (!process.env.SITE_URL ||
    !/^https:\/\/[^/?#@]+$/.test(process.env.SITE_URL) ||
    new URL(process.env.SITE_URL).origin !== process.env.SITE_URL ||
    (process.env.ADMIN_PASSWORD || "").length < 14)
)
  throw Error(
    "Configure SITE_URL HTTPS sem barra final e ADMIN_PASSWORD com 14 caracteres ou mais",
  );
const receipts = new Map();
const fs = require("node:fs"),
  path = require("node:path");
const media = demo ? "media-demo" : "media-live";
if(!preview)fs.mkdirSync(media, { recursive: true });

const db = new DatabaseSync(
  demo
    ? preview || process.env.TEST_DB === "memory"
      ? ":memory:"
      : "demo.db"
    : "live.db",
);
db.exec(require("fs").readFileSync("schema.sql", "utf8"));
const save = (p) =>
  db.prepare("REPLACE INTO items VALUES(?,?)").run(p.id, JSON.stringify(p));
if (demo && !db.prepare("select count(*) n from items").get().n)
  seed.forEach(save);
const all = () =>
  db
    .prepare("select data from items")
    .all()
    .map((r) => JSON.parse(String(r.data)));
const url = (p) =>
  (p.features.includes("Lançamento") ? "/empreendimentos/" : "/imoveis/") +
  slug(p.name + "-" + p.id);
const money = (n) => "R$ " + Number(n).toLocaleString("pt-BR");
const icon = (k, n = 20) =>
  '<svg aria-hidden="true" width="' +
  n +
  '" height="' +
  n +
  '" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
  icons[k]
    .map(
      ([tag, a]) =>
        "<" +
        tag +
        " " +
        Object.entries(a)
          .map(([k, v]) => k + '="' + v + '"')
          .join(" ") +
        "/>",
    )
    .join("") +
  "</svg>";
app.set("views", __dirname);
app.set("view engine", "ejs");
app.disable("x-powered-by");
app.locals.preview=preview;
if(preview)app.use((r,s,next)=>{
 s.set("X-Robots-Tag","noindex, nofollow")
 if(!["GET","HEAD"].includes(r.method)||["/admin","/auditoria","/projeto.zip"].includes(r.path))return s.sendStatus(404)
 next()
})
app.use(
  (r, s, next) => {
    s.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
    if (
      demo ||
      ["/admin", "/comparar", "/favoritos"].includes(r.path) ||
      Object.keys(r.query).length
    )
      s.set("X-Robots-Tag", "noindex, nofollow");
    s.set(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    next();
  },
  (r, s, next) => {
    if (/%|\\/.test(r.path) || r.path.includes("//")) return s.sendStatus(404);
    if (!/^\/foto-/.test(r.path)) return next();
    if (!/^\/foto-[a-f0-9-]+\.webp$/.test(r.path)) return s.sendStatus(404);
    const name = r.path.slice(1);
    if (
      !all().some((p) => p.status === "Disponível" && p.photos.includes(name))
    )
      return s.sendStatus(404);
    s.set("Cache-Control", "no-store");
    return s.sendFile(path.resolve(media, name));
  },
  express.static("public", { index: false }),
  express.urlencoded({ extended: false, limit: "32kb" }),
);
const sessions = new Map(),
  rates = new Map();
setInterval(() => {
  rates.clear();
  for (const [key, time] of receipts)
    if (time < Date.now()) receipts.delete(key);
  for (let [k, t] of sessions) if (t < Date.now()) sessions.delete(k);
}, 60000).unref();
app.use((r, s, next) => {
  r.token = r.headers.cookie?.match(/(?:^|; )iv3=([\w-]+)/)?.[1];
  r.admin = sessions.get(r.token) > Date.now();
  if (r.method === "POST") {
    if (
      !r.headers.origin ||
      !URL.canParse(r.headers.origin) ||
      new URL(r.headers.origin).host !== r.headers.host ||
      (!demo && r.headers.origin !== process.env.SITE_URL)
    )
      return s.sendStatus(403);
    if (
      r.path !== "/photo" &&
      (!r.body ||
        Object.entries(r.body).some(
          ([key, v]) =>
            typeof v !== "string" &&
            !(
              key === "features" &&
              Array.isArray(v) &&
              v.every((x) => typeof x === "string")
            ),
        ))
    )
      return s.sendStatus(400);
    const key = r.ip + r.path;
    rates.set(key, (rates.get(key) || 0) + 1);
    if (rates.get(key) > (r.admin ? 100 : 12)) return s.sendStatus(429);
  }
  next();
});
app.post("/login", (r, s) => {
  const pwd = process.env.ADMIN_PASSWORD;
  if (!pwd || pwd.length < 14 || pwd !== r.body.password)
    return s
      .status(401)
      .send("Acesso negado. Verifique a configuração de acesso.");
  const id = randomUUID();
  sessions.set(id, Date.now() + 3600000);
  s.cookie("iv3", id, {
    httpOnly: true,
    secure: !demo,
    sameSite: "strict",
    maxAge: 3600000,
  }).redirect("/admin");
});
const { validate, migrate } = require("./migrate");
const settings = () =>
  JSON.parse(
    String(
      db.prepare("select data from settings where id='company'").get()?.data ||
        "{}",
    ),
  );
app.post("/settings", (r, s) => {
  if (!r.admin) return s.sendStatus(403);
  const { address, team, reviews } = r.body;
  db.prepare("replace into settings values('company',?)").run(
    JSON.stringify({ address, team, reviews }),
  );
  db.prepare("insert into audit(event) values('Dados institucionais')").run();
  s.redirect("/admin");
});
app.post("/import", (r, s) => {
  if (!r.admin) return s.sendStatus(403);
  try {
    s.type("text").send(
      migrate(db, JSON.parse(r.body.rows), demo, r.body.apply === "yes"),
    );
  } catch (e) {
    s.status(400).type("text").send(e.message);
  }
});
app.post(
  "/photo",
  (r, s, next) => (r.admin ? next() : s.sendStatus(403)),
  express.raw({
    type: ["image/jpeg", "image/webp", "image/png"],
    limit: "5mb",
  }),
  async (r, s) => {
    try {
      const name = "foto-" + randomUUID() + ".webp";
      if (!Buffer.isBuffer(r.body)) return s.sendStatus(400);
      const img = require("sharp")(r.body, { limitInputPixels: 26000000 });
      if (!["jpeg", "png", "webp"].includes((await img.metadata()).format))
        return s.sendStatus(400);
      await img
        .rotate()
        .resize({ width: 1800, withoutEnlargement: true })
        .webp({ quality: 85 })
        .toFile(media + "/" + name);
      db.prepare("insert into audit(event) values(?)").run(name);
      s.type("text").send(name);
    } catch {
      s.status(400).send("Imagem inválida");
    }
  },
);
const redirects = require("./redirects.json");
app.use((r, s, next) => {
  if (!Object.hasOwn(redirects, r.path)) return next();
  const suffix = r.originalUrl.includes("?")
    ? "?" + r.originalUrl.split("?").slice(1).join("?")
    : "";
  if (r.path === "/imovel/") {
    const params = new URLSearchParams(),
      t = {
        casa: "Casa",
        apartamento: "Apartamento",
        comercial: "Comercial",
        loteamento: "Lote",
        terreno: "Lote",
      }[r.query.tipo];
    if (t) params.set("type", t);
    if (r.query.finalidade)
      params.set(
        "purpose",
        r.query.finalidade === "locacao" ? "Alugar" : "Comprar",
      );
    if (r.query.cidade) params.set("q", String(r.query.cidade));
    if (+r.query.vma) params.set("max", String(r.query.vma));
    if (+r.query.vmi) params.set("price", String(r.query.vmi));
    return s.redirect(301, "/imoveis" + (params.size ? "?" + params : ""));
  }
  s.redirect(301, redirects[r.path] + suffix);
});

app.post("/admin", (r, s) => {
  if (!r.admin) return s.sendStatus(403);
  const b = r.body;
  if (b.exit) {
    sessions.delete(r.token);
    return s.clearCookie("iv3").redirect("/");
  }
  if (b.lead) {
    if (
      ![
        "Novo",
        "Em atendimento",
        "Aguardando retorno",
        "Visita solicitada",
        "Visita agendada",
        "Proposta",
        "Negociação",
        "Concluído",
        "Encerrado",
      ].includes(b.status)
    )
      return s.sendStatus(400);
    if (
      !db.prepare("update leads set status=? where id=?").run(b.status, b.lead)
        .changes
    )
      return s.sendStatus(404);
  } else {
    let p = {
      ...b,
      features: [b.features || []].flat(),
      photos: String(b.photos)
        .split(",")
        .map((x) => x.trim()),
    };
    try {
      validate(p, demo);
    } catch (e) {
      return s.status(400).type("text").send(e.message);
    }
    const old = all().find((x) => x.id.toLowerCase() === p.id.toLowerCase());
    if (old && b.original !== old.id)
      return s
        .status(409)
        .send(
          "Código já cadastrado. Edite a ficha existente ou use outro código.",
        );
    if (b.original && b.original !== p.id) return s.sendStatus(409);
    if (all().some((x) => x.id !== p.id && url(x) === url(p)))
      return s.status(409).send("URL já usada por outro imóvel.");
    delete p.original;
    save(p);
  }
  db.prepare("insert into audit(event) values(?)").run(
    (b.id || "Contato " + b.lead) + " · " + b.status,
  );
  s.redirect("/admin");
});
app.post("/contato", (r, s) => {
  const b = r.body;
  const origin = String(b.origin || "").trim();
  if (
    b.consent !== "on" ||
    !b.name?.trim() ||
    b.name.length > 80 ||
    !/^\d{10,11}$/.test(b.phone) ||
    b.trap ||
    !/^vender$|^contato(?: [A-Za-z0-9-]{2,30})?(?: Visita)?$/.test(origin) ||
    (origin === "vender" &&
      (!b.place?.trim() ||
        b.place.length > 140 ||
        (b.type && !types.includes(b.type)))) ||
    (b.message || "").length > 900 ||
    (b.campaign || "").length > 450
  )
    return s
      .status(400)
      .send(
        "Confira nome, telefone com DDD, localização e autorização de contato.",
      );
  if (
    origin !== "vender" &&
    origin !== "contato" &&
    !all().some(
      (p) =>
        p.status === "Disponível" &&
        ["contato " + p.id, "contato " + p.id + " Visita"].includes(origin),
    )
  )
    return s
      .status(409)
      .send("Imóvel indisponível. Consulte o catálogo atualizado.");
  db.prepare("insert into leads(data,status) values(?,?)").run(
    JSON.stringify({
      name: b.name.trim(),
      phone: b.phone,
      origin,
      place: b.place,
      type: b.type,
      message: b.message,
      campaign: b.campaign,
      consent: true,
      at: new Date(),
    }),
    origin.endsWith(" Visita") ? "Visita solicitada" : "Novo",
  );
  const ticket = randomUUID();
  receipts.set(ticket, Date.now() + 120000);
  s.cookie("receipt", ticket, {
    maxAge: 120000,
    httpOnly: true,
    sameSite: "strict",
    secure: !demo,
    path: "/contato",
  }).redirect(303, "/contato?ok=1");
});
const pages = {
  comprar: "Comprar",
  alugar: "Alugar",
  casas: "Casas",
  apartamentos: "Apartamentos",
  lotes: "Lotes",
  comerciais: "Comerciais",
  lancamentos: "Lançamentos",
  imoveis: "Imóveis",
  investir: "Investir",
  favoritos: "Favoritos",
  comparar: "Comparar",
  regioes: "Regiões",
  sobre: "A IV3",
  equipe: "Equipe",
  vender: "Venda seu imóvel",
  contato: "Atendimento",
  financiamento: "Financiamento",
  privacidade: "Privacidade",
  termos: "Termos de uso",
  admin: "Administração",
};
if (demo && require("fs").existsSync("../iv3.zip"))
  app.get("/projeto.zip", (r, s) =>
    s.download(require("path").resolve("../iv3.zip")),
  );
if (demo)
  app.get("/auditoria", (r, s) =>
    s.type("text").sendFile(path.resolve("AUDITORIA.md")),
  );
app.get("/robots.txt", (r, s) =>
  s
    .type("txt")
    .send(
      "User-agent: *\nDisallow: " +
        (demo
          ? "/"
          : "/admin\nSitemap: " + process.env.SITE_URL + "/sitemap.xml"),
    ),
);
app.get("/sitemap.xml", (r, s) =>
  s.type("xml").send(
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      (demo
        ? ""
        : [
            "/",
            ...Object.keys(pages)
              .filter(
                (key) => !["favoritos", "comparar", "admin"].includes(key),
              )
              .map((x) => "/" + x),
            ...new Set(
              all()
                .filter((x) => x.status === "Disponível")
                .flatMap((x) => [
                  "/regioes/" + slug(x.city),
                  "/regioes/" + slug(x.city) + "/" + slug(x.district),
                ]),
            ),
            ...all()
              .filter((p) => p.status === "Disponível")
              .map(url),
          ]
            .map(
              (x) => "<url><loc>" + process.env.SITE_URL + x + "</loc></url>",
            )
            .join("")) +
      "</urlset>",
  ),
);
app.use((r, s) => {
  if (!["GET", "HEAD"].includes(r.method)) return s.sendStatus(405);
  if (r.path.includes("//")) return s.sendStatus(404);
  if (r.path !== "/" && r.path.endsWith("/"))
    return s.redirect(
      301,
      r.path.slice(0, -1) + r.originalUrl.slice(r.path.length),
    );
  const [page = "", a, b, c] = r.path.slice(1).split("/"),
    q = { ...r.query },
    items = all(),
    list = items.filter((p) => p.status === "Disponível"),
    p = list.find((p) => url(p) === r.path);
  const ticket = r.headers.cookie?.match(/(?:^|; )receipt=([\w-]+)/)?.[1];
  if (page === "contato" && q.ok === "1" && receipts.get(ticket) > Date.now()) {
    receipts.delete(ticket);
    s.clearCookie("receipt", { path: "/contato" });
  } else delete q.ok;
  if (page === "contato") s.set("Cache-Control", "no-store");
  if (page === "contato" && q.visita && !list.some((x) => x.id === q.ref))
    return s
      .status(404)
      .send('Imóvel indisponível. <a href="/imoveis">Consultar catálogo</a>');
  let title =
    p?.name ||
    (Object.hasOwn(pages, page) && pages[page]) ||
    "Imóveis em Eusébio e região";
  const region = page === "regioes" && a;
  if (region) {
    q.city = list.find((x) => slug(x.city) === a)?.city;
    if (b)
      q.district = list.find(
        (x) => x.city === q.city && slug(x.district) === b,
      )?.district;
    title = q.district || q.city;
  }
  if (
    !p &&
    ((page && !Object.hasOwn(pages, page)) ||
      (a && !region) ||
      c ||
      (region && (!q.city || (b && !q.district))))
  )
    return s
      .status(404)
      .send('Página indisponível. <a href="/imoveis">Explorar imóveis</a>');
  if (["comprar", "alugar"].includes(page)) q.purpose = title;
  const idx = ["casas", "apartamentos", "lotes", "comerciais"].indexOf(page);
  if (idx >= 0) q.type = types[idx];
  if (page === "lancamentos")
    q.f = [...new Set([q.f || [], "Lançamento"].flat())];
  if (page === "investir") q.purpose = "Comprar";
  let results = filter(list, q);
  if (q.sort)
    results.sort((a, b) =>
      q.sort === "area"
        ? b.area - a.area
        : q.sort === "maior"
          ? b.price - a.price
          : a.price - b.price,
    );
  if (page === "admin") s.set("Cache-Control", "no-store");
  s.render("index", {
    company: settings(),
    page,
    p,
    title,
    q,
    results,
    list,
    region,
    types,
    features,
    demo,
    slug,
    money,
    url,
    icon,
    path: r.path,
    base: process.env.SITE_URL || "",
    admin: r.admin,
    items: r.admin ? items : [],
    leads: r.admin
      ? db.prepare("select * from leads order by id desc").all()
      : [],
    audit: r.admin
      ? db.prepare("select * from audit order by rowid desc limit 20").all()
      : [],
  });
});
app.use((err, r, s, _next) =>
  s
    .status(err.status || 500)
    .send(
      "Não foi possível concluir. Confira os dados ou volte à página anterior.",
    ),
);
module.exports=app;
if(require.main===module)app.listen(+(process.env.PORT || 3000), process.env.HOST || "0.0.0.0");
