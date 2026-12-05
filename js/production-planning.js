
import { supabase } from "./supabase-client.js";

const $ = (selector) => document.querySelector(selector);

const queueElement = $("#planning-queue");
const messageElement = $("#planning-message");
const searchInput = $("#planning-search");

let currentUser = null;
let currentRole = null;
let allOrders = [];
let searchTerm = "";

const PAGE_SIZE = 1000;

const editableRoles = ["manager", "ceo"];

const isEditable = () => editableRoles.includes(currentRole);


// =====================================================
// FORMATTING
// =====================================================

function formatNumber(value) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  return Number(value).toLocaleString("en-US", {
    maximumFractionDigits: 2
  });
}


function formatDate(value) {
  if (!value) return "—";

  const date = new Date(`${value}T00:00:00`);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-GB");
}


function escapeHtml(value) {
  return String(value ?? "—").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}


function showMessage(message, warning = false) {
  messageElement.textContent = message;
  messageElement.classList.toggle("notice-warning", warning);
  messageElement.classList.remove("hidden");
}


function hideMessage() {
  messageElement.classList.add("hidden");
}


// =====================================================
// USER ROLE
// =====================================================

async function loadUserRole() {
  const {
    data: { session },
    error: sessionError
  } = await supabase.auth.getSession();

  if (sessionError || !session) {
    throw new Error("Oturum bilgisi alınamadı.");
  }

  currentUser = session.user;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (error || !profile || !profile.is_active) {
    throw new Error("Kullanıcı bilgileri alınamadı.");
  }

  currentRole = profile.role;

  $("#welcome-name").textContent =
    profile.full_name || session.user.email;

  const roleNames = {
    manager: "MANAGER",
    ceo: "CEO",
    planner: "PLANNER",
    user: "USER"
  };

  $("#planning-role").textContent =
    roleNames[currentRole] || "KULLANICI";

  const editable = isEditable();

  $("#planning-permission-message").textContent = editable
    ? "Üretim sırasını değiştirebilir, planlanan üretim tarihlerini ve planlama notlarını düzenleyebilirsiniz."
    : "Bu sayfa görüntüleme modundadır. Üretim sıralamasını ve sipariş bilgilerini inceleyebilirsiniz.";

  return editable;
}


// =====================================================
// LOAD ELIGIBLE ORDERS
// =====================================================

async function loadEligibleOrders() {
  const columns = `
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
  `;

  const orders = [];

  let start = 0;

  while (true) {
    const { data, error } = await supabase
      .from("orders")
      .select(columns)
      .eq("confirmed", true)
      .eq("finished", false)
      .eq("is_cancelled", false)
      .order("order_date", { ascending: true })
      .order("order_number", { ascending: true })
      .range(start, start + PAGE_SIZE - 1);

    if (error) {
      console.error("Orders loading error:", error);
      throw new Error("Siparişler yüklenemedi.");
    }

    orders.push(...(data || []));

    if (!data || data.length < PAGE_SIZE) {
      break;
    }

    start += PAGE_SIZE;
  }

  return orders;
}


// =====================================================
// LOAD PLANNING RECORDS
// =====================================================

async function loadPlanningRecords(orders) {
  if (!orders.length) return [];

  const orderNumbers = orders.map((order) => order.order_number);

  const records = [];

  // Fetch planning records in batches.
  for (let i = 0; i < orderNumbers.length; i += 500) {
    const batch = orderNumbers.slice(i, i + 500);

    const { data, error } = await supabase
      .from("production_plan_items")
      .select(`
        order_number,
        sort_order,
        planned_date,
        planning_note
      `)
      .in("order_number", batch);

    if (error) {
      console.error("Planning records loading error:", error);
      throw new Error("Üretim planı bilgileri yüklenemedi.");
    }

    records.push(...(data || []));
  }

  return records;
}


// =====================================================
// LOAD COMPLETE PLANNING DATA
// =====================================================

