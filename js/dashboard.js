
import { supabase } from "./supabase-client.js";

/* =========================================
   GARANTIPANEL FACTORY DASHBOARD
========================================= */

const $ = (selector) => document.querySelector(selector);

const roleNames = {
  manager: "MANAGER",
  ceo: "CEO",
  planner: "PLANNER",
  user: "USER"
};

const numberFormat = new Intl.NumberFormat("tr-TR", {
  maximumFractionDigits: 2
});

const decimalFormat = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const formatNumber = (value) =>
  numberFormat.format(Number(value) || 0);

const formatDecimal = (value) =>
  decimalFormat.format(Number(value) || 0);

const formatM2 = (value) => `${formatNumber(value)} m²`;
const formatKg = (value) => `${formatNumber(value)} kg`;

const COLORS = {
  red: "#C9232D",
  blue: "#5486B8",
  green: "#39966C",
  grid: "#E9EDF1",
  text: "#737D89"
};

let currentYear = new Date().getFullYear();
let yearRequestId = 0;
let stockPromise = null;

/* =========================================
   HELPERS
========================================= */

function setText(selector, value) {
  const element = $(selector);
  if (element) element.textContent = value;
}

function showMessage(message, isError = false) {
  const element = $("#dashboard-message");
  if (!element) return;

  element.textContent = message;
  element.classList.toggle("error", isError);
}

function setLoading(loading) {
  const content = $(".dashboard-content") || $(".content");
  content?.classList.toggle("dashboard-loading", loading);
}

