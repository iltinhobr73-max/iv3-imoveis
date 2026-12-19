function openDialog(id) {
  const dialog = document.getElementById(id);
  if (dialog instanceof HTMLDialogElement) dialog.showModal();
}
function queryFor(form) {
  const params = new URLSearchParams();
  new FormData(form).forEach((v, k) => {
    if (typeof v === "string" && v) params.append(k, v);
  });
  return params;
}
const $ = (s) => document.querySelector(s),
  each = (s, f) => document.querySelectorAll(s).forEach(f);
onscroll = () => $("header").classList.toggle("solid", scrollY > 30);
window.onscroll(new Event("scroll"));
let timer;
function notice(t) {
  $("#notice").textContent = t;
  $("#notice").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#notice").hidden = true), 3000);
}
each("dialog", (d) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "close";
  btn.textContent = "×";
  btn.ariaLabel = "Fechar";
  btn.onclick = () => d.close();
  d.append(btn);
  d.onclick = (e) => {
    if (e.target === d && e.clientX < d.getBoundingClientRect().left) d.close();
  };
});
each("[data-open]", (b) => (b.onclick = () => openDialog(b.dataset.open)));
const form = $(".search");
function adapt(f, land) {
  each("#" + f + " label", (l) => {
    const el = l.querySelector("input");
    if (!el) return;
    const hide =
      land &&
      (["rooms", "suites", "parking", "baths"].includes(el.name) ||
        (el.name === "f" &&
          !["Portaria", "Lançamento", "Condomínio fechado"].includes(
            el.value,
          )));
    l.hidden = hide;
    el.disabled = hide;
  });
}
if (form) {
  const type = form.elements.type;
  type.onchange = () => adapt("filters", type.value === "Lote");
  type.onchange();
  const purpose = form.elements.purpose;
  const priceLabel = () => {
    const rent = purpose.value === "Alugar";
    $(".priceLabel").textContent = rent ? "Aluguel mensal" : "Faixa de preço";
    form.elements.price.parentElement.firstChild.nodeValue = rent
      ? "Aluguel mínimo (R$)"
      : "Preço mínimo (R$)";
    form.elements.max.parentElement.firstChild.nodeValue = rent
      ? "Aluguel máximo (R$)"
      : "Preço máximo (R$)";
  };
  priceLabel();
  purpose.addEventListener("change", priceLabel);
  $(".range").addEventListener("click", () => form.elements.price.focus());
  if ($("#noBudget")) {
    const v = queryFor(form);
    for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content"])
      if (location.search && new URL(location.href).searchParams.has(k))
        v.set(k, new URL(location.href).searchParams.get(k));
    v.delete("max");
    v.delete("price");
    $("#noBudget").href = "/imoveis?" + v;
  }
  each(
    "[data-tab]",
    (b) =>
      (b.onclick = () => {
        const t = b.dataset.tab;
        each("[data-tab]", (x) => x.classList.toggle("active", x === b));
        const nextPurpose = t === "Alugar" ? t : "Comprar";
        if (purpose.value && purpose.value !== nextPurpose) {
          form.elements.price.value = "";
          form.elements.max.value = "";
          $(".range small").textContent = "Qualquer valor";
        }
        purpose.value = nextPurpose;
        priceLabel();
        if (t === "Lotes" || type.value === "Lote")
          type.value = t === "Lotes" ? "Lote" : "";
        $('#filters [value="Lançamento"]').checked = t === "Lançamentos";
        type.onchange();
      }),
  );
  form.addEventListener("formdata", (e) => {
    for (const [k, v] of [...e.formData]) if (!v) e.formData.delete(k);
  });
  const filters = $("#filters");
  for (const [min, max, description] of [
    ["price", "max", "O valor máximo deve ser igual ou maior que o mínimo."],
    ["area", "until", "A área máxima deve ser igual ou maior que a mínima."],
  ]) {
    const low = form.elements[min],
      high = form.elements[max];
    function validate() {
      high.setCustomValidity(
        low.value && high.value && +high.value < +low.value ? description : "",
      );
    }
    low.addEventListener("input", validate);
    high.addEventListener("input", validate);
  }
  filters.addEventListener(
    "invalid",
    () => {
      if (!filters.open) filters.showModal();
    },
    true,
  );
  filters.addEventListener("close", () => {
    const { max, price } = form.elements;
    const format = (v) => Number(v).toLocaleString("pt-BR");
    $(".range small").textContent = max.value
      ? "Até R$ " + format(max.value)
      : price.value
        ? "A partir de R$ " + format(price.value)
        : "Qualquer valor";
  });
}
let step = 0;
const guide = $("#guide"),
  steps = guide.querySelectorAll("fieldset");
