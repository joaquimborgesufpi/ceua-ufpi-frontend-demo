import { api, demoPath } from "./api.js?v=20260618-demo";
import { bootLayout, showMessage } from "./layout.js?v=20260618-demo";

const PERFIS = [
  ["ESTUDANTE_PESQUISADOR", "Solicitante"],
  ["SECRETARIA", "Secretaria"],
  ["MEMBRO_CEUA", "Membro CEUA"],
  ["ADMIN", "Administrador"],
];

const STATUS_ACESSO = [
  ["PENDENTE_VALIDACAO", "Pendente"],
  ["ATIVO", "Ativo"],
  ["EXPIRADO", "Expirado"],
  ["SUSPENSO", "Suspenso"],
];

let pagination = { page: 1, pageSize: 25, pages: 0, total: 0 };
let usersById = new Map();
let editingUserId = null;
let currentUserProtocols = [];
let editorProtocolPagination = { page: 1, pageSize: 10, pages: 0, total: 0 };

await bootLayout("usuarios-admin");
await loadUsers();

document.querySelector("#filtersForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  pagination.page = 1;
  await loadUsers();
});
document.querySelector("#clearFilters").addEventListener("click", async () => {
  document.querySelector("#filtersForm").reset();
  pagination.page = 1;
  await loadUsers();
});
document.querySelector("#prevPage").addEventListener("click", async () => {
  if (pagination.page <= 1) return;
  pagination.page -= 1;
  await loadUsers();
});
document.querySelector("#nextPage").addEventListener("click", async () => {
  if (pagination.page >= pagination.pages) return;
  pagination.page += 1;
  await loadUsers();
});
document.querySelector("#closeEditor").addEventListener("click", closeEditor);
document.querySelector("#userEditorBackdrop").addEventListener("click", closeEditor);
document.querySelector("#editorForm").addEventListener("submit", onEditorSubmit);
document.querySelector("#editorResetPassword").addEventListener("click", async () => {
  if (!editingUserId) return;
  await resetPassword(editingUserId);
});
document.querySelector("#editorDisableUser").addEventListener("click", async () => {
  if (!editingUserId) return;
  await disableUser(editingUserId);
});
document.querySelector("#editorProtocolSearchButton").addEventListener("click", async () => {
  if (!editingUserId) return;
  editorProtocolPagination.page = 1;
  await loadUserProtocols(editingUserId);
});
document.querySelector("#editorProtocolStatus").addEventListener("change", async () => {
  if (!editingUserId) return;
  editorProtocolPagination.page = 1;
  await loadUserProtocols(editingUserId);
});
document.querySelector("#editorProtocolSearch").addEventListener("keydown", async (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  if (!editingUserId) return;
  editorProtocolPagination.page = 1;
  await loadUserProtocols(editingUserId);
});
document.querySelector("#editorProtocolPrev").addEventListener("click", async () => {
  if (!editingUserId || editorProtocolPagination.page <= 1) return;
  editorProtocolPagination.page -= 1;
  await loadUserProtocols(editingUserId);
});
document.querySelector("#editorProtocolNext").addEventListener("click", async () => {
  if (!editingUserId || editorProtocolPagination.page >= editorProtocolPagination.pages) return;
  editorProtocolPagination.page += 1;
  await loadUserProtocols(editingUserId);
});

document.querySelector("#userForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const formData = new FormData(formElement);
  const form = Object.fromEntries(formData);
  const perfis = formData.getAll("perfis");
  const payload = {
    nome: form.nome,
    email: form.email,
    senha: form.senha,
    siape_matricula: form.siape_matricula || null,
    funcao: form.funcao || null,
    campus_centro: form.campus_centro || null,
    curso_departamento: form.curso_departamento || null,
    perfis: perfis.length ? perfis : ["ESTUDANTE_PESQUISADOR"],
  };
  try {
    await api("/api/usuarios", { method: "POST", body: JSON.stringify(payload) });
    formElement.reset();
    showMessage("Usuario criado.", "ok");
    await loadUsers();
  } catch (error) {
    showMessage(error.message, "error");
  }
});

