import { api, demoPath, getToken, setToken } from "./api.js?v=20260618-demo";
import { showMessage } from "./layout.js?v=20260618-demo";

if (getToken()) location.href = demoPath("pages/dashboard.html");

document.querySelector("#loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  const body = new URLSearchParams({
    username: form.get("email"),
    password: form.get("senha"),
  });
  try {
    const result = await api("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    setToken(result.access_token);
    location.href = demoPath("pages/dashboard.html");
  } catch (error) {
    showMessage(error.message, "error");
  }
});

document.querySelector("#registerForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const payload = Object.fromEntries(new FormData(formElement));
  try {
    await api("/api/auth/register", { method: "POST", body: JSON.stringify(payload) });
    formElement.reset();
    showMessage("Cadastro criado. Entre com seu e-mail e senha.", "ok");
  } catch (error) {
    showMessage(error.message, "error");
  }
});

