
import { supabase } from "./supabase-client.js";

const PAGE_SIZE = 25;

let currentPage = 0;
let totalOrders = 0;

const $ = (selector) => document.querySelector(selector);

const formatNumber = (value) =>
  Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2
  });

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(`${value}T00:00:00`);

  return date.toLocaleDateString("en-GB");
};

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);

function getStatus(order) {
  if (order.is_cancelled) {
    return '<span class="status cancelled">İptal Edildi</span>';
  }

  if (order.finished) {
    return '<span class="status finished">Tamamlandı</span>';
  }

  if (order.confirmed) {
    return '<span class="status confirmed">Onaylandı</span>';
  }

  return '<span class="status pending">Beklemede</span>';
}

function showMessage(message, warning = false) {
  const element = $("#orders-message");

  element.textContent = message;
  element.classList.toggle("notice-warning", warning);
  element.classList.remove("hidden");
}

function getShowCancelled() {
  return $("#filter-show-cancelled").checked;
}

async function loadOrdersSummary() {
  const customer = $("#filter-customer").value.trim();
  const panelType = $("#filter-panel").value.trim();
  const project = $("#filter-project")?.value.trim() || null;
  const dateFrom = $("#filter-date-from").value || null;
  const dateTo = $("#filter-date-to").value || null;

  const { data, error } = await supabase.rpc("get_orders_summary", {
    p_customer: customer || null,
    p_panel_type: panelType || null,
    p_project: project,
    p_date_from: dateFrom,
    p_date_to: dateTo,
    p_show_cancelled: getShowCancelled()
  });

  if (error) {
    console.error("Orders summary error:", error);
    $("#summary-orders").textContent = "—";
    $("#summary-m2").textContent = "—";
    return;
  }

  const summary = data?.[0];

  $("#summary-orders").textContent =
    Number(summary?.matching_orders || 0).toLocaleString("en-US");

  $("#summary-m2").textContent =
    formatNumber(summary?.total_m2) + " m²";
}

async function loadOrders() {
  const tableBody = $("#orders-table-body");

  tableBody.innerHTML =
    '<tr><td colspan="8" class="table-message">Loading orders...</td></tr>';

  $("#orders-count").textContent = "Loading...";

  const showCancelled = getShowCancelled();

  let query = supabase
    .from("orders")
    .select(
      "order_number,order_date,customer_name,project,city,state,panel_type,panel_thickness,total_meter,finished,confirmed,is_cancelled",
      { count: "exact" }
    );

  const customer = $("#filter-customer").value.trim();
  const project = $("#filter-project").value.trim();
  const panelType = $("#filter-panel").value.trim();
  const dateFrom = $("#filter-date-from").value;
  const dateTo = $("#filter-date-to").value;

  if (!showCancelled) {
    query = query.eq("is_cancelled", false);
  }

  if (customer) {
    query = query.ilike("customer_name", `%${customer}%`);
  }

  if (project) {
    query = query.ilike("project", `%${project}%`);
  }

  if (panelType) {
    query = query.ilike("panel_type", `%${panelType}%`);
  }

  if (dateFrom) {
    query = query.gte("order_date", dateFrom);
  }

  if (dateTo) {
    query = query.lte("order_date", dateTo);
  }

  const from = currentPage * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const { data, count, error } = await query
    .order("order_date", { ascending: false })
    .range(from, to);

  if (error) {
    console.error("Orders loading error:", error);

    tableBody.innerHTML = "";
    showMessage(
      "Unable to load orders. Please check your database permissions and try again.",
      true
    );

    $("#orders-count").textContent = "Unavailable";
    $("#pagination-info").textContent = "";
    $("#previous-page").disabled = true;
    $("#next-page").disabled = true;

    return;
  }

  totalOrders = count || 0;

  $("#orders-message").classList.add("hidden");

  $("#orders-count").textContent =
    `${totalOrders.toLocaleString("en-US")} orders found`;

  if (!data || data.length === 0) {
    tableBody.innerHTML =
      '<tr><td colspan="8" class="table-message">No orders found matching your filters.</td></tr>';
  } else {
    tableBody.innerHTML = data.map((order) => `
      <tr>
        <td class="order-number">${escapeHtml(order.order_number)}</td>
        <td>${formatDate(order.order_date)}</td>
        <td>
          <strong>${escapeHtml(order.customer_name)}</strong>
          ${order.project
            ? `<small class="table-subtitle">${escapeHtml(order.project)}</small>`
            : ""}
        </td>
        <td>${escapeHtml(order.panel_type)}</td>
        <td>${escapeHtml(order.panel_thickness)} mm</td>
        <td class="numeric">${formatNumber(order.total_meter)} m²</td>
        <td>${getStatus(order)}</td>
        <td>
          <a class="button outline small-button"
             href="./order-details.html?order_number=${encodeURIComponent(order.order_number)}">
            View
          </a>
        </td>
      </tr>
    `).join("");
  }

  const first = totalOrders === 0 ? 0 : from + 1;
  const last = Math.min(to + 1, totalOrders);

  $("#pagination-info").textContent =
    `Showing ${first}–${last} of ${totalOrders}`;

  $("#previous-page").disabled = currentPage === 0;
  $("#next-page").disabled = last >= totalOrders;

  await loadOrdersSummary();
}