async function loadUsers() {
  try {
    const params = userQueryParams();
    const result = await api(`/api/usuarios?${params.toString()}`);
    const users = result.items || result;
    usersById = new Map(users.map((user) => [user.id, user]));
    pagination = {
      page: result.page || pagination.page,
      pageSize: result.page_size || Number(params.get("page_size") || 25),
      pages: result.pages || 1,
      total: result.total ?? users.length,
    };
    renderStats(users);
    renderPagination();
    renderFilterChips();
    document.querySelector("#users").innerHTML =
      users.length === 0
        ? '<tr><td colspan="6"><div class="empty-state compact"><strong>Nenhum usuario cadastrado</strong><span>Use os filtros ou crie um novo cadastro administrativo.</span></div></td></tr>'
        : users
            .map(
              (user) => `
                <tr>
                  <td>
                    <span class="table-title">${escapeHtml(user.nome)}</span>
                    <span class="table-meta">${escapeHtml(user.email)}</span>
                    <span class="table-meta">${escapeHtml(user.id)}</span>
                  </td>
                  <td>
                    <div class="tag-list">${renderProfileTags(user)}</div>
                  </td>
                  <td>
                    <span class="status ${escapeAttr(user.status_acesso)}">${statusLabel(user.status_acesso)}</span><br />
                    <small>${user.cadastro_validado ? "Validado" : "Pendente"}</small>
                    ${user.reativacao_solicitada_em ? '<br /><small class="warn-text">Reativacao solicitada</small>' : ""}
                  </td>
                  <td>
                    ${renderInstitutionalSummary(user)}
                  </td>
                  <td>
                    ${renderProtocolSummary(user)}
                  </td>
                  <td class="actions table-cell-actions">
                    <button type="button" data-edit-user="${user.id}">Abrir gestao</button>
                  </td>
                </tr>
              `,
            )
            .join("");
    bindUserActions();
    if (editingUserId && usersById.has(editingUserId)) {
      openEditor(editingUserId, false);
    }
  } catch (error) {
    showMessage(error.message, "error");
  }
}

function renderStats(users) {
  const ativos = users.filter((user) => user.status_acesso === "ATIVO").length;
  const pendentes = users.filter((user) => user.status_acesso === "PENDENTE_VALIDACAO").length;
  const admins = users.filter((user) => user.perfis.includes("ADMIN")).length;
  const reativacao = users.filter((user) => Boolean(user.reativacao_solicitada_em)).length;
  const stats = [
    ["Na pagina", users.length, "Usuarios visiveis nesta administracao"],
    ["Ativos", ativos, "Acesso operacional liberado"],
    ["Pendentes", pendentes, "Cadastros aguardando validacao"],
    ["Admins", admins, "Contas com permissao maxima"],
    ["Reativacao", reativacao, "Solicitacoes pendentes de decisao"],
  ];
  document.querySelector("#adminStats").innerHTML = stats
    .map(
      ([label, value, detail]) => `
        <article class="card stat-card">
          <span class="muted">${label}</span>
          <h3>${value}</h3>
          <small>${detail}</small>
        </article>
      `,
    )
    .join("");
}

function renderFilterChips() {
  const form = Object.fromEntries(new FormData(document.querySelector("#filtersForm")));
  const chips = [];
  if (form.search) chips.push(["Busca", form.search]);
  if (form.perfil) chips.push(["Perfil", profileLabel(form.perfil)]);
  if (form.status_acesso) chips.push(["Acesso", statusLabel(form.status_acesso)]);
  if (form.cadastro_validado) chips.push(["Cadastro", form.cadastro_validado === "true" ? "Validado" : "Pendente"]);
  if (form.reativacao_pendente) chips.push(["Reativacao", form.reativacao_pendente === "true" ? "Solicitada" : "Sem pendencia"]);
  if (form.page_size) chips.push(["Pagina", `${form.page_size} por pagina`]);
  document.querySelector("#adminFilterChips").innerHTML = chips.length
    ? chips.map(([label, value]) => `<span class="filter-chip"><strong>${escapeHtml(label)}</strong>${escapeHtml(value)}</span>`).join("")
    : '<span class="filter-chip"><strong>Visao</strong>Administracao geral</span>';
}

