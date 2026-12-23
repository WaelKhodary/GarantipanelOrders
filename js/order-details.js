
import { supabase } from "./supabase-client.js";

const $ = (selector) => document.querySelector(selector);

let currentOrder = null;
let panelsLoaded = false;
let accessoriesLoaded = false;
let productionPanelsLoaded = false;
let shippingPanelsLoaded = false;

const formatNumber = (value) => {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  return Number(value).toLocaleString("en-US", {
    maximumFractionDigits: 2
  });
};

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(`${value}T00:00:00`);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-GB");
};

const escapeHtml = (value) =>
  String(value ?? "—").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);

function setText(id, value) {
  const element = document.getElementById(id);

  if (element) {
    element.textContent =
      value === null || value === undefined || value === ""
        ? "—"
        : value;
  }
}

function showMessage(message, warning = false) {
  const element = $("#order-message");

  element.textContent = message;
  element.classList.toggle("notice-warning", warning);
  element.classList.remove("hidden");
}

function getStatus(order) {
  if (order.is_cancelled) {
    return '<span class="status cancelled">Cancelled</span>';
  }

  if (order.finished) {
    return '<span class="status finished">Finished</span>';
  }

  if (order.confirmed) {
    return '<span class="status confirmed">Confirmed</span>';
  }

  return '<span class="status pending">Pending</span>';
}

function displayOrder(order) {
  // Order Overview
  setText("order-number", order.order_number);
  setText("order-date", formatDate(order.order_date));
  setText("customer-name", order.customer_name);
  setText("project", order.project);
  setText("city", order.city);
  setText("state", order.state);
  setText("pro-marka", order.pro_marka);

  // Panel Specifications
  setText("panel-type", order.panel_type);

  setText(
    "panel-thickness",
    order.panel_thickness == null
      ? "—"
      : `${formatNumber(order.panel_thickness)} mm`
  );

  setText(
    "density",
    order.density == null
      ? "—"
      : `${formatNumber(order.density)} kg/m³`
  );

  setText("chemical-type", order.chemical_typ);
  setText("upper-sac", order.upper_sac);
  setText("upper-color", order.upper_color);
  setText("lower-sac", order.lower_sac);
  setText("lower-color", order.lower_color);

  // Quantity and Pricing
  setText(
    "total-meter",
    order.total_meter == null
      ? "—"
      : `${formatNumber(order.total_meter)} m²`
  );

  setText("unit-price", formatNumber(order.unit_price));
  setText("currency-code", order.currency_code);

  // Production and Shipping
  setText("finished", order.finished ? "Yes" : "No");
  setText("total-production", formatNumber(order.total_production));
  setText("total-shipping", formatNumber(order.total_shipping));

  // Confirmation
  setText("confirmed", order.confirmed ? "Yes" : "No");
  setText("confirmation-date", formatDate(order.confirmation_date));
  setText("cancelled", order.is_cancelled ? "Yes" : "No");

  // Order status
  $("#order-status").innerHTML = getStatus(order);
}

// =========================================
// TABLE RENDERING
// =========================================

function renderTableMessage(container, message) {
  container.innerHTML = `
    <div class="details-table-message">
      ${escapeHtml(message)}
    </div>
  `;
}

