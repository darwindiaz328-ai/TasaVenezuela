let rates = {
  USD_BCV: 0,
  EUR_BCV: 0,
  USDT_BINANCE: 0
};
let historialCompleto = {};
let fechaActualActiva = "";
let fechaHoyPorDefecto = "";
let maxFechaPermitida = "";
let minFechaPermitida = "";

const CACHE_KEY_HISTORIAL = "tasavzla_historial_cache";
const CACHE_KEY_UPDATE_INFO = "tasavzla_last_update_info";
let isOfflineMode = false;
let lastReceivedUpdateInfo = null;

function getHoyVenezuelaISO() {
  const ahora = new Date();
  const utc = ahora.getTime() + (ahora.getTimezoneOffset() * 60000);
  const venezuela = new Date(utc - (4 * 3600000));
  const year = venezuela.getFullYear();
  const month = String(venezuela.getMonth() + 1).padStart(2, '0');
  const day = String(venezuela.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function obtenerFechaLocalFormateada(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function recuperarInfoUltimaActualizacion() {
  try {
    const guardado = localStorage.getItem(CACHE_KEY_UPDATE_INFO);
    if (guardado) {
      return JSON.parse(guardado);
    }
  } catch (e) {
    console.warn("Error leyendo última actualización de localStorage:", e);
  }
  return null;
}

function formatearHoraCorta(dateObj) {
  let horas = dateObj.getHours();
  const minutos = String(dateObj.getMinutes()).padStart(2, '0');
  const periodo = horas >= 12 ? 'p.m.' : 'a.m.';
  horas = horas % 12 || 12;
  return `${horas}:${minutos} ${periodo}`;
}

function guardarActualizacionExitosa(data) {
  const ahora = new Date();
  const fechas = Object.keys(data).sort((a, b) => b.localeCompare(a));
  const fechaMasReciente = fechas.length > 0 ? fechas[0] : getHoyVenezuelaISO();

  lastReceivedUpdateInfo = {
    timestamp: ahora.getTime(),
    fechaRegistroISO: fechaMasReciente,
    fechaTexto: formatearFechaBarras(obtenerFechaLocalFormateada(ahora)),
    horaTexto: formatearHoraCorta(ahora),
    origen: "red"
  };

  try {
    localStorage.setItem(CACHE_KEY_HISTORIAL, JSON.stringify(data));
    localStorage.setItem(CACHE_KEY_UPDATE_INFO, JSON.stringify(lastReceivedUpdateInfo));
  } catch (e) {
    console.warn("No se pudo guardar la caché offline en localStorage:", e);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  iniciarSplashScreen();
  cargarDatosYArrancar();

  const inputFecha = document.getElementById("input-fecha");
  const dateControlTrigger = document.getElementById("date-control-trigger");
  if (dateControlTrigger && inputFecha) {
    dateControlTrigger.addEventListener("click", (e) => {
      if (e.target !== inputFecha && typeof inputFecha.showPicker === "function") {
        try {
          inputFecha.showPicker();
        } catch (_) {
          // Algunos navegadores móviles manejan el toque directo sobre el input overlay
        }
      }
    });
  }

  if (inputFecha) {
    inputFecha.addEventListener("change", (e) => {
      const fechaSeleccionada = e.target.value;
      if (!fechaSeleccionada) return;

      // 1. Bloqueo estricto: solo se permite consultar fechas anteriores o la fecha actual
      if (maxFechaPermitida && fechaSeleccionada > maxFechaPermitida) {
        mostrarAvisoAlmanaque("⚠️ Solo es posible consultar fechas anteriores o la fecha actual.", true);
        inputFecha.value = fechaActualActiva;
        return;
      }

      // 2. Validar límite inferior del historial
      if (minFechaPermitida && fechaSeleccionada < minFechaPermitida) {
        mostrarAvisoAlmanaque(`⚠️ El historial cuenta con registros desde el ${formatearFechaBarras(minFechaPermitida)}.`, true);
        inputFecha.value = minFechaPermitida;
        consultarFechaAlmanaque(minFechaPermitida);
        return;
      }

      // 3. Consultar fecha
      consultarFechaAlmanaque(fechaSeleccionada);
    });
  }

  const btnRefresh = document.getElementById("btn-refresh");
  if (btnRefresh) {
    btnRefresh.addEventListener("click", () => {
      const icon = btnRefresh.querySelector(".refresh-icon");
      if (icon) icon.classList.add("spin");
      cargarDatosYArrancar().then(() => {
        if (!isOfflineMode) {
          mostrarToast("Tasas actualizadas correctamente");
        }
      }).finally(() => {
        setTimeout(() => { if (icon) icon.classList.remove("spin"); }, 600);
      });
    });
  }

  const btnRetryOffline = document.getElementById("btn-retry-offline");
  if (btnRetryOffline) {
    btnRetryOffline.addEventListener("click", () => {
      const icon = btnRetryOffline.querySelector("i");
      if (icon) icon.classList.add("spin");
      cargarDatosYArrancar().finally(() => {
        setTimeout(() => { if (icon) icon.classList.remove("spin"); }, 600);
      });
    });
  }

  // Detección reactiva de eventos de red
  window.addEventListener("online", () => {
    console.log("Conexión restablecida en el dispositivo. Actualizando datos...");
    cargarDatosYArrancar();
  });

  window.addEventListener("offline", () => {
    console.log("El dispositivo se ha quedado sin conexión. Cambiando a modo offline.");
    isOfflineMode = true;
    actualizarEstadoOfflineUI();
  });

  configurarCalculadora();
  configurarCopiarPortapapeles();
  configurarCompartir();
  configurarGraficoHistorico();
  configurarTema();
  configurarPWA();
  configurarNavegacionV47();
  inicializarRegistroDispositivoUnico();
  configurarPanelPrivadoDispositivos();
});

function aplicarHistorialEnUI(data) {
  if (!data || Object.keys(data).length === 0) return false;
  historialCompleto = data;

  const fechas = Object.keys(historialCompleto).sort((a, b) => b.localeCompare(a));
  const hoyVenezuela = getHoyVenezuelaISO();

  fechaHoyPorDefecto = fechas.length > 0 ? fechas[0] : hoyVenezuela;
  fechaActualActiva = fechaHoyPorDefecto;

  maxFechaPermitida = fechas.length > 0 && fechas[0] > hoyVenezuela ? fechas[0] : hoyVenezuela;
  minFechaPermitida = fechas.length > 0 ? fechas[fechas.length - 1] : "2024-01-01";

  if (historialCompleto[fechaHoyPorDefecto]) {
    rates = {
      USD_BCV: Number(historialCompleto[fechaHoyPorDefecto].USD || historialCompleto[fechaHoyPorDefecto].USD_BCV || 0),
      EUR_BCV: Number(historialCompleto[fechaHoyPorDefecto].EUR || historialCompleto[fechaHoyPorDefecto].EUR_BCV || 0),
      USDT_BINANCE: Number(historialCompleto[fechaHoyPorDefecto].USDT || historialCompleto[fechaHoyPorDefecto].USDT_BINANCE || 0)
    };
  }

  const inputFecha = document.getElementById("input-fecha");
  if (inputFecha) {
    inputFecha.max = maxFechaPermitida;
    inputFecha.min = minFechaPermitida;
    inputFecha.value = fechaHoyPorDefecto;
  }

  updateUI(fechaHoyPorDefecto);
  actualizarEstadoOfflineUI();
  return true;
}

async function cargarDatosYArrancar() {
  // 0. Pintado INSTANTÁNEO desde localStorage (0ms de espera, elimina pantalla en 0,00 al abrir)
  let pintadoDesdeCache = false;
  try {
    const guardado = localStorage.getItem(CACHE_KEY_HISTORIAL);
    if (guardado) {
      const datosLocales = JSON.parse(guardado);
      if (datosLocales && Object.keys(datosLocales).length > 0) {
        lastReceivedUpdateInfo = recuperarInfoUltimaActualizacion();
        isOfflineMode = typeof navigator.onLine === "boolean" ? !navigator.onLine : false;
        pintadoDesdeCache = aplicarHistorialEnUI(datosLocales);
      }
    }
  } catch (e) {
    console.warn("Error leyendo caché rápida de localStorage:", e);
  }

  let redExitosa = false;
  const hayRedAparente = typeof navigator.onLine === "boolean" ? navigator.onLine : true;

  // 1. Actualizar en segundo plano desde internet con timeout ágil
  if (hayRedAparente) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const ts = new Date().getTime();

      const resHistorial = await fetch("./historial.json?t=" + ts, {
        cache: "no-store",
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (resHistorial.ok) {
        const data = await resHistorial.json();
        if (data && Object.keys(data).length > 0) {
          redExitosa = true;
          isOfflineMode = false;
          guardarActualizacionExitosa(data);
          aplicarHistorialEnUI(data);
        }
      }
    } catch (error) {
      console.warn("Fallo al conectar con la red o timeout:", error);
      redExitosa = false;
    }
  }

  // 2. Si no hubo conexión o falló la red
  if (!redExitosa) {
    isOfflineMode = true;
    lastReceivedUpdateInfo = recuperarInfoUltimaActualizacion();

    if (!pintadoDesdeCache && Object.keys(historialCompleto).length === 0) {
      // Fallback estático de seguridad para primera apertura sin red
      try {
        const resFallback = await fetch("./historial.json");
        if (resFallback.ok) {
          const fbData = await resFallback.json();
          guardarActualizacionExitosa(fbData);
          aplicarHistorialEnUI(fbData);
          return;
        }
      } catch (e) {
        console.warn("Fallback estático no disponible:", e);
      }
    }
    actualizarEstadoOfflineUI();
  }
}

function actualizarEstadoOfflineUI() {
  const banner = document.getElementById("offline-banner");
  const txtFechaOffline = document.getElementById("offline-last-date");
  const elLastUpdate = document.getElementById("last-update-display");

  if (isOfflineMode) {
    // Mostrar banner exclusivamente cuando no hay conexión
    if (banner) {
      banner.style.display = "flex";
    }

    let detalle = "";
    if (lastReceivedUpdateInfo && lastReceivedUpdateInfo.horaTexto) {
      const fechaTexto = lastReceivedUpdateInfo.fechaTexto || formatearFechaBarras(lastReceivedUpdateInfo.fechaRegistroISO || fechaHoyPorDefecto);
      detalle = `${fechaTexto} a las ${lastReceivedUpdateInfo.horaTexto}`;
    } else if (fechaHoyPorDefecto) {
      detalle = formatearFechaBarras(fechaHoyPorDefecto);
    } else {
      detalle = "Datos almacenados localmente";
    }

    if (txtFechaOffline) {
      txtFechaOffline.textContent = detalle;
    }

    const liveDot = document.getElementById("live-status-dot");
    if (liveDot) liveDot.classList.add("offline");

    if (elLastUpdate) {
      const hora = (lastReceivedUpdateInfo && lastReceivedUpdateInfo.horaTexto)
        ? lastReceivedUpdateInfo.horaTexto
        : "--";
      elLastUpdate.innerHTML = `<span class="status-offline-pill">Offline</span> • ${hora}`;
    }
  } else {
    // Ocultar banner cuando hay conexión normal
    if (banner) {
      banner.style.display = "none";
    }

    const liveDot = document.getElementById("live-status-dot");
    if (liveDot) liveDot.classList.remove("offline");

    if (elLastUpdate) {
      const hora = (lastReceivedUpdateInfo && lastReceivedUpdateInfo.horaTexto)
        ? lastReceivedUpdateInfo.horaTexto
        : formatearHoraCorta(new Date());
      elLastUpdate.textContent = `En vivo • ${hora}`;
    }
  }
}

function volverATasaDeHoy() {
  const inputFecha = document.getElementById("input-fecha");
  if (fechaHoyPorDefecto && historialCompleto[fechaHoyPorDefecto]) {
    rates = {
      USD_BCV: Number(historialCompleto[fechaHoyPorDefecto].USD || historialCompleto[fechaHoyPorDefecto].USD_BCV || 0),
      EUR_BCV: Number(historialCompleto[fechaHoyPorDefecto].EUR || historialCompleto[fechaHoyPorDefecto].EUR_BCV || 0),
      USDT_BINANCE: Number(historialCompleto[fechaHoyPorDefecto].USDT || historialCompleto[fechaHoyPorDefecto].USDT_BINANCE || 0)
    };
    fechaActualActiva = fechaHoyPorDefecto;
    if (inputFecha) inputFecha.value = fechaHoyPorDefecto;
    updateUI(fechaHoyPorDefecto);
  }
}

function consultarFechaAlmanaque(fechaBuscada) {
  const inputFecha = document.getElementById("input-fecha");

  // 1. Coincidencia exacta en el historial
  if (historialCompleto[fechaBuscada]) {
    rates = {
      USD_BCV: Number(historialCompleto[fechaBuscada].USD || historialCompleto[fechaBuscada].USD_BCV || 0),
      EUR_BCV: Number(historialCompleto[fechaBuscada].EUR || historialCompleto[fechaBuscada].EUR_BCV || 0),
      USDT_BINANCE: Number(historialCompleto[fechaBuscada].USDT || historialCompleto[fechaBuscada].USDT_BINANCE || 0)
    };
    fechaActualActiva = fechaBuscada;
    if (inputFecha) inputFecha.value = fechaBuscada;
    updateUI(fechaBuscada);
    return;
  }

  // 2. Si no hay cotización exacta (ej. sábado, domingo o feriado bancario):
  // Buscar el día hábil anterior más cercano
  const fechas = Object.keys(historialCompleto).sort((a, b) => b.localeCompare(a));
  const fechaAnteriorCercana = fechas.find(f => f < fechaBuscada);

  if (fechaAnteriorCercana && historialCompleto[fechaAnteriorCercana]) {
    rates = {
      USD_BCV: Number(historialCompleto[fechaAnteriorCercana].USD || historialCompleto[fechaAnteriorCercana].USD_BCV || 0),
      EUR_BCV: Number(historialCompleto[fechaAnteriorCercana].EUR || historialCompleto[fechaAnteriorCercana].EUR_BCV || 0),
      USDT_BINANCE: Number(historialCompleto[fechaAnteriorCercana].USDT || historialCompleto[fechaAnteriorCercana].USDT_BINANCE || 0)
    };
    fechaActualActiva = fechaAnteriorCercana;
    if (inputFecha) inputFecha.value = fechaAnteriorCercana;
    updateUI(fechaAnteriorCercana);
    mostrarAvisoAlmanaque(`Sin cotización el ${formatearFechaBarras(fechaBuscada)} (fin de semana o feriado). Mostrando: ${formatearFechaBarras(fechaAnteriorCercana)}.`, false, true);
  } else {
    mostrarAvisoAlmanaque(`No se encontraron cotizaciones para la fecha ${formatearFechaBarras(fechaBuscada)}.`, true);
  }
}

function mostrarAvisoAlmanaque(mensaje, esError = false, mostrarVolverHoy = false) {
  const elNotice = document.getElementById("historical-notice");
  if (!elNotice) return;
  elNotice.style.display = "flex";
  elNotice.className = esError ? "historical-notice warning" : "historical-notice";
  const btnVolverHtml = mostrarVolverHoy ? '<button type="button" class="btn-back-today-inline" id="btn-volver-hoy-inline">Hoy</button>' : '';
  elNotice.innerHTML = `<div style="display:flex;align-items:center;gap:8px;flex:1;"><i class="fa-solid ${esError ? 'fa-triangle-exclamation' : 'fa-circle-info'}"></i><span>${mensaje}</span></div>${btnVolverHtml}`;

  const btnVolver = document.getElementById("btn-volver-hoy-inline");
  if (btnVolver) {
    btnVolver.addEventListener("click", volverATasaDeHoy);
  }

  if (esError) {
    setTimeout(() => {
      if (fechaActualActiva && fechaActualActiva !== fechaHoyPorDefecto) {
        mostrarIndicadorFechaAnterior(fechaActualActiva);
      } else {
        elNotice.style.display = "none";
      }
    }, 4000);
  }
}

function mostrarIndicadorFechaAnterior(fecha) {
  const elNotice = document.getElementById("historical-notice");
  if (!elNotice) return;
  elNotice.style.display = "flex";
  elNotice.className = "historical-notice";
  elNotice.innerHTML = `<div style="display:flex;align-items:center;gap:8px;flex:1;"><i class="fa-solid fa-clock-rotate-left"></i><span>Consultando fecha: <strong>${formatearFechaBarras(fecha)}</strong></span></div><button type="button" class="btn-back-today-inline" id="btn-volver-hoy-inline">Volver a hoy</button>`;
  const btnVolver = document.getElementById("btn-volver-hoy-inline");
  if (btnVolver) {
    btnVolver.addEventListener("click", volverATasaDeHoy);
  }
}

function formatearNumero(valor) {
  const num = Number(valor);
  if (!isFinite(num)) return "0,00";
  const rounded = Math.round(num * 100) / 100;
  const neg = rounded < 0;
  const [entero, decimal] = Math.abs(rounded).toFixed(2).split(".");
  const enteroMiles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${neg ? "-" : ""}${enteroMiles},${decimal}`;
}

function formatearNumeroPagoMovil(valor) {
  const num = Number(valor);
  if (isNaN(num)) return "0,00";
  return num.toFixed(2).replace(".", ",");
}

function normalizarTokenNumerico(token) {
  let s = String(token).trim();
  if (!s) return 0;
  if (s.includes(".") && s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function normalizarOperadoresExpresion(valorStr) {
  return String(valorStr || "")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-");
}

function tieneOperadorMatematico(valorStr) {
  if (!valorStr) return false;
  const sinSignoInicial = normalizarOperadoresExpresion(valorStr).trim().replace(/^[+-]/, "");
  return /[+\-*/]/.test(sinSignoInicial);
}

function evaluarExpresionMatematica(valorStr) {
  if (!valorStr) return 0;
  let expr = normalizarOperadoresExpresion(valorStr).replace(/\s+/g, "").replace(/[+\-*/]+$/, "");
  if (!expr) return 0;

  if (!tieneOperadorMatematico(expr)) {
    return normalizarTokenNumerico(expr);
  }

  // Tokenizar números y operadores +, -, *, /
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if ("+-*/".includes(ch)) {
      if ((ch === "+" || ch === "-") && (tokens.length === 0 || typeof tokens[tokens.length - 1] === "string")) {
        let numStr = ch;
        i++;
        while (i < expr.length && !"+-*/".includes(expr[i])) {
          numStr += expr[i++];
        }
        tokens.push(normalizarTokenNumerico(numStr));
      } else {
        tokens.push(ch);
        i++;
      }
    } else {
      let numStr = "";
      while (i < expr.length && !"+-*/".includes(expr[i])) {
        numStr += expr[i++];
      }
      tokens.push(normalizarTokenNumerico(numStr));
    }
  }

  if (tokens.length === 0) return 0;

  // Primera pasada: * y /
  const reducida = [typeof tokens[0] === "number" ? tokens[0] : 0];
  for (let idx = 1; idx < tokens.length; idx += 2) {
    const op = tokens[idx];
    const rhs = typeof tokens[idx + 1] === "number" ? tokens[idx + 1] : null;
    if (rhs === null) break;
    if (op === "*") {
      reducida[reducida.length - 1] *= rhs;
    } else if (op === "/") {
      reducida[reducida.length - 1] = rhs !== 0 ? reducida[reducida.length - 1] / rhs : 0;
    } else {
      reducida.push(op, rhs);
    }
  }

  // Segunda pasada: + y -
  let total = reducida[0];
  for (let idx = 1; idx < reducida.length; idx += 2) {
    const op = reducida[idx];
    const rhs = typeof reducida[idx + 1] === "number" ? reducida[idx + 1] : 0;
    if (op === "+") total += rhs;
    else if (op === "-") total -= rhs;
  }

  return isFinite(total) ? Math.max(0, total) : 0;
}

function parsearNumero(valorStr) {
  return evaluarExpresionMatematica(valorStr);
}

function updateUI(fechaMostrar) {
  const elDolar = document.getElementById("val-dolar");
  const elEuro = document.getElementById("val-euro");
  const elBinance = document.getElementById("val-binance");

  if (elDolar)   elDolar.textContent   = rates.USD_BCV ? formatearNumero(rates.USD_BCV) : "0,00";
  if (elEuro)    elEuro.textContent    = rates.EUR_BCV ? formatearNumero(rates.EUR_BCV) : "0,00";
  if (elBinance) elBinance.textContent = rates.USDT_BINANCE ? formatearNumero(rates.USDT_BINANCE) : "0,00";

  // Buscar la fecha anterior con cotización real disponible en el historial
  let datosAnteriores = null;
  const fechasOrdenadas = Object.keys(historialCompleto).sort((a, b) => b.localeCompare(a));
  const fechaPrevia = fechasOrdenadas.find(f => f < fechaMostrar);
  if (fechaPrevia && historialCompleto[fechaPrevia]) {
    datosAnteriores = historialCompleto[fechaPrevia];
  }

  const elTrendDolar = document.getElementById("trend-dolar");
  const elTrendEuro = document.getElementById("trend-euro");
  const elTrendBinance = document.getElementById("trend-binance");

  if (datosAnteriores) {
    aplicarEstiloTendencia(elTrendDolar, rates.USD_BCV, datosAnteriores.USD || datosAnteriores.USD_BCV);
    aplicarEstiloTendencia(elTrendEuro, rates.EUR_BCV, datosAnteriores.EUR || datosAnteriores.EUR_BCV);
    aplicarEstiloTendencia(elTrendBinance, rates.USDT_BINANCE, datosAnteriores.USDT || datosAnteriores.USDT_BINANCE);
  } else {
    if (elTrendDolar) { elTrendDolar.textContent = "--"; elTrendDolar.style.color = ""; }
    if (elTrendEuro) { elTrendEuro.textContent = "--"; elTrendEuro.style.color = ""; }
    if (elTrendBinance) { elTrendBinance.textContent = "--"; elTrendBinance.style.color = ""; }
  }

  // Cálculo y actualización de la Tarjeta de Brecha Cambiaria (Spread)
  const elBrechaPct = document.getElementById("val-brecha-pct");
  const elBrechaDiff = document.getElementById("val-brecha-diff");
  const elBrechaBar = document.getElementById("spread-bar-fill");
  const elBrechaFooter = document.getElementById("spread-footer-text");
  const cardBrecha = document.getElementById("card-brecha");

  if (rates.USD_BCV > 0 && rates.USDT_BINANCE > 0) {
    const usdBcv = Number(rates.USD_BCV);
    const usdBinance = Number(rates.USDT_BINANCE);
    const diff = usdBinance - usdBcv;
    const pct = (diff / usdBcv) * 100;
    const signo = pct >= 0 ? "+" : "";

    if (elBrechaPct) {
      elBrechaPct.textContent = `${signo}${formatearNumero(pct)}%`;
    }

    const diffSigno = diff >= 0 ? "+" : "-";
    const textoBs = `${diffSigno}Bs. ${formatearNumero(Math.abs(diff))}`;

    const elBrechaDiffInline = document.getElementById("val-brecha-diff-inline");
    if (elBrechaDiffInline) {
      elBrechaDiffInline.textContent = textoBs;
    }

    if (elBrechaDiff) {
      elBrechaDiff.textContent = `Diferencia de ${textoBs} por dólar respecto al oficial`;
    }

    const maxEscala = pct > 25 ? Math.ceil(pct / 10) * 10 : 25;
    const midEscala = maxEscala / 2;

    if (elBrechaBar) {
      const barWidth = Math.min(Math.max((pct / maxEscala) * 100, 4), 100);
      elBrechaBar.style.width = `${barWidth}%`;
    }

    // Actualizar Velocímetro Semicircular SVG (longitud arco = 169.65)
    const gaugeFill = document.getElementById("spread-gauge-fill");
    if (gaugeFill) {
      const arcLen = 169.65;
      const ratio = Math.min(Math.max(pct / maxEscala, 0.04), 1);
      gaugeFill.style.strokeDashoffset = String((arcLen * (1 - ratio)).toFixed(2));
    }
    const elGaugePct = document.getElementById("val-brecha-gauge-pct");
    if (elGaugePct) {
      elGaugePct.textContent = `${formatearNumero(Math.abs(pct))}%`;
    }
    const elBrechaLevel = document.getElementById("val-brecha-level");
    if (elBrechaLevel) {
      if (pct >= 12) elBrechaLevel.textContent = "Brecha Alta";
      else if (pct >= 6) elBrechaLevel.textContent = "Brecha Media";
      else elBrechaLevel.textContent = "Brecha Baja";
    }

    const fmtTick = (val) => `${String(val).replace(".", ",")}%`;
    const elScaleMid = document.getElementById("spread-scale-mid");
    const elScaleMax = document.getElementById("spread-scale-max");
    if (elScaleMid) elScaleMid.textContent = fmtTick(midEscala);
    if (elScaleMax) elScaleMax.textContent = `${fmtTick(maxEscala)}+`;

    if (elBrechaFooter) {
      if (pct > 0) {
        elBrechaFooter.textContent = `Mercado P2P cotiza ${formatearNumero(pct)}% por encima del oficial`;
      } else if (pct < 0) {
        elBrechaFooter.textContent = `Mercado P2P cotiza ${formatearNumero(Math.abs(pct))}% por debajo del oficial`;
      } else {
        elBrechaFooter.textContent = `Mercado P2P y BCV cotizan exactamente a la par`;
      }
    }

    if (cardBrecha) cardBrecha.style.display = "";
  } else {
    if (cardBrecha) cardBrecha.style.display = "none";
  }

  // Actualizar fecha mostrada en la barra (ej. "15 Dic 2026") y etiquetas BCV (DD/MM + Mín/Máx 7D)
  const elSelectedDate = document.getElementById("selected-date-display");
  if (elSelectedDate) {
    elSelectedDate.textContent = formatearFechaCortaMes(fechaMostrar);
  }

  const partesFecha = String(fechaMostrar || "").split("-");
  const cortaDM = partesFecha.length === 3 ? `${partesFecha[2]}/${partesFecha[1]}` : "";
  const elDescDolar = document.getElementById("desc-dolar");
  const elDescEuro = document.getElementById("desc-euro");
  if (elDescDolar) elDescDolar.textContent = cortaDM ? `Última fijación BCV • ${cortaDM}` : "Última fijación BCV";
  if (elDescEuro) elDescEuro.textContent = cortaDM ? `BCV ${cortaDM}` : "Tasa oficial BCV";

  // Actualizar indicador de última actualización respetando el modo offline
  actualizarEstadoOfflineUI();

  // Mostrar aviso solo si se consulta una fecha anterior
  const elNotice = document.getElementById("historical-notice");
  if (fechaMostrar !== fechaHoyPorDefecto) {
    mostrarIndicadorFechaAnterior(fechaMostrar);
  } else if (elNotice && !elNotice.classList.contains("warning")) {
    elNotice.style.display = "none";
  }

  // Actualizar mini-sparklines de los últimos 7 días en Dólar, Euro y USDT
  dibujarMiniSparklines(fechaMostrar);

  // Sincronizar vistas secundarias (Comparador, Alertas, Perfil y Gráfico completo)
  if (typeof window.__syncVistasV47 === "function") {
    window.__syncVistasV47();
  }

  const inputVes = document.getElementById("input-ves");
  if (inputVes && inputVes.value) {
    inputVes.dispatchEvent(new Event("input"));
  }
}

function dibujarSparklineSerie(canvasId, extractor, esHero = false, fechaLimite = null) {
  const spark = document.getElementById(canvasId);
  if (!spark) return;

  const limite = fechaLimite || fechaActualActiva || fechaHoyPorDefecto || "9999-12-31";
  const fechas = Object.keys(historialCompleto)
    .filter((f) => f <= limite)
    .sort((a, b) => a.localeCompare(b))
    .slice(-7);

  const valores = fechas
    .map((f) => extractor(historialCompleto[f]))
    .filter((v) => v > 0);

  const dpr = window.devicePixelRatio || 1;
  const w = spark.clientWidth || (esHero ? 140 : 120);
  const h = spark.clientHeight || (esHero ? 52 : 22);
  spark.width = Math.round(w * dpr);
  spark.height = Math.round(h * dpr);

  const ctx = spark.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  if (valores.length < 2) return;

  const minV = Math.min(...valores);
  const maxV = Math.max(...valores);
  const rawSpan = maxV - minV;
  const isFlat = rawSpan < 0.0001;
  const diffDia = valores[valores.length - 1] - valores[valores.length - 2];
  const esClaro = document.documentElement.getAttribute("data-theme") === "light";

  let color;
  if (Math.abs(diffDia) < 0.0001) {
    color = esClaro ? "#64748b" : "#94a3b8";
  } else if (diffDia > 0) {
    color = esClaro ? "#16a34a" : "#22c55e";
  } else {
    color = esClaro ? "#dc2626" : "#f87171";
  }

  const padX = esHero ? 6 : 4;
  const padY = esHero ? 7 : 4;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;

  const pts = valores.map((v, i) => ({
    x: padX + (i / (valores.length - 1)) * plotW,
    y: isFlat ? (padY + plotH * 0.55) : (padY + (1 - (v - minV) / rawSpan) * plotH)
  }));

  function traceSmoothPath() {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const xc = (pts[i].x + pts[i + 1].x) / 2;
      const yc = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  }

  const areaGrad = ctx.createLinearGradient(0, padY, 0, h);
  areaGrad.addColorStop(0, isFlat ? `${color}22` : `${color}42`);
  areaGrad.addColorStop(1, `${color}00`);
  ctx.beginPath();
  traceSmoothPath();
  ctx.lineTo(pts[pts.length - 1].x, h);
  ctx.lineTo(pts[0].x, h);
  ctx.closePath();
  ctx.fillStyle = areaGrad;
  ctx.fill();

  ctx.save();
  if (esHero && !esClaro) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
  }
  ctx.beginPath();
  traceSmoothPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = esHero ? 2.4 : 1.9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();

  const last = pts[pts.length - 1];
  ctx.beginPath();
  ctx.arc(last.x, last.y, esHero ? 3.4 : 2.5, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function dibujarMiniSparklines(fechaLimite) {
  dibujarSparklineSerie("spark-dolar", (d) => Number(d?.USD || d?.USD_BCV || 0), true, fechaLimite);
  dibujarSparklineSerie("spark-euro", (d) => Number(d?.EUR || d?.EUR_BCV || 0), false, fechaLimite);
  dibujarSparklineSerie("spark-binance", (d) => Number(d?.USDT || d?.USDT_BINANCE || 0), false, fechaLimite);
}

function formatearFechaDMA(fechaStr) {
  if (!fechaStr) return "";
  const partes = fechaStr.split("-");
  if (partes.length === 3) {
    return `${partes[2]}-${partes[1]}-${partes[0]}`;
  }
  return fechaStr;
}

function formatearFechaBarras(fechaStr) {
  if (!fechaStr) return "";
  const partes = fechaStr.split("-");
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return fechaStr;
}

function formatearFechaCortaMes(fechaStr) {
  if (!fechaStr) return "-- --- ----";
  const meses = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const partes = String(fechaStr).split("-");
  if (partes.length === 3) {
    const mesIdx = parseInt(partes[1], 10) - 1;
    const dia = parseInt(partes[2], 10);
    if (mesIdx >= 0 && mesIdx < 12 && !isNaN(dia)) {
      return `${dia} ${meses[mesIdx]} ${partes[0]}`;
    }
  }
  return formatearFechaBarras(fechaStr);
}

function aplicarEstiloTendencia(elemento, valorActual, valorAnterior) {
  if (!elemento) return;
  const esHeroPill = elemento.classList.contains("trend-pill-hero");
  elemento.classList.remove("trend-down", "trend-flat");

  if (!valorAnterior || Number(valorAnterior) === 0 || !valorActual || Number(valorActual) === 0) {
    elemento.textContent = "--";
    elemento.style.color = "";
    return;
  }
  const actual = Number(valorActual);
  const anterior = Number(valorAnterior);
  const diferencia = actual - anterior;
  const porcentaje = (diferencia / anterior) * 100;

  if (Math.abs(diferencia) < 0.0001) {
    elemento.innerHTML = `<span>Sin cambios</span>`;
    elemento.style.color = "var(--text-dim)";
    if (esHeroPill) elemento.classList.add("trend-flat");
    return;
  }

  const esAumento = diferencia > 0;
  const esBaja = diferencia < 0;
  const signo = esAumento ? "+" : (esBaja ? "-" : "");
  const difAbs = formatearNumero(Math.abs(diferencia));
  const porcAbs = formatearNumero(Math.abs(porcentaje));

  if (esHeroPill) {
    const tri = esAumento ? " ▲" : " ▼";
    elemento.textContent = `${signo}${difAbs} (${signo}${porcAbs}%)${tri}`;
    if (esBaja) elemento.classList.add("trend-down");
  } else {
    const flecha = esAumento ? "↗ " : "↘ ";
    elemento.textContent = `${flecha}${signo}${difAbs} (${signo}${porcAbs}%)`;
  }
  elemento.style.color = esAumento ? "var(--color-trend-up)" : "var(--color-trend-down)";
}

function actualizarBadgeExpresion(inputEl, resultado) {
  if (!inputEl) return;
  const label = document.querySelector(`label[for="${inputEl.id}"]`);
  if (!label) return;

  let badge = label.querySelector(".calc-expr-badge");
  if (tieneOperadorMatematico(inputEl.value)) {
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "calc-expr-badge";
      label.appendChild(badge);
    }
    badge.textContent = `= ${formatearNumero(resultado)}`;
  } else if (badge) {
    badge.remove();
  }
}

function marcarOperadorActivo(opActivo) {
  document.querySelectorAll(".btn-calc-op[data-op]").forEach((btn) => {
    const op = btn.getAttribute("data-op");
    if (op === "=") return;
    const activo = Boolean(opActivo) && op === opActivo;
    btn.classList.toggle("op-selected", activo);
    btn.setAttribute("aria-pressed", activo ? "true" : "false");
  });
}

function sincronizarOperadorDesdeTexto(texto) {
  const norm = normalizarOperadoresExpresion(String(texto || "").trim());
  const matches = norm.match(/[+\-*/]/g);
  if (!matches || matches.length === 0) {
    marcarOperadorActivo(null);
    return;
  }
  marcarOperadorActivo(matches[matches.length - 1]);
}

function animarPulsacionOperador(btnOp) {
  if (!btnOp) return;
  btnOp.classList.remove("op-pressed");
  void btnOp.offsetWidth;
  btnOp.classList.add("op-pressed");
  if (navigator.vibrate) {
    try { navigator.vibrate(12); } catch (_) {}
  }
  window.setTimeout(() => {
    btnOp.classList.remove("op-pressed");
  }, 340);
}

function limpiarBadgesExpresion() {
  document.querySelectorAll(".calc-expr-badge").forEach((b) => b.remove());
  marcarOperadorActivo(null);
}

function configurarCalculadora() {
  const inputVes = document.getElementById("input-ves");
  const inputUsd = document.getElementById("input-usd");
  const inputEur = document.getElementById("input-eur");
  const inputUsdt = document.getElementById("input-usdt");

  // Configuración del botón de reset
  const btnResetCalc = document.getElementById("btn-reset-calc");
  if (btnResetCalc) {
    btnResetCalc.addEventListener("click", () => {
      if (inputVes) inputVes.value = "";
      if (inputUsd) inputUsd.value = "";
      if (inputEur) inputEur.value = "";
      if (inputUsdt) inputUsdt.value = "";
      limpiarBadgesExpresion();
    });
  }

  const inputs = [inputVes, inputUsd, inputEur, inputUsdt];
  let ultimoInputActivo = inputUsd || inputVes;

  inputs.forEach(input => {
    if (!input) return;
    input.addEventListener("focus", (e) => {
      ultimoInputActivo = e.target;
      const limpio = parsearNumero(e.target.value);
      if (limpio === 0 && !tieneOperadorMatematico(e.target.value)) {
        e.target.value = "";
      }
    });

    input.addEventListener("input", (e) => {
      ultimoInputActivo = e.target;
      sincronizarOperadorDesdeTexto(e.target.value);
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.target.blur();
      }
    });

    input.addEventListener("blur", (e) => {
      const val = parsearNumero(e.target.value);
      if (e.target.value !== "") {
        e.target.value = formatearNumero(val);
      }
      actualizarBadgeExpresion(e.target, val);
      marcarOperadorActivo(null);
    });
  });

  // Botones de operadores rápidos para teclados numéricos móviles
  document.querySelectorAll(".btn-calc-op[data-op]").forEach((btnOp) => {
    // Evitar que tocar un operador robe el foco y cierre el teclado numérico en móvil
    const preventFocusLoss = (e) => e.preventDefault();
    btnOp.addEventListener("mousedown", preventFocusLoss);
    btnOp.addEventListener("pointerdown", preventFocusLoss);

    btnOp.addEventListener("click", (e) => {
      e.preventDefault();
      const targetInput = ultimoInputActivo || inputUsd;
      if (!targetInput) return;

      const op = btnOp.getAttribute("data-op");
      animarPulsacionOperador(btnOp);
      if (op === "=") {
        const val = parsearNumero(targetInput.value);
        if (targetInput.value.trim() !== "") {
          targetInput.value = formatearNumero(val);
        }
        actualizarBadgeExpresion(targetInput, val);
        marcarOperadorActivo(null);
        targetInput.dispatchEvent(new Event("input"));
      } else if (op) {
        const current = targetInput.value.trim();
        if (!current) {
          marcarOperadorActivo(op);
          targetInput.focus();
          return;
        }
        const cleaned = normalizarOperadoresExpresion(current).replace(/[+\-*/]+$/, "");
        targetInput.value = `${cleaned}${op}`;
        marcarOperadorActivo(op);
        targetInput.dispatchEvent(new Event("input"));
      }

      if (document.activeElement !== targetInput) {
        targetInput.focus();
      }
      try {
        const len = targetInput.value.length;
        targetInput.setSelectionRange(len, len);
      } catch (_) {}
    });
  });

  if (inputVes) {
    inputVes.addEventListener("input", (e) => {
      const val = parsearNumero(e.target.value);
      actualizarBadgeExpresion(e.target, val);
      if (e.target.value === "") {
        if (inputUsd) inputUsd.value = "";
        if (inputEur) inputEur.value = "";
        if (inputUsdt) inputUsdt.value = "";
        limpiarBadgesExpresion();
        return;
      }
      if (inputUsd) inputUsd.value = rates.USD_BCV > 0 ? formatearNumero(val / rates.USD_BCV) : "";
      if (inputEur) inputEur.value = rates.EUR_BCV > 0 ? formatearNumero(val / rates.EUR_BCV) : "";
      if (inputUsdt) inputUsdt.value = rates.USDT_BINANCE > 0 ? formatearNumero(val / rates.USDT_BINANCE) : "";
    });
  }

  if (inputUsd) {
    inputUsd.addEventListener("input", (e) => {
      const val = parsearNumero(e.target.value);
      actualizarBadgeExpresion(e.target, val);
      if (e.target.value === "") {
        if (inputVes) inputVes.value = "";
        if (inputEur) inputEur.value = "";
        if (inputUsdt) inputUsdt.value = "";
        limpiarBadgesExpresion();
        return;
      }
      if (inputVes) inputVes.value = formatearNumero(val * rates.USD_BCV);
      if (inputEur) inputEur.value = rates.EUR_BCV > 0 ? formatearNumero((val * rates.USD_BCV) / rates.EUR_BCV) : "";
      if (inputUsdt) inputUsdt.value = rates.USDT_BINANCE > 0 ? formatearNumero((val * rates.USD_BCV) / rates.USDT_BINANCE) : "";
    });
  }

  if (inputEur) {
    inputEur.addEventListener("input", (e) => {
      const val = parsearNumero(e.target.value);
      actualizarBadgeExpresion(e.target, val);
      if (e.target.value === "") {
        if (inputVes) inputVes.value = "";
        if (inputUsd) inputUsd.value = "";
        if (inputUsdt) inputUsdt.value = "";
        limpiarBadgesExpresion();
        return;
      }
      if (inputVes) inputVes.value = formatearNumero(val * rates.EUR_BCV);
      if (inputUsd) inputUsd.value = rates.USD_BCV > 0 ? formatearNumero((val * rates.EUR_BCV) / rates.USD_BCV) : "";
      if (inputUsdt) inputUsdt.value = rates.USDT_BINANCE > 0 ? formatearNumero((val * rates.EUR_BCV) / rates.USDT_BINANCE) : "";
    });
  }

  if (inputUsdt) {
    inputUsdt.addEventListener("input", (e) => {
      const val = parsearNumero(e.target.value);
      actualizarBadgeExpresion(e.target, val);
      if (e.target.value === "") {
        if (inputVes) inputVes.value = "";
        if (inputUsd) inputUsd.value = "";
        if (inputEur) inputEur.value = "";
        limpiarBadgesExpresion();
        return;
      }
      if (inputVes) inputVes.value = formatearNumero(val * rates.USDT_BINANCE);
      if (inputUsd) inputUsd.value = rates.USD_BCV > 0 ? formatearNumero((val * rates.USDT_BINANCE) / rates.USD_BCV) : "";
      if (inputEur) inputEur.value = rates.EUR_BCV > 0 ? formatearNumero((val * rates.USDT_BINANCE) / rates.EUR_BCV) : "";
    });
  }
}

let toastTimer = null;

function mostrarToast(mensaje) {
  let toast = document.getElementById("toast-copiar");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast-copiar";
    toast.className = "toast-copiar";
    document.body.appendChild(toast);
  }
  toast.innerHTML = `<i class="fa-solid fa-circle-check"></i><span>${mensaje}</span>`;
  toast.classList.add("show");

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 1800);
}

function marcarBotonCopiado(botonEl) {
  if (!botonEl) return;
  const icon = botonEl.querySelector("i");
  if (!icon) return;

  const originalClass = icon.className;
  botonEl.classList.add("copied");
  icon.className = "fa-solid fa-check";

  setTimeout(() => {
    botonEl.classList.remove("copied");
    icon.className = originalClass;
  }, 1300);
}

async function copiarAlPortapapeles(texto, mensajeToast, botonEl) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto);
    } else {
      const tmp = document.createElement("textarea");
      tmp.value = texto;
      tmp.style.position = "fixed";
      tmp.style.opacity = "0";
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand("copy");
      document.body.removeChild(tmp);
    }
    marcarBotonCopiado(botonEl);
    mostrarToast(mensajeToast);
  } catch (err) {
    console.warn("Error al copiar al portapapeles:", err);
  }
}

function configurarCopiarPortapapeles() {
  const rateGetters = {
    usd: { label: "Dólar BCV", getVal: () => rates.USD_BCV },
    eur: { label: "Euro Oficial", getVal: () => rates.EUR_BCV },
    usdt: { label: "USDT Binance", getVal: () => rates.USDT_BINANCE }
  };

  // Botones de copiar en las tarjetas de divisas
  document.querySelectorAll(".btn-copy-rate[data-copy-rate]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const key = btn.getAttribute("data-copy-rate");
      const entry = rateGetters[key];
      if (!entry) return;

      const val = entry.getVal();
      if (val > 0) {
        const textoACopiar = formatearNumero(val);
        copiarAlPortapapeles(textoACopiar, `¡${entry.label} copiado: ${textoACopiar}!`, btn);
      }
    });
  });

  // Botones de copiar individuales por fila en la Calculadora Multidivisa
  document.querySelectorAll(".btn-copy-calc[data-copy-input]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const inputId = btn.getAttribute("data-copy-input");
      const currency = btn.getAttribute("data-currency") || "";
      const inputEl = document.getElementById(inputId);
      if (!inputEl) return;

      const num = parsearNumero(inputEl.value);
      if (num > 0) {
        if (currency === "VES") {
          const textoPagoMovil = formatearNumeroPagoMovil(num);
          copiarAlPortapapeles(textoPagoMovil, `¡Monto VES copiado para Pago Móvil: ${textoPagoMovil}!`, btn);
        } else {
          const textoACopiar = formatearNumero(num);
          copiarAlPortapapeles(textoACopiar, `¡Monto en ${currency} copiado: ${textoACopiar}!`, btn);
        }
      } else {
        mostrarToast(`Ingresa un monto en ${currency} para copiar`);
      }
    });
  });
}

function construirResumenCompartir() {
  const fechaTxt = formatearFechaBarras(fechaActualActiva || fechaHoyPorDefecto || getHoyVenezuelaISO());
  const usd = rates.USD_BCV > 0 ? formatearNumero(rates.USD_BCV) : "0,00";
  const eur = rates.EUR_BCV > 0 ? formatearNumero(rates.EUR_BCV) : "0,00";
  const usdt = rates.USDT_BINANCE > 0 ? formatearNumero(rates.USDT_BINANCE) : "0,00";

  let lineaBrecha = "";
  if (rates.USD_BCV > 0 && rates.USDT_BINANCE > 0) {
    const diff = rates.USDT_BINANCE - rates.USD_BCV;
    const pct = (diff / rates.USD_BCV) * 100;
    const signoPct = pct >= 0 ? "+" : "";
    const signoDiff = diff >= 0 ? "+" : "-";
    lineaBrecha = `\n📊 Brecha: ${signoPct}${formatearNumero(pct)}% (${signoDiff}Bs. ${formatearNumero(Math.abs(diff))})`;
  }

  return (
    `🇻🇪 TasaVenezuela (${fechaTxt})\n\n` +
    `💵 Dólar BCV: Bs. ${usd}\n` +
    `💶 Euro Oficial: Bs. ${eur}\n` +
    `🪙 USDT Binance: Bs. ${usdt}` +
    lineaBrecha +
    `\n\n🔗 https://darwindiaz328-ai.github.io/TasaVenezuela/`
  );
}

function calcularTendenciaTexto(valorActual, valorAnterior) {
  if (!valorActual || !valorAnterior || Number(valorAnterior) === 0) {
    return { texto: "--", color: "#94a3b8" };
  }
  const actual = Number(valorActual);
  const anterior = Number(valorAnterior);
  const diff = actual - anterior;
  const pct = (diff / anterior) * 100;
  if (Math.abs(diff) < 0.0001) {
    return { texto: "Sin cambios", color: "#94a3b8" };
  }
  const esAumento = diff > 0;
  const signo = esAumento ? "+" : "-";
  const arrow = esAumento ? "↗ " : "↘ ";
  const difAbs = formatearNumero(Math.abs(diff));
  const porcAbs = formatearNumero(Math.abs(pct));
  return {
    texto: `${arrow}${signo}${difAbs} (${signo}${porcAbs}%)`,
    color: esAumento ? "#22c55e" : "#f87171"
  };
}

function dibujarTarjetaCanvas(ctx, x, y, w, h, radius) {
  ctx.save();
  dibujarRoundRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = "rgba(22, 31, 52, 0.88)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(130, 160, 210, 0.16)";
  ctx.stroke();
  ctx.restore();
}

function dibujarEmblemaDivisa(ctx, tipo, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  if (tipo === "usd") {
    ctx.fillStyle = "#B31942";
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = "#FFFFFF";
    const stripeH = (r * 2) / 13;
    for (let s = 1; s < 13; s += 2) {
      ctx.fillRect(cx - r, cy - r + s * stripeH, r * 2, stripeH);
    }
    ctx.fillStyle = "#0A3161";
    ctx.fillRect(cx - r, cy - r, r * 1.05, r * 1.08);
    ctx.fillStyle = "#FFFFFF";
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        ctx.beginPath();
        ctx.arc(cx - r * 0.72 + col * r * 0.28, cy - r * 0.72 + row * r * 0.28, r * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (tipo === "eur") {
    ctx.fillStyle = "#002776";
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = "#FFCC00";
    for (let k = 0; k < 12; k++) {
      const ang = (k * Math.PI * 2) / 12;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * r * 0.62, cy + Math.sin(ang) * r * 0.62, r * 0.085, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tipo === "usdt") {
    ctx.fillStyle = "#26A17B";
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${Math.round(r * 1.25)}px 'Outfit', sans-serif`;
    ctx.fillText("₮", cx, cy + 2);
  } else if (tipo === "brecha") {
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, "#f59e0b");
    g.addColorStop(1, "#d97706");
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${Math.round(r * 1.15)}px 'Outfit', sans-serif`;
    ctx.fillText("%", cx, cy + 1);
  }

  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.stroke();
  ctx.restore();
}

function generarImagenResumenCanvas() {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const FONT = "'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

  // Fondo oscuro degradado con glows sutiles
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, "#090f1d");
  bgGrad.addColorStop(1, "#0c1324");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const glow1 = ctx.createRadialGradient(W - 80, 60, 10, W - 80, 60, 420);
  glow1.addColorStop(0, "rgba(124, 58, 237, 0.18)");
  glow1.addColorStop(1, "rgba(124, 58, 237, 0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(90, H - 180, 10, 90, H - 180, 420);
  glow2.addColorStop(0, "rgba(20, 184, 166, 0.13)");
  glow2.addColorStop(1, "rgba(20, 184, 166, 0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Header: Logo Tricolor + Subtítulo
  ctx.textAlign = "center";
  ctx.font = `800 58px ${FONT}`;
  const titleText = "TasaVenezuela";
  const titleWidth = ctx.measureText(titleText).width;
  const titleGrad = ctx.createLinearGradient((W - titleWidth) / 2, 0, (W + titleWidth) / 2, 0);
  titleGrad.addColorStop(0, "#FBBF24");
  titleGrad.addColorStop(0.26, "#FDE047");
  titleGrad.addColorStop(0.48, "#60A5FA");
  titleGrad.addColorStop(0.64, "#4F9CF9");
  titleGrad.addColorStop(0.82, "#FF6B6B");
  titleGrad.addColorStop(1, "#F87171");
  ctx.fillStyle = titleGrad;
  ctx.fillText(titleText, W / 2, 118);

  // Píldora de fecha y hora
  const fechaMostrar = fechaActualActiva || fechaHoyPorDefecto || getHoyVenezuelaISO();
  const fechaTxt = formatearFechaBarras(fechaMostrar);
  const partesFM = String(fechaMostrar || "").split("-");
  const bcvCorta = partesFM.length === 3 ? `BCV ${partesFM[2]}/${partesFM[1]}` : "BCV Oficial";
  const horaTxt = (lastReceivedUpdateInfo && lastReceivedUpdateInfo.horaTexto)
    ? lastReceivedUpdateInfo.horaTexto
    : formatearHoraCorta(new Date());
  const pillText = `${fechaTxt}   •   Actualizado ${horaTxt}`;
  dibujarTarjetaCanvas(ctx, 220, 172, 640, 56, 28);
  ctx.font = `600 24px ${FONT}`;
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText(pillText, W / 2, 208);

  // Calcular tendencia previa
  const fechasOrdenadas = Object.keys(historialCompleto).sort((a, b) => b.localeCompare(a));
  const fechaPrevia = fechasOrdenadas.find(f => f < fechaMostrar);
  const prev = fechaPrevia ? historialCompleto[fechaPrevia] : null;
  const trendUsd = calcularTendenciaTexto(rates.USD_BCV, prev && (prev.USD || prev.USD_BCV));
  const trendEur = calcularTendenciaTexto(rates.EUR_BCV, prev && (prev.EUR || prev.EUR_BCV));
  const trendUsdt = calcularTendenciaTexto(rates.USDT_BINANCE, prev && (prev.USDT || prev.USDT_BINANCE));

  // Tarjeta 1: Dólar Oficial BCV
  const padX = 72;
  const cardW = W - padX * 2;
  dibujarTarjetaCanvas(ctx, padX, 292, cardW, 255, 28);

  // Watermark $
  ctx.save();
  ctx.textAlign = "right";
  ctx.font = `700 185px ${FONT}`;
  ctx.fillStyle = "rgba(241, 245, 249, 0.04)";
  ctx.fillText("$", padX + cardW - 42, 480);
  ctx.restore();

  dibujarEmblemaDivisa(ctx, "usd", padX + 64, 345, 22);
  ctx.textAlign = "left";
  ctx.font = `600 32px ${FONT}`;
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("Dólar Oficial BCV", padX + 104, 356);

  ctx.font = `700 40px ${FONT}`;
  ctx.fillStyle = "rgba(241, 245, 249, 0.72)";
  ctx.fillText("Bs.", padX + 42, 448);
  ctx.font = `700 76px ${FONT}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(formatearNumero(rates.USD_BCV), padX + 112, 450);

  ctx.font = `600 27px ${FONT}`;
  ctx.fillStyle = trendUsd.color;
  ctx.fillText(trendUsd.texto, padX + 42, 505);

  // Tarjetas Duo: Euro Oficial y USDT Binance
  const duoGap = 28;
  const duoW = (cardW - duoGap) / 2;
  const duoY = 576;
  const duoH = 248;

  // Euro Oficial
  dibujarTarjetaCanvas(ctx, padX, duoY, duoW, duoH, 28);
  ctx.save();
  ctx.textAlign = "right";
  ctx.font = `700 130px ${FONT}`;
  ctx.fillStyle = "rgba(241, 245, 249, 0.04)";
  ctx.fillText("€", padX + duoW - 28, duoY + 185);
  ctx.restore();

  dibujarEmblemaDivisa(ctx, "eur", padX + 52, duoY + 51, 18);
  ctx.textAlign = "left";
  ctx.font = `600 28px ${FONT}`;
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("Euro Oficial", padX + 84, duoY + 60);

  ctx.font = `700 30px ${FONT}`;
  ctx.fillStyle = "rgba(241, 245, 249, 0.72)";
  ctx.fillText("Bs.", padX + 34, duoY + 138);
  ctx.font = `700 56px ${FONT}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(formatearNumero(rates.EUR_BCV), padX + 86, duoY + 140);

  ctx.font = `400 21px ${FONT}`;
  ctx.fillStyle = "#94a3b8";
  ctx.fillText(bcvCorta, padX + 34, duoY + 176);

  ctx.font = `600 24px ${FONT}`;
  ctx.fillStyle = trendEur.color;
  ctx.fillText(trendEur.texto, padX + 34, duoY + 214);

  // USDT Binance
  const usdtX = padX + duoW + duoGap;
  dibujarTarjetaCanvas(ctx, usdtX, duoY, duoW, duoH, 28);
  ctx.save();
  ctx.textAlign = "right";
  ctx.font = `700 130px ${FONT}`;
  ctx.fillStyle = "rgba(241, 245, 249, 0.04)";
  ctx.fillText("₮", usdtX + duoW - 28, duoY + 185);
  ctx.restore();

  dibujarEmblemaDivisa(ctx, "usdt", usdtX + 52, duoY + 51, 18);
  ctx.textAlign = "left";
  ctx.font = `600 28px ${FONT}`;
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("USDT Binance", usdtX + 84, duoY + 60);

  ctx.font = `700 30px ${FONT}`;
  ctx.fillStyle = "rgba(241, 245, 249, 0.72)";
  ctx.fillText("Bs.", usdtX + 34, duoY + 138);
  ctx.font = `700 56px ${FONT}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(formatearNumero(rates.USDT_BINANCE), usdtX + 86, duoY + 140);

  ctx.font = `400 21px ${FONT}`;
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("Binance P2P", usdtX + 34, duoY + 176);

  ctx.font = `600 24px ${FONT}`;
  ctx.fillStyle = trendUsdt.color;
  ctx.fillText(trendUsdt.texto, usdtX + 34, duoY + 214);

  // Tarjeta Brecha Cambiaria
  const brechaY = 854;
  const brechaH = 326;
  dibujarTarjetaCanvas(ctx, padX, brechaY, cardW, brechaH, 28);

  ctx.save();
  ctx.textAlign = "right";
  ctx.font = `700 180px ${FONT}`;
  ctx.fillStyle = "rgba(241, 245, 249, 0.04)";
  ctx.fillText("%", padX + cardW - 38, brechaY + 215);
  ctx.restore();

  dibujarEmblemaDivisa(ctx, "brecha", padX + 64, brechaY + 64, 22);
  ctx.textAlign = "left";
  ctx.font = `600 32px ${FONT}`;
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("Brecha Cambiaria", padX + 104, brechaY + 60);
  ctx.font = `400 22px ${FONT}`;
  ctx.fillStyle = "#64748b";
  ctx.fillText("BCV Oficial vs. Binance P2P", padX + 104, brechaY + 92);

  const usdVal = Number(rates.USD_BCV) || 0;
  const usdtVal = Number(rates.USDT_BINANCE) || 0;
  const diff = usdtVal - usdVal;
  const pct = usdVal > 0 ? (diff / usdVal) * 100 : 0;
  const pctTxt = `${pct >= 0 ? "+" : ""}${formatearNumero(pct)}%`;
  const diffTxt = `${diff >= 0 ? "+" : "-"}Bs. ${formatearNumero(Math.abs(diff))}`;

  ctx.font = `700 64px ${FONT}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(pctTxt, padX + 42, brechaY + 172);
  const pctWidth = ctx.measureText(pctTxt).width;

  // Píldora monto brecha
  const pillX = padX + 42 + pctWidth + 24;
  ctx.font = `600 32px ${FONT}`;
  const diffBadgeW = ctx.measureText(diffTxt).width + 44;
  ctx.save();
  dibujarRoundRect(ctx, pillX, brechaY + 124, diffBadgeW, 56, 28);
  ctx.fillStyle = "rgba(38, 52, 82, 0.85)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(130, 160, 210, 0.25)";
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(diffTxt, pillX + 22, brechaY + 162);
  ctx.restore();

  ctx.font = `400 23px ${FONT}`;
  ctx.fillStyle = "#64748b";
  ctx.fillText(`Diferencia de ${diffTxt} por dólar respecto al oficial`, padX + 42, brechaY + 216);

  // Barra degradada verde-amarillo-rojo
  const barX = padX + 42;
  const barY = brechaY + 236;
  const barW = cardW - 84;
  const barH = 12;
  dibujarRoundRect(ctx, barX, barY, barW, barH, 6);
  ctx.fillStyle = "rgba(71, 85, 105, 0.35)";
  ctx.fill();

  const maxEscala = pct > 25 ? Math.ceil(pct / 10) * 10 : 25;
  const midEscala = maxEscala / 2;
  const fmtTick = (val) => `${String(val).replace(".", ",")}%`;

  const fillRatio = Math.min(Math.max(pct / maxEscala, 0.04), 1);
  const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  barGrad.addColorStop(0, "#10b981");
  barGrad.addColorStop(0.5, "#f59e0b");
  barGrad.addColorStop(1, "#ef4444");
  dibujarRoundRect(ctx, barX, barY, barW * fillRatio, barH, 6);
  ctx.fillStyle = barGrad;
  ctx.fill();

  // Marcas de escala debajo de la barra
  ctx.font = `500 18px ${FONT}`;
  ctx.fillStyle = "#64748b";
  ctx.textAlign = "left";
  ctx.fillText("0%", barX, barY + 32);
  ctx.textAlign = "center";
  ctx.fillText(fmtTick(midEscala), barX + barW / 2, barY + 32);
  ctx.textAlign = "right";
  ctx.fillText(`${fmtTick(maxEscala)}+`, barX + barW, barY + 32);

  const descPie = pct > 0
    ? `Mercado P2P cotiza ${formatearNumero(pct)}% por encima del oficial`
    : (pct < 0 ? `Mercado P2P cotiza ${formatearNumero(Math.abs(pct))}% por debajo del oficial` : "Mercado P2P y BCV cotizan exactamente a la par");
  ctx.textAlign = "left";
  ctx.font = `400 23px ${FONT}`;
  ctx.fillStyle = "#94a3b8";
  ctx.fillText(descPie, padX + 42, brechaY + 302);

  // Footer
  ctx.textAlign = "center";
  ctx.font = `500 23px ${FONT}`;
  ctx.fillStyle = "#64748b";
  ctx.fillText("TasaVenezuela  •  darwindiaz328-ai.github.io/TasaVenezuela", W / 2, 1265);

  return canvas;
}

function canvasABlob(canvas) {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}

function configurarCompartir() {
  const btnShare = document.getElementById("btn-share");
  if (!btnShare) return;

  btnShare.addEventListener("click", async () => {
    const resumen = construirResumenCompartir();
    const fechaTxt = formatearFechaDMA(fechaActualActiva || fechaHoyPorDefecto || getHoyVenezuelaISO());
    const nombreArchivo = `TasaVenezuela-${fechaTxt}.png`;

    try {
      const canvas = generarImagenResumenCanvas();
      const blob = await canvasABlob(canvas);

      if (blob && navigator.canShare) {
        const file = new File([blob], nombreArchivo, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              title: "TasaVenezuela",
              text: resumen,
              files: [file]
            });
            return;
          } catch (err) {
            if (err && err.name === "AbortError") return;
          }
        }
      }

      if (navigator.share) {
        try {
          await navigator.share({
            title: "TasaVenezuela",
            text: resumen
          });
          return;
        } catch (err) {
          if (err && err.name === "AbortError") return;
        }
      }

      // Fallback escritorio: descargar PNG + copiar resumen en texto
      if (blob) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = nombreArchivo;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      copiarAlPortapapeles(resumen, "¡Imagen descargada y resumen copiado!", btnShare);
    } catch (err) {
      console.warn("Error generando imagen para compartir:", err);
      copiarAlPortapapeles(resumen, "¡Resumen de tasas copiado!", btnShare);
    }
  });
}

function configurarGraficoHistorico() {
  const modal = document.getElementById("history-chart-modal");
  const backdrop = document.getElementById("chart-modal-backdrop");
  const btnClose = document.getElementById("chart-modal-close");
  const elTitle = document.getElementById("chart-modal-title");
  const elSubtitle = document.getElementById("chart-modal-subtitle");
  const canvas = document.getElementById("history-chart-canvas");
  const elMin = document.getElementById("chart-stat-min");
  const elAvg = document.getElementById("chart-stat-avg");
  const elMax = document.getElementById("chart-stat-max");
  const rangeButtons = document.querySelectorAll(".chart-range-btn[data-range]");

  if (!modal || !canvas) return;

  const seriesConfig = {
    "card-dolar": {
      title: "Evolución Dólar Oficial BCV",
      color: "#22c55e",
      prefix: "Bs. ",
      suffix: "",
      extract: (d) => Number(d.USD || d.USD_BCV || 0)
    },
    "card-euro": {
      title: "Evolución Euro Oficial",
      color: "#3b82f6",
      prefix: "Bs. ",
      suffix: "",
      extract: (d) => Number(d.EUR || d.EUR_BCV || 0)
    },
    "card-binance": {
      title: "Evolución USDT Binance P2P",
      color: "#f59e0b",
      prefix: "Bs. ",
      suffix: "",
      extract: (d) => Number(d.USDT || d.USDT_BINANCE || 0)
    },
    "card-brecha": {
      title: "Evolución Brecha Cambiaria",
      color: "#fbbf24",
      prefix: "",
      suffix: "%",
      extract: (d) => {
        const u = Number(d.USD || d.USD_BCV || 0);
        const p = Number(d.USDT || d.USDT_BINANCE || 0);
        return (u > 0 && p > 0) ? ((p - u) / u) * 100 : null;
      }
    }
  };

  let activeCardId = "card-dolar";
  let activeRange = 7;

  function obtenerSerie(cardId, days) {
    const cfg = seriesConfig[cardId];
    if (!cfg) return [];
    const fechaLimite = fechaActualActiva || fechaHoyPorDefecto || "9999-12-31";
    const fechas = Object.keys(historialCompleto)
      .filter((f) => f <= fechaLimite)
      .sort((a, b) => a.localeCompare(b));

    const slice = fechas.slice(-days);
    return slice
      .map((f) => ({ fecha: f, valor: cfg.extract(historialCompleto[f]) }))
      .filter((item) => item.valor !== null && isFinite(item.valor) && item.valor !== 0);
  }

  function renderizarGrafico() {
    const cfg = seriesConfig[activeCardId];
    if (!cfg) return;

    const puntos = obtenerSerie(activeCardId, activeRange);
    if (elTitle) elTitle.textContent = cfg.title;
    if (elSubtitle) elSubtitle.textContent = `Últimos ${puntos.length} días registrados`;

    const valores = puntos.map((p) => p.valor);
    if (valores.length > 0) {
      const minV = Math.min(...valores);
      const maxV = Math.max(...valores);
      const avgV = valores.reduce((a, b) => a + b, 0) / valores.length;
      if (elMin) elMin.textContent = `${cfg.prefix}${formatearNumero(minV)}${cfg.suffix}`;
      if (elAvg) elAvg.textContent = `${cfg.prefix}${formatearNumero(avgV)}${cfg.suffix}`;
      if (elMax) elMax.textContent = `${cfg.prefix}${formatearNumero(maxV)}${cfg.suffix}`;
    } else {
      if (elMin) elMin.textContent = "--";
      if (elAvg) elAvg.textContent = "--";
      if (elMax) elMax.textContent = "--";
    }

    const dpr = window.devicePixelRatio || 1;
    const cssWidth = canvas.clientWidth || 360;
    const cssHeight = canvas.clientHeight || 170;
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const esClaro = document.documentElement.getAttribute("data-theme") === "light";
    const labelColor = esClaro ? "#475569" : "#94a3b8";
    const gridColor = esClaro ? "rgba(15, 23, 42, 0.1)" : "rgba(148, 163, 184, 0.14)";
    const FONT = "'Outfit', -apple-system, BlinkMacSystemFont, sans-serif";

    if (puntos.length < 2) {
      ctx.font = `500 13px ${FONT}`;
      ctx.fillStyle = labelColor;
      ctx.textAlign = "center";
      ctx.fillText("Datos históricos insuficientes para graficar", cssWidth / 2, cssHeight / 2);
      return;
    }

    const padLeft = 58;
    const padRight = 16;
    const padTop = 18;
    const padBottom = 26;
    const plotW = cssWidth - padLeft - padRight;
    const plotH = cssHeight - padTop - padBottom;

    const minV = Math.min(...valores);
    const maxV = Math.max(...valores);
    const span = maxV - minV || Math.max(Math.abs(maxV) * 0.02, 1);
    const yMin = minV - span * 0.12;
    const yMax = maxV + span * 0.12;

    const getX = (idx) => padLeft + (idx / (puntos.length - 1)) * plotW;
    const getY = (val) => padTop + (1 - (val - yMin) / (yMax - yMin)) * plotH;

    // Líneas guía horizontales y etiquetas del eje Y
    ctx.font = `500 10px ${FONT}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let step = 0; step <= 2; step++) {
      const ratio = step / 2;
      const yVal = yMin + (yMax - yMin) * (1 - ratio);
      const yPos = padTop + ratio * plotH;
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.moveTo(padLeft, yPos);
      ctx.lineTo(cssWidth - padRight, yPos);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = labelColor;
      const lbl = cfg.suffix === "%" ? `${formatearNumero(yVal)}%` : formatearNumero(yVal);
      ctx.fillText(lbl, padLeft - 7, yPos);
    }

    // Área bajo la curva
    const areaGrad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
    areaGrad.addColorStop(0, `${cfg.color}44`);
    areaGrad.addColorStop(1, `${cfg.color}00`);

    ctx.beginPath();
    puntos.forEach((p, idx) => {
      const x = getX(idx);
      const y = getY(p.valor);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(getX(puntos.length - 1), padTop + plotH);
    ctx.lineTo(getX(0), padTop + plotH);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Línea principal
    ctx.beginPath();
    puntos.forEach((p, idx) => {
      const x = getX(idx);
      const y = getY(p.valor);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = cfg.color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    // Puntos visibles (todos si <= 10 días, o extremos y último punto si 30 días)
    puntos.forEach((p, idx) => {
      if (puntos.length <= 10 || idx === 0 || idx === puntos.length - 1) {
        const x = getX(idx);
        const y = getY(p.valor);
        ctx.beginPath();
        ctx.arc(x, y, idx === puntos.length - 1 ? 4.5 : 3, 0, Math.PI * 2);
        ctx.fillStyle = idx === puntos.length - 1 ? "#ffffff" : cfg.color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = cfg.color;
        ctx.stroke();
      }
    });

    // Etiquetas de fechas en el eje X (inicio, medio, fin)
    ctx.font = `500 10px ${FONT}`;
    ctx.fillStyle = labelColor;
    ctx.textBaseline = "bottom";
    const fmtCorta = (f) => {
      const partes = f.split("-");
      return partes.length === 3 ? `${partes[2]}/${partes[1]}` : f;
    };

    ctx.textAlign = "left";
    ctx.fillText(fmtCorta(puntos[0].fecha), padLeft, cssHeight - 2);

    if (puntos.length >= 3) {
      const midIdx = Math.floor((puntos.length - 1) / 2);
      ctx.textAlign = "center";
      ctx.fillText(fmtCorta(puntos[midIdx].fecha), getX(midIdx), cssHeight - 2);
    }

    ctx.textAlign = "right";
    ctx.fillText(fmtCorta(puntos[puntos.length - 1].fecha), cssWidth - padRight, cssHeight - 2);
  }

  function abrirModalGrafico(cardId) {
    activeCardId = cardId;
    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");
    requestAnimationFrame(renderizarGrafico);
  }

  function cerrarModalGrafico() {
    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
  }

  Object.keys(seriesConfig).forEach((cardId) => {
    const card = document.getElementById(cardId);
    if (!card) return;
    card.addEventListener("click", (e) => {
      if (e.target.closest(".btn-copy-rate")) return;
      abrirModalGrafico(cardId);
    });
  });

  document.querySelectorAll(".btn-chart-pill[data-chart-card]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const cardId = btn.getAttribute("data-chart-card");
      if (cardId) abrirModalGrafico(cardId);
    });
  });

  rangeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const rango = parseInt(btn.getAttribute("data-range"), 10);
      if (!rango) return;
      activeRange = rango;
      rangeButtons.forEach((b) => b.classList.toggle("active", b === btn));
      renderizarGrafico();
    });
  });

  if (btnClose) btnClose.addEventListener("click", cerrarModalGrafico);
  if (backdrop) backdrop.addEventListener("click", cerrarModalGrafico);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("active")) {
      cerrarModalGrafico();
    }
  });
}

function configurarTema() {
  const btnTheme = document.getElementById("btn-theme");
  const iconTheme = btnTheme ? btnTheme.querySelector(".theme-icon") : null;
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');

  function aplicarEstadoTemaUI(esClaro) {
    if (esClaro) {
      document.documentElement.setAttribute("data-theme", "light");
      if (iconTheme) {
        iconTheme.classList.remove("fa-sun");
        iconTheme.classList.add("fa-moon");
      }
      if (btnTheme) {
        btnTheme.title = "Cambiar a modo oscuro";
        btnTheme.setAttribute("aria-label", "Cambiar a modo oscuro");
      }
      if (metaThemeColor) metaThemeColor.setAttribute("content", "#f1f5f9");
    } else {
      document.documentElement.removeAttribute("data-theme");
      if (iconTheme) {
        iconTheme.classList.remove("fa-moon");
        iconTheme.classList.add("fa-sun");
      }
      if (btnTheme) {
        btnTheme.title = "Cambiar a modo claro";
        btnTheme.setAttribute("aria-label", "Cambiar a modo claro");
      }
      if (metaThemeColor) metaThemeColor.setAttribute("content", "#0f172a");
    }
    if (historialCompleto && Object.keys(historialCompleto).length > 0) {
      dibujarMiniSparklines(fechaActualActiva || fechaHoyPorDefecto);
    }
  }

  const temaGuardado = localStorage.getItem("tasa_venezuela_theme");
  aplicarEstadoTemaUI(temaGuardado === "light");

  if (btnTheme) {
    btnTheme.addEventListener("click", () => {
      const seraClaro = document.documentElement.getAttribute("data-theme") !== "light";
      localStorage.setItem("tasa_venezuela_theme", seraClaro ? "light" : "dark");
      aplicarEstadoTemaUI(seraClaro);
    });
  }

  let resizeSparkTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeSparkTimer);
    resizeSparkTimer = setTimeout(() => {
      if (historialCompleto && Object.keys(historialCompleto).length > 0) {
        dibujarMiniSparklines(fechaActualActiva || fechaHoyPorDefecto);
      }
    }, 120);
  });
}

function configurarPWA() {
  // 1. Registro del Service Worker sin caché HTTP y recarga automática al actualizar versión
  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
        reg.update();
        console.log('Service Worker registrado:', reg.scope);
      }).catch((err) => {
        console.warn('Error registrando Service Worker:', err);
      });
    });
  }

  // 2. Control de instalación PWA e iOS
  const btnInstall = document.getElementById('btn-install');
  const iosModal = document.getElementById('ios-install-modal');
  const iosModalClose = document.getElementById('ios-modal-close');
  const iosModalCloseBackdrop = document.getElementById('ios-modal-close-backdrop');
  const iosModalOk = document.getElementById('ios-modal-ok');

  // Si ya está abierta como app instalada (standalone), ocultar botón
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (isStandalone) {
    if (btnInstall) btnInstall.style.display = 'none';
    return;
  }

  // Detección de dispositivo iOS
  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);

  let deferredPrompt = null;

  // Evento estándar en Android/Chrome
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (btnInstall) btnInstall.style.display = 'inline-flex';
  });

  // En iOS Safari no se dispara beforeinstallprompt; mostramos el botón directamente
  if (isIOS && !isStandalone) {
    if (btnInstall) btnInstall.style.display = 'inline-flex';
  }

  function abrirModalIOS() {
    if (iosModal) {
      iosModal.classList.add('active');
      iosModal.setAttribute('aria-hidden', 'false');
    }
  }

  function cerrarModalIOS() {
    if (iosModal) {
      iosModal.classList.remove('active');
      iosModal.setAttribute('aria-hidden', 'true');
    }
  }

  if (iosModalClose) iosModalClose.addEventListener('click', cerrarModalIOS);
  if (iosModalCloseBackdrop) iosModalCloseBackdrop.addEventListener('click', cerrarModalIOS);
  if (iosModalOk) iosModalOk.addEventListener('click', cerrarModalIOS);

  if (btnInstall) {
    btnInstall.addEventListener('click', () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then((choiceResult) => {
          if (choiceResult.outcome === 'accepted') {
            btnInstall.style.display = 'none';
          }
          deferredPrompt = null;
        });
      } else {
        // En iOS o navegadores que requieren pasos manuales
        abrirModalIOS();
      }
    });
  }
}

/* ===================================================
   ANIMATED SPLASH SCREEN (Bandera Real 3D de Seda Libre 60FPS)
   =================================================== */
function dibujarEstrellaSplash(ctx, cx, cy, outerR, innerR, rotRad, fillStyle) {
  ctx.save();
  ctx.beginPath();
  for (let p = 0; p < 10; p++) {
    const r = p % 2 === 0 ? outerR : innerR;
    const ang = rotRad - Math.PI / 2 + (p * Math.PI) / 5;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (p === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

function iniciarSplashScreen() {
  const splashEl = document.getElementById("app-splash-screen");
  if (!splashEl) return;

  const canvas = document.getElementById("splash-canvas");
  const fallbackImg = document.getElementById("splash-fallback-img");
  if (!canvas) return;

  const ctx = canvas.getContext("2d", { alpha: true });
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DURATION_MS = 950;

  if (!ctx) {
    if (fallbackImg) fallbackImg.style.display = "block";
    canvas.style.display = "none";
    cerrarSplashConAnimacion(splashEl, 650);
    return;
  }

  if (fallbackImg) fallbackImg.style.display = "none";

  const CSS_W = 340;
  const CSS_H = 246;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = Math.round(CSS_W * dpr);
  canvas.height = Math.round(CSS_H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const flagW = 286;
  const flagH = 188;
  const originX = (CSS_W - flagW) / 2;
  const originY = (CSS_H - flagH) / 2 - 4;
  const slices = 96;
  const sliceW = flagW / slices;
  const bandH = flagH / 3;
  const cornerR = 11;

  function renderBandera3D(elapsed) {
    ctx.clearRect(0, 0, CSS_W, CSS_H);

    const amp = Math.min(1, elapsed * 3.8) * 9.5;
    const freq = 2.6;
    const speed = 4.6;

    function waveAt(u) {
      const anchor = 0.14 + 0.86 * Math.pow(u, 0.72);
      const phase = u * Math.PI * freq - elapsed * speed;
      const y = (Math.sin(phase) * 0.78 + Math.cos(u * Math.PI * 1.6 - elapsed * speed * 0.58) * 0.22) * amp * anchor;
      const slope = Math.cos(phase) * anchor;
      return { y, slope };
    }

    // Sombra flotante suave sin ctx.filter blur() para máxima fluidez en WebViews Android
    ctx.save();
    ctx.translate(CSS_W / 2, originY + flagH + 17);
    ctx.scale(1, 0.16);
    const shadowGrad = ctx.createRadialGradient(0, 0, 14, 0, 0, flagW * 0.52);
    shadowGrad.addColorStop(0, "rgba(0, 0, 0, 0.52)");
    shadowGrad.addColorStop(0.55, "rgba(0, 0, 0, 0.24)");
    shadowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.arc(0, 0, flagW * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Contorno orgánico libre siguiendo el ondeo de la tela (sin caja cuadrada)
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= slices; i++) {
      const u = i / slices;
      const px = originX + u * flagW;
      const w = waveAt(u);
      const edgeRound = (u < 0.04 ? (1 - u / 0.04) * cornerR * 0.45 : 0) + (u > 0.96 ? ((u - 0.96) / 0.04) * cornerR * 0.45 : 0);
      const py = originY + w.y + edgeRound;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = slices; i >= 0; i--) {
      const u = i / slices;
      const px = originX + u * flagW;
      const w = waveAt(u);
      const edgeRound = (u < 0.04 ? (1 - u / 0.04) * cornerR * 0.45 : 0) + (u > 0.96 ? ((u - 0.96) / 0.04) * cornerR * 0.45 : 0);
      const py = originY + flagH + w.y - edgeRound;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.clip();

    // Franjas oficiales e iluminación especular sedosa 3D en pliegues
    for (let i = 0; i < slices; i++) {
      const u = i / slices;
      const x = originX + i * sliceW;
      const w = sliceW + 1.1;
      const { y, slope } = waveAt(u);
      const topY = originY + y;

      ctx.fillStyle = "#F7C600";
      ctx.fillRect(x, topY, w, bandH + 0.8);
      ctx.fillStyle = "#003087";
      ctx.fillRect(x, topY + bandH, w, bandH + 0.8);
      ctx.fillStyle = "#C8102E";
      ctx.fillRect(x, topY + bandH * 2, w, bandH + 0.8);

      if (slope > 0.04) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.28, slope * 0.25)})`;
        ctx.fillRect(x, topY, w, flagH);
      } else if (slope < -0.04) {
        ctx.fillStyle = `rgba(2, 8, 28, ${Math.min(0.36, -slope * 0.34)})`;
        ctx.fillRect(x, topY, w, flagH);
      }
    }

    // 8 estrellas blancas nítidas en arco siguiendo el movimiento de la franja azul
    const cxArc = originX + flagW * 0.5;
    const cyArc = originY + flagH * 0.695;
    const arcR = flagH * 0.315;
    for (let s = 0; s < 8; s++) {
      const rad = ((-145 + (s / 7) * 110) * Math.PI) / 180;
      const sx = cxArc + Math.cos(rad) * arcR;
      const baseSy = cyArc + Math.sin(rad) * arcR;
      const uStar = Math.max(0, Math.min(1, (sx - originX) / flagW));
      const { y: dyStar, slope } = waveAt(uStar);

      const brightness = Math.max(0.78, Math.min(1, 0.9 + slope * 0.15));
      ctx.save();
      ctx.shadowColor = "rgba(0, 10, 40, 0.45)";
      ctx.shadowBlur = 3;
      dibujarEstrellaSplash(ctx, sx, baseSy + dyStar, 5.8, 2.35, rad + Math.PI / 2, `rgba(255, 255, 255, ${brightness})`);
      ctx.restore();
    }

    // Lustre diagonal sutil de seda
    const sheen = ctx.createLinearGradient(originX, originY, originX + flagW, originY + flagH);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.16)");
    sheen.addColorStop(0.4, "rgba(255, 255, 255, 0)");
    sheen.addColorStop(1, "rgba(0, 0, 0, 0.18)");
    ctx.fillStyle = sheen;
    ctx.fillRect(originX, originY - 20, flagW, flagH + 40);

    ctx.restore();
  }

  if (reduceMotion) {
    renderBandera3D(0.35);
    cerrarSplashConAnimacion(splashEl, 650);
    return;
  }

  let animFrameId = null;
  let animStartTime = null;
  let cerrada = false;

  function renderWave(now) {
    if (cerrada) return;
    if (!animStartTime) animStartTime = now;
    const elapsed = (now - animStartTime) / 1000;
    renderBandera3D(elapsed);
    if (!cerrada) {
      animFrameId = requestAnimationFrame(renderWave);
    }
  }

  function finalizarSplash() {
    if (cerrada) return;
    cerrada = true;
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    splashEl.classList.add("splash-hidden");
    setTimeout(() => {
      splashEl.style.display = "none";
    }, 280);
  }

  splashEl.addEventListener("click", finalizarSplash, { once: true });
  splashEl.addEventListener("touchstart", finalizarSplash, { passive: true, once: true });

  animFrameId = requestAnimationFrame(renderWave);
  setTimeout(finalizarSplash, DURATION_MS);
}

