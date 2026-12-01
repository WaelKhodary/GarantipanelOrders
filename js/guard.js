
import { supabase } from "./supabase-client.js";

async function protectPage() {
  try {
    // Check whether a user has an active login session.
    const {
      data: { session },
      error: sessionError
    } = await supabase.auth.getSession();

    if (sessionError || !session) {
      window.location.replace("./index.html");
      return;
    }

    // Retrieve the user's profile and permissions.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("user_id, full_name, role, is_active")
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (
      profileError ||
      !profile ||
      !profile.is_active ||
      !["manager", "user"].includes(profile.role)
    ) {
      await supabase.auth.signOut();
      window.location.replace("./index.html");
      return;
    }

    // Administration is restricted to managers.
    const requiredRole = document.body.dataset.requiredRole;

    if (requiredRole === "manager" && profile.role !== "manager") {
      window.location.replace("./dashboard.html");
      return;
    }

    // Make the authenticated user's name available to the page.
    const welcomeName = document.querySelector("#welcome-name");

    if (welcomeName) {
      welcomeName.textContent = profile.full_name || session.user.email;
    }

    // Show the page only after successful access validation.
    document.body.classList.remove("auth-pending");

  } catch (error) {
    console.error("Page security check failed:", error);
    await supabase.auth.signOut();
    window.location.replace("./index.html");
  }
}

protectPage();
