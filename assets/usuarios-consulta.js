import { api, demoPath } from "./api.js?v=20260618-demo";
import { bootLayout, showMessage } from "./layout.js?v=20260618-demo";

const PERFIS = [
  ["ESTUDANTE_PESQUISADOR", "Solicitante"],
  ["SECRETARIA", "Secretaria"],
  ["MEMBRO_CEUA", "Membro CEUA"],
  ["ADMIN", "Administrador"],
];

const user = await bootLayout("usuarios-consulta");
const canBatchValidate = user.perfis.includes("SECRETARIA") || user.perfis.includes("ADMIN");
let pagination = { page: 1, pageSize: 25, pages: 0, total: 0 };
let usersById = new Map();
let viewingUserId = null;
let viewerProtocolPagination = { page: 1, pageSize: 10, pages: 0, total: 0 };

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
document.querySelector("#closeViewer").addEventListener("click", closeViewer);
document.querySelector("#userViewerBackdrop").addEventListener("click", closeViewer);
document.querySelector("#viewerProtocolSearchButton").addEventListener("click", async () => {
  if (!viewingUserId) return;
  viewerProtocolPagination.page = 1;
  await loadUserProtocols(viewingUserId);
});
document.querySelector("#viewerProtocolStatus").addEventListener("change", async () => {
  if (!viewingUserId) return;
  viewerProtocolPagination.page = 1;
  await loadUserProtocols(viewingUserId);
});
document.querySelector("#viewerProtocolSearch").addEventListener("keydown", async (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  if (!viewingUserId) return;
  viewerProtocolPagination.page = 1;
  await loadUserProtocols(viewingUserId);
});
document.querySelector("#viewerProtocolPrev").addEventListener("click", async () => {
  if (!viewingUserId || viewerProtocolPagination.page <= 1) return;
  viewerProtocolPagination.page -= 1;
  await loadUserProtocols(viewingUserId);
});
document.querySelector("#viewerProtocolNext").addEventListener("click", async () => {
  if (!viewingUserId || viewerProtocolPagination.page >= viewerProtocolPagination.pages) return;
  viewerProtocolPagination.page += 1;
  await loadUserProtocols(viewingUserId);
});

if (canBatchValidate) {
  const headRow = document.querySelector("thead tr");
  headRow.insertAdjacentHTML("afterbegin", "<th>Lote</th>");
  document.querySelector(".panel-header").insertAdjacentHTML(
    "beforeend",
    `
      <div class="actions">
        <button class="ghost" type="button" id="selectPendingUsers">Selecionar pendentes</button>
        <button type="button" id="batchValidateUsers">Validar selecionados</button>
      </div>
    `,
  );
  document.querySelector("#users").addEventListener("change", syncBatchValidateSummary);
  document.querySelector("#selectPendingUsers").addEventListener("click", selectPendingUsers);
  document.querySelector("#batchValidateUsers").addEventListener("click", batchValidateUsers);
}

await loadUsers();

async function loadUsers() {
  try {
    const params = userQueryParams();
    const result = await api(`/api/usuarios/consulta?${params.toString()}`);
    const users = result.items || result;
    usersById = new Map(users.map((item) => [item.id, item]));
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
        ? `<tr><td colspan="${canBatchValidate ? 6 : 5}"><div class="empty-state compact"><strong>Nenhum usuario encontrado</strong><span>Revise os filtros para ampliar a consulta.</span></div></td></tr>`
        : users
            .map(
              (item) => `
                <tr>
                  ${canBatchValidate ? `<td><input type="checkbox" data-batch-user value="${item.id}" ${item.cadastro_validado ? "disabled" : ""} /></td>` : ""}
                  <td>
                    <span class="table-title">${escapeHtml(item.nome)}</span>
                    <span class="table-meta">${escapeHtml(item.email)}</span>
                    <span class="table-meta">${escapeHtml(item.id)}</span>
                  </td>
                  <td><div class="tag-list">${renderProfileTags(item)}</div></td>
                  <td>${renderInstitutionalSummary(item)}</td>
                  <td>${renderProtocolSummary(item)}</td>
                  <td class="actions table-cell-actions">
                    <button type="button" data-view-user="${item.id}">Abrir consulta</button>
                  </td>
                </tr>
              `,
            )
            .join("");
    bindUserActions();
    syncBatchValidateSummary();
    if (viewingUserId && usersById.has(viewingUserId)) {
      openViewer(viewingUserId, false);
    }
  } catch (error) {
    showMessage(error.message, "error");
  }
}

