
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
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB");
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

function getFilters() {
  return {
    customer: $("#filter-customer").value.trim(),
    panelType: $("#filter-panel").value.trim(),
    project: $("#filter-project").value.trim(),
    dateFrom: $("#filter-date-from").value,
    dateTo: $("#filter-date-to").value,
    showCancelled: getShowCancelled()
  };
}

function applyFilters(query, filters) {
  if (!filters.showCancelled) {
    query = query.eq("is_cancelled", false);
  }

  if (filters.customer) {
    query = query.ilike("customer_name", `%${filters.customer}%`);
  }

  if (filters.project) {
    query = query.ilike("project", `%${filters.project}%`);
  }

  if (filters.panelType) {
    query = query.ilike("panel_type", `%${filters.panelType}%`);
  }

  if (filters.dateFrom) {
    query = query.gte("order_date", filters.dateFrom);
  }

  if (filters.dateTo) {
    query = query.lte("order_date", filters.dateTo);
  }

  return query;
}

async function loadOrdersSummary() {
  const filters = getFilters();

  const { data, error } = await supabase.rpc("get_orders_summary", {
    p_customer: filters.customer || null,
    p_panel_type: filters.panelType || null,
    p_project: filters.project || null,
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_show_cancelled: filters.showCancelled
  });

  if (error) {
    console.error("Orders summary error:", error);
    $("#summary-orders").textContent = "—";
    $("#summary-m2").textContent = "—";
    $("#summary-production").textContent = "—";
    $("#summary-shipping").textContent = "—";
    return;
  }

  const summary = data?.[0] || {};

  $("#summary-orders").textContent =
    Number(summary.matching_orders || 0).toLocaleString("en-US");

  $("#summary-m2").textContent =
    formatNumber(summary.total_m2) + " m²";

  $("#summary-production").textContent =
    formatNumber(summary.total_production_m2) + " m²";

  $("#summary-shipping").textContent =
    formatNumber(summary.total_shipping_m2) + " m²";
}