function cerrarSplashConAnimacion(splashEl, delayMs) {
  setTimeout(() => {
    splashEl.classList.add("splash-hidden");
    setTimeout(() => {
      splashEl.style.display = "none";
    }, 400);
  }, delayMs);
}

function dibujarRoundRect(ctx, x, y, width, height, radius) {
  if (typeof ctx.roundRect === "function") {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
  } else {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}

/* ===================================================
   REGISTRO ÚNICO DE DISPOSITIVOS SIN DUPLICADOS (FIREBASE FIRESTORE v39)
   =================================================== */
const FB_DEVICE_CONFIG = {
  projectId: "tasa-venezuela-2026",
  pinSalt: "tasavzla-admin-v1:",
  appVersion: "v48"
};

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const LS_DEVICE_UUID = "tasavzla_device_uuid";
const LS_FIRST_SEEN = "tasavzla_device_first_seen";
const LS_INSTALLED_FLAG = "tasavzla_device_is_installed";
const LS_LAST_PING_TS = "tasavzla_device_last_ping_ts";
const LS_LAST_PING_VER = "tasavzla_device_last_ping_ver";
const LS_LAST_PING_INST = "tasavzla_device_last_ping_inst";

function generarUuidV4() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    const id = window.crypto.randomUUID().toLowerCase();
    if (UUID_V4_REGEX.test(id)) return id;
  }
  const bytes = new Uint8Array(16);
  if (window.crypto && typeof window.crypto.getRandomValues === "function") {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function leerCookieUuid() {
  const m = document.cookie.match(/(?:^|;\s*)tasavzla_duid=([^;]+)/);
  const val = m ? decodeURIComponent(m[1]).trim().toLowerCase() : "";
  return UUID_V4_REGEX.test(val) ? val : null;
}

function guardarCookieUuid(uuid) {
  try {
    document.cookie = `tasavzla_duid=${encodeURIComponent(uuid)}; path=/; max-age=315360000; SameSite=Lax`;
  } catch (_) {}
}

function idbOperacionUuid(modo, valorGuardar = null) {
  return new Promise((resolve) => {
    if (!window.indexedDB) return resolve(null);
    try {
      const req = window.indexedDB.open("TasaVzlaIdentityDB", 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("identity")) {
          db.createObjectStore("identity");
        }
      };
      req.onsuccess = (e) => {
        const db = e.target.result;
        try {
          const tx = db.transaction("identity", modo === "write" ? "readwrite" : "readonly");
          const store = tx.objectStore("identity");
          if (modo === "write") {
            store.put(valorGuardar, "device_uuid");
            tx.oncomplete = () => { db.close(); resolve(valorGuardar); };
            tx.onerror = () => { db.close(); resolve(null); };
          } else {
            const getReq = store.get("device_uuid");
            getReq.onsuccess = () => {
              const v = typeof getReq.result === "string" ? getReq.result.trim().toLowerCase() : "";
              db.close();
              resolve(UUID_V4_REGEX.test(v) ? v : null);
            };
            getReq.onerror = () => { db.close(); resolve(null); };
          }
        } catch (_) {
          db.close();
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

async function obtenerOCrearDeviceUuidUnico() {
  let lsVal = "";
  try { lsVal = (localStorage.getItem(LS_DEVICE_UUID) || "").trim().toLowerCase(); } catch (_) {}
  const cookieVal = leerCookieUuid();
  const idbVal = await idbOperacionUuid("read");

  const existente = [lsVal, idbVal, cookieVal].find((v) => v && UUID_V4_REGEX.test(v));
  const finalUuid = existente || generarUuidV4();

  // Sincronizar en las 3 capas locales para que jamás se pierda ni duplique en el mismo dispositivo
  try { localStorage.setItem(LS_DEVICE_UUID, finalUuid); } catch (_) {}
  guardarCookieUuid(finalUuid);
  if (idbVal !== finalUuid) {
    await idbOperacionUuid("write", finalUuid);
  }
  return finalUuid;
}

function detectarEstadoInstalacionDispositivo() {
  const ua = navigator.userAgent || "";
  const isStandaloneMedia =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches;
  const isIosStandalone = window.navigator.standalone === true;
  const isAndroidTwa = (document.referrer || "").includes("android-app://");
  const isAndroidWebViewApk = /;\s*wv\)/i.test(ua) || (/Android/i.test(ua) && /Version\/[\d.]+/i.test(ua));

  let instaladoPrevio = false;
  try { instaladoPrevio = localStorage.getItem(LS_INSTALLED_FLAG) === "1"; } catch (_) {}

  const isInstalledNow = Boolean(isStandaloneMedia || isIosStandalone || isAndroidTwa || isAndroidWebViewApk || instaladoPrevio);
  if (isInstalledNow) {
    try { localStorage.setItem(LS_INSTALLED_FLAG, "1"); } catch (_) {}
  }

  let installType = "web_browser";
  if (isAndroidTwa || isAndroidWebViewApk) installType = "apk_android";
  else if (isIosStandalone) installType = "pwa_ios";
  else if (isStandaloneMedia || instaladoPrevio) installType = "pwa_installed";

  let platform = "Otro";
  if (/android/i.test(ua)) platform = "Android";
  else if (/iphone|ipad|ipod/i.test(ua)) platform = "iPhone / iPad";
  else if (/windows/i.test(ua)) platform = "Windows";
  else if (/macintosh|mac os x/i.test(ua)) platform = "Mac";
  else if (/linux/i.test(ua)) platform = "Linux";

  return { isInstalled: isInstalledNow, installType, platform };
}

async function detectarCaracteristicasTecnicas(platform) {
  const ua = navigator.userAgent || "";
  let deviceModel = "";
  let osVersion = "";

  // 1. User-Agent Client Hints (necesario en Chrome Android moderno donde UA congela el modelo en "K")
  try {
    if (navigator.userAgentData && typeof navigator.userAgentData.getHighEntropyValues === "function") {
      const hints = await navigator.userAgentData.getHighEntropyValues(["model", "platform", "platformVersion"]);
      if (hints && typeof hints.model === "string") {
        const cleanModel = hints.model.trim();
        if (cleanModel && cleanModel.toUpperCase() !== "K") {
          deviceModel = cleanModel;
        }
      }
      if (hints && typeof hints.platformVersion === "string" && hints.platformVersion.trim()) {
        const verClean = hints.platformVersion.trim().replace(/(?:\.0)+$/, "");
        if (platform === "Android" && verClean) {
          osVersion = `Android ${verClean}`;
        } else if (platform === "Windows" && verClean) {
          const major = parseInt(verClean.split(".")[0], 10);
          if (!isNaN(major)) {
            osVersion = major >= 13 ? "Windows 11" : (major >= 1 ? "Windows 10" : "Windows");
          }
        } else if ((platform === "Mac" || platform === "Linux") && verClean) {
          osVersion = `${platform} ${verClean}`;
        }
      }
    }
  } catch (_) {}

  // 2. Fallback por User-Agent si Client Hints no entregó modelo o versión
  if (!deviceModel) {
    if (platform === "Android") {
      const m = ua.match(/Android\s+[^;)]+;\s*([^)]+)\)/i);
      if (m && m[1]) {
        const parts = m[1].split(";").map((s) => s.trim()).filter(Boolean);
        const candidate = parts.find((p) => {
          const clean = p.replace(/\s+Build\/.*$/i, "").trim();
          return clean && !/^(U|WV|K|Linux|Mobile|Android.*)$/i.test(clean) && !/^(arm|aarch64)/i.test(clean);
        });
        if (candidate) {
          deviceModel = candidate.replace(/\s+Build\/.*$/i, "").trim();
        }
      }
    } else if (/ipad/i.test(ua)) {
      deviceModel = "iPad";
    } else if (/iphone/i.test(ua)) {
      deviceModel = "iPhone";
    } else if (platform === "Windows" || platform === "Mac" || platform === "Linux") {
      deviceModel = "PC";
    }
    if (!deviceModel || deviceModel.toUpperCase() === "K") {
      deviceModel = "No reportado";
    }
  }

  if (!osVersion) {
    if (platform === "Android") {
      const mOs = ua.match(/Android\s+([\d.]+)/i);
      osVersion = mOs ? `Android ${mOs[1]}` : "Android";
    } else if (platform === "iPhone / iPad") {
      const mIos = ua.match(/(?:iPhone\s+OS|CPU\s+OS|OS)\s+([\d_]+)/i);
      osVersion = mIos ? `iOS ${mIos[1].replace(/_/g, ".")}` : "iOS";
    } else {
      osVersion = platform || "Otro";
    }
  }

  // 3. Resolución de pantalla
  const sw = window.screen && window.screen.width ? Math.round(window.screen.width) : 0;
  const sh = window.screen && window.screen.height ? Math.round(window.screen.height) : 0;
  const screenSize = sw > 0 && sh > 0 ? `${sw}x${sh}` : "Desconocida";

  // 4. Navegador
  let browser = "Otro";
  if (/SamsungBrowser/i.test(ua)) browser = "Samsung Internet";
  else if (/EdgA?|Edge/i.test(ua)) browser = "Edge";
  else if (/OPR|Opera/i.test(ua)) browser = "Opera";
  else if (/Firefox|FxiOS/i.test(ua)) browser = "Firefox";
  else if (/;\s*wv\)/i.test(ua)) browser = "WebView";
  else if (/Chrome|CriOS/i.test(ua)) browser = "Chrome";
  else if (/Safari/i.test(ua)) browser = "Safari";

  // 5. Tema activo y zona horaria
  const theme = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  let timeZone = "Desconocida";
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Desconocida";
  } catch (_) {}

  return {
    deviceModel: String(deviceModel).slice(0, 64),
    osVersion: String(osVersion).slice(0, 32),
    screenSize: String(screenSize).slice(0, 24),
    browser: String(browser).slice(0, 32),
    theme: String(theme).slice(0, 16),
    timeZone: String(timeZone).slice(0, 48)
  };
}

