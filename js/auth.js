import { supabase } from "./supabase-client.js";

const form = document.querySelector("#login-form");
const message = document.querySelector("#login-message");
const button = document.querySelector("#login-button");

function showMessage(text, type = "error") {
  if (!message) return;
  message.textContent = text;
  message.className = `form-message ${type}`;
}

async function getActiveProfile(userId) {
  const { data, error } = await supabase
    .from("profiles")
    .select("user_id, full_name, role, is_active")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  if (!data || !data.is_active || !["manager", "ceo", "planner", "user"].includes(data.role)) {
    throw new Error("Your account is not authorised. Please contact the system manager.");
  }
  return data;
}

if (document.querySelector("#year")) {
  document.querySelector("#year").textContent = new Date().getFullYear();
}

if (form) {
  // If a valid session already exists, send the user to the dashboard.
  const { data: { session } } = await supabase.auth.getSession();
  if (session) {
    try {
      await getActiveProfile(session.user.id);
      window.location.replace("./dashboard.html");
    } catch {
      await supabase.auth.signOut();
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage("");
    button.disabled = true;
    button.textContent = "Signing in…";

    const email = form.email.value.trim();
    const password = form.password.value;

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await getActiveProfile(data.user.id);
      window.location.replace("./dashboard.html");
    } catch (error) {
      await supabase.auth.signOut();
      showMessage(error.message || "Unable to sign in. Please try again.");
      button.disabled = false;
      button.innerHTML = 'Sign in <span aria-hidden="true">→</span>';
    }
  });
}