function getRows(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") return [data];
  return [];
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function getMonthLabel(row, index) {
  const date = row.month_start
    ? new Date(`${row.month_start}T12:00:00`)
    : new Date(currentYear, index, 1);

  return new Intl.DateTimeFormat("tr-TR", {
    month: "short"
  }).format(date);
}

function formatCompact(value) {
  const number = Number(value) || 0;

  if (number >= 1000000) {
    return `${formatNumber(number / 1000000)}M`;
  }

  if (number >= 1000) {
    return `${formatNumber(number / 1000)}K`;
  }

  return formatNumber(number);
}

async function callRPC(name, parameters = {}) {
  const { data, error } = await supabase.rpc(name, parameters);

  if (error) {
    console.error(`RPC ${name} failed:`, error);
    throw new Error(`${name}: ${error.message}`);
  }

  return data;
}

/* =========================================
   AUTHENTICATION
========================================= */

async function checkAccess() {
  const {
    data: { session },
    error: sessionError
  } = await supabase.auth.getSession();

  if (sessionError || !session) {
    window.location.replace("./index.html");
    return null;
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("user_id", session.user.id)
    .maybeSingle();

  const allowedRoles = ["manager", "ceo", "planner", "user"];

  if (
    error ||
    !profile ||
    !profile.is_active ||
    !allowedRoles.includes(profile.role)
  ) {
    await supabase.auth.signOut();
    window.location.replace("./index.html");
    return null;
  }

  setText("#welcome-name", profile.full_name || session.user.email);
  setText("#role-chip", roleNames[profile.role]);

  if (profile.role === "manager") {
    $("#admin-link")?.classList.remove("hidden");
  }

  return profile;
}

/* =========================================
   YEAR SELECTOR
========================================= */

function initializeYearSelector() {
  const selector = $("#dashboard-year");
  if (!selector) return;

  selector.innerHTML = "";

  for (let year = currentYear; year >= currentYear - 5; year--) {
    const option = document.createElement("option");
    option.value = String(year);
    option.textContent = String(year);
    selector.appendChild(option);
  }

  selector.value = String(currentYear);

  selector.addEventListener("change", async () => {
    const year = Number(selector.value);

    if (!Number.isInteger(year)) return;

    currentYear = year;
    await loadYearData(year);
  });
}

/* =========================================
   KPI CARDS
========================================= */

function renderKPIs(data) {
  const kpi = getRows(data)[0] || {};

  setText("#stat-active-orders", formatNumber(kpi.active_orders));
  setText("#stat-received-orders", formatNumber(kpi.received_orders));
  setText("#stat-ordered", formatM2(kpi.ordered_m2));
  setText("#stat-produced", formatM2(kpi.produced_m2));
  setText("#stat-shipped", formatM2(kpi.shipped_m2));

  setText(
    "#stat-production-rate",
    `${formatDecimal(kpi.production_rate)}%`
  );

  setText(
    "#stat-shipping-rate",
    `${formatDecimal(kpi.shipping_rate)}%`
  );

  setText("#kpi-period", String(currentYear));
}

/* =========================================
   SVG CHART ENGINE
========================================= */

function renderBarChart(selector, rows, series, options = {}) {
  const container = $(selector);
  if (!container) return;

  if (!rows.length) {
    container.innerHTML =
      '<div class="dashboard-empty">Veri bulunamadı.</div>';
    return;
  }

  const width = 720;
  const height = 245;
  const margin = { top: 18, right: 12, bottom: 38, left: 58 };

  const chartWidth = width - margin.left - margin.right;
  const chartHeight = height - margin.top - margin.bottom;

  const allValues = rows.flatMap((row) =>
    series.map((item) => Math.max(0, Number(row[item.key]) || 0))
  );

  const maximum = Math.max(...allValues, 1);
  const roundedMaximum = Math.ceil(maximum * 1.15);

  const groupWidth = chartWidth / rows.length;
  const barWidth = Math.min(
    24,
    (groupWidth * 0.72) / series.length
  );

  const gap = 3;

  const y = (value) =>
    margin.top + chartHeight -
    (value / roundedMaximum) * chartHeight;

  let svg = `
    <svg viewBox="0 0 ${width} ${height}"
         role="img"
         aria-label="${escapeHTML(options.label || "Dashboard chart")}">
  `;

  for (let i = 0; i <= 4; i++) {
    const value = roundedMaximum * (i / 4);
    const yPosition = y(value);

    svg += `
      <line
        x1="${margin.left}"
        y1="${yPosition}"
        x2="${width - margin.right}"
        y2="${yPosition}"
        stroke="${COLORS.grid}"
      />
      <text
        x="${margin.left - 8}"
        y="${yPosition + 4}"
        text-anchor="end"
        font-size="10"
        fill="${COLORS.text}"
      >${formatCompact(value)}</text>
    `;
  }

  rows.forEach((row, index) => {
    const center = margin.left + groupWidth * (index + 0.5);

    const totalWidth =
      series.length * barWidth + (series.length - 1) * gap;

    series.forEach((item, seriesIndex) => {
      const value = Math.max(0, Number(row[item.key]) || 0);
      const barHeight = (value / roundedMaximum) * chartHeight;

      const xPosition =
        center - totalWidth / 2 +
        seriesIndex * (barWidth + gap);

      const yPosition = margin.top + chartHeight - barHeight;

      svg += `
        <rect
          x="${xPosition}"
          y="${yPosition}"
          width="${barWidth}"
          height="${Math.max(0, barHeight)}"
          rx="3"
          fill="${item.color}"
        >
          <title>${escapeHTML(item.label)}: ${formatDecimal(value)}</title>
        </rect>
      `;
    });

    svg += `
      <text
        x="${center}"
        y="${height - 12}"
        text-anchor="middle"
        font-size="11"
        fill="${COLORS.text}"
      >${escapeHTML(getMonthLabel(row, index))}</text>
    `;
  });

  svg += "</svg>";

  const legend = `
    <div class="chart-legend">
      ${series.map((item) => `
        <span class="chart-legend-item">
          <span class="chart-legend-dot"
                style="background:${item.color}"></span>
          ${escapeHTML(item.label)}
        </span>
      `).join("")}
    </div>
  `;

  container.innerHTML = svg + legend;
}

/* =========================================
   MONTHLY ACTIVITY
========================================= */

function renderActivityChart(data) {
  renderBarChart(
    "#activity-chart",
    getRows(data),
    [
      { key: "ordered_m2", label: "Sipariş", color: COLORS.red },
      { key: "produced_m2", label: "Üretim", color: COLORS.blue },
      { key: "shipped_m2", label: "Sevkiyat", color: COLORS.green }
    ],
    { label: "Monthly orders, production and shipping" }
  );
}

/* =========================================
   CHEMICAL MONTHLY
========================================= */

function renderChemicalChart(data) {
  renderBarChart(
    "#chemical-chart",
    getRows(data),
    [
      { key: "purchased_kg", label: "Satın Alınan (kg)", color: COLORS.blue },
      { key: "consumed_kg", label: "Tüketilen (kg)", color: COLORS.red }
    ],
    { label: "Monthly chemical purchases and consumption" }
  );
}

/* =========================================
   METAL MONTHLY
========================================= */

function renderMetalCharts(data) {
  const rows = getRows(data);

  const purchased = rows.reduce(
    (sum, row) => sum + Number(row.purchased_kg || 0), 0
  );

  const consumed = rows.reduce(
    (sum, row) => sum + Number(row.consumed_kg || 0), 0
  );

  setText("#metal-year-purchased", formatKg(purchased));
  setText("#metal-year-consumed", formatKg(consumed));

  setText("#metal-year-purchased-label", `${currentYear} Satın Alınan`);
  setText("#metal-year-consumed-label", `${currentYear} Tüketilen`);

  renderBarChart(
    "#metal-kg-chart",
    rows,
    [
      { key: "purchased_kg", label: "Satın Alınan (kg)", color: COLORS.blue },
      { key: "consumed_kg", label: "Tüketilen (kg)", color: COLORS.red }
    ],
    { label: "Monthly metal purchases and consumption in kilograms" }
  );

  renderBarChart(
    "#metal-meter-chart",
    rows,
    [
      { key: "purchased_meters", label: "Satın Alınan (m)", color: COLORS.blue },
      { key: "consumed_meters", label: "Tüketilen (m)", color: COLORS.red }
    ],
    { label: "Monthly metal purchases and consumption in meters" }
  );
}

/* =========================================
   CHEMICAL STOCK TABLE
========================================= */

function renderChemicalStock(data) {
  const rows = getRows(data);
  const body = $("#chemical-stock-body");

  if (!body) throw new Error("chemical-stock-body element not found.");

  const purchased = rows.reduce(
    (sum, row) => sum + Number(row.purchased_kg || 0), 0
  );

  const consumed = rows.reduce(
    (sum, row) => sum + Number(row.consumed_kg || 0), 0
  );

  const balance = rows.reduce(
    (sum, row) => sum + Number(row.current_balance_kg || 0), 0
  );

  setText("#chemical-stock-total", formatKg(balance));
  setText("#chemical-purchased-total", formatKg(purchased));
  setText("#chemical-consumed-total", formatKg(consumed));
  setText("#chemical-balance-total", formatKg(balance));

  if (!rows.length) {
    body.innerHTML = `
      <tr><td colspan="6" class="dashboard-empty">
        Pozitif kimyasal stok bulunamadı.
      </td></tr>
    `;
    return;
  }

  body.innerHTML = rows.map((row) => `
    <tr>
      <td>${escapeHTML(row.vendor_name || "—")}</td>
      <td>${escapeHTML(row.chemical_type || "—")}</td>
      <td>${escapeHTML(row.chemical_brand || "—")}</td>
      <td class="numeric">${formatDecimal(row.purchased_kg)}</td>
      <td class="numeric">${formatDecimal(row.consumed_kg)}</td>
      <td class="numeric"><strong>${formatDecimal(row.current_balance_kg)}</strong></td>
    </tr>
  `).join("");
}

/* =========================================
   METAL STOCK TABLE
========================================= */

function renderMetalStock(data) {
  const rows = getRows(data);
  const body = $("#metal-stock-body");

  if (!body) throw new Error("metal-stock-body element not found.");

  const purchased = rows.reduce(
    (sum, row) => sum + Number(row.purchased_kg || 0), 0
  );

  const consumed = rows.reduce(
    (sum, row) => sum + Number(row.consumed_kg || 0), 0
  );

  const balance = rows.reduce(
    (sum, row) => sum + Number(row.current_balance_kg || 0), 0
  );

  setText("#metal-stock-total", formatKg(balance));
  setText("#metal-purchased-total", formatKg(purchased));
  setText("#metal-consumed-total", formatKg(consumed));
  setText("#metal-balance-total", formatKg(balance));

  if (!rows.length) {
    body.innerHTML = `
      <tr><td colspan="8" class="dashboard-empty">
        Pozitif metal stok bulunamadı.
      </td></tr>
    `;
    return;
  }

  body.innerHTML = rows.map((row) => `
    <tr>
      <td>${escapeHTML(row.sac_number ?? "—")}</td>
      <td>${escapeHTML(row.vendor_name || "—")}</td>
      <td class="numeric">${formatDecimal(row.sac_thickness)}</td>
      <td class="numeric">${formatNumber(row.sac_width)}</td>
      <td class="numeric">${escapeHTML(row.sac_color ?? "—")}</td>
      <td class="numeric">${formatDecimal(row.purchased_kg)}</td>
      <td class="numeric">${formatDecimal(row.consumed_kg)}</td>
      <td class="numeric"><strong>${formatDecimal(row.current_balance_kg)}</strong></td>
    </tr>
  `).join("");
}

/* =========================================
   METAL WASTE / SAC FIRE ANALYSIS
========================================= */

function renderMetalWaste(data, year) {
  const row = getRows(data)[0];

  if (!row) {
    setText("#metal-waste-year", year);
    setText("#metal-waste-output", "—");
    setText("#metal-waste-estimated", "—");
    setText("#metal-waste-shipped", "—");
    setText("#metal-waste-difference", "—");
    setText("#metal-waste-percent", "—");
    return;
  }

  const difference = Number(row.difference_m2) || 0;
  const percentage = Number(row.difference_percent) || 0;

  setText("#metal-waste-year", year);

  setText(
    "#metal-waste-output",
    `${formatNumber(row.total_metal_output_m)} m`
  );

  setText(
    "#metal-waste-estimated",
    formatM2(row.estimated_panel_area_m2)
  );

  setText(
    "#metal-waste-shipped",
    formatM2(row.total_shipping_m2)
  );

  setText(
    "#metal-waste-difference",
    formatM2(difference)
  );

  setText(
    "#metal-waste-percent",
    `${formatDecimal(percentage)}%`
  );

  // Visual status of the difference.
  const rateContainer = $(".metal-waste-rate");

  if (rateContainer) {
    rateContainer.classList.toggle("is-positive", difference > 0);
    rateContainer.classList.toggle("is-negative", difference < 0);
  }
}
/* =========================================
   LOAD STOCK DATA ONCE
========================================= */

async function loadStockData() {
  if (stockPromise) return stockPromise;

  stockPromise = (async () => {
    const [chemicalStock, metalStock] = await Promise.all([
      callRPC("get_dashboard_chemical_stock"),
      callRPC("get_dashboard_metal_stock")
    ]);

    renderChemicalStock(chemicalStock);
    renderMetalStock(metalStock);

    return true;
  })();

  try {
    await stockPromise;
  } catch (error) {
    stockPromise = null;

    console.error("Stock loading error:", error);

    const chemicalBody = $("#chemical-stock-body");
    const metalBody = $("#metal-stock-body");

    if (chemicalBody) {
      chemicalBody.innerHTML = `
        <tr><td colspan="6" class="dashboard-empty">
          Kimyasal stok yüklenemedi: ${escapeHTML(error.message)}
        </td></tr>
      `;
    }

    if (metalBody) {
      metalBody.innerHTML = `
        <tr><td colspan="8" class="dashboard-empty">
          Sac stok yüklenemedi: ${escapeHTML(error.message)}
        </td></tr>
      `;
    }

    throw error;
  }
}

/* =========================================
   LOAD SELECTED YEAR
========================================= */

async function loadYearData(year) {
  const requestId = ++yearRequestId;

  setLoading(true);
  showMessage(`${year} yılı raporları yükleniyor...`);

  // Reset the Sac Fire section while loading.
  setText("#metal-waste-year", year);
  setText("#metal-waste-output", "Yükleniyor...");
  setText("#metal-waste-estimated", "—");
  setText("#metal-waste-shipped", "—");
  setText("#metal-waste-difference", "—");
  setText("#metal-waste-percent", "—");

  try {
    const [kpis, activity, chemicalMonthly, metalMonthly] =
      await Promise.all([
        callRPC("get_dashboard_kpis", { p_year: year }),
        callRPC("get_dashboard_monthly_activity", { p_year: year }),
        callRPC("get_dashboard_chemical_monthly", { p_year: year }),
        callRPC("get_dashboard_metal_monthly", { p_year: year })
      ]);

    // Ignore outdated requests.
    if (requestId !== yearRequestId) return;

    renderKPIs(kpis);
    renderActivityChart(activity);
    renderChemicalChart(chemicalMonthly);
    renderMetalCharts(metalMonthly);

    // Load Sac Fire analysis independently.
    // A failure here must not stop the other dashboard reports.
    try {
      const metalWaste = await callRPC(
        "get_dashboard_metal_waste",
        { p_year: year }
      );

      if (requestId !== yearRequestId) return;

      renderMetalWaste(metalWaste, year);

    } catch (wasteError) {
      console.error("Sac Fire analysis loading error:", wasteError);

      if (requestId === yearRequestId) {
        setText("#metal-waste-output", "Hata");
        setText("#metal-waste-estimated", "—");
        setText("#metal-waste-shipped", "—");
        setText("#metal-waste-difference", "—");
        setText("#metal-waste-percent", "Yüklenemedi");
      }
    }

    if (requestId !== yearRequestId) return;

    showMessage(`${year} yılı raporları başarıyla yüklendi.`);

  } catch (error) {
    if (requestId !== yearRequestId) return;

    console.error("Year report loading error:", error);

    showMessage(`Raporlar yüklenemedi: ${error.message}`, true);

  } finally {
    if (requestId === yearRequestId) {
      setLoading(false);
    }
  }
}
/* =========================================
   ACTIONS
========================================= */

function initializeActions() {
  $("#logout-button")?.addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      showMessage("Çıkış yapılamadı.", true);
      return;
    }

    window.location.replace("./index.html");
  });

  $("#dashboard-print")?.addEventListener("click", () => {
    window.print();
  });
}

/* =========================================
   START
========================================= */

async function startDashboard() {
  try {
    const profile = await checkAccess();

    if (!profile) return;

    initializeYearSelector();
    initializeActions();

    // Load year reports and stock simultaneously.
    const results = await Promise.allSettled([
      loadYearData(currentYear),
      loadStockData(),
      callRPC("get_dashboard_active_area").then((result) => {
        const value = Array.isArray(result)
          ? result[0]
          : result;

        const remaining = typeof value === "object" && value !== null
          ? value.remaining_production_m2 ?? value.get_dashboard_active_area
          : value;

        setText("#stat-active-area", formatM2(remaining));
      })
    ]);

    results.forEach((result) => {
      if (result.status === "rejected") {
        console.error("Dashboard section error:", result.reason);
      }
    });

    document.body.classList.remove("auth-pending");

  } catch (error) {
    console.error("Dashboard startup error:", error);

    showMessage(`Dashboard başlatılamadı: ${error.message}`, true);

    document.body.classList.remove("auth-pending");
  }
}

startDashboard();
