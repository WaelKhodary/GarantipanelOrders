
import { supabase } from "./supabase-client.js";

const $ = (selector) => document.querySelector(selector);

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

  $("#order-message").classList.add("hidden");

  displayOrder(order);
}

$("#logout-button").addEventListener("click", async () => {
  await supabase.auth.signOut();
  window.location.replace("./index.html");
});

loadOrder();
