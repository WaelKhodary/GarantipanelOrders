import { supabase } from "./supabase-client.js";

const $ = (selector) => document.querySelector(selector);
const formatNumber = (value) => Number(value || 0).toLocaleString("en-US", {
  maximumFractionDigits: 2
});

async function startDashboard() {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session) {
    window.location.replace("./index.html");
    return;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (profileError || !profile || !profile.is_active || !["manager", "user"].includes(profile.role)) {
    await supabase.auth.signOut();
    window.location.replace("./index.html");
    return;
  }

  $("#welcome-name").textContent = profile.full_name || session.user.email;
  $("#role-chip").textContent = profile.role === "manager" ? "MANAGER" : "USER";
  if (profile.role === "manager") $("#admin-link").classList.remove("hidden");

  // Read-only aggregate. RLS still controls which authenticated accounts can read.
  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("order_number,total_meter,total_production,total_shipping");

  if (ordersError) {
    $("#dashboard-message").textContent =
      "Your account is active, but the orders summary could not be loaded. Please check the database policies.";
    $("#dashboard-message").classList.add("notice-warning");
  } else {
    const totals = orders.reduce((acc, order) => {
      acc.ordered += Number(order.total_meter || 0);
      acc.produced += Number(order.total_production || 0);
      acc.shipped += Number(order.total_shipping || 0);
      return acc;
    }, { ordered: 0, produced: 0, shipped: 0 });

    $("#stat-orders").textContent = formatNumber(orders.length);
    $("#stat-ordered").textContent = formatNumber(totals.ordered);
    $("#stat-produced").textContent = formatNumber(totals.produced);
    $("#stat-shipped").textContent = formatNumber(totals.shipped);
    $("#dashboard-message").textContent = orders.length
      ? "Database connection successful. Your order summary is up to date."
      : "Your account is connected. No orders have been imported yet.";
  }

  $("#logout-button").addEventListener("click", async () => {
    await supabase.auth.signOut();
    window.location.replace("./index.html");
  });
}

startDashboard().catch((error) => {
  console.error(error);
  window.location.replace("./index.html");
});
