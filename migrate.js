const { types, features } = require("./catalog"),
  fs = require("fs");
function validate(p, demo) {
  if (
    !p ||
    !["id", "name", "district", "city", "description"].every(
      (k) => typeof p[k] === "string" && p[k].trim(),
    ) ||
    !/^[A-Za-z0-9-]{2,30}$/.test(p.id) ||
    !types.includes(p.type) ||
    !["Comprar", "Alugar"].includes(p.purpose)
  )
    throw Error(
      "Revise código, nome, descrição, tipo, finalidade e localização.",
    );
  if (
    !Array.isArray(p.features) ||
    !p.features.every((x) => features.includes(x))
  )
    throw Error("Características inválidas.");
  if (
    !Array.isArray(p.photos) ||
    !p.photos.length ||
    !p.photos.every(
      (x) =>
        (demo && /^(?:[1-9]|1\d|20)$/.test(x)) ||
        (/^foto-[a-f0-9-]+\.webp$/.test(x) &&
          fs.existsSync((demo ? "media-demo/" : "media-live/") + x)),
    )
  )
    throw Error(
      "Informe fotos válidas. Em produção use apenas arquivos autorizados enviados pelo painel.",
    );
  for (let k of ["area", "price", "rooms", "baths", "suites", "parking", "fee"])
    if (
      p[k] === "" ||
      p[k] == null ||
      !Number.isFinite((p[k] = Number(p[k]))) ||
      p[k] < 0 ||
      (["area", "price"].includes(k) && !p[k])
    )
      throw Error("Revise o campo " + k);
  if (
    ![
      "Rascunho",
      "Disponível",
      "Reservado",
      "Vendido",
      "Alugado",
      "Indisponível",
      "Arquivado",
    ].includes(p.status)
  )
    throw Error("Situação inválida");
  if (
    ["rooms", "baths", "suites", "parking"].some(
      (k) => !Number.isSafeInteger(p[k]),
    ) ||
    p.suites > p.rooms ||
    ["price", "fee", "area"].some(
      (k) => p[k] > 1e12 || Number(p[k].toFixed(2)) !== p[k],
    )
  )
    throw Error("Revise contagens, área, preço e encargos.");
  return p;
}
function migrate(db, rows, demo, apply) {
  if (!Array.isArray(rows) || !rows.length)
    throw Error("Informe uma lista JSON.");
  const ids = new Set(),
    changes = [];
  for (const row of rows) {
    const p = validate({ ...row, status: "Rascunho" }, demo);
    const key = p.id.toLowerCase();
    if (ids.has(key)) throw Error("Código repetido no lote " + key);
    ids.add(key);
    const old = db.prepare("select data from items where lower(id)=?").get(key);
    if (old) {
      if (
        JSON.stringify({ ...JSON.parse(old.data), status: "Rascunho" }) !==
        JSON.stringify(p)
      )
        throw Error("Conflito com cadastro existente " + key);
    } else changes.push(p);
  }
  if (apply) {
    db.exec("BEGIN");
    try {
      for (const p of changes)
        db.prepare("insert into items values(?,?)").run(
          p.id,
          JSON.stringify(p),
        );
      db.prepare("insert into audit(event) values(?)").run(
        "Importação de " + changes.length + " rascunhos",
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  return (
    changes.length +
    " novos registros. " +
    (apply ? "Importação concluída." : "Prévia sem gravação.")
  );
}
module.exports = { migrate, validate };