$("#filter-form").addEventListener("submit", (event) => {
  event.preventDefault();
  currentPage = 0;
  loadOrders();
});

$("#clear-filters").addEventListener("click", () => {
  $("#filter-form").reset();
  currentPage = 0;
  loadOrders();
});

$("#filter-show-cancelled").addEventListener("change", () => {
  currentPage = 0;
  loadOrders();
});

$("#previous-page").addEventListener("click", () => {
  if (currentPage > 0) {
    currentPage--;
    loadOrders();
  }
});

$("#next-page").addEventListener("click", () => {
  if ((currentPage + 1) * PAGE_SIZE < totalOrders) {
    currentPage++;
    loadOrders();
  }
});

$("#logout-button").addEventListener("click", async () => {
  await supabase.auth.signOut();
  window.location.replace("./index.html");
});

async function printOrders() {
  const button = $("#print-orders-button");

  button.disabled = true;
  button.textContent = "Rapor hazırlanıyor...";

  try {
    let query = supabase
      .from("orders")
      .select(
        "order_number,order_date,customer_name,project,panel_type,panel_thickness,total_meter,finished,confirmed,is_cancelled"
      );

    const customer = $("#filter-customer").value.trim();
    const project = $("#filter-project").value.trim();
    const panelType = $("#filter-panel").value.trim();
    const dateFrom = $("#filter-date-from").value;
    const dateTo = $("#filter-date-to").value;
    const showCancelled = getShowCancelled();

    if (!showCancelled) {
      query = query.eq("is_cancelled", false);
    }

    if (customer) {
      query = query.ilike("customer_name", `%${customer}%`);
    }

    if (project) {
      query = query.ilike("project", `%${project}%`);
    }

    if (panelType) {
      query = query.ilike("panel_type", `%${panelType}%`);
    }

    if (dateFrom) {
      query = query.gte("order_date", dateFrom);
    }

    if (dateTo) {
      query = query.lte("order_date", dateTo);
    }

    // Retrieve all matching records in batches.
    const batchSize = 1000;
    let allOrders = [];
    let start = 0;

    while (true) {
      const { data, error } = await query
        .order("order_date", { ascending: false })
        .range(start, start + batchSize - 1);

      if (error) throw error;

      allOrders = allOrders.concat(data || []);

      if (!data || data.length < batchSize) break;

      start += batchSize;
    }

    const totalM2 = allOrders.reduce(
      (sum, order) => sum + Number(order.total_meter || 0),
      0
    );

    const statusText = (order) => {
      if (order.is_cancelled) return "İptal Edildi";
      if (order.finished) return "Tamamlandı";
      if (order.confirmed) return "Onaylandı";
      return "Beklemede";
    };

    const rows = allOrders.map((order) => `
      <tr>
        <td>${escapeHtml(order.order_number)}</td>
        <td>${formatDate(order.order_date)}</td>
        <td>
          <strong>${escapeHtml(order.customer_name)}</strong>
          ${order.project
            ? `<br><small>${escapeHtml(order.project)}</small>`
            : ""}
        </td>
        <td>${escapeHtml(order.panel_type)}</td>
        <td>${escapeHtml(order.panel_thickness)} mm</td>
        <td class="number">${formatNumber(order.total_meter)} m²</td>
        <td>${statusText(order)}</td>
      </tr>
    `).join("");

    const reportDate = new Date().toLocaleString("tr-TR");

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
      alert("Yazdırma penceresi açılamadı. Lütfen açılır pencerelere izin verin.");
      return;
    }

    printWindow.document.write(`
      <!doctype html>
      <html lang="tr">
      <head>
        <meta charset="utf-8">
        <title>Garantipanel - Sipariş Listesi</title>
        <style>
          @page {
            size: A4 landscape;
            margin: 12mm;
          }

          body {
            font-family: Arial, sans-serif;
            color: #171717;
            font-size: 11px;
          }

          .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 3px solid #C9232D;
            padding-bottom: 14px;
            margin-bottom: 20px;
          }

          .logo {
            width: 210px;
            height: auto;
          }

          h1 {
            font-size: 22px;
            margin: 0 0 5px;
          }

          .muted {
            color: #777;
            font-size: 10px;
          }

          .summary {
            display: flex;
            gap: 35px;
            margin-bottom: 18px;
            padding: 12px;
            background: #f5f5f5;
            border-radius: 5px;
          }

          .summary strong {
            display: block;
            font-size: 16px;
            margin-top: 4px;
          }

          table {
            width: 100%;
            border-collapse: collapse;
          }

          th {
            background: #171717;
            color: white;
            text-align: left;
            padding: 9px 7px;
          }

          td {
            padding: 7px;
            border-bottom: 1px solid #ddd;
          }

          tbody tr:nth-child(even) {
            background: #f5f5f5;
          }

          .number {
            text-align: right;
            white-space: nowrap;
          }

          .footer {
            margin-top: 18px;
            padding-top: 8px;
            border-top: 1px solid #ddd;
            color: #777;
            font-size: 9px;
            text-align: center;
          }

          thead {
            display: table-header-group;
          }

          tr {
            break-inside: avoid;
          }

          @media print {
            body {
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <img class="logo" src="./garantipanel-logo.png" alt="Garantipanel">
          <div style="text-align:right">
            <h1>Sipariş Listesi</h1>
            <div class="muted">Rapor Tarihi: ${escapeHtml(reportDate)}</div>
          </div>
        </div>

        <div class="summary">
          <div>
            <span class="muted">TOPLAM SİPARİŞ</span>
            <strong>${allOrders.length.toLocaleString("tr-TR")}</strong>
          </div>
          <div>
            <span class="muted">TOPLAM MİKTAR</span>
            <strong>${formatNumber(totalM2)} m²</strong>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Sipariş No.</th>
              <th>Tarih</th>
              <th>Müşteri / Proje</th>
              <th>Panel Tipi</th>
              <th>Kalınlık</th>
              <th>Miktar</th>
              <th>Durum</th>
            </tr>
          </thead>
          <tbody>
            ${rows || '<tr><td colspan="7">Sipariş bulunamadı.</td></tr>'}
          </tbody>
        </table>

        <div class="footer">
          GARANTİPANEL | Sipariş Yönetim Sistemi
        </div>

        <script>
          const logo = document.querySelector(".logo");
          logo.addEventListener("load", () => {
            setTimeout(() => window.print(), 300);
          });
          logo.addEventListener("error", () => window.print());
        <\/script>
      </body>
      </html>
    `);

    printWindow.document.close();

  } catch (error) {
    console.error("Print orders error:", error);
    alert("Sipariş raporu hazırlanamadı. Lütfen tekrar deneyin.");
  } finally {
    button.disabled = false;
    button.innerHTML = '<span aria-hidden="true">🖨</span> Sipariş Listesini Yazdır';
  }
}

$("#print-orders-button").addEventListener("click", printOrders);

loadOrders();