function esBotOEntornoAutomatizado() {
  try {
    const ua = navigator.userAgent || "";
    if (navigator.webdriver === true) return true;
    if (/HeadlessChrome|PhantomJS|Playwright|Puppeteer|Selenium|bot\b|crawler|spider|slurp|lighthouse|pagespeed|googlebot|bingbot|yandex|duckduckbot|facebookexternalhit|whatsapp|telegrambot|twitterbot|discordbot|preview|curl|wget|python|node-fetch|axios/i.test(ua)) {
      return true;
    }
    if (document.visibilityState === "prerender") return true;
    if (!navigator.languages || navigator.languages.length === 0) return true;
    if (window.outerWidth === 0 && window.outerHeight === 0) return true;
    return false;
  } catch (_) {
    return false;
  }
}

async function sincronizarDispositivoEnFirestore(forzar = false) {
  if (typeof navigator.onLine === "boolean" && !navigator.onLine) return;
  const host = (window.location && window.location.hostname) ? window.location.hostname.toLowerCase() : "";
  if (!host || host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".local")) {
    return;
  }
  if (esBotOEntornoAutomatizado()) return;
  try {
    const { isInstalled, installType, platform } = detectarEstadoInstalacionDispositivo();
    if (!isInstalled && platform === "Linux" && !("ontouchstart" in window) && (navigator.maxTouchPoints || 0) === 0) {
      return;
    }
    const deviceId = await obtenerOCrearDeviceUuidUnico();
    const ahoraMs = Date.now();
    const ahoraIso = new Date(ahoraMs).toISOString();

    let firstSeen = "";
    try { firstSeen = localStorage.getItem(LS_FIRST_SEEN) || ""; } catch (_) {}
    if (!firstSeen) {
      firstSeen = ahoraIso;
      try { localStorage.setItem(LS_FIRST_SEEN, firstSeen); } catch (_) {}
    }

    // Evitar escrituras innecesarias si el mismo teléfono abre la app muchas veces el mismo día
    let lastPingTs = 0;
    let lastVer = "";
    let lastInst = "";
    try {
      lastPingTs = Number(localStorage.getItem(LS_LAST_PING_TS) || "0");
      lastVer = localStorage.getItem(LS_LAST_PING_VER) || "";
      lastInst = localStorage.getItem(LS_LAST_PING_INST) || "";
    } catch (_) {}

    const cambioInstalacion = String(isInstalled) !== lastInst;
    const cambioVersion = FB_DEVICE_CONFIG.appVersion !== lastVer;
    const pasaron12Horas = (ahoraMs - lastPingTs) >= (12 * 3600 * 1000);

    if (!forzar && !cambioInstalacion && !cambioVersion && !pasaron12Horas) {
      return;
    }

    const specs = await detectarCaracteristicasTecnicas(platform);
    const endpoint = `https://firestore.googleapis.com/v1/projects/${FB_DEVICE_CONFIG.projectId}/databases/(default)/documents/devices/${deviceId}`;
    const payload = {
      fields: {
        deviceId: { stringValue: deviceId },
        isInstalled: { booleanValue: isInstalled },
        installType: { stringValue: installType },
        platform: { stringValue: platform },
        appVersion: { stringValue: FB_DEVICE_CONFIG.appVersion },
        firstSeen: { stringValue: firstSeen },
        lastSeen: { stringValue: ahoraIso },
        deviceModel: { stringValue: specs.deviceModel },
        osVersion: { stringValue: specs.osVersion },
        screenSize: { stringValue: specs.screenSize },
        browser: { stringValue: specs.browser },
        theme: { stringValue: specs.theme },
        timeZone: { stringValue: specs.timeZone }
      }
    };

    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      try {
        localStorage.setItem(LS_LAST_PING_TS, String(ahoraMs));
        localStorage.setItem(LS_LAST_PING_VER, FB_DEVICE_CONFIG.appVersion);
        localStorage.setItem(LS_LAST_PING_INST, String(isInstalled));
      } catch (_) {}
    }
  } catch (_) {
    // Silencioso para no interferir jamás con la experiencia del usuario
  }
}