async function loadPlanning() {
  hideMessage();

  queueElement.innerHTML = `
    <div class="planning-loading">
      Siparişler yükleniyor...
    </div>
  `;

  try {
    const orders = await loadEligibleOrders();

    const planningRecords = await loadPlanningRecords(orders);

    const planningMap = new Map(
      planningRecords.map((record) => [
        String(record.order_number),
        record
      ])
    );

    const missingOrders = [];

    allOrders = orders
      .map((order) => {
        const planning = planningMap.get(
          String(order.order_number)
        );

        if (!planning) {
          missingOrders.push(order.order_number);
          return null;
        }

        return {
          ...order,
          sort_order: planning.sort_order,
          planned_date: planning.planned_date,
          planning_note: planning.planning_note
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.sort_order - b.sort_order);

    if (missingOrders.length) {
      showMessage(
        `Bazı siparişlerin planlama kaydı bulunamadı: ${missingOrders.join(", ")}. Lütfen sistem yöneticisine bildirin.`,
        true
      );
    }

    updateSummary();
    renderQueue();

  } catch (error) {
    console.error("Planning loading error:", error);

    queueElement.innerHTML = "";

    showMessage(
      error.message || "Üretim planı yüklenirken bir hata oluştu.",
      true
    );

    $("#planning-result-count").textContent =
      "Veriler yüklenemedi.";
  }
}


// =====================================================
// SUMMARY
// =====================================================

function updateSummary() {
  const totalOrders = allOrders.length;

  const totalMeter = allOrders.reduce(
    (sum, order) => sum + Number(order.total_meter || 0),
    0
  );

  const totalProduction = allOrders.reduce(
    (sum, order) => sum + Number(order.total_production || 0),
    0
  );

  const totalShipping = allOrders.reduce(
    (sum, order) => sum + Number(order.total_shipping || 0),
    0
  );

  $("#planning-count").textContent =
    formatNumber(totalOrders);

  $("#planning-total").textContent =
    formatNumber(totalMeter);

  $("#planning-production").textContent =
    formatNumber(totalProduction);

  $("#planning-shipping").textContent =
    formatNumber(totalShipping);
}


// =====================================================
// DETAIL ITEM
// =====================================================

function detailItem(label, value) {
  return `
    <div class="planning-detail-item">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `;
}


function detailSection(title, items) {
  return `
    <section class="planning-detail-section">

      <h4>${escapeHtml(title)}</h4>

      <div class="planning-detail-grid">
        ${items.join("")}
      </div>

    </section>
  `;
}


// =====================================================
// ORDER DETAILS
// =====================================================

function buildOrderDetails(order) {
  return `
    <div class="planning-details">

      ${detailSection("Sipariş Genel Bilgileri", [
        detailItem("Sipariş Numarası", order.order_number),
        detailItem("Sipariş Tarihi", formatDate(order.order_date)),
        detailItem("Müşteri", order.customer_name),
        detailItem("Proje", order.project),
        detailItem("Şehir", order.city),
        detailItem("İl / Bölge", order.state),
        detailItem("Pro Marka", order.pro_marka)
      ])}

      ${detailSection("Panel Özellikleri", [
        detailItem("Panel Tipi", order.panel_type),
        detailItem(
          "Panel Kalınlığı",
          order.panel_thickness == null
            ? "—"
            : `${formatNumber(order.panel_thickness)} mm`
        ),
        detailItem(
          "Yoğunluk",
          order.density == null
            ? "—"
            : `${formatNumber(order.density)} kg/m³`
        ),
        detailItem("Kimyasal Tipi", order.chemical_typ),
        detailItem("Üst Sac", order.upper_sac),
        detailItem("Alt Sac", order.lower_sac),
        detailItem("Üst Sac Rengi", order.upper_color),
        detailItem("Alt Sac Rengi", order.lower_color)
      ])}

      ${detailSection("Miktar ve Fiyat Bilgileri", [
        detailItem(
          "Toplam Miktar",
          order.total_meter == null
            ? "—"
            : `${formatNumber(order.total_meter)} m²`
        ),
        detailItem("Birim Fiyat", formatNumber(order.unit_price)),
        detailItem("Para Birimi", order.currency_code)
      ])}

      ${detailSection("Üretim ve Sevkiyat", [
        detailItem("Tamamlandı", order.finished ? "Evet" : "Hayır"),
        detailItem(
          "Toplam Üretim",
          order.total_production == null
            ? "—"
            : `${formatNumber(order.total_production)} m²`
        ),
        detailItem(
          "Toplam Sevkiyat",
          order.total_shipping == null
            ? "—"
            : `${formatNumber(order.total_shipping)} m²`
        )
      ])}

      ${detailSection("Onay Bilgileri", [
        detailItem("Onaylandı", order.confirmed ? "Evet" : "Hayır"),
        detailItem(
          "Onay Tarihi",
          formatDate(order.confirmation_date)
        ),
        detailItem("İptal Edildi", order.is_cancelled ? "Evet" : "Hayır")
      ])}

    </div>
  `;
}


// =====================================================
// FILTERING
// =====================================================

function getFilteredOrders() {
  if (!searchTerm) return allOrders;

  const term = searchTerm.toLocaleLowerCase("tr-TR");

  return allOrders.filter((order) => {
    const values = [
      order.order_number,
      order.customer_name,
      order.project,
      order.city,
      order.state,
      order.pro_marka,
      order.panel_type,
      order.panel_thickness,
      order.density,
      order.chemical_typ,
      order.upper_sac,
      order.upper_color,
      order.lower_sac,
      order.lower_color,
      order.planning_note,
      order.planned_date
    ];

    return values.some((value) =>
      String(value ?? "")
        .toLocaleLowerCase("tr-TR")
        .includes(term)
    );
  });
}


// =====================================================
// RENDER ONE ORDER
// =====================================================

function renderOrderCard(order, index, totalCount) {
  const editable = isEditable();

  const searchActive = Boolean(searchTerm);

  const canMoveUp =
    editable && !searchActive && index > 0;

  const canMoveDown =
    editable && !searchActive && index < totalCount - 1;

  const planningControls = editable
    ? `
      <div class="planning-edit-fields">

        <div class="planning-edit-field">
          <label for="planned-date-${order.order_number}">
            Planlanan Üretim Tarihi
          </label>

          <input
            type="date"
            id="planned-date-${order.order_number}"
            class="planning-date-input"
            value="${escapeHtml(order.planned_date || "")}"
          >
        </div>

        <div class="planning-edit-field planning-note-field">
          <label for="planning-note-${order.order_number}">
            Planlama Notu
          </label>

          <input
            type="text"
            id="planning-note-${order.order_number}"
            class="planning-note-input"
            maxlength="1000"
            placeholder="Planlama notu..."
            value="${escapeHtml(order.planning_note || "")}"
          >
        </div>

        <button
          type="button"
          class="button primary small-button planning-save-button"
          data-action="save"
          data-order-number="${order.order_number}"
        >
          Kaydet
        </button>

      </div>
    `
    : `
      <div class="planning-readonly-fields">

        <div>
          <span>Planlanan Üretim Tarihi</span>
          <strong>${escapeHtml(formatDate(order.planned_date))}</strong>
        </div>

        <div>
          <span>Planlama Notu</span>
          <strong>${escapeHtml(order.planning_note || "—")}</strong>
        </div>

      </div>
    `;

  return `
    <article class="planning-card" data-order-number="${order.order_number}">

      <div class="planning-card-main">

        <div class="planning-position">
          <span>ÜRETİM SIRASI</span>
          <strong>${index + 1}</strong>
        </div>


        <div class="planning-order-summary">

          <div class="planning-order-title">
            <strong>
              #${escapeHtml(order.order_number)}
              — ${escapeHtml(order.customer_name)}
            </strong>

            <span>
              ${escapeHtml(order.project || "Proje belirtilmemiş")}
            </span>
          </div>

          <div class="planning-order-meta">

            <div>
              <span>Panel Tipi</span>
              <strong>${escapeHtml(order.panel_type)}</strong>
            </div>

            <div>
              <span>Kalınlık</span>
              <strong>
                ${escapeHtml(
                  order.panel_thickness == null
                    ? "—"
                    : `${formatNumber(order.panel_thickness)} mm`
                )}
              </strong>
            </div>

            <div>
              <span>Sipariş</span>
              <strong>${escapeHtml(formatNumber(order.total_meter))} m²</strong>
            </div>

            <div>
              <span>Üretim</span>
              <strong>${escapeHtml(formatNumber(order.total_production))} m²</strong>
            </div>

            <div>
              <span>Sevkiyat</span>
              <strong>${escapeHtml(formatNumber(order.total_shipping))} m²</strong>
            </div>

          </div>

        </div>


        <div class="planning-move-controls">

          ${
            editable
              ? `
                <button
                  type="button"
                  class="planning-arrow-button"
                  data-action="move-up"
                  data-order-number="${order.order_number}"
                  aria-label="Yukarı taşı"
                  title="Bir sıra yukarı taşı"
                  ${canMoveUp ? "" : "disabled"}
                >
                  ↑
                </button>

                <button
                  type="button"
                  class="planning-arrow-button"
                  data-action="move-down"
                  data-order-number="${order.order_number}"
                  aria-label="Aşağı taşı"
                  title="Bir sıra aşağı taşı"
                  ${canMoveDown ? "" : "disabled"}
                >
                  ↓
                </button>
              `
              : `
                <span class="planning-readonly-icon" title="Görüntüleme modu">
                  👁
                </span>
              `
          }

        </div>

      </div>


      ${planningControls}


      <details class="planning-details-toggle">

        <summary>
          Siparişin Tüm Detaylarını Görüntüle
        </summary>

        ${buildOrderDetails(order)}

      </details>

    </article>
  `;
}


// =====================================================
// RENDER QUEUE
// =====================================================

function renderQueue() {
  const filteredOrders = getFilteredOrders();

  $("#planning-result-count").textContent =
    `${filteredOrders.length} sipariş listeleniyor`;

  $("#planning-search-note").classList.toggle(
    "hidden",
    !searchTerm
  );

  if (!filteredOrders.length) {
    queueElement.innerHTML = `
      <div class="planning-empty">
        ${
          allOrders.length
            ? "Aramanızla eşleşen sipariş bulunamadı."
            : "Üretim planında bekleyen sipariş bulunmuyor."
        }
      </div>
    `;

    return;
  }

  queueElement.innerHTML = filteredOrders
    .map((order) => {
      const index = allOrders.findIndex(
        (item) => String(item.order_number) === String(order.order_number)
      );

      return renderOrderCard(order, index, allOrders.length);
    })
    .join("");
}


// =====================================================
// MOVE ORDER UP / DOWN
// =====================================================

async function moveOrder(orderNumber, direction) {
  if (!isEditable()) {
    showMessage("Bu işlem için yetkiniz bulunmamaktadır.", true);
    return;
  }

  const { error } = await supabase.rpc(
    "move_production_order",
    {
      p_order_number: Number(orderNumber),
      p_direction: direction
    }
  );

  if (error) {
    console.error("Order movement error:", error);

    showMessage(
      "Sipariş sırası değiştirilemedi. Lütfen tekrar deneyin.",
      true
    );

    return;
  }

  await loadPlanning();
}


// =====================================================
// SAVE PLANNING FIELDS
// =====================================================

async function savePlanning(orderNumber) {
  if (!isEditable()) {
    showMessage("Bu işlem için yetkiniz bulunmamaktadır.", true);
    return;
  }

  const dateInput = $(`#planned-date-${orderNumber}`);
  const noteInput = $(`#planning-note-${orderNumber}`);

  const plannedDate = dateInput.value || null;
  const planningNote = noteInput.value.trim() || null;

  const { error } = await supabase
    .from("production_plan_items")
    .update({
      planned_date: plannedDate,
      planning_note: planningNote,
      updated_by: currentUser.id,
      updated_at: new Date().toISOString()
    })
    .eq("order_number", Number(orderNumber));

  if (error) {
    console.error("Planning save error:", error);

    showMessage(
      "Planlama bilgileri kaydedilemedi. Lütfen tekrar deneyin.",
      true
    );

    return;
  }

  const order = allOrders.find(
    (item) => String(item.order_number) === String(orderNumber)
  );

  if (order) {
    order.planned_date = plannedDate;
    order.planning_note = planningNote;
  }

  showMessage(`Sipariş ${orderNumber} için planlama bilgileri kaydedildi.`);

  renderQueue();
}


// =====================================================
// QUEUE BUTTON EVENTS
// =====================================================

queueElement.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");

  if (!button) return;

  const action = button.dataset.action;
  const orderNumber = button.dataset.orderNumber;

  if (!orderNumber) return;

  if (action === "move-up") {
    await moveOrder(orderNumber, "up");
  }

  if (action === "move-down") {
    await moveOrder(orderNumber, "down");
  }

  if (action === "save") {
    await savePlanning(orderNumber);
  }
});


// =====================================================
// SEARCH
// =====================================================

searchInput.addEventListener("input", () => {
  searchTerm = searchInput.value.trim();
  renderQueue();
});


// =====================================================
// REFRESH
// =====================================================

$("#refresh-planning-button").addEventListener("click", async () => {
  searchInput.value = "";
  searchTerm = "";
  await loadPlanning();
});


// =====================================================
// LOGOUT
// =====================================================

$("#logout-button").addEventListener("click", async () => {
  await supabase.auth.signOut();
  window.location.replace("./index.html");
});


// =====================================================
// INITIALIZE
// =====================================================

async function initializePlanningPage() {
  try {
    await loadUserRole();
    await loadPlanning();
  } catch (error) {
    console.error("Planning initialization error:", error);

    queueElement.innerHTML = "";

    showMessage(
      error.message || "Sayfa yüklenirken bir hata oluştu.",
      true
    );
  }
}

initializePlanningPage();
