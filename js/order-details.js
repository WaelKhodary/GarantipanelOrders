
import { supabase } from "./supabase-client.js";

const $ = (selector) => document.querySelector(selector);

let currentOrder = null;
let panelsLoaded = false;
let accessoriesLoaded = false;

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
// PANEL LENGTHS AND ACCESSORIES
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
    renderTableMessage(container, "Bu sipariş için panel uzunluğu kaydı bulunamadı.");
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
    renderTableMessage(container, "Bu sipariş için aksesuar kaydı bulunamadı.");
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

async function loadPanels() {
  const container = $("#panels-content");

  console.log("1. loadPanels() started");
  console.log("2. Current order:", currentOrder);

  if (!container) {
    console.error("ERROR: panels-content element not found");
    return false;
  }

  if (!currentOrder) {
    console.error("ERROR: currentOrder is null");
    return false;
  }

  renderTableMessage(container, "Panel bilgileri yükleniyor...");

  const { data, error } = await supabase
    .from("order_panels")
    .select("length, qty")
    .eq("order_number", currentOrder.order_number)
    .order("length", { ascending: false });

  console.log("3. Supabase panel data:", data);
  console.log("4. Supabase panel error:", error);

  if (error) {
    console.error("Panel loading error:", error);
    renderTableMessage(container, error.message);
    return false;
  }

  console.log("5. Number of panel rows:", data?.length);

  renderPanels(data || []);

  panelsLoaded = true;

  console.log("6. Panel rendering completed");

  return true;
}
// ==========================================
// PRODUCTION AND SHIPPING PANEL DETAILS
// ==========================================

let productionPanelsLoaded = false;
let shippingPanelsLoaded = false;

function renderMovementPanels(rows, containerId, emptyMessage) {
    const container = document.getElementById(containerId);

    if (!rows || rows.length === 0) {
        container.innerHTML = `
            <p class="empty-message">${emptyMessage}</p>
        `;
        return;
    }

    // Combine quantities for identical panel lengths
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

    // Sort longest to shortest
    const panels = Array.from(grouped.values())
        .sort((a, b) => b.panel_length - a.panel_length);

    const totalQty = panels.reduce((sum, panel) => sum + panel.qty, 0);

    let html = `
        <div class="table-responsive">
            <table class="details-table">
                <thead>
                    <tr>
                        <th>Panel Uzunluğu (mm)</th>
                        <th>Adet</th>
                    </tr>
                </thead>
                <tbody>
    `;

    panels.forEach(panel => {
        html += `
            <tr>
                <td>${formatNumber(panel.panel_length)}</td>
                <td>${formatNumber(panel.qty)}</td>
            </tr>
        `;
    });

    html += `
                </tbody>
                <tfoot>
                    <tr>
                        <th>Toplam</th>
                        <th>${formatNumber(totalQty)}</th>
                    </tr>
                </tfoot>
            </table>
        </div>
    `;

    container.innerHTML = html;
}


// Load production panel details
async function loadProductionPanels() {
    const containerId = "production-panels-content";

    const { data: records, error: recordsError } = await supabase
        .from("production_records")
        .select("production_id")
        .eq("order_number", currentOrder.order_number);

    if (recordsError) {
        document.getElementById(containerId).textContent =
            "Üretim kayıtları yüklenemedi: " + recordsError.message;
        return;
    }

    if (!records || records.length === 0) {
        renderMovementPanels([], containerId, "Bu sipariş için üretim kaydı bulunamadı.");
        productionPanelsLoaded = true;
        return;
    }

    const productionIds = records.map(row => row.production_id);

    const { data: details, error: detailsError } = await supabase
        .from("production_details")
        .select("panel_length, qty")
        .in("production_id", productionIds);

    if (detailsError) {
        document.getElementById(containerId).textContent =
            "Üretim detayları yüklenemedi: " + detailsError.message;
        return;
    }

    renderMovementPanels(
        details || [],
        containerId,
        "Bu sipariş için üretim detayı bulunamadı."
    );

    productionPanelsLoaded = true;
}


// Load shipping panel details
async function loadShippingPanels() {
    const containerId = "shipping-panels-content";

    const { data: records, error: recordsError } = await supabase
        .from("shipping_records")
        .select("shipping_id")
        .eq("order_number", currentOrder.order_number);

    if (recordsError) {
        document.getElementById(containerId).textContent =
            "Sevkiyat kayıtları yüklenemedi: " + recordsError.message;
        return;
    }

    if (!records || records.length === 0) {
        renderMovementPanels([], containerId, "Bu sipariş için sevkiyat kaydı bulunamadı.");
        shippingPanelsLoaded = true;
        return;
    }

    const shippingIds = records.map(row => row.shipping_id);

    const { data: details, error: detailsError } = await supabase
        .from("shipping_details")
        .select("panel_length, qty")
        .in("shipping_id", shippingIds);

    if (detailsError) {
        document.getElementById(containerId).textContent =
            "Sevkiyat detayları yüklenemedi: " + detailsError.message;
        return;
    }

    renderMovementPanels(
        details || [],
        containerId,
        "Bu sipariş için sevkiyat detayı bulunamadı."
    );

    shippingPanelsLoaded = true;
}
async function loadAccessories() {
  const container = $("#accessories-content");

  renderTableMessage(container, "Aksesuar bilgileri yükleniyor...");

  const { data, error } = await supabase
    .from("order_accessories")
    .select("pro_typ, unite, qty")
    .eq("order_number", currentOrder.order_number)
    .order("id", { ascending: true });

  if (error) {
    console.error("Accessory loading error:", error);
    renderTableMessage(container, "Aksesuar bilgileri yüklenemedi. Tekrar açarak deneyebilirsiniz.");
    return false;
  }

  renderAccessories(data || []);
accessoriesLoaded = true;
return true;
}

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

function printOrder() {
  if (!currentOrder) {
    alert("Order information is not available yet.");
    return;
  }

  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    alert("Please allow pop-ups for this website to print the order.");
    return;
  }

  const order = currentOrder;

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
          margin: 0;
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

        .details-section {
          margin-bottom: 15px;
          break-inside: avoid;
        }

        .details-section h2 {
          font-size: 13px;
          margin: 0 0 9px;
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

        .footer {
          border-top: 1px solid #ddd;
          padding-top: 9px;
          margin-top: 18px;
          text-align: right;
          font-size: 9px;
          color: #777;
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

      ${section("Üretim ve Sevkiyat", [
        detail("Tamamlandı", yesNo(order.finished)),
        detail("Toplam Üretim", order.total_production == null
          ? "—" : `${formatNumber(order.total_production)} m²`),
        detail("Toplam Sevkiyat", order.total_shipping == null
          ? "—" : `${formatNumber(order.total_shipping)} m²`)
      ])}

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
    }, 400);
  };

  if (logo.complete) {
    startPrint();
  } else {
    logo.onload = startPrint;
    logo.onerror = startPrint;
  }
}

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
    showMessage("Order not found or you do not have permission to view it.", true);
    return;
  }

  currentOrder = order;

  $("#order-message").classList.add("hidden");

  displayOrder(order);
}

$("#print-order-button").addEventListener("click", printOrder);

$("#logout-button").addEventListener("click", async () => {
  await supabase.auth.signOut();
  window.location.replace("./index.html");
});

setupDetailButtons();
loadOrder();
