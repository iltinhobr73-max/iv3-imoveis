function calculate(value, down, n, annual, system) {
  if (!(
    value > down &&
    down >= 0 &&
    annual >= 0 &&
    n >= 1 &&
    n <= 600 &&
    Number.isInteger(n)
  ))
    throw Error(
      "Revise os valores. A entrada deve ser menor que o preço e o prazo de 1 a 600 meses.",
    );
  const p = value - down,
    i = Math.expm1(Math.log1p(annual / 100) / 12);
  const payment = i ? (p * i) / -Math.expm1(-n * Math.log1p(i)) : p / n;
  return system === "Price"
    ? [payment, payment, n * payment]
    : [p / n + p * i, (p / n) * (1 + i), p + (p * i * (n + 1)) / 2];
}
if (typeof module !== "undefined") module.exports = calculate;
else
  document.querySelector("#calc").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = /** @type {HTMLFormElement} */ (e.target),
      out = f.querySelector("p");
    try {
      out.textContent = calculate(
        +f.querySelectorAll("input")[0].value,
        +f.querySelectorAll("input")[1].value,
        +f.querySelectorAll("input")[2].value,
        +f.querySelectorAll("input")[3].value,
        f.querySelector("select").value,
      )
        .map(
          (x, i) =>
            ["Primeira parcela", "Última parcela", "Total das parcelas"][i] +
            " " +
            x.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
        )
        .join(" · ");
    } catch (err) {
      out.textContent = err.message;
    }
  });
