
import { supabase } from "./supabase-client.js";

// Page elements
const userForm = document.getElementById("user-form");
const fullNameInput = document.getElementById("user-full-name");
const emailInput = document.getElementById("user-email");
const passwordInput = document.getElementById("user-password");
const roleInput = document.getElementById("user-role");

const usersTableBody = document.getElementById("users-table-body");
const usersMessage = document.getElementById("users-message");

const createUserButton = document.getElementById("create-user-button");
const refreshUsersButton = document.getElementById("refresh-users-button");

// Call the secure Edge Function
async function manageUsers(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke("manage-users", {
    body: {
      action,
      ...payload
    }
  });

  if (error) {
    throw error;
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data;
}

// Display messages
function showMessage(message, type = "info") {
  usersMessage.textContent = message;
  usersMessage.classList.remove("hidden", "success", "error");

  if (type === "success") {
    usersMessage.classList.add("success");
  } else if (type === "error") {
    usersMessage.classList.add("error");
  }
}

// Create a table cell safely
function createCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value ?? "—";
  return cell;
}

// Display users
function renderUsers(users) {
  usersTableBody.replaceChildren();

  if (!users || users.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 5;
    cell.className = "table-message";
    cell.textContent = "Henüz kayıtlı kullanıcı bulunmuyor.";

    row.appendChild(cell);
    usersTableBody.appendChild(row);
    return;
  }

  users.forEach(user => {
    const row = document.createElement("tr");

    row.appendChild(createCell(user.full_name));
    row.appendChild(createCell(user.email));

    const roleNames = {
  manager: "Yönetici",
  ceo: "CEO",
  planner: "Planlama Sorumlusu",
  user: "Kullanıcı"
};

const roleName = roleNames[user.role] || "Bilinmeyen Yetki";

    row.appendChild(createCell(roleName));

    const statusCell = document.createElement("td");
    const status = document.createElement("span");

    status.className = user.is_active
      ? "status finished"
      : "status cancelled";

    status.textContent = user.is_active
      ? "Aktif"
      : "Pasif";

    statusCell.appendChild(status);
    row.appendChild(statusCell);

    const actionCell = document.createElement("td");
    const actionButton = document.createElement("button");

    actionButton.type = "button";
    actionButton.className = "button outline small-button";
    actionButton.dataset.userId = user.user_id;
    actionButton.dataset.active = String(user.is_active);

    actionButton.textContent = user.is_active
      ? "Devre Dışı Bırak"
      : "Etkinleştir";

    actionCell.appendChild(actionButton);
    row.appendChild(actionCell);

    usersTableBody.appendChild(row);
  });
}

// Load users
async function loadUsers() {
  refreshUsersButton.disabled = true;

  showMessage("Kullanıcı listesi yükleniyor...");

  try {
    const data = await manageUsers("list");

    renderUsers(data.users || []);

    showMessage("Kullanıcı listesi başarıyla yüklendi.", "success");

  } catch (error) {
    console.error("User loading error:", error);

    showMessage(
      "Kullanıcı listesi yüklenemedi. Lütfen tekrar deneyin.",
      "error"
    );

  } finally {
    refreshUsersButton.disabled = false;
  }
}

// Create a new user
userForm.addEventListener("submit", async event => {
  event.preventDefault();

  const fullName = fullNameInput.value.trim();
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  const role = roleInput.value;

  if (!fullName || !email || !password) {
    showMessage("Lütfen tüm alanları doldurun.", "error");
    return;
  }

  if (password.length < 8) {
    showMessage(
      "Şifre en az 8 karakter olmalıdır.",
      "error"
    );
    return;
  }

 if (!["manager", "ceo", "planner", "user"].includes(role)) {
    showMessage("Geçersiz kullanıcı rolü.", "error");
    return;
  }

  createUserButton.disabled = true;
  createUserButton.textContent = "Hesap oluşturuluyor...";

  try {
    await manageUsers("create", {
      full_name: fullName,
      email,
      password,
      role
    });

    userForm.reset();

    showMessage(
      "Kullanıcı hesabı başarıyla oluşturuldu.",
      "success"
    );

    await loadUsers();

  } catch (error) {
    console.error("User creation error:", error);

    showMessage(
      "Kullanıcı hesabı oluşturulamadı. Bilgileri kontrol edip tekrar deneyin.",
      "error"
    );

  } finally {
    createUserButton.disabled = false;
    createUserButton.textContent = "Kullanıcı Oluştur";
  }
});

// Activate or deactivate a user
usersTableBody.addEventListener("click", async event => {
  const button = event.target.closest("button[data-user-id]");

  if (!button) return;

  const userId = button.dataset.userId;
  const currentlyActive = button.dataset.active === "true";
  const newActiveState = !currentlyActive;

  const confirmation = newActiveState
    ? "Bu kullanıcı hesabını etkinleştirmek istiyor musunuz?"
    : "Bu kullanıcı hesabını devre dışı bırakmak istiyor musunuz?";

  if (!confirm(confirmation)) return;

  button.disabled = true;

  try {
    await manageUsers("set_active", {
      user_id: userId,
      is_active: newActiveState
    });

    showMessage(
      newActiveState
        ? "Kullanıcı hesabı etkinleştirildi."
        : "Kullanıcı hesabı devre dışı bırakıldı.",
      "success"
    );

    await loadUsers();

  } catch (error) {
    console.error("User status update error:", error);

    showMessage(
      "Kullanıcı durumu güncellenemedi.",
      "error"
    );

    button.disabled = false;
  }
});

// Refresh button
refreshUsersButton.addEventListener("click", loadUsers);

// Initial load
loadUsers();
