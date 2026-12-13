
import { supabase } from "./supabase-client.js";

const $ = (selector) => document.querySelector(selector);

const formatNumber = (value) => Number(value || 0).toLocaleString("en-US", {
  maximumFractionDigits: 2
});

const roleNames = {
  manager: "MANAGER",
  ceo: "CEO",
  planner: "PLANNER",
  user: "USER"
};

async function startDashboard() {
  const { data: { session }, error: sessionError } =
    await supabase.auth.getSession();

  if (sessionError || !session) {
    window.location.replace("./index.html");
    return;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("user_id", session.user.id)
    .maybeSingle();

  const allowedRoles = ["manager", "ceo", "planner", "user"];

  if (
    profileError ||
    !profile ||
    !profile.is_active ||
    !allowedRoles.includes(profile.role)
  ) {
    await supabase.auth.signOut();
    window.location.replace("./index.html");
    return;
  }

  // Display authenticated user information.
  $("#welcome-name").textContent =
    profile.full_name || session.user.email;

  $("#role-chip").textContent = roleNames[profile.role];

  // Only Manager can access user management.
  if (profile.role === "manager") {
    $("#admin-link").classList.remove("hidden");
  }

  // Load order statistics.
  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("order_number,total_meter,total_production,total_shipping");

  if (ordersError) {
    console.error("Orders loading error:", ordersError);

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

  // Logout.
  $("#logout-button").addEventListener("click", async () => {
    await supabase.auth.signOut();
    window.location.replace("./index.html");
  });
}

startDashboard().catch((error) => {
  console.error("Dashboard initialization error:", error);
  window.location.replace("./index.html");
});