function inicializarRegistroDispositivoUnico() {
  // Diferir telemetría en segundo plano hasta que la app esté completamente interactiva y libre
  const lanzar = () => { sincronizarDispositivoEnFirestore(false); };
  if (typeof window.requestIdleCallback === "function") {
    setTimeout(() => window.requestIdleCallback(lanzar, { timeout: 2500 }), 1400);
  } else {
    setTimeout(lanzar, 1800);
  }

  // Si el usuario instala la app en este momento, marcar ese mismo ID como instalado sin duplicar
  window.addEventListener("appinstalled", () => {
    try { localStorage.setItem(LS_INSTALLED_FLAG, "1"); } catch (_) {}
    sincronizarDispositivoEnFirestore(true);
  });
}

function configurarPanelPrivadoDispositivos() {
  const logoEl = document.querySelector(".header-logo");
  const modal = document.getElementById("admin-devices-modal");
  const backdrop = document.getElementById("admin-modal-backdrop");
  const btnClose = document.getElementById("admin-modal-close");
  const pinView = document.getElementById("admin-pin-view");
  const statsView = document.getElementById("admin-stats-view");
  const pinInput = document.getElementById("admin-pin-input");
  const pinError = document.getElementById("admin-pin-error");
  const btnLogin = document.getElementById("btn-admin-login");
  const btnRefresh = document.getElementById("btn-admin-refresh");
  const btnLogout = document.getElementById("btn-admin-logout");

  if (!logoEl || !modal) return;

  let tapCount = 0;
  let tapTimer = null;
  let adminUnlocked = false;

  async function calcularHashPinAdmin(pin) {
    const msgBuffer = new TextEncoder().encode(FB_DEVICE_CONFIG.pinSalt + pin);
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", msgBuffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  async function verificarKeyHashEnFirestore(keyHash) {
    if (!/^[0-9a-f]{64}$/.test(keyHash)) return false;
    const url = `https://firestore.googleapis.com/v1/projects/${FB_DEVICE_CONFIG.projectId}/databases/(default)/documents/admin_keys/${keyHash}`;
    const res = await fetch(url);
    if (!res.ok) return false;
    const doc = await res.json();
    return Boolean(doc && doc.fields && doc.fields.active && doc.fields.active.booleanValue === true);
  }

  function abrirModalAdmin() {
    adminUnlocked = false;
    pinView.style.display = "flex";
    statsView.style.display = "none";
    if (pinInput) pinInput.value = "";
    if (pinError) pinError.style.display = "none";
    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");
    setTimeout(() => { if (pinInput) pinInput.focus(); }, 120);
  }

  function cerrarModalAdmin() {
    adminUnlocked = false;
    if (pinInput) pinInput.value = "";
    if (pinError) pinError.style.display = "none";
    pinView.style.display = "flex";
    statsView.style.display = "none";
    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
  }

  // Sin cursor:pointer ni pistas visuales para mantener el gesto 100% oculto
  logoEl.addEventListener("click", () => {
    tapCount++;
    clearTimeout(tapTimer);
    if (tapCount >= 5) {
      tapCount = 0;
      abrirModalAdmin();
    } else {
      tapTimer = setTimeout(() => { tapCount = 0; }, 2200);
    }
  });

  if (btnClose) btnClose.addEventListener("click", cerrarModalAdmin);
  if (backdrop) backdrop.addEventListener("click", cerrarModalAdmin);

  async function iniciarSesionConPin() {
    const pin = (pinInput ? pinInput.value : "").trim();
    if (!pin) return;
    if (pinError) pinError.style.display = "none";
    if (btnLogin) btnLogin.disabled = true;

    try {
      const keyHash = await calcularHashPinAdmin(pin);
      const valido = await verificarKeyHashEnFirestore(keyHash);
      if (!valido) {
        throw new Error("Clave incorrecta");
      }
      adminUnlocked = true;
      if (pinInput) pinInput.value = "";
      pinView.style.display = "none";
      statsView.style.display = "flex";
      await cargarEstadisticasFirestore();
    } catch (_) {
      if (pinError) {
        pinError.textContent = "Clave incorrecta o sin conexión.";
        pinError.style.display = "block";
      }
    } finally {
      if (btnLogin) btnLogin.disabled = false;
    }
  }

  async function cargarEstadisticasFirestore() {
    if (!adminUnlocked) return;
    const elTotal = document.getElementById("stat-installed-total");
    if (elTotal) elTotal.textContent = "...";

    const docs = [];
    let pageToken = "";
    const baseUrl = `https://firestore.googleapis.com/v1/projects/${FB_DEVICE_CONFIG.projectId}/databases/(default)/documents/devices`;

    while (true) {
      const url = `${baseUrl}?pageSize=300` + (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "");
      const res = await fetch(url);
      if (!res.ok) throw new Error("Error leyendo Firestore");
      const data = await res.json();
      (data.documents || []).forEach((doc) => {
        const f = doc.fields || {};
        docs.push({
          isInstalled: Boolean(f.isInstalled && f.isInstalled.booleanValue),
          platform: (f.platform && f.platform.stringValue) || "Otro",
          appVersion: (f.appVersion && f.appVersion.stringValue) || "--",
          lastSeen: (f.lastSeen && f.lastSeen.stringValue) || "",
          deviceModel: (f.deviceModel && f.deviceModel.stringValue) || "",
          osVersion: (f.osVersion && f.osVersion.stringValue) || "",
          screenSize: (f.screenSize && f.screenSize.stringValue) || "",
          browser: (f.browser && f.browser.stringValue) || "",
          theme: (f.theme && f.theme.stringValue) || ""
        });
      });
      pageToken = data.nextPageToken || "";
      if (!pageToken) break;
    }

    const ahora = Date.now();
    const instalados = docs.filter((d) => d.isInstalled);
    const soloWeb = docs.length - instalados.length;

    let android = 0, ios = 0, otros = 0;
    let act24h = 0, act7d = 0, act30d = 0;

    instalados.forEach((d) => {
      const p = d.platform.toLowerCase();
      if (p.includes("android")) android++;
      else if (p.includes("iphone") || p.includes("ipad") || p.includes("ios")) ios++;
      else otros++;

      const ts = Date.parse(d.lastSeen);
      if (!isNaN(ts)) {
        const diff = ahora - ts;
        if (diff <= 24 * 3600 * 1000) act24h++;
        if (diff <= 7 * 24 * 3600 * 1000) act7d++;
        if (diff <= 30 * 24 * 3600 * 1000) act30d++;
      }
    });

    if (elTotal) elTotal.textContent = String(instalados.length);
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
    setTxt("stat-plat-android", android);
    setTxt("stat-plat-ios", ios);
    setTxt("stat-plat-other", otros);
    setTxt("stat-active-24h", act24h);
    setTxt("stat-active-7d", act7d);
    setTxt("stat-active-30d", act30d);
    setTxt("stat-web-only", soloWeb);

    // Renderizar detalle técnico de equipos instalados (construcción DOM segura)
    const listEl = document.getElementById("admin-devices-list");
    if (listEl) {
      listEl.textContent = "";
      const ordenados = [...instalados].sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
      if (ordenados.length === 0) {
        const empty = document.createElement("div");
        empty.className = "admin-device-meta";
        empty.style.textAlign = "center";
        empty.style.padding = "8px";
        empty.textContent = "Aún no hay equipos instalados registrados.";
        listEl.appendChild(empty);
      } else {
        ordenados.forEach((d) => {
          const item = document.createElement("div");
          item.className = "admin-device-item";

          const top = document.createElement("div");
          top.className = "admin-device-top";

          const modelSpan = document.createElement("span");
          modelSpan.className = "admin-device-model";
          const modeloTexto = d.deviceModel && d.deviceModel !== "No reportado" ? d.deviceModel : d.platform;
          modelSpan.textContent = modeloTexto;

          const verSpan = document.createElement("span");
          verSpan.className = "admin-device-ver";
          verSpan.textContent = d.appVersion;

          top.appendChild(modelSpan);
          top.appendChild(verSpan);

          const meta = document.createElement("div");
          meta.className = "admin-device-meta";
          if (d.osVersion || d.screenSize || d.browser) {
            const partes = [];
            if (d.osVersion) partes.push(d.osVersion);
            if (d.screenSize) partes.push(d.screenSize);
            if (d.browser) partes.push(d.browser);
            if (d.theme) partes.push(d.theme === "light" ? "Tema claro" : "Tema oscuro");
            meta.textContent = partes.join(" • ");
          } else {
            meta.textContent = "Esperando actualización a v44";
          }

          item.appendChild(top);
          item.appendChild(meta);
          listEl.appendChild(item);
        });
      }
    }
  }

  if (btnLogin) btnLogin.addEventListener("click", iniciarSesionConPin);
  if (pinInput) {
    pinInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") iniciarSesionConPin();
    });
  }
  if (btnRefresh) {
    btnRefresh.addEventListener("click", async () => {
      try {
        await cargarEstadisticasFirestore();
        mostrarToast("Conteo actualizado");
      } catch (_) {
        mostrarToast("No se pudo actualizar el conteo");
      }
    });
  }
  if (btnLogout) {
    btnLogout.addEventListener("click", cerrarModalAdmin);
  }
}