function go(i) {
  steps[step].hidden = true;
  step = i;
  steps[i].hidden = false;
  $("#back").hidden = !i;
  $("#early").hidden = i === 0 || i === 5;
  if (i === 3)
    steps[i].querySelector("h3").textContent =
      guide.elements.objetivo.value === "Alugar"
        ? "Quanto pretende pagar por mês?"
        : "Qual é o preço máximo em reais?";
  $("#guide .dark").textContent = i === 5 ? "Ver imóveis" : "Continuar";
  adapt("guide", guide.elements.type.value === "Lote");
}
$("#back").onclick = () => go(step - 1);
let early = false;
$("#early").onclick = () => {
  early = true;
  guide.requestSubmit();
  early = false;
};
guide.onsubmit = (e) => {
  e.preventDefault();
  const goal = guide.elements.objetivo.value;
  if (step === 0 && goal === "Construir") guide.elements.type.value = "Lote";
  if (step < 5 && !early) return go(step + 1);
  eventIV3(early ? "short_property_quiz" : "complete_property_quiz");
  const params = queryFor(guide);
  if (goal && !goal.startsWith("Conhecer"))
    params.set("purpose", goal === "Alugar" ? "Alugar" : "Comprar");
  location.href = "/imoveis?" + params;
};
const saved = $("#saved")?.dataset.key,
  params = new URLSearchParams(location.search);
/** @param {'localStorage'|'sessionStorage'} kind */
function storeFor(kind) {
  const prefix = document.body.dataset.demo === "true" ? "" : "live-";
  const memory = new Map();
  return {
    getItem(k) {
      k = prefix + k;
      try {
        return window[kind].getItem(k);
      } catch {
        return memory.get(k);
      }
    },
    setItem(k, v) {
      k = prefix + k;
      try {
        window[kind].setItem(k, v);
      } catch {
        memory.set(k, v);
        notice(
          "Armazenamento indisponível. A seleção vale apenas nesta página.",
        );
      }
    },
    removeItem(k) {
      k = prefix + k;
      memory.delete(k);
      try {
        window[kind].removeItem(k);
      } catch {
        return;
      }
    },
  };
}
const prefs = storeFor("localStorage"),
  visitStore = storeFor("sessionStorage");
