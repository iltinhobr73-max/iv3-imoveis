const norm = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, "-");
const types = ["Casa", "Apartamento", "Lote", "Comercial"];
const features = [
  "Piscina",
  "Área gourmet",
  "Condomínio fechado",
  "Portaria",
  "Elevador",
  "Varanda",
  "Mobiliado",
  "Aceita financiamento",
  "Pronto para morar",
  "Em construção",
  "Lançamento",
];
const seed =
  "Casa do Cajueiro|Vista das Dunas|Jardins do Poente|Edifício Âmbar|Vila das Águas|Varandas do Sul|Parque Jandaíra|Sala Horizonte|Casa do Ipê|Residencial Areia|Lote das Flores|Torre Norte|Refúgio das Palmeiras|Solar da Brisa|Terras do Rio|Escritório Central|Pátio do Sol|Mirante Verde|Bosque da Praia|Galeria do Lago"
    .split("|")
    .map((name, i) => {
      const k = i % 4,
        land = k === 2,
        rent = [5, 7, 12, 15, 17].includes(i),
        launch = [1, 2, 9, 16].includes(i);
      const [city, district] = [
        "Eusébio/Coité",
        "Aquiraz/Porto das Dunas",
        "Eusébio/Timbu",
        "Fortaleza/Aldeota",
        "Eusébio/Guaribas",
        "Fortaleza/Meireles",
        "Aquiraz/Catu",
      ][i % 7].split("/");
      const area = (land ? 240 : k === 0 ? 180 : 60) + 10 * i;
      return {
        id: "IV3-" + (101 + i),
        name,
        city,
        district,
        type: types[k],
        purpose: rent ? "Alugar" : "Comprar",
        price: rent ? 1500 + i * 200 : area * [5200, 6800, 480, 4100][k],
        area,
        rooms: k < 2 ? 3 - k + (i % 2) : 0,
        suites: k < 2 ? 1 + (i % 2) : 0,
        baths: land ? 0 : k === 3 ? 1 : 3,
        parking: land ? 0 : k === 0 ? 2 : 1,
        fee: land ? 0 : 350 + i * 10,
        features: (land
          ? [2, 3]
          : k === 3
            ? [3, 4]
            : k === 0
              ? [0, 1, 2, 5, 7]
              : [0, 3, 4, 5, rent ? 6 : 7]
        )
          .concat(launch ? [9, 10] : land ? [] : [8])
          .map((j) => features[j]),
        photos: land
          ? [3]
          : [
              [1, 2, 6],
              [14, 10, 4],
              [3],
              [8, 16, 12],
              [5, 6, 10],
              [6, 14, 2],
              [3],
              [16, 8, 12],
              [9, 10, 6],
              [10, 4, 14],
              [3],
              [12, 8, 16],
              [13, 6, 2],
              [2, 14, 4],
              [3],
              [8, 12, 16],
              [17, 10, 14],
              [14, 20, 6],
              [3],
              [20, 8, 16],
            ][i],
        description: land
          ? "Frente de 10 m e profundidade de " +
            area / 10 +
            " m. Ruas pavimentadas e rede de água."
          : k === 3
            ? "Espaço aberto para adaptar a distribuição das estações de trabalho."
            : k === 0
              ? "A sala se abre para o jardim e a área de lazer. A cozinha integrada aproxima quem prepara a refeição de quem está à mesa."
              : "A varanda amplia a sala de estar. Os quartos ficam em uma ala separada da área social.",
        status: "Disponível",
        featured: i < 3,
      };
    });
function filter(list, q) {
  return list.filter(
    (p) =>
      ["city", "district", "type", "purpose"].every(
        (k) => !q[k] || p[k] === q[k],
      ) &&
      norm(q.q || "")
        .split(/\s+/)
        .every((w) =>
          norm([p.id, p.name, p.city, p.district, p.type].join(" ")).includes(
            w,
          ),
        ) &&
      ["rooms", "suites", "parking", "baths", "area", "price"].every(
        (k) => !q[k] || p[k] >= +q[k],
      ) &&
      (!q.max || p.price <= +q.max) &&
      (!q.until || p.area <= +q.until) &&
      [q.f || []].flat().every((f) => p.features.includes(f)),
  );
}
module.exports = { seed, slug, types, features, filter };