/* =====================================================================
   NAVEGACIÓN Y VISTAS FUNCIONALES v47
   (Inicio, Gráficos Interactivos, Comparador, Alertas, Perfil y Quick Chips)
   ===================================================================== */
function configurarNavegacionV47() {
  const views = {
    inicio: document.getElementById("view-inicio"),
    graficos: document.getElementById("view-graficos"),
    comparador: document.getElementById("view-comparador"),
    alertas: document.getElementById("view-alertas"),
    perfil: document.getElementById("view-perfil")
  };

  let activeTab = "inicio";
  let fullSeries = "card-dolar";
  let fullRange = 7;
  let fullChartPoints = [];

  function activarPestana(tabName) {
    if (!views[tabName]) tabName = "inicio";
    activeTab = tabName;

    Object.entries(views).forEach(([k, el]) => {
      if (el) el.style.display = k === tabName ? "flex" : "none";
    });

    document.querySelectorAll(".top-pill[data-tab]").forEach((btn) => {
      const isAct = btn.getAttribute("data-tab") === tabName;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("aria-selected", String(isAct));
    });

    document.querySelectorAll(".bottom-nav-item[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tabName);
    });

    if (tabName === "graficos") {
      requestAnimationFrame(renderizarGraficoCompleto);
    } else if (tabName === "comparador") {
      actualizarComparador();
    } else if (tabName === "alertas") {
      renderizarAlertas();
    } else if (tabName === "perfil") {
      actualizarPerfil();
    } else if (tabName === "inicio") {
      requestAnimationFrame(() => dibujarMiniSparklines(fechaActualActiva || fechaHoyPorDefecto));
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-tab");
      if (target) activarPestana(target);
    });
  });

  document.querySelectorAll("[data-nav-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-nav-target");
      if (target) activarPestana(target);
    });
  });

  // 1. Chips de montos rápidos en la Calculadora Multidivisa ($10, $50, $100, Bs. 500, Bs. 1.000)
  document.querySelectorAll(".btn-quick-amt[data-quick-curr]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const curr = btn.getAttribute("data-quick-curr");
      const val = Number(btn.getAttribute("data-quick-val") || "0");
      const inputEl = curr === "ves" ? document.getElementById("input-ves") : document.getElementById("input-usd");
      if (!inputEl || !val) return;
      inputEl.value = formatearNumero(val);
      inputEl.dispatchEvent(new Event("input"));
      if (navigator.vibrate) try { navigator.vibrate(8); } catch (_) {}
    });
  });

  // 2. Vista de Gráficos Completos (7D / 30D / 90D / Todo + Touch Scrubbing)
  const fullSeriesCfg = {
    "card-dolar": { titulo: "Evolución Dólar BCV", color: "#38bdf8", sufijo: "Bs.", getVal: (d) => Number(d?.USD || d?.USD_BCV || 0) },
    "card-euro": { titulo: "Evolución Euro BCV", color: "#818cf8", sufijo: "Bs.", getVal: (d) => Number(d?.EUR || d?.EUR_BCV || 0) },
    "card-binance": { titulo: "Evolución USDT Binance", color: "#2dd4bf", sufijo: "Bs.", getVal: (d) => Number(d?.USDT || d?.USDT_BINANCE || 0) },
    "card-brecha": {
      titulo: "Evolución Brecha Cambiaria",
      color: "#fbbf24",
      sufijo: "%",
      getVal: (d) => {
        const u = Number(d?.USD || d?.USD_BCV || 0);
        const t = Number(d?.USDT || d?.USDT_BINANCE || 0);
        return u > 0 && t > 0 ? ((t - u) / u) * 100 : 0;
      }
    }
  };

  function renderizarGraficoCompleto(scrubIdx = -1) {
    const canvas = document.getElementById("full-chart-canvas");
    if (!canvas) return;
    const cfg = fullSeriesCfg[fullSeries] || fullSeriesCfg["card-dolar"];
    const elTitle = document.getElementById("full-chart-title");
    const elDelta = document.getElementById("full-chart-delta");
    if (elTitle) elTitle.textContent = cfg.titulo;

    const limite = fechaActualActiva || fechaHoyPorDefecto || "9999-12-31";
    const fechas = Object.keys(historialCompleto)
      .filter((f) => f <= limite)
      .sort((a, b) => a.localeCompare(b))
      .slice(-fullRange);

    const puntos = fechas
      .map((f) => ({ fecha: f, valor: cfg.getVal(historialCompleto[f]) }))
      .filter((p) => p.valor > 0);
    fullChartPoints = puntos;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 340;
    const h = canvas.clientHeight || 210;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (puntos.length < 2) return;

    const vals = puntos.map((p) => p.valor);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const avgV = vals.reduce((a, b) => a + b, 0) / vals.length;
    const fmtVal = (v) => cfg.sufijo === "%" ? `${formatearNumero(v)}%` : `Bs. ${formatearNumero(v)}`;

    const setStat = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
    setStat("full-stat-min", fmtVal(minV));
    setStat("full-stat-avg", fmtVal(avgV));
    setStat("full-stat-max", fmtVal(maxV));

    const diffPeriodo = vals[vals.length - 1] - vals[0];
    const pctPeriodo = vals[0] > 0 ? (diffPeriodo / vals[0]) * 100 : 0;
    if (elDelta) {
      const s = diffPeriodo >= 0 ? "+" : "-";
      elDelta.textContent = `${s}${formatearNumero(Math.abs(pctPeriodo))}%`;
      elDelta.style.color = diffPeriodo >= 0 ? "#4ade80" : "#f87171";
    }

    const padL = 12, padR = 12, padT = 20, padB = 26;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const span = (maxV - minV) || 1;
    const esClaro = document.documentElement.getAttribute("data-theme") === "light";

    // Líneas guía horizontales
    ctx.strokeStyle = esClaro ? "rgba(15,23,42,0.08)" : "rgba(148,163,184,0.12)";
    ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g++) {
      const gy = padT + (g / 3) * ph;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(w - padR, gy);
      ctx.stroke();
    }

    const coords = puntos.map((p, idx) => ({
      x: padL + (idx / (puntos.length - 1)) * pw,
      y: padT + (1 - (p.valor - minV) / span) * ph,
      ...p
    }));

    const grad = ctx.createLinearGradient(0, padT, 0, h - padB);
    grad.addColorStop(0, `${cfg.color}44`);
    grad.addColorStop(1, `${cfg.color}00`);
    ctx.beginPath();
    coords.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.lineTo(coords[coords.length - 1].x, h - padB);
    ctx.lineTo(coords[0].x, h - padB);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    coords.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.strokeStyle = cfg.color;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    // Etiquetas fecha inicio / centro / fin
    ctx.font = "600 10px Outfit, sans-serif";
    ctx.fillStyle = esClaro ? "#475569" : "#94a3b8";
    const fmtD = (iso) => { const p = iso.split("-"); return p.length === 3 ? `${p[2]}/${p[1]}` : iso; };
    ctx.textAlign = "left";
    ctx.fillText(fmtD(puntos[0].fecha), padL, h - 6);
    ctx.textAlign = "center";
    ctx.fillText(fmtD(puntos[Math.floor(puntos.length / 2)].fecha), w / 2, h - 6);
    ctx.textAlign = "right";
    ctx.fillText(fmtD(puntos[puntos.length - 1].fecha), w - padR, h - 6);

    // Punto activo (último o scrub táctil)
    const activeIdx = (scrubIdx >= 0 && scrubIdx < coords.length) ? scrubIdx : coords.length - 1;
    const pt = coords[activeIdx];
    if (scrubIdx >= 0) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.moveTo(pt.x, padT);
      ctx.lineTo(pt.x, h - padB);
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = cfg.color;
    ctx.stroke();

    const tip = document.getElementById("full-chart-tooltip");
    if (tip) {
      if (scrubIdx >= 0) {
        tip.style.display = "block";
        tip.textContent = `${formatearFechaCortaMes(pt.fecha)} • ${fmtVal(pt.valor)}`;
      } else {
        tip.style.display = "none";
      }
    }
  }

  document.querySelectorAll(".series-chip[data-series]").forEach((btn) => {
    btn.addEventListener("click", () => {
      fullSeries = btn.getAttribute("data-series");
      document.querySelectorAll(".series-chip").forEach((b) => b.classList.toggle("active", b === btn));
      renderizarGraficoCompleto();
    });
  });

  document.querySelectorAll(".range-chip[data-full-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      fullRange = Number(btn.getAttribute("data-full-range")) || 7;
      document.querySelectorAll(".range-chip").forEach((b) => b.classList.toggle("active", b === btn));
      renderizarGraficoCompleto();
    });
  });

  const fullCanvas = document.getElementById("full-chart-canvas");
  if (fullCanvas) {
    const handleScrub = (clientX) => {
      if (fullChartPoints.length < 2) return;
      const rect = fullCanvas.getBoundingClientRect();
      const rel = Math.max(0, Math.min(1, (clientX - rect.left - 12) / Math.max(1, rect.width - 24)));
      const idx = Math.round(rel * (fullChartPoints.length - 1));
      renderizarGraficoCompleto(idx);
    };
    fullCanvas.addEventListener("pointermove", (e) => { if (e.buttons > 0 || e.pointerType === "touch") handleScrub(e.clientX); });
    fullCanvas.addEventListener("pointerdown", (e) => handleScrub(e.clientX));
    fullCanvas.addEventListener("pointerup", () => setTimeout(() => renderizarGraficoCompleto(-1), 1600));
  }

  // 3. Vista de Comparador BCV vs. Binance P2P
  const compInput = document.getElementById("comp-usd-input");
  function actualizarComparador() {
    const monto = parsearNumero(compInput ? compInput.value : "100") || 0;
    const bsBcv = monto * (rates.USD_BCV || 0);
    const bsP2p = monto * (rates.USDT_BINANCE || 0);
    const bsEur = monto * (rates.EUR_BCV || 0);
    const diffBs = bsP2p - bsBcv;
    const diffUsd = rates.USD_BCV > 0 ? diffBs / rates.USD_BCV : 0;

    const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setT("comp-res-bcv", `Bs. ${formatearNumero(bsBcv)}`);
    setT("comp-res-p2p", `Bs. ${formatearNumero(bsP2p)}`);
    setT("comp-rate-bcv", `Tasa: Bs. ${formatearNumero(rates.USD_BCV)}`);
    setT("comp-rate-p2p", `Tasa: Bs. ${formatearNumero(rates.USDT_BINANCE)}`);
    const s = diffBs >= 0 ? "+" : "-";
    setT("comp-diff-bs", `${s}Bs. ${formatearNumero(Math.abs(diffBs))}`);
    setT("comp-diff-usd", `${s}$${formatearNumero(Math.abs(diffUsd))} USD`);
    setT("comp-res-eur", `Bs. ${formatearNumero(bsEur)}`);
  }

  if (compInput) compInput.addEventListener("input", actualizarComparador);
  document.querySelectorAll(".comp-quick[data-comp-val]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (compInput) {
        compInput.value = btn.getAttribute("data-comp-val");
        actualizarComparador();
      }
    });
  });

  const btnGoCalc = document.getElementById("btn-go-calc");
  if (btnGoCalc) {
    btnGoCalc.addEventListener("click", () => {
      activarPestana("inicio");
      setTimeout(() => {
        const calc = document.getElementById("calculator-section");
        if (calc) calc.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 100);
    });
  }

  // 4. Vista de Alertas de Tasa Objetivo (localStorage)
  const LS_ALERTS = "tasavzla_price_alerts";
  function leerAlertas() {
    try { return JSON.parse(localStorage.getItem(LS_ALERTS) || "[]"); } catch (_) { return []; }
  }
  function guardarAlertas(arr) {
    try { localStorage.setItem(LS_ALERTS, JSON.stringify(arr)); } catch (_) {}
  }
  function valorActualPorDivisa(curr) {
    if (curr === "USD") return rates.USD_BCV || 0;
    if (curr === "EUR") return rates.EUR_BCV || 0;
    if (curr === "USDT") return rates.USDT_BINANCE || 0;
    if (curr === "SPREAD" && rates.USD_BCV > 0 && rates.USDT_BINANCE > 0) {
      return ((rates.USDT_BINANCE - rates.USD_BCV) / rates.USD_BCV) * 100;
    }
    return 0;
  }

  function renderizarAlertas() {
    const lista = leerAlertas();
    const cont = document.getElementById("alerts-list");
    let hayDisparada = false;

    const labels = { USD: "Dólar BCV", EUR: "Euro BCV", USDT: "USDT Binance", SPREAD: "Brecha %" };
    if (cont) cont.textContent = "";

    if (lista.length === 0 && cont) {
      const empty = document.createElement("div");
      empty.className = "admin-web-note";
      empty.textContent = "Aún no tienes alertas creadas. Crea una arriba para recibir avisos visuales cuando cambie la tasa.";
      cont.appendChild(empty);
    }

    lista.forEach((al, idx) => {
      const actual = valorActualPorDivisa(al.currency);
      const disparada = actual > 0 && (al.condition === "gte" ? actual >= al.target : actual <= al.target);
      if (disparada) hayDisparada = true;

      if (!cont) return;
      const card = document.createElement("div");
      card.className = "alert-item" + (disparada ? " triggered" : "");

      const info = document.createElement("div");
      info.className = "alert-item-info";
      const title = document.createElement("strong");
      const condTxt = al.condition === "gte" ? "≥" : "≤";
      const valFmt = al.currency === "SPREAD" ? `${formatearNumero(al.target)}%` : `Bs. ${formatearNumero(al.target)}`;
      title.textContent = `${labels[al.currency] || al.currency} ${condTxt} ${valFmt}`;

      const sub = document.createElement("span");
      const actFmt = al.currency === "SPREAD" ? `${formatearNumero(actual)}%` : `Bs. ${formatearNumero(actual)}`;
      sub.textContent = `Valor actual: ${actFmt}`;
      info.appendChild(title);
      info.appendChild(sub);

      if (disparada) {
        const badge = document.createElement("span");
        badge.className = "alert-status-pill";
        badge.textContent = "¡Meta alcanzada!";
        info.appendChild(badge);
      }

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn-alert-del";
      btnDel.setAttribute("aria-label", "Eliminar alerta");
      btnDel.innerHTML = `<i class="fa-solid fa-trash-can"></i>`;
      btnDel.addEventListener("click", () => {
        const nueva = leerAlertas().filter((_, i) => i !== idx);
        guardarAlertas(nueva);
        renderizarAlertas();
        mostrarToast("Alerta eliminada");
      });

      card.appendChild(info);
      card.appendChild(btnDel);
      cont.appendChild(card);
    });

    const dotTop = document.getElementById("alerts-bell-dot");
    const dotBot = document.getElementById("bottom-alerts-dot");
    if (dotTop) dotTop.style.display = hayDisparada ? "block" : "none";
    if (dotBot) dotBot.style.display = hayDisparada ? "block" : "none";
  }

  const alertForm = document.getElementById("alert-form");
  if (alertForm) {
    alertForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const currency = document.getElementById("alert-currency")?.value || "USD";
      const condition = document.getElementById("alert-condition")?.value || "gte";
      const targetInput = document.getElementById("alert-target");
      const target = parsearNumero(targetInput ? targetInput.value : "");
      if (!target || target <= 0) {
        mostrarToast("Ingresa un valor objetivo válido");
        return;
      }
      const lista = leerAlertas();
      lista.unshift({ currency, condition, target, createdAt: Date.now() });
      guardarAlertas(lista.slice(0, 15));
      if (targetInput) targetInput.value = "";
      renderizarAlertas();
      mostrarToast("Alerta guardada correctamente");
    });
  }

  // 5. Vista de Perfil (Tema, Compartir, Instalar e Info)
  function actualizarPerfil() {
    const esClaro = document.documentElement.getAttribute("data-theme") === "light";
    const desc = document.getElementById("profile-theme-desc");
    if (desc) desc.textContent = esClaro ? "Modo claro activo" : "Modo oscuro activo";
    const histInfo = document.getElementById("profile-history-info");
    const totalDias = Object.keys(historialCompleto || {}).length;
    if (histInfo && totalDias > 0) {
      histInfo.textContent = `${totalDias} días sincronizados para uso sin conexión`;
    }
  }

  const btnSharePerfil = document.getElementById("btn-share-perfil");
  if (btnSharePerfil) {
    btnSharePerfil.addEventListener("click", () => {
      const btnShare = document.getElementById("btn-share");
      if (btnShare) btnShare.click();
    });
  }

  const btnInstallPerfil = document.getElementById("btn-install-perfil");
  if (btnInstallPerfil) {
    btnInstallPerfil.addEventListener("click", () => {
      const btnInst = document.getElementById("btn-install");
      const iosModal = document.getElementById("ios-install-modal");
      if (btnInst && btnInst.style.display !== "none") {
        btnInst.click();
      } else if (iosModal) {
        iosModal.classList.add("active");
        iosModal.setAttribute("aria-hidden", "false");
      }
    });
  }

  const btnTheme = document.getElementById("btn-theme");
  if (btnTheme) {
    btnTheme.addEventListener("click", () => setTimeout(actualizarPerfil, 50));
  }

  // Exponer hook de sincronización para updateUI()
  window.__syncVistasV47 = () => {
    actualizarComparador();
    renderizarAlertas();
    actualizarPerfil();
    if (activeTab === "graficos") renderizarGraficoCompleto();
  };

  renderizarAlertas();
  actualizarPerfil();
}
