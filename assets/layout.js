import { clearToken, currentUser, demoPath, logoutSession, requireAuth } from "./api.js?v=20260618-demo";

export async function bootLayout(active = "") {
  requireAuth();
  const user = await currentUser();
  user.perfis = Array.isArray(user.perfis) ? user.perfis : [];
  const isAdmin = user.perfis.includes("ADMIN");
  const isReviewer = user.perfis.includes("MEMBRO_CEUA");
  const canConsultUsers = isAdmin || user.perfis.includes("SECRETARIA") || isReviewer;
  document.body.insertAdjacentHTML("afterbegin", header(active, user, isAdmin, isReviewer, canConsultUsers));
  document.querySelector("[data-logout]").addEventListener("click", async () => {
    await logoutSession();
    clearToken();
    location.href = demoPath("index.html");
  });
  return user;
}

function header(active, user, isAdmin, isReviewer, canConsultUsers) {
  const nav = [
    link(demoPath("pages/dashboard.html"), "Painel", active === "dashboard"),
    link(demoPath("pages/protocolos/novo.html"), "Novo protocolo", active === "novo"),
    isReviewer ? link(demoPath("pages/julgamentos.html"), "Julgamentos", active === "julgamentos") : "",
    canConsultUsers ? link(demoPath("pages/usuarios/consulta.html"), "Consulta usuarios", active === "usuarios-consulta") : "",
    isAdmin ? link(demoPath("pages/admin/usuarios.html"), "Admin usuarios", active === "usuarios-admin") : "",
    isAdmin ? link(demoPath("pages/admin/auditoria.html"), "Auditoria", active === "auditoria") : "",
    link(demoPath("pages/conta.html"), "Minha conta", active === "conta"),
  ].join("");
  return `
    <header class="topbar">
      <a class="brand brand-link" href="${demoPath("pages/dashboard.html")}" aria-label="Ir para o painel">
        <strong>CEUA CAFS-UFPI</strong>
        <span>${user.nome} | ${user.perfis.join(", ")} | DEMO</span>
      </a>
      <nav class="nav">
        ${nav}
        <button data-logout type="button">Sair</button>
      </nav>
    </header>
  `;
}

function link(href, text, active) {
  return `<a href="${href}"${active ? ' aria-current="page"' : ""}>${text}</a>`;
}

export function showMessage(text, type = "ok") {
  const box = document.querySelector("[data-message]");
  if (!box) return;
  box.textContent = text;
  box.className = `message show ${type}`;
}

export function fmtDate(value) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("pt-BR");
}

export function statusBadge(status) {
  return `<span class="status ${status}">${status.replace("_", " ")}</span>`;
}