function userQueryParams() {
  const form = Object.fromEntries(new FormData(document.querySelector("#filtersForm")));
  const params = new URLSearchParams({
    page: String(pagination.page),
    page_size: form.page_size || "25",
  });
  ["search", "perfil", "status_acesso", "cadastro_validado", "reativacao_pendente"].forEach((key) => {
    if (form[key]) params.set(key, form[key]);
  });
  return params;
}

function renderPagination() {
  document.querySelector("#usersSummary").textContent = `${pagination.total} usuario(s) encontrados`;
  document.querySelector("#pageInfo").textContent = `Pagina ${pagination.page} de ${pagination.pages || 1}`;
  document.querySelector("#prevPage").disabled = pagination.page <= 1;
  document.querySelector("#nextPage").disabled = pagination.page >= pagination.pages;
}

function renderProfileTags(user) {
  return PERFIS.filter(([value]) => user.perfis.includes(value))
    .map(([, label]) => `<span class="tag">${escapeHtml(label)}</span>`)
    .join("");
}

function profileLabel(value) {
  return PERFIS.find(([perfil]) => perfil === value)?.[1] || value;
}

function renderInstitutionalSummary(user) {
  const linhas = [];
  if (user.siape_matricula) linhas.push(`SIAPE: ${escapeHtml(user.siape_matricula)}`);
  if (user.funcao) linhas.push(`Funcao: ${escapeHtml(user.funcao)}`);
  if (user.campus_centro) linhas.push(`Campus: ${escapeHtml(user.campus_centro)}`);
  if (user.curso_departamento) linhas.push(`Curso/departamento: ${escapeHtml(user.curso_departamento)}`);
  if (user.acesso_expira_em) linhas.push(`Expira: ${new Date(user.acesso_expira_em).toLocaleString("pt-BR")}`);
  return linhas.length ? linhas.map((linha) => `<small>${linha}</small>`).join("<br />") : '<small class="muted">Sem dados adicionais</small>';
}

function renderProtocolSummary(user) {
  const protocolos = user.protocolos_recentes || [];
  const total = Number(user.total_protocolos || 0);
  if (!total) {
    return '<small class="muted">Nenhum protocolo vinculado.</small>';
  }
  const itens = protocolos
    .map(
      (protocolo) => `
        <a class="protocol-mini-card" href="${demoPath(`pages/protocolos/detalhe.html?id=${encodeURIComponent(protocolo.id)}`)}">
          <strong>${escapeHtml(protocolo.numero_protocolo || "Sem numero")}</strong>
          <span>${escapeHtml(protocolo.titulo_atividade)}</span>
          <small>${statusLabelProtocolo(protocolo.status)}</small>
        </a>
      `,
    )
    .join("");
  const rodape =
    total > protocolos.length
      ? `<small class="muted">${total} protocolos no total. Abra o usuario para ver todos.</small>`
      : `<small class="muted">${total} protocolo(s) encontrado(s).</small>`;
  return `<div class="protocol-mini-list">${itens}${rodape}</div>`;
}

function statusLabel(value) {
  return STATUS_ACESSO.find(([status]) => status === value)?.[1] || value;
}

function statusLabelProtocolo(value) {
  return (
    {
      RASCUNHO: "Rascunho",
      SUBMETIDO: "Submetido",
      EM_TRIAGEM: "Em triagem",
      DISTRIBUIDO: "Distribuido",
      EM_JULGAMENTO: "Em julgamento",
      COM_PENDENCIA: "Com pendencia",
      CONCLUIDO: "Concluido",
    }[value] || value
  );
}

function tipoFormularioLabel(value) {
  return (
    {
      PESQUISA: "Pesquisa",
      ENSINO_EXTENSAO: "Ensino/extensao",
      RELATORIO_PARCIAL: "Relatorio parcial",
      RELATORIO_FINAL_PESQUISA: "Relatorio final de pesquisa",
      RELATORIO_FINAL_ENSINO_EXTENSAO: "Relatorio final de ensino/extensao",
      PRORROGACAO: "Prorrogacao",
      ALTERACAO: "Alteracao",
      DOACAO: "Doacao",
    }[value] || value
  );
}

