// Utilidades
const $ = (sel) => document.querySelector(sel);
const fmt = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });

const inputs = {
  monto: $("#monto"),
  plazo: $("#plazo"),
  tasa: $("#tasa"),
  tipo: $("#tipoTasa"),
};

const btnCalcular = $("#btnCalcular");
const btnLimpiar = $("#btnLimpiar");
const btnImprimir = $("#btnImprimir");
const btnCSV = $("#btnCSV");

const resumen = $("#resumen");
const tablaSection = $("#tablaSection");
const tbody = $("#tbody");

// Cálculo de cuota sistema francés
function calcularCuota(monto, tasaMensual, nMeses) {
  if (nMeses <= 0) return 0;
  if (tasaMensual === 0) return monto / nMeses; // sin interés
  const r = tasaMensual;
  return (monto * r) / (1 - Math.pow(1 + r, -nMeses));
}

// Generar plan de pagos
function generarAmortizacion(monto, tasaMensual, nMeses, cuota) {
  const filas = [];
  let saldo = monto;

  for (let mes = 1; mes <= nMeses; mes++) {
    const interes = saldo * tasaMensual;
    let capital = cuota - interes;

    // Ajuste del último mes para evitar saldo negativo por redondeos
    if (mes === nMeses) {
      capital = saldo; // cancelás todo el saldo
    }

    const cuotaReal = capital + interes;
    saldo = Math.max(0, saldo - capital);

    filas.push({
      mes,
      cuota: cuotaReal,
      interes,
      capital,
      saldo,
    });
  }
  return filas;
}

function validar() {
  const monto = parseFloat(inputs.monto.value);
  const plazo = parseInt(inputs.plazo.value, 10);
  const tasa = parseFloat(inputs.tasa.value);

  if (!(monto > 0) || !(plazo > 0) || !(tasa >= 0)) {
    throw new Error("Completá todos los campos con valores válidos.");
  }
  return { monto, plazo, tasa };
}

function construirResumen(cuota, totalInteres, totalPagado, tasaMensual) {
  resumen.innerHTML = `
    <div><strong>Cuota mensual:</strong> ${fmt.format(cuota)}</div>
    <div><strong>Total pagado:</strong> ${fmt.format(totalPagado)}</div>
    <div><strong>Total de intereses:</strong> ${fmt.format(totalInteres)}</div>
    <div><strong>Tasa mensual equivalente:</strong> ${(tasaMensual * 100).toFixed(4)}%</div>
  `;
  resumen.classList.remove("hidden");
}

function renderTabla(filas) {
  tbody.innerHTML = "";
  const frag = document.createDocumentFragment();

  filas.forEach(({ mes, cuota, interes, capital, saldo }) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${mes}</td>
      <td>${fmt.format(cuota)}</td>
      <td>${fmt.format(interes)}</td>
      <td>${fmt.format(capital)}</td>
      <td>${fmt.format(saldo)}</td>
    `;
    frag.appendChild(tr);
  });

  tbody.appendChild(frag);
  tablaSection.classList.remove("hidden");
}

btnCalcular.addEventListener("click", () => {
  try {
    const { monto, plazo, tasa } = validar();

    // Convertir tasa al periodo mensual
    // Si viene anual, dividimos por 12 (tasa nominal anual /12).
    // Si preferís TEA -> TEM, reemplazar por: Math.pow(1+tasaAnual, 1/12)-1
    let tasaMensual = (tasa / 100);
    if (inputs.tipo.value === "anual") {
      tasaMensual = tasaMensual / 12; // TNA -> TM
      // Para usar TEA -> TEM comentar la línea de arriba y descomentar esta:
      // tasaMensual = Math.pow(1 + tasaMensual, 1/12) - 1;
    }

    const cuota = calcularCuota(monto, tasaMensual, plazo);
    const plan = generarAmortizacion(monto, tasaMensual, plazo, cuota);

    const totalPagado = plan.reduce((acc, f) => acc + f.cuota, 0);
    const totalInteres = plan.reduce((acc, f) => acc + f.interes, 0);

    construirResumen(cuota, totalInteres, totalPagado, tasaMensual);
    renderTabla(plan);

    // Guardar último resultado por si exportás CSV
    window.__ultimoPlan__ = { plan, cuota, totalPagado, totalInteres, tasaMensual, monto, plazo };
  } catch (e) {
    resumen.textContent = e.message;
    resumen.classList.remove("hidden");
    tablaSection.classList.add("hidden");
  }
});

btnLimpiar.addEventListener("click", () => {
  Object.values(inputs).forEach((el) => (el.value = ""));
  resumen.classList.add("hidden");
  tablaSection.classList.add("hidden");
  tbody.innerHTML = "";
  window.__ultimoPlan__ = null;
});

btnImprimir.addEventListener("click", () => {
  window.print();
});

btnCSV.addEventListener("click", () => {
  const data = window.__ultimoPlan__;
  if (!data) return;

  const { plan, cuota, totalPagado, totalInteres, tasaMensual, monto, plazo } = data;
  const header = "Mes,Cuota,Interes,Capital,Saldo\n";
  const rows = plan
    .map(
      (f) =>
        `${f.mes},${f.cuota.toFixed(2)},${f.interes.toFixed(2)},${f.capital.toFixed(2)},${f.saldo.toFixed(2)}`
    )
    .join("\n");

  const meta =
    `\n\nResumen,,,\n` +
    `Monto,${monto.toFixed(2)}\n` +
    `Plazo (meses),${plazo}\n` +
    `Cuota,${cuota.toFixed(2)}\n` +
    `Total pagado,${totalPagado.toFixed(2)}\n` +
    `Total intereses,${totalInteres.toFixed(2)}\n` +
    `Tasa mensual,${(tasaMensual * 100).toFixed(4)}%\n`;

  const csv = header + rows + meta;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "plan_amortizacion.csv";
  a.click();
  URL.revokeObjectURL(url);
});