function parseStored(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
const read = (k) => {
  const a = parseStored(prefs.getItem("iv3-" + k));
  return Array.isArray(a)
    ? [...new Set(a.filter((id) => typeof id === "string"))].slice(
        0,
        k === "comparar" ? 3 : 100,
      )
    : [];
};

const write = (k, v) => prefs.setItem("iv3-" + k, JSON.stringify(v));
let shared =
  saved &&
  params
    .get("ids")
    ?.split(",")
    .slice(0, saved === "comparar" ? 3 : 100);
const get = (k) => (shared && k === saved ? shared : read(k));
function update() {
  for (const [k, attr] of [
    ["favoritos", "save"],
    ["comparar", "compare"],
  ]) {
    const ids = get(k);
    each("[data-" + attr + "]", (b) => {
      const id = b.dataset[attr],
        has = ids.includes(id);
      b.classList.toggle("selected", has);
      b.setAttribute("aria-pressed", has);
      if (attr === "compare") b.textContent = has ? "Remover" : "Comparar";
      b.onclick = () => {
        if (!has && attr === "compare" && ids.length >= 3)
          return notice("Compare até três imóveis. Remova um para continuar.");
        const next = has ? ids.filter((x) => x !== id) : [...ids, id];
        if (shared && k === saved) shared = next;
        else write(k, next);
        update();
      };
    });
    if (saved === k) {
      let any = false;
      each("[data-id]", (x) => {
        x.hidden = !ids.includes(x.dataset.id);
        if (!x.hidden) any = true;
      });
      $("#empty").hidden = any;
      if ($(".table")) $(".table").hidden = !any;
      $("#clear").onclick = () => {
        if (shared) shared = [];
        else write(k, []);
        update();
      };
    }
  }
  $("sup").textContent = get("favoritos").length || "";
  const n = get("comparar").length;
  $("#compare").hidden = !n || saved === "comparar";
  $("#compare").textContent = "Comparar (" + n + ")";
}
update();
onstorage = update;
onpageshow = update;
each(
  ".share",
  (b) =>
    (b.onclick = async () => {
      const u = new URL(location.href);
      for (const key of [...u.searchParams.keys()])
        if (key.startsWith("utm_") || ["fbclid", "gclid"].includes(key))
          u.searchParams.delete(key);
      if (saved) u.searchParams.set("ids", get(saved).join(","));
      try {
        await navigator.clipboard.writeText(u.href);
        notice("Link copiado");
      } catch {
        prompt("Copie o link", u.href);
      }
    }),
);
const message = $("#msg");
const baseURL = new URL(location.href);
const context = document.body.dataset;
const campaign = new URLSearchParams();
for (const key of ["utm_source", "utm_campaign", "utm_medium", "utm_content"]) {
  const value = baseURL.searchParams.get(key);
  if (value && /^[a-zA-Z0-9_.-]{1,80}$/.test(value)) campaign.set(key, value);
}
if (campaign.size) {
  each(
    'article a, .categories a, .shortcuts a, a.visit, a[href^="/financiamento?"], .hero .buttons a, .feature a, .moreType, header nav a, #menu a',
    (a) => {
      const u = new URL(a.href);
      campaign.forEach((v, k) => u.searchParams.set(k, v));
      a.href = u.href;
    },
  );
  for (const f of [form, guide])
    if (f)
      campaign.forEach((v, k) => {
        const field = document.createElement("input");
        field.type = "hidden";
        field.name = k;
        field.value = v;
        f.append(field);
      });
}
if ($(".propertyhead"))
  message.value += "\n" + location.origin + location.pathname;
else if (context.ref && $("#lead p a"))
  message.value += "\n" + location.origin + $("#lead p a").pathname;
else if (context.ref && $(".finance .moreType"))
  message.value += "\n" + location.origin + $(".finance .moreType").pathname;
if ($("#lead") && ["/vender", "/contato"].includes(location.pathname)) {
  $("#fallback").addEventListener("click", (e) => {
    e.preventDefault();
    $("#chat").close();
    $("#lead [name=name]").focus();
  });
}
if ($(".propertyhead")) {
  const lastSearch = visitStore.getItem("iv3-search");
  if (
    lastSearch &&
    /^\/(imoveis|comprar|alugar|apartamentos|casas|lotes|comerciais|lancamentos|investir|regioes)(\?|\/|$)/.test(
      lastSearch,
    ) &&
    document.referrer.startsWith(location.origin + "/") &&
    new URL(document.referrer).pathname === lastSearch.split("?")[0]
  ) {
    const link = $(".crumb a[href='/imoveis']");
    link.href = lastSearch;
    link.textContent = "Voltar à busca";
  }
}
if ($(".toolbar"))
  visitStore.setItem("iv3-search", location.pathname + location.search);
const lead = $("#lead");
if (lead) {
  const previewMode=context.preview==="true"
  if(previewMode)lead.querySelector("button").disabled=false
  const phone = lead.elements.phone;
  phone.oninput = () => phone.setCustomValidity("");
  lead.addEventListener("submit", (e) => {
    let digits = phone.value.replace(/[^0-9]/g, "");
    if (digits.length >= 12 && digits.startsWith("55"))
      digits = digits.slice(2);
    if (!/^\d{10,11}$/.test(digits) || /[^+0-9 ().-]/.test(phone.value)) {
      e.preventDefault();
      phone.setCustomValidity("Inclua o DDD e o número com 8 ou 9 dígitos.");
      phone.reportValidity();
      return;
    }
    if(previewMode){e.preventDefault();lead.reset();notice("Simulação concluída. Nenhum dado foi enviado.");return}
    phone.value = digits;
    visitStore.setItem(
      "iv3-submitted",
      JSON.stringify({
        event: lead.dataset.kind,
        source: context.source,
        at: Date.now(),
      }),
    );
  });
}
each(
  ".talk",
  (b) =>
    (b.onclick = () => {
      $("#menu").close();
      $("#chat").showModal();
    }),
);
if ($("#wa")) {
  message.oninput = () =>
    ($("#wa").href =
      "https://wa.me/5585989564931?text=" + encodeURIComponent(message.value));
  message.oninput();
}
const photos = [...document.querySelectorAll("[data-img]")].filter(
  (x) => x instanceof HTMLButtonElement,
);
let index = 0;
function view(i) {
  index = (i + photos.length) % photos.length;
  $("#viewer img").src = photos[index].dataset.img;
}
photos.forEach(
  (b, i) =>
    (b.onclick = () => {
      view(i);
      $("#viewer").showModal();
    }),
);
if (photos.length) {
  $("#prev").onclick = () => view(index - 1);
  $("#next").onclick = () => view(index + 1);
  $("#viewer").onkeydown = (e) => {
    if (e.key === "ArrowLeft") view(index - 1);
    if (e.key === "ArrowRight") view(index + 1);
  };
}
if ($("#upload"))
  $("#upload").onchange = async (e) => {
    const names = [];
    for (let f of e.target.files) {
      let r;
      try {
        r = await fetch("/photo", { method: "POST", body: f });
      } catch {
        names.push("Falha de rede. Tente enviar de novo.");
        $("#files").textContent = names.join(", ");
        continue;
      }
      names.push(r.ok ? await r.text() : "Erro no envio de " + f.name);
      $("#files").textContent = names.join(",");
    }
  };
$("#metrics").checked = prefs.getItem("iv3-consent") === "yes";
$("#metrics").onchange = (e) =>
  prefs.setItem("iv3-consent", e.target.checked ? "yes" : "no");
function eventIV3(event, details = {}) {
  if ($("#metrics").checked)
    (window.dataLayer ??= []).push({
      event,
      source: context.source,
      mode: context.demo === "true" ? "demo" : "live",
      ...details,
    });
}
if (photos.length)
  eventIV3(
    location.pathname.startsWith("/empreendimentos/")
      ? "view_development"
      : "view_property",
  );
if (form && location.pathname !== "/") eventIV3("search_properties");
for (const [s, name] of Object.entries({
  "#filters .dark": "apply_filter",
  "#wa": "click_whatsapp",
  ".share": saved
    ? "share_selection"
    : form
      ? "share_search"
      : "share_property",
  "#compare": "compare_properties",
}))
  each(s, (b) => b.addEventListener("click", () => eventIV3(name)));
each("[data-save]", (b) =>
  b.addEventListener("click", () =>
    eventIV3(
      b.classList.contains("selected")
        ? "add_to_favorites"
        : "remove_from_favorites",
    ),
  ),
);

if ($("#calc"))
  $("#calc").addEventListener("submit", () => {
    if ($("#calc p").textContent.includes("Primeira parcela"))
      eventIV3("calculate_financing");
  });
if ($(".toolbar")?.dataset.results === "0") eventIV3("empty_results");
each("article a", (a) =>
  a.addEventListener("click", () => eventIV3("select_property")),
);
each(".talk", (b) =>
  b.addEventListener("click", () => eventIV3("preview_whatsapp")),
);
each('a[href*="visita=1"]', (a) =>
  a.addEventListener("click", () => eventIV3("open_visit")),
);
each("[data-short]", (a) =>
  a.addEventListener("click", () =>
    eventIV3("quick_search", { shortcut: a.dataset.short }),
  ),
);
if (lead)
  lead.addEventListener(
    "input",
    () => eventIV3("start_form", { kind: lead.dataset.kind }),
    { once: true },
  );
if ($("#received")) {
  const pending = parseStored(visitStore.getItem("iv3-submitted") || "null");
  visitStore.removeItem("iv3-submitted");
  if (pending && Date.now() - pending.at < 120000) {
    eventIV3(pending.event, { source: pending.source });
    if (pending.event === "request_visit")
      $("#receipt").textContent =
        "A visita só fica agendada após a confirmação da equipe.";
  }
}
const fallback = $("#fallback");
if (fallback.dataset.summary) {
  fallback.addEventListener("click", () =>
    visitStore.setItem(
      "iv3-criteria",
      JSON.stringify({ time: Date.now(), value: fallback.dataset.summary }),
    ),
  );
}
if (lead && lead.dataset.kind === "submit_lead" && !context.ref) {
  const prev = parseStored(visitStore.getItem("iv3-criteria") || "null");
  if (
    prev &&
    Date.now() - prev.time < 60000 &&
    document.referrer.startsWith(location.origin + "/") &&
    !lead.elements.message.value
  ) {
    lead.elements.message.value =
      "Procuro imóveis com este perfil — " + prev.value + ".";
  }
  visitStore.removeItem("iv3-criteria");
}