function renderStats(users) {
  const totalProtocolUsers = users.filter((item) => Number(item.total_protocolos || 0) > 0).length;
  const pendingValidation = users.filter((item) => item.cadastro_validado === false).length;
  const members = users.filter((item) => item.perfis.includes("MEMBRO_CEUA")).length;
  const stats = [
    ["Na pagina", users.length, "Usuarios exibidos na consulta atual"],
    ["Com protocolos", totalProtocolUsers, "Usuarios com ao menos um protocolo vinculado"],
    ["Pendentes", pendingValidation, "Cadastros ainda sem validacao administrativa"],
    ["Membros CEUA", members, "Perfis de relatoria ou avaliacao encontrados"],
  ];
  document.querySelector("#consultaStats").innerHTML = stats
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
  if (form.page_size) chips.push(["Pagina", `${form.page_size} por pagina`]);
  document.querySelector("#usersFilterChips").innerHTML = chips.length
    ? chips.map(([label, value]) => `<span class="filter-chip"><strong>${escapeHtml(label)}</strong>${escapeHtml(value)}</span>`).join("")
    : '<span class="filter-chip"><strong>Visao</strong>Consulta geral</span>';
}

function userQueryParams() {
  const form = Object.fromEntries(new FormData(document.querySelector("#filtersForm")));
  const params = new URLSearchParams({
    page: String(pagination.page),
    page_size: form.page_size || "25",
  });
  ["search", "perfil"].forEach((key) => {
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

function renderProfileTags(item) {
  return PERFIS.filter(([value]) => item.perfis.includes(value))
    .map(([, label]) => `<span class="tag">${escapeHtml(label)}</span>`)
    .join("");
}

function renderInstitutionalSummary(item) {
  const linhas = [];
  if (item.siape_matricula) linhas.push(`SIAPE: ${escapeHtml(item.siape_matricula)}`);
  if (item.funcao) linhas.push(`Funcao: ${escapeHtml(item.funcao)}`);
  if (item.campus_centro) linhas.push(`Campus: ${escapeHtml(item.campus_centro)}`);
  if (item.curso_departamento) linhas.push(`Curso/departamento: ${escapeHtml(item.curso_departamento)}`);
  linhas.push(`Cadastro: ${item.cadastro_validado ? "Validado" : "Pendente"}`);
  return linhas.map((linha) => `<small>${linha}</small>`).join("<br />");
}

function renderProtocolSummary(item) {
  const protocolos = item.protocolos_recentes || [];
  const total = Number(item.total_protocolos || 0);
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
  return `<div class="protocol-mini-list">${itens}<small class="muted">${total} protocolo(s) no total.</small></div>`;
}

function profileLabel(value) {
  return PERFIS.find(([perfil]) => perfil === value)?.[1] || value;
}

function bindUserActions() {
  document.querySelectorAll("[data-view-user]").forEach((button) => {
    button.addEventListener("click", () => openViewer(button.dataset.viewUser));
  });
}

function syncBatchValidateSummary() {
  if (!canBatchValidate) return;
  const count = selectedUserIds().length;
  const button = document.querySelector("#batchValidateUsers");
  if (!button) return;
  button.disabled = count === 0;
  button.textContent = count ? `Validar ${count} selecionado(s)` : "Validar selecionados";
}

function selectPendingUsers() {
  document.querySelectorAll("[data-batch-user]").forEach((input) => {
    if (!input.disabled) input.checked = true;
  });
  syncBatchValidateSummary();
}

function selectedUserIds() {
  return Array.from(document.querySelectorAll("[data-batch-user]:checked")).map((input) => input.value);
}

async function batchValidateUsers() {
  const usuarioIds = selectedUserIds();
  if (!usuarioIds.length) {
    showMessage("Selecione ao menos um usuario pendente.", "error");
    return;
  }
  try {
    await api("/api/usuarios/lote/validar", {
      method: "POST",
      body: JSON.stringify({ usuario_ids: usuarioIds }),
    });
    showMessage("Usuarios validados em lote.", "ok");
    await loadUsers();
  } catch (error) {
    showMessage(error.message, "error");
  }
}

function openViewer(userId, reveal = true) {
  const item = usersById.get(userId);
  if (!item) return;
  viewingUserId = userId;
  document.querySelector("#viewerNome").value = item.nome || "";
  document.querySelector("#viewerEmail").value = item.email || "";
  document.querySelector("#viewerSiape").value = item.siape_matricula || "";
  document.querySelector("#viewerFuncao").value = item.funcao || "";
  document.querySelector("#viewerCampus").value = item.campus_centro || "";
  document.querySelector("#viewerCurso").value = item.curso_departamento || "";
  document.querySelector("#viewerProfiles").innerHTML = renderProfileTags(item) || '<small class="muted">Sem perfis</small>';
  document.querySelector("#viewerSubtitle").textContent = item.email;
  document.querySelector("#viewerProtocolSearch").value = "";
  document.querySelector("#viewerProtocolStatus").value = "";
  viewerProtocolPagination = { page: 1, pageSize: 10, pages: 0, total: 0 };
  renderUserProtocols([]);
  loadUserProtocols(userId);
  if (reveal) {
    document.querySelector("#userViewer").classList.remove("hidden");
    document.querySelector("#userViewerBackdrop").classList.remove("hidden");
    document.querySelector("#userViewer").setAttribute("aria-hidden", "false");
  }
}

function closeViewer() {
  viewingUserId = null;
  document.querySelector("#userViewer").classList.add("hidden");
  document.querySelector("#userViewerBackdrop").classList.add("hidden");
  document.querySelector("#userViewer").setAttribute("aria-hidden", "true");
}

async function loadUserProtocols(userId) {
  const search = document.querySelector("#viewerProtocolSearch").value.trim();
  const status = document.querySelector("#viewerProtocolStatus").value;
  document.querySelector("#viewerProtocolSummary").textContent = "Carregando protocolos...";
  document.querySelector("#viewerProtocolList").innerHTML = '<p class="muted">Carregando protocolos...</p>';
  try {
    const params = new URLSearchParams({
      page: String(viewerProtocolPagination.page),
      page_size: String(viewerProtocolPagination.pageSize),
    });
    if (search) params.set("search", search);
    if (status) params.set("status", status);
    const result = await api(`/api/usuarios/${userId}/protocolos?${params.toString()}`);
    viewerProtocolPagination = {
      page: result.page || viewerProtocolPagination.page,
      pageSize: result.page_size || viewerProtocolPagination.pageSize,
      pages: result.pages || 1,
      total: result.total ?? 0,
    };
    renderUserProtocols(result.items || [], search);
  } catch (error) {
    document.querySelector("#viewerProtocolSummary").textContent = "Nao foi possivel carregar os protocolos.";
    document.querySelector("#viewerProtocolList").innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`;
  }
}

function renderUserProtocols(protocolos, search = "") {
  const total = viewerProtocolPagination.total;
  document.querySelector("#viewerProtocolSummary").textContent =
    total === 0
      ? search
        ? `Nenhum protocolo encontrado para o filtro "${search}".`
        : "Nenhum protocolo vinculado a este usuario."
      : search
        ? `${total} protocolo(s) encontrados para "${search}".`
        : `${total} protocolo(s) vinculados a este usuario.`;
  document.querySelector("#viewerProtocolPageInfo").textContent = total
    ? `Pagina ${viewerProtocolPagination.page} de ${viewerProtocolPagination.pages || 1}`
    : "";
  document.querySelector("#viewerProtocolPrev").disabled = viewerProtocolPagination.page <= 1;
  document.querySelector("#viewerProtocolNext").disabled = viewerProtocolPagination.page >= viewerProtocolPagination.pages;
  document.querySelector("#viewerProtocolList").innerHTML =
    total === 0
      ? '<div class="empty-state compact"><strong>Sem protocolos para exibir</strong><span>Use a busca ou ajuste o status para ampliar a consulta.</span></div>'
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

