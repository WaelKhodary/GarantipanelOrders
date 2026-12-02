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
    '<tr><td colspan="9" class="table-message">Loading orders...</td></tr>';

  $("#orders-count").textContent = "Loading...";

  const showCancelled = getShowCancelled();

  let query = supabase
    .from("orders")
    .select(
      "order_number,order_date,customer_name,project,city,state,panel_type,panel_thickness,total_meter,total_production,total_shipping,finished,confirmed,is_cancelled",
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

loadOrders();