async function loadOrders() {
  const tableBody = $("#orders-table-body");

  tableBody.innerHTML =
    '<tr><td colspan="9" class="table-message">Loading orders...</td></tr>';

  $("#orders-count").textContent = "Loading...";

  const filters = getFilters();

  let query = supabase
    .from("orders")
    .select(
      "order_number,order_date,customer_name,project,city,state,panel_type,panel_thickness,total_meter,total_production,total_shipping,finished,confirmed,is_cancelled",
      { count: "exact" }
    );

  query = applyFilters(query, filters);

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
      '<tr><td colspan="9" class="table-message">No orders found matching your filters.</td></tr>';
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
        <td>
          <strong>${escapeHtml(order.panel_type)}</strong>
          <small class="table-subtitle">${escapeHtml(order.panel_thickness)} mm</small>
        </td>
        <td class="numeric">${formatNumber(order.total_meter)}</td>
        <td class="numeric">${formatNumber(order.total_production)}</td>
        <td class="numeric">${formatNumber(order.total_shipping)}</td>
        <td>${getStatus(order)}</td>
        <td>
          <a class="button outline small-button"
             href="./order-details.html?order_number=${encodeURIComponent(order.order_number)}">
            Detay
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

async function printOrders() {
  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    alert("Please allow pop-ups for this website to print the report.");
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <base href="${escapeHtml(window.location.href)}">
      <title>Orders Report</title>
      <style>
        @page {
          size: A4 landscape;
          margin: 12mm;
        }

        * { box-sizing: border-box; }

        body {
          font-family: Arial, sans-serif;
          color: #171717;
          margin: 0;
          font-size: 10px;
        }

        .header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 3px solid #C9232D;
          padding-bottom: 12px;
          margin-bottom: 18px;
        }

        .logo { width: 210px; height: auto; }

        h1 {
          font-size: 21px;
          margin: 0 0 5px;
          text-align: right;
        }

        .date {
          text-align: right;
          color: #777;
          font-size: 10px;
        }

        .summary {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 10px;
          margin-bottom: 18px;
        }

        .summary-card {
          border: 1px solid #ddd;
          padding: 10px;
          border-radius: 5px;
        }

        .summary-card small {
          display: block;
          color: #777;
          margin-bottom: 5px;
        }

        .summary-card strong {
          font-size: 16px;
        }

        table {
          width: 100%;
          border-collapse: collapse;
        }

        th, td {
          border: 1px solid #ddd;
          padding: 6px 5px;
          text-align: left;
        }

        th {
          background: #171717 !important;
          color: white !important;
          font-weight: bold;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        tbody tr:nth-child(even) {
          background: #f3f3f3 !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        .numeric { text-align: right; white-space: nowrap; }
        .center { text-align: center; }

        tfoot td {
          font-weight: bold;
          background: #eee !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        .cancelled { color: #C9232D; }
        .finished { color: #444; }
        .footer {
          margin-top: 15px;
          text-align: right;
          color: #777;
          font-size: 9px;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <img class="logo" src="./garantipanel-logo.png" alt="GarantiPanel">
        <div>
          <h1>Sipariş Listesi</h1>
          <div class="date">Rapor Tarihi: ${new Date().toLocaleString("tr-TR")}</div>
        </div>
      </div>

      <div class="summary">
        <div class="summary-card">
          <small>Toplam Sipariş Adedi</small>
          <strong id="print-count">0</strong>
        </div>
        <div class="summary-card">
          <small>Toplam Sipariş (m²)</small>
          <strong id="print-order-total">0</strong>
        </div>
        <div class="summary-card">
          <small>Toplam Üretim (m²)</small>
          <strong id="print-production-total">0</strong>
        </div>
        <div class="summary-card">
          <small>Toplam Sevkiyat (m²)</small>
          <strong id="print-shipping-total">0</strong>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Sipariş No.</th>
            <th>Tarih</th>
            <th>Müşteri / Proje</th>
            <th>Panel Tipi / Kalınlık</th>
            <th class="numeric">Sipariş (m²)</th>
            <th class="numeric">Üretim (m²)</th>
            <th class="numeric">Sevkiyat (m²)</th>
            <th>Durum</th>
          </tr>
        </thead>
        <tbody id="print-table-body">
          <tr><td colspan="8">Veriler yükleniyor...</td></tr>
        </tbody>
        <tfoot id="print-table-footer"></tfoot>
      </table>

      <div class="footer">GarantiPanel - Sipariş Yönetimi</div>
    </body>
    </html>
  `);

  printWindow.document.close();

  try {
    const filters = getFilters();
    const allOrders = [];
    const batchSize = 1000;
    let start = 0;

    while (true) {
      let query = supabase
        .from("orders")
        .select(
          "order_number,order_date,customer_name,project,panel_type,panel_thickness,total_meter,total_production,total_shipping,finished,confirmed,is_cancelled"
        );

      query = applyFilters(query, filters);

      const { data, error } = await query
        .order("order_date", { ascending: false })
        .range(start, start + batchSize - 1);

      if (error) throw error;

      allOrders.push(...(data || []));

      if (!data || data.length < batchSize) break;

      start += batchSize;
    }

    const totals = allOrders.reduce((result, order) => {
      result.order += Number(order.total_meter || 0);
      result.production += Number(order.total_production || 0);
      result.shipping += Number(order.total_shipping || 0);
      return result;
    }, { order: 0, production: 0, shipping: 0 });

    const body = printWindow.document.querySelector("#print-table-body");
    const footer = printWindow.document.querySelector("#print-table-footer");

    body.innerHTML = allOrders.length
      ? allOrders.map((order) => {
          let status = "Beklemede";

          if (order.is_cancelled) status = "İptal Edildi";
          else if (order.finished) status = "Tamamlandı";
          else if (order.confirmed) status = "Onaylandı";

          return `
            <tr>
              <td>${escapeHtml(order.order_number)}</td>
              <td>${formatDate(order.order_date)}</td>
              <td>
                <strong>${escapeHtml(order.customer_name)}</strong>
                ${order.project
                  ? `<br><small>${escapeHtml(order.project)}</small>`
                  : ""}
              </td>
              <td>
                ${escapeHtml(order.panel_type)}
                <br><small>${escapeHtml(order.panel_thickness)} mm</small>
              </td>
              <td class="numeric">${formatNumber(order.total_meter)}</td>
              <td class="numeric">${formatNumber(order.total_production)}</td>
              <td class="numeric">${formatNumber(order.total_shipping)}</td>
              <td>${escapeHtml(status)}</td>
            </tr>
          `;
        }).join("")
      : '<tr><td colspan="8" class="center">Kayıt bulunamadı</td></tr>';

    printWindow.document.querySelector("#print-count").textContent =
      allOrders.length.toLocaleString("en-US");

    printWindow.document.querySelector("#print-order-total").textContent =
      formatNumber(totals.order) + " m²";

    printWindow.document.querySelector("#print-production-total").textContent =
      formatNumber(totals.production) + " m²";

    printWindow.document.querySelector("#print-shipping-total").textContent =
      formatNumber(totals.shipping) + " m²";

    footer.innerHTML = `
      <tr>
        <td colspan="4">GENEL TOPLAM</td>
        <td class="numeric">${formatNumber(totals.order)}</td>
        <td class="numeric">${formatNumber(totals.production)}</td>
        <td class="numeric">${formatNumber(totals.shipping)}</td>
        <td></td>
      </tr>
    `;

    const logo = printWindow.document.querySelector(".logo");

    const startPrint = () => {
      setTimeout(() => {
        printWindow.focus();
        printWindow.print();
      }, 400);
    };

    if (logo.complete) {
      startPrint();
    } else {
      logo.onload = startPrint;
      logo.onerror = startPrint;
    }

  } catch (error) {
    console.error("Print report error:", error);
    printWindow.close();
    alert("Unable to prepare the print report. Please try again.");
  }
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

$("#print-orders-button").addEventListener("click", printOrders);

$("#logout-button").addEventListener("click", async () => {
  await supabase.auth.signOut();
  window.location.replace("./index.html");
});

loadOrders();