function bindUserActions() {
  document.querySelectorAll("[data-edit-user]").forEach((button) => {
    button.addEventListener("click", () => openEditor(button.dataset.editUser));
  });
}

function openEditor(userId, reveal = true) {
  const user = usersById.get(userId);
  if (!user) return;
  editingUserId = userId;
  currentUserProtocols = [];
  document.querySelector("#editorNome").value = user.nome || "";
  document.querySelector("#editorEmail").value = user.email || "";
  document.querySelector("#editorStatus").value = user.status_acesso || "PENDENTE_VALIDACAO";
  document.querySelector("#editorExpira").value = toDatetimeLocal(user.acesso_expira_em);
  document.querySelector("#editorValidado").checked = Boolean(user.cadastro_validado);
  document.querySelector("#editorMotivo").value = user.motivo_expiracao || "";
  document.querySelector("#editorSiape").value = user.siape_matricula || "";
  document.querySelector("#editorFuncao").value = user.funcao || "";
  document.querySelector("#editorCampus").value = user.campus_centro || "";
  document.querySelector("#editorCurso").value = user.curso_departamento || "";
  document.querySelectorAll('#editorForm input[name="perfis"]').forEach((input) => {
    input.checked = user.perfis.includes(input.value);
  });
  document.querySelector("#editorSubtitle").textContent = user.email;
  document.querySelector("#editorMeta").textContent =
    user.reativacao_solicitada_em
      ? `Reativacao solicitada em ${new Date(user.reativacao_solicitada_em).toLocaleString("pt-BR")}`
      : user.cadastro_validado_em
        ? `Cadastro validado em ${new Date(user.cadastro_validado_em).toLocaleString("pt-BR")}`
        : "Sem solicitacao de reativacao.";
  document.querySelector("#editorProtocolSearch").value = "";
  document.querySelector("#editorProtocolStatus").value = "";
  editorProtocolPagination = { page: 1, pageSize: 10, pages: 0, total: 0 };
  renderUserProtocols([]);
  loadUserProtocols(userId);
  if (reveal) {
    document.querySelector("#userEditor").classList.remove("hidden");
    document.querySelector("#userEditorBackdrop").classList.remove("hidden");
    document.querySelector("#userEditor").setAttribute("aria-hidden", "false");
  }
}

function closeEditor() {
  editingUserId = null;
  currentUserProtocols = [];
  document.querySelector("#userEditor").classList.add("hidden");
  document.querySelector("#userEditorBackdrop").classList.add("hidden");
  document.querySelector("#userEditor").setAttribute("aria-hidden", "true");
}