function renderPanels(panels) {
  const container = $("#panels-content");

  if (!panels.length) {
    renderTableMessage(
      container,
      "Bu sipariş için panel uzunluğu kaydı bulunamadı."
    );
    return;
  }

  const totalQty = panels.reduce(
    (total, panel) => total + Number(panel.qty || 0),
    0
  );

  container.innerHTML = `
    <div class="details-table-summary">
      <span>Toplam kayıt</span>
      <strong>${panels.length}</strong>
      <span>Toplam panel adedi</span>
      <strong>${formatNumber(totalQty)}</strong>
    </div>

    <div class="table-scroll details-table-scroll">
      <table class="orders-table details-data-table">
        <thead>
          <tr>
            <th>Panel Uzunluğu (mm)</th>
            <th class="numeric">Adet</th>
          </tr>
        </thead>
        <tbody>
          ${panels.map(panel => `
            <tr>
              <td>${formatNumber(panel.length)}</td>
              <td class="numeric">${formatNumber(panel.qty)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderAccessories(accessories) {
  const container = $("#accessories-content");

  if (!accessories.length) {
    renderTableMessage(
      container,
      "Bu sipariş için aksesuar kaydı bulunamadı."
    );
    return;
  }

  container.innerHTML = `
    <div class="details-table-summary">
      <span>Toplam aksesuar kaydı</span>
      <strong>${accessories.length}</strong>
    </div>

    <div class="table-scroll details-table-scroll">
      <table class="orders-table details-data-table">
        <thead>
          <tr>
            <th>Ürün Tipi</th>
            <th>Birim</th>
            <th class="numeric">Miktar</th>
          </tr>
        </thead>
        <tbody>
          ${accessories.map(item => `
            <tr>
              <td>${escapeHtml(item.pro_typ)}</td>
              <td>${escapeHtml(item.unite)}</td>
              <td class="numeric">${formatNumber(item.qty)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderMovementPanels(rows, containerId, emptyMessage) {
  const container = document.getElementById(containerId);

  if (!container) {
    console.error(`Container not found: ${containerId}`);
    return;
  }

  if (!rows || rows.length === 0) {
    renderTableMessage(container, emptyMessage);
    return;
  }

  const panels = groupMovementPanels(rows);

  const totalQty = panels.reduce(
    (sum, panel) => sum + panel.qty,
    0
  );

  container.innerHTML = `
    <div class="details-table-summary">
      <span>Toplam farklı uzunluk</span>
      <strong>${panels.length}</strong>
      <span>Toplam panel adedi</span>
      <strong>${formatNumber(totalQty)}</strong>
    </div>

    <div class="table-scroll details-table-scroll">
      <table class="orders-table details-data-table">
        <thead>
          <tr>
            <th>Panel Uzunluğu (mm)</th>
            <th class="numeric">Adet</th>
          </tr>
        </thead>
        <tbody>
          ${panels.map(panel => `
            <tr>
              <td>${formatNumber(panel.panel_length)}</td>
              <td class="numeric">${formatNumber(panel.qty)}</td>
            </tr>
          `).join("")}
        </tbody>
        <tfoot>
          <tr>
            <th>Toplam</th>
            <th class="numeric">${formatNumber(totalQty)}</th>
          </tr>
        </tfoot>
      </table>
    </div>
  `;
}

// =========================================
// PANEL DATA HELPERS
// =========================================

function groupMovementPanels(rows) {
  const grouped = new Map();

  rows.forEach(row => {
    const length = Number(row.panel_length);
    const qty = Number(row.qty) || 0;
    const key = String(length);

    if (!grouped.has(key)) {
      grouped.set(key, {
        panel_length: length,
        qty: 0
      });
    }

    grouped.get(key).qty += qty;
  });

  return Array.from(grouped.values())
    .sort((a, b) => b.panel_length - a.panel_length);
}

async function fetchOrderedPanels() {
  const { data, error } = await supabase
    .from("order_panels")
    .select("length, qty")
    .eq("order_number", currentOrder.order_number)
    .order("length", { ascending: false });

  if (error) throw error;

  return data || [];
}

async function fetchMovementPanelRows(type) {
  const isProduction = type === "production";

  const recordsTable = isProduction
    ? "production_records"
    : "shipping_records";

  const detailsTable = isProduction
    ? "production_details"
    : "shipping_details";

  const idColumn = isProduction
    ? "production_id"
    : "shipping_id";

  const { data: records, error: recordsError } = await supabase
    .from(recordsTable)
    .select(idColumn)
    .eq("order_number", currentOrder.order_number);

  if (recordsError) throw recordsError;

  if (!records || records.length === 0) {
    return [];
  }

  const ids = records.map(row => row[idColumn]);

  const { data: details, error: detailsError } = await supabase
    .from(detailsTable)
    .select("panel_length, qty")
    .in(idColumn, ids);

  if (detailsError) throw detailsError;

  return details || [];
}

// =========================================
// LOAD ORDERED PANELS
// =========================================

async function loadPanels() {
  const container = $("#panels-content");

  if (!container || !currentOrder) return false;

  renderTableMessage(container, "Panel bilgileri yükleniyor...");

  try {
    const data = await fetchOrderedPanels();

    renderPanels(data);
    panelsLoaded = true;

    return true;
  } catch (error) {
    console.error("Panel loading error:", error);
    renderTableMessage(container, error.message);
    return false;
  }
}

// =========================================
// LOAD PRODUCTION PANELS
// =========================================

async function loadProductionPanels() {
  const containerId = "production-panels-content";
  const container = document.getElementById(containerId);

  if (!container || !currentOrder) return false;

  renderTableMessage(container, "Üretim panel bilgileri yükleniyor...");

  try {
    const details = await fetchMovementPanelRows("production");

    renderMovementPanels(
      details,
      containerId,
      "Bu sipariş için üretim kaydı bulunamadı."
    );

    productionPanelsLoaded = true;

    return true;
  } catch (error) {
    console.error("Production panels loading error:", error);
    renderTableMessage(
      container,
      "Üretim detayları yüklenemedi: " + error.message
    );
    return false;
  }
}

// =========================================
// LOAD SHIPPING PANELS
// =========================================

async function loadShippingPanels() {
  const containerId = "shipping-panels-content";
  const container = document.getElementById(containerId);

  if (!container || !currentOrder) return false;

  renderTableMessage(container, "Sevkiyat panel bilgileri yükleniyor...");

  try {
    const details = await fetchMovementPanelRows("shipping");

    renderMovementPanels(
      details,
      containerId,
      "Bu sipariş için sevkiyat kaydı bulunamadı."
    );

    shippingPanelsLoaded = true;

    return true;
  } catch (error) {
    console.error("Shipping panels loading error:", error);
    renderTableMessage(
      container,
      "Sevkiyat detayları yüklenemedi: " + error.message
    );
    return false;
  }
}

// =========================================
// LOAD ACCESSORIES
// =========================================

async function loadAccessories() {
  const container = $("#accessories-content");

  if (!container || !currentOrder) return false;

  renderTableMessage(container, "Aksesuar bilgileri yükleniyor...");

  const { data, error } = await supabase
    .from("order_accessories")
    .select("pro_typ, unite, qty")
    .eq("order_number", currentOrder.order_number)
    .order("id", { ascending: true });

  if (error) {
    console.error("Accessory loading error:", error);
    renderTableMessage(
      container,
      "Aksesuar bilgileri yüklenemedi. " + error.message
    );
    return false;
  }

  renderAccessories(data || []);
  accessoriesLoaded = true;

  return true;
}

// =========================================
// DETAIL BUTTONS
// =========================================

function setupDetailButtons() {
  // Ordered panels
  document.getElementById("toggle-panels-button")
    .addEventListener("click", async () => {
      const container = document.getElementById("panels-container");
      const button = document.getElementById("toggle-panels-button");

      container.classList.toggle("hidden");

      if (!container.classList.contains("hidden")) {
        button.textContent = "📏 Sipariş Panellerini Gizle";

        if (!panelsLoaded) {
          await loadPanels();
        }
      } else {
        button.textContent = "📏 Sipariş Panelleri";
      }
    });

  // Production panels
  document.getElementById("toggle-production-panels-button")
    .addEventListener("click", async () => {
      const container = document.getElementById("production-panels-container");
      const button = document.getElementById("toggle-production-panels-button");

      container.classList.toggle("hidden");

      if (!container.classList.contains("hidden")) {
        button.textContent = "🏭 Üretilen Panelleri Gizle";

        if (!productionPanelsLoaded) {
          await loadProductionPanels();
        }
      } else {
        button.textContent = "🏭 Üretilen Paneller";
      }
    });

  // Shipping panels
  document.getElementById("toggle-shipping-panels-button")
    .addEventListener("click", async () => {
      const container = document.getElementById("shipping-panels-container");
      const button = document.getElementById("toggle-shipping-panels-button");

      container.classList.toggle("hidden");

      if (!container.classList.contains("hidden")) {
        button.textContent = "🚚 Sevk Edilen Panelleri Gizle";

        if (!shippingPanelsLoaded) {
          await loadShippingPanels();
        }
      } else {
        button.textContent = "🚚 Sevk Edilen Paneller";
      }
    });

  // Accessories
  document.getElementById("toggle-accessories-button")
    .addEventListener("click", async () => {
      const container = document.getElementById("accessories-container");
      const button = document.getElementById("toggle-accessories-button");

      container.classList.toggle("hidden");

      if (!container.classList.contains("hidden")) {
        button.textContent = "🔩 Aksesuarları Gizle";

        if (!accessoriesLoaded) {
          await loadAccessories();
        }
      } else {
        button.textContent = "🔩 Aksesuarlar";
      }
    });
}

// =========================================
// PRINT REPORT HELPERS
// =========================================

function createPrintPanelTable(title, rows, lengthField) {
  const panels = lengthField === "length"
    ? rows.map(row => ({
        panel_length: Number(row.length),
        qty: Number(row.qty) || 0
      })).sort((a, b) => b.panel_length - a.panel_length)
    : groupMovementPanels(rows);

  if (!panels.length) {
    return `
      <section class="print-section">
        <h2>${escapeHtml(title)}</h2>
        <p class="empty-message">Bu sipariş için kayıt bulunamadı.</p>
      </section>
    `;
  }

  const totalQty = panels.reduce(
    (sum, panel) => sum + panel.qty,
    0
  );

  return `
    <section class="print-section">
      <h2>${escapeHtml(title)}</h2>

      <div class="print-summary">
        <span>Farklı panel uzunluğu:</span>
        <strong>${panels.length}</strong>
        <span>Toplam panel adedi:</span>
        <strong>${formatNumber(totalQty)}</strong>
      </div>

      <table class="print-table">
        <thead>
          <tr>
            <th>Panel Uzunluğu (mm)</th>
            <th class="numeric">Adet</th>
          </tr>
        </thead>
        <tbody>
          ${panels.map(panel => `
            <tr>
              <td>${formatNumber(panel.panel_length)}</td>
              <td class="numeric">${formatNumber(panel.qty)}</td>
            </tr>
          `).join("")}
        </tbody>
        <tfoot>
          <tr>
            <th>Toplam</th>
            <th class="numeric">${formatNumber(totalQty)}</th>
          </tr>
        </tfoot>
      </table>
    </section>
  `;
}

// =========================================
// PRINT ORDER
// =========================================

async function printOrder() {
  if (!currentOrder) {
    alert("Order information is not available yet.");
    return;
  }

  // Open immediately to avoid browser popup blocking
  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    alert("Please allow pop-ups for this website to print the order.");
    return;
  }

  printWindow.document.write(`
    <!doctype html>
    <html lang="tr">
    <head>
      <meta charset="UTF-8">
      <title>Sipariş ${escapeHtml(currentOrder.order_number)}</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          color: #171717;
          padding: 30px;
        }
        .loading {
          text-align: center;
          margin-top: 100px;
          color: #777;
        }
      </style>
    </head>
    <body>
      <p class="loading">Sipariş ve panel detayları hazırlanıyor...</p>
    </body>
    </html>
  `);

  const order = currentOrder;

  try {
    // Fetch all panel details directly from Supabase
    const [orderedPanels, productionPanels, shippingPanels] =
      await Promise.all([
        fetchOrderedPanels(),
        fetchMovementPanelRows("production"),
        fetchMovementPanelRows("shipping")
      ]);

    const status = order.is_cancelled
      ? "İptal Edildi"
      : order.finished
        ? "Tamamlandı"
        : order.confirmed
          ? "Onaylandı"
          : "Beklemede";

    const yesNo = (value) => value ? "Evet" : "Hayır";

    const detail = (label, value) => `
      <div class="detail-item">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(value)}</strong>
      </div>
    `;

    const section = (title, items) => `
      <section class="details-section">
        <h2>${escapeHtml(title)}</h2>
        <div class="details-grid">
          ${items.join("")}
        </div>
      </section>
    `;

    const html = `
      <!doctype html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8">
        <base href="${escapeHtml(window.location.href)}">
        <title>Sipariş ${escapeHtml(order.order_number)}</title>

        <style>
          @page {
            size: A4 portrait;
            margin: 13mm;
          }

          * {
            box-sizing: border-box;
          }

          body {
            font-family: Arial, sans-serif;
            color: #171717;
            margin: 0;
            font-size: 11px;
          }

          .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 3px solid #C9232D;
            padding-bottom: 13px;
            margin-bottom: 18px;
          }

          .logo {
            width: 190px;
            max-height: 65px;
            object-fit: contain;
          }

          .report-title {
            text-align: right;
          }

          h1 {
            font-size: 21px;
            margin: 0 0 6px;
          }

          .report-title p {
            color: #777;
            margin: 0 0 4px;
            font-size: 10px;
          }

          .status {
            display: inline-block;
            margin-top: 7px;
            padding: 5px 10px;
            border: 1px solid #ccc;
            border-radius: 4px;
            font-weight: bold;
          }

          .details-section,
          .print-section {
            margin-bottom: 17px;
            break-inside: avoid;
          }

          .details-section h2,
          .print-section h2 {
            font-size: 13px;
            margin: 0 0 10px;
            padding: 8px 10px;
            background: #f0f0f0 !important;
            border-left: 4px solid #C9232D;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          .details-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 9px;
          }

          .detail-item {
            border: 1px solid #ddd;
            border-radius: 4px;
            padding: 8px;
            min-height: 48px;
          }

          .detail-item span {
            display: block;
            color: #777;
            font-size: 9px;
            margin-bottom: 5px;
          }

          .detail-item strong {
            font-size: 11px;
            overflow-wrap: anywhere;
          }

          .print-summary {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 9px 11px;
            margin-bottom: 8px;
            border-left: 3px solid #C9232D;
            background: #f8f8f8;
            font-size: 10px;
          }

          .print-summary span {
            color: #666;
          }

          .print-summary strong {
            color: #C9232D;
            margin-right: 10px;
          }

          .print-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10px;
          }

          .print-table th {
            background: #eeeeee !important;
            color: #333;
            text-align: left;
            padding: 8px 10px;
            border: 1px solid #ddd;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          .print-table td {
            padding: 7px 10px;
            border: 1px solid #ddd;
          }

          .print-table tbody tr:nth-child(odd) {
            background: #f8f8f8 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          .print-table .numeric {
            text-align: right;
          }

          .print-table tfoot th {
            background: #f1eeee !important;
            border-top: 2px solid #C9232D;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          .empty-message {
            padding: 12px;
            border: 1px dashed #ccc;
            color: #777;
          }

          .footer {
            border-top: 1px solid #ddd;
            padding-top: 9px;
            margin-top: 20px;
            text-align: right;
            font-size: 9px;
            color: #777;
          }

          @media print {
            .print-section,
            .details-section {
              break-inside: avoid;
            }
          }
        </style>
      </head>

      <body>

        <div class="header">
          <img
            class="logo"
            src="./garantipanel-logo.png"
            alt="Garantipanel"
          >

          <div class="report-title">
            <h1>Sipariş Detay Raporu</h1>
            <p>Sipariş No: ${escapeHtml(order.order_number)}</p>
            <p>Rapor Tarihi: ${escapeHtml(new Date().toLocaleString("tr-TR"))}</p>
            <span class="status">${escapeHtml(status)}</span>
          </div>
        </div>

        ${section("Sipariş Genel Bilgileri", [
          detail("Sipariş Numarası", order.order_number),
          detail("Sipariş Tarihi", formatDate(order.order_date)),
          detail("Müşteri", order.customer_name),
          detail("Proje", order.project),
          detail("Şehir", order.city),
          detail("İl / Bölge", order.state),
          detail("Pro Marka", order.pro_marka)
        ])}

        ${section("Panel Özellikleri", [
          detail("Panel Tipi", order.panel_type),
          detail("Panel Kalınlığı", order.panel_thickness == null
            ? "—" : `${formatNumber(order.panel_thickness)} mm`),
          detail("Yoğunluk", order.density == null
            ? "—" : `${formatNumber(order.density)} kg/m³`),
          detail("Kimyasal Tipi", order.chemical_typ),
          detail("Üst Sac", order.upper_sac),
          detail("Alt Sac", order.lower_sac),
          detail("Üst Sac Rengi", order.upper_color),
          detail("Alt Sac Rengi", order.lower_color)
        ])}

        ${section("Miktar ve Fiyat Bilgileri", [
          detail("Toplam Miktar", order.total_meter == null
            ? "—" : `${formatNumber(order.total_meter)} m²`),
          detail("Birim Fiyat", formatNumber(order.unit_price)),
          detail("Para Birimi", order.currency_code)
        ])}

        ${section("Üretim ve Sevkiyat Özeti", [
          detail("Tamamlandı", yesNo(order.finished)),
          detail("Toplam Üretim", order.total_production == null
            ? "—" : `${formatNumber(order.total_production)} m²`),
          detail("Toplam Sevkiyat", order.total_shipping == null
            ? "—" : `${formatNumber(order.total_shipping)} m²`)
        ])}

        ${createPrintPanelTable(
          "Sipariş Edilen Paneller",
          orderedPanels,
          "length"
        )}

        ${createPrintPanelTable(
          "Üretilen Paneller",
          productionPanels,
          "panel_length"
        )}

        ${createPrintPanelTable(
          "Sevk Edilen Paneller",
          shippingPanels,
          "panel_length"
        )}

        ${section("Onay Bilgileri", [
          detail("Onaylandı", yesNo(order.confirmed)),
          detail("Onay Tarihi", formatDate(order.confirmation_date)),
          detail("İptal Edildi", yesNo(order.is_cancelled))
        ])}

        <div class="footer">
          GarantiPanel - Sipariş Yönetimi
        </div>

      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();

    const logo = printWindow.document.querySelector(".logo");

    const startPrint = () => {
      setTimeout(() => {
        printWindow.focus();
        printWindow.print();
      }, 500);
    };

    if (logo.complete) {
      startPrint();
    } else {
      logo.onload = startPrint;
      logo.onerror = startPrint;
    }

  } catch (error) {
    console.error("Print report error:", error);

    printWindow.document.open();
    printWindow.document.write(`
      <html>
        <body style="font-family:Arial;padding:30px">
          <h2>Rapor hazırlanamadı</h2>
          <p>Panel detayları alınırken bir hata oluştu:</p>
          <p>${escapeHtml(error.message)}</p>
          <p>Lütfen tekrar deneyin.</p>
        </body>
      </html>
    `);
    printWindow.document.close();
  }
}

// =========================================
// LOAD ORDER
// =========================================

async function loadOrder() {
  const params = new URLSearchParams(window.location.search);
  const orderNumber = params.get("order_number");

  if (!orderNumber || !/^\d+$/.test(orderNumber)) {
    showMessage("Invalid or missing order number.", true);
    return;
  }

  showMessage("Loading order details...");

  const { data: order, error } = await supabase
    .from("orders")
    .select(`
      order_number,
      order_date,
      customer_name,
      project,
      city,
      state,
      pro_marka,
      chemical_typ,
      panel_type,
      panel_thickness,
      density,
      upper_sac,
      upper_color,
      lower_sac,
      lower_color,
      unit_price,
      currency_code,
      total_meter,
      finished,
      total_production,
      total_shipping,
      confirmed,
      confirmation_date,
      is_cancelled
    `)
    .eq("order_number", orderNumber)
    .maybeSingle();

  if (error) {
    console.error("Order loading error:", error);
    showMessage("Unable to load this order. Please try again.", true);
    return;
  }

  if (!order) {
    showMessage(
      "Order not found or you do not have permission to view it.",
      true
    );
    return;
  }

  currentOrder = order;

  $("#order-message").classList.add("hidden");

  displayOrder(order);
}

// =========================================
// INITIALIZATION
// =========================================

$("#print-order-button").addEventListener("click", printOrder);

$("#logout-button").addEventListener("click", async () => {
  await supabase.auth.signOut();
  window.location.replace("./index.html");
});

setupDetailButtons();
loadOrder();
