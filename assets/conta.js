import { api } from "./api.js?v=20260618-demo";
import { bootLayout, showMessage } from "./layout.js?v=20260618-demo";

const user = await bootLayout("conta");

document.querySelector("#accountData").innerHTML = `
  <p><strong>Nome:</strong> ${user.nome}</p>
  <p><strong>E-mail:</strong> ${user.email}</p>
  <p><strong>SIAPE/matricula:</strong> ${user.siape_matricula || "-"}</p>
  <p><strong>Funcao:</strong> ${user.funcao || "-"}</p>
  <p><strong>Campus/centro:</strong> ${user.campus_centro || "-"}</p>
  <p><strong>Curso/departamento:</strong> ${user.curso_departamento || "-"}</p>
  <p><strong>Perfis:</strong> ${user.perfis.join(", ")}</p>
  <p><strong>Cadastro:</strong> ${user.cadastro_validado ? "Validado para submissao" : "Pendente de validacao administrativa"}</p>
  <p><strong>Status de acesso:</strong> ${labelStatus(user.status_acesso)}</p>
  <p><strong>Expira em:</strong> ${user.acesso_expira_em ? new Date(user.acesso_expira_em).toLocaleString("pt-BR") : "-"}</p>
  <p><strong>Motivo:</strong> ${user.motivo_expiracao || "-"}</p>
  <p><strong>Reativacao:</strong> ${user.reativacao_solicitada_em ? `Solicitada em ${new Date(user.reativacao_solicitada_em).toLocaleString("pt-BR")}` : "-"}</p>
`;

if (["EXPIRADO", "SUSPENSO"].includes(user.status_acesso)) {
  document.querySelector("#requestReactivation").classList.remove("hidden");
}

document.querySelector("#requestReactivation").addEventListener("click", async () => {
  try {
    await api("/api/auth/request-reactivation", { method: "POST" });
    showMessage("Solicitacao de reativacao enviada para analise administrativa.", "ok");
  } catch (error) {
    showMessage(error.message, "error");
  }
});

document.querySelector("#passwordForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const payload = Object.fromEntries(new FormData(formElement));
  try {
    await api("/api/auth/change-password", { method: "POST", body: JSON.stringify(payload) });
    formElement.reset();
    showMessage("Senha alterada com sucesso.", "ok");
  } catch (error) {
    showMessage(error.message, "error");
  }
});

function labelStatus(status) {
  const labels = {
    PENDENTE_VALIDACAO: "Pendente de validacao",
    ATIVO: "Ativo",
    EXPIRADO: "Expirado",
    SUSPENSO: "Suspenso",
  };
  return labels[status] || status || "-";
}