async function loadUserProtocols(userId) {
  const search = document.querySelector("#editorProtocolSearch").value.trim();
  const status = document.querySelector("#editorProtocolStatus").value;
  document.querySelector("#editorProtocolSummary").textContent = "Carregando protocolos...";
  document.querySelector("#editorProtocolList").innerHTML = '<p class="muted">Carregando protocolos...</p>';
  try {
    const params = new URLSearchParams({
      page: String(editorProtocolPagination.page),
      page_size: String(editorProtocolPagination.pageSize),
    });
    if (search) params.set("search", search);
    if (status) params.set("status", status);
    const result = await api(`/api/usuarios/${userId}/protocolos?${params.toString()}`);
    currentUserProtocols = result.items || [];
    editorProtocolPagination = {
      page: result.page || editorProtocolPagination.page,
      pageSize: result.page_size || editorProtocolPagination.pageSize,
      pages: result.pages || 1,
      total: result.total ?? 0,
    };
    renderUserProtocols(currentUserProtocols, search);
  } catch (error) {
    currentUserProtocols = [];
    document.querySelector("#editorProtocolSummary").textContent = "Nao foi possivel carregar os protocolos.";
    document.querySelector("#editorProtocolList").innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`;
  }
}

function renderUserProtocols(protocolos, search = "") {
  const total = editorProtocolPagination.total;
  document.querySelector("#editorProtocolSummary").textContent =
    total === 0
      ? search
        ? `Nenhum protocolo encontrado para o filtro "${search}".`
        : "Nenhum protocolo vinculado a este usuario."
      : search
        ? `${total} protocolo(s) encontrados para "${search}".`
        : `${total} protocolo(s) vinculados a este usuario.`;
  document.querySelector("#editorProtocolPageInfo").textContent = total
    ? `Pagina ${editorProtocolPagination.page} de ${editorProtocolPagination.pages || 1}`
    : "";
  document.querySelector("#editorProtocolPrev").disabled = editorProtocolPagination.page <= 1;
  document.querySelector("#editorProtocolNext").disabled = editorProtocolPagination.page >= editorProtocolPagination.pages;
  document.querySelector("#editorProtocolList").innerHTML =
    total === 0
      ? '<div class="empty-state compact"><strong>Sem protocolos para exibir</strong><span>Use a busca para localizar um protocolo especifico deste usuario.</span></div>'
      : protocolos
          .map(
            (protocolo) => `
              <a class="protocol-admin-card" href="${demoPath(`pages/protocolos/detalhe.html?id=${encodeURIComponent(protocolo.id)}`)}">
                <div class="protocol-admin-card__head">
                  <strong>${escapeHtml(protocolo.numero_protocolo || "Sem numero")}</strong>
                  <span class="status ${escapeAttr(protocolo.status)}">${statusLabelProtocolo(protocolo.status)}</span>
                </div>
                <div>${escapeHtml(protocolo.titulo_atividade)}</div>
                <small class="muted">
                  ${escapeHtml(tipoFormularioLabel(protocolo.tipo_formulario))}
                  ${protocolo.data_submissao ? ` - Submetido em ${new Date(protocolo.data_submissao).toLocaleDateString("pt-BR")}` : " - Ainda em rascunho"}
                </small>
              </a>
            `,
          )
          .join("");
}

async function onEditorSubmit(event) {
  event.preventDefault();
  if (!editingUserId) return;
  const form = new FormData(event.currentTarget);
  const perfis = form.getAll("perfis");
  const payload = {
    nome: form.get("nome"),
    siape_matricula: valueOrNull(form.get("siape_matricula")),
    funcao: valueOrNull(form.get("funcao")),
    campus_centro: valueOrNull(form.get("campus_centro")),
    curso_departamento: valueOrNull(form.get("curso_departamento")),
    cadastro_validado: form.get("cadastro_validado") === "on",
    status_acesso: form.get("status_acesso"),
    acesso_expira_em: datetimeOrNull(form.get("acesso_expira_em")),
    motivo_expiracao: valueOrNull(form.get("motivo_expiracao")),
    perfis,
  };
  try {
    await api(`/api/usuarios/${editingUserId}`, { method: "PATCH", body: JSON.stringify(payload) });
    showMessage("Usuario atualizado.", "ok");
    await loadUsers();
    closeEditor();
  } catch (error) {
    showMessage(error.message, "error");
  }
}

async function disableUser(userId) {
  if (!confirm("Desativar este usuario local?")) return;
  try {
    await api(`/api/usuarios/${userId}`, { method: "DELETE" });
    showMessage("Usuario desativado.", "ok");
    await loadUsers();
    if (editingUserId === userId) closeEditor();
  } catch (error) {
    showMessage(error.message, "error");
  }
}

async function resetPassword(userId) {
  const novaSenha = prompt("Informe a nova senha temporaria do usuario:");
  if (!novaSenha) return;
  if (novaSenha.length < 8) {
    showMessage("A nova senha deve ter ao menos 8 caracteres.", "error");
    return;
  }
  try {
    await api(`/api/usuarios/${userId}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ nova_senha: novaSenha }),
    });
    showMessage("Senha resetada. Oriente o usuario a troca-la no proximo acesso.", "ok");
  } catch (error) {
    showMessage(error.message, "error");
  }
}

function valueOrNull(value) {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function datetimeOrNull(value) {
  const trimmed = value.trim();
  return trimmed ? new Date(trimmed).toISOString() : null;
}

function toDatetimeLocal(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function escapeAttr(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

