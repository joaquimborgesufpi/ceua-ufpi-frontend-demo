import { api, demoPath } from "./api.js?v=20260618-demo";
import { bootLayout, fmtDate, showMessage, statusBadge } from "./layout.js?v=20260618-demo";

const user = await bootLayout("dashboard");
const canBatchDistribute = user.perfis.includes("SECRETARIA") || user.perfis.includes("ADMIN");
let pagination = { page: 1, pageSize: 25, pages: 0, total: 0 };
let protocolos = [];
let relatores = [];

if (!canBatchDistribute) {
  document.querySelector("#batchColumnHead").remove();
}

bindFilters();
await loadRelatores();
await loadProtocols();

async function loadRelatores() {
  if (!canBatchDistribute) {
    document.querySelector("#batchDistributionPanel").classList.add("hidden");
    return;
  }
  document.querySelector("#batchDistributionPanel").classList.remove("hidden");
  try {
    relatores = await api("/api/protocolos/relatores");
    document.querySelector("#dashboardRelator").innerHTML = [
      '<option value="">Todos</option>',
      ...relatores.map((relator) => `<option value="${relator.id}">${escapeHtml(relator.nome)}</option>`),
    ].join("");
    document.querySelector("#batchRelator").innerHTML = [
      '<option value="">Selecione o relator</option>',
      ...relatores.map((relator) => `<option value="${relator.id}">${escapeHtml(relator.nome)}</option>`),
    ].join("");
  } catch {
    document.querySelector("#dashboardRelator").innerHTML = '<option value="">Todos</option>';
    document.querySelector("#batchRelator").innerHTML = '<option value="">Sem relatores disponiveis</option>';
  }
}

async function loadProtocols() {
  try {
    const params = queryParams();
    const result = await api(`/api/protocolos?${params.toString()}`);
    protocolos = result.items || [];
    pagination = {
      page: result.page || pagination.page,
      pageSize: result.page_size || pagination.pageSize,
      pages: result.pages || 1,
      total: result.total ?? protocolos.length,
    };
    renderStats(protocolos, result.total ?? protocolos.length);
    renderTable(protocolos);
    renderFilterChips();
    renderPagination();
    syncBatchPanel();
  } catch (error) {
    showMessage(error.message, "error");
  }
}

function bindFilters() {
  document.querySelector("#protocolFilters").addEventListener("submit", async (event) => {
    event.preventDefault();
    pagination.page = 1;
    await loadProtocols();
  });
  document.querySelector("#clearProtocolFilters").addEventListener("click", async () => {
    document.querySelector("#protocolFilters").reset();
    pagination.page = 1;
    await loadProtocols();
  });
  document.querySelector("#prevProtocolPage").addEventListener("click", async () => {
    if (pagination.page <= 1) return;
    pagination.page -= 1;
    await loadProtocols();
  });
  document.querySelector("#nextProtocolPage").addEventListener("click", async () => {
    if (pagination.page >= pagination.pages) return;
    pagination.page += 1;
    await loadProtocols();
  });
  if (canBatchDistribute) {
    document.querySelector("#protocolRows").addEventListener("change", syncBatchPanel);
    document.querySelector("#selectAllTriagem").addEventListener("change", (event) => {
      document.querySelectorAll("[data-batch-protocolo]").forEach((input) => {
        if (!input.disabled) input.checked = event.currentTarget.checked;
      });
      syncBatchPanel();
    });
    document.querySelector("#batchDistributeButton").addEventListener("click", onBatchDistribute);
  }
}

function queryParams() {
  const form = Object.fromEntries(new FormData(document.querySelector("#protocolFilters")));
  const params = new URLSearchParams({
    page: String(pagination.page),
    page_size: String(form.page_size || 25),
  });
  ["search", "status", "tipo", "periodo_dias"].forEach((key) => {
    if (form[key]) params.set(key, form[key]);
  });
  if (form.relator_id) params.set("relator_id", form.relator_id);
  if (form.somente_triagem === "on") params.set("somente_triagem", "true");
  return params;
}

function renderStats(items, total) {
  const stats = [
    ["Na pagina", items.length, "Registros visiveis na listagem atual"],
    ["Total filtrado", total, "Protocolos retornados com os filtros ativos"],
    ["Em triagem", items.filter((p) => p.status === "EM_TRIAGEM").length, "Fila aguardando analise administrativa"],
    ["Concluidos", items.filter((p) => p.status === "CONCLUIDO").length, "Protocolos com fluxo encerrado"],
  ];
  document.querySelector("#stats").innerHTML = stats
    .map(
      ([label, value, detail]) => `
        <article class="card stat-card">
          <span class="muted">${label}</span>
          <h2>${value}</h2>
          <small>${detail}</small>
        </article>
      `,
    )
    .join("");
}

function renderTable(items) {
  const rows = document.querySelector("#protocolRows");
  document.querySelector("#protocolSummary").textContent = `${pagination.total} protocolo(s) encontrados.`;
  if (!items.length) {
    rows.innerHTML =
      `<tr><td colspan="${canBatchDistribute ? 7 : 6}"><div class="empty-state compact"><strong>Nenhum protocolo encontrado</strong><span>Ajuste os filtros ou aguarde novas movimentacoes.</span></div></td></tr>`;
    return;
  }
  rows.innerHTML = items
    .map(
      (p) => `
        <tr>
          ${canBatchDistribute ? `<td><input type="checkbox" data-batch-protocolo value="${p.id}" ${p.status !== "EM_TRIAGEM" ? "disabled" : ""} /></td>` : ""}
          <td>
            <span class="table-title">${escapeHtml(p.titulo_atividade)}</span>
            <span class="table-meta">${escapeHtml(p.numero_protocolo || "Numero pendente ate a triagem")}</span>
          </td>
          <td>${tipoLabel(p.tipo_formulario)}</td>
          <td>${statusBadge(p.status)}</td>
          <td>
            <div class="meta-list">
              <small><strong>Responsavel:</strong> ${escapeHtml(p.responsavel_nome || "-")}</small>
              <small><strong>Relator:</strong> ${escapeHtml(p.relator_designado_nome || "Nao designado")}</small>
            </div>
          </td>
          <td>
            <div class="meta-list">
              <small><strong>Submissao:</strong> ${fmtDate(p.data_submissao)}</small>
              <small><strong>Distribuicao:</strong> ${fmtDate(p.data_distribuicao)}</small>
            </div>
          </td>
          <td class="table-cell-actions"><a class="button ghost" href="${demoPath(`pages/protocolos/detalhe.html?id=${p.id}`)}">Abrir protocolo</a></td>
        </tr>
      `,
    )
    .join("");
}

function renderFilterChips() {
  const form = Object.fromEntries(new FormData(document.querySelector("#protocolFilters")));
  const chips = [];
  if (form.search) chips.push(["Busca", form.search]);
  if (form.status) chips.push(["Status", statusLabel(form.status)]);
  if (form.tipo) chips.push(["Tipo", tipoLabel(form.tipo)]);
  if (form.periodo_dias) chips.push(["Periodo", `Ultimos ${form.periodo_dias} dias`]);
  if (form.relator_id) {
    const relator = relatores.find((item) => item.id === form.relator_id);
    chips.push(["Relator", relator?.nome || "Selecionado"]);
  }
  if (form.somente_triagem === "on") chips.push(["Fila", "Somente triagem"]);
  document.querySelector("#protocolFilterChips").innerHTML = chips.length
    ? chips.map(([label, value]) => `<span class="filter-chip"><strong>${escapeHtml(label)}</strong>${escapeHtml(value)}</span>`).join("")
    : '<span class="filter-chip"><strong>Visao</strong>Sem filtros adicionais</span>';
}

function renderPagination() {
  document.querySelector("#protocolPageInfo").textContent = `Pagina ${pagination.page} de ${pagination.pages || 1}`;
  document.querySelector("#prevProtocolPage").disabled = pagination.page <= 1;
  document.querySelector("#nextProtocolPage").disabled = pagination.page >= pagination.pages;
}

function syncBatchPanel() {
  if (!canBatchDistribute) return;
  const selected = selectedProtocolIds();
  document.querySelector("#batchSummary").textContent = selected.length
    ? `${selected.length} protocolo(s) selecionado(s) para distribuicao.`
    : "Selecione protocolos em triagem para distribuir em lote.";
  document.querySelector("#batchDistributeButton").disabled = selected.length === 0;
}

function selectedProtocolIds() {
  return Array.from(document.querySelectorAll("[data-batch-protocolo]:checked")).map((input) => input.value);
}

async function onBatchDistribute() {
  const protocoloIds = selectedProtocolIds();
  const relatorId = document.querySelector("#batchRelator").value;
  if (!protocoloIds.length) {
    showMessage("Selecione ao menos um protocolo em triagem.", "error");
    return;
  }
  if (!relatorId) {
    showMessage("Selecione o relator para a distribuicao em lote.", "error");
    return;
  }
  try {
    await api("/api/protocolos/lote/distribuir", {
      method: "POST",
      body: JSON.stringify({ protocolo_ids: protocoloIds, relator_id: relatorId }),
    });
    document.querySelector("#selectAllTriagem").checked = false;
    showMessage("Protocolos distribuidos em lote.", "ok");
    await loadProtocols();
  } catch (error) {
    showMessage(error.message, "error");
  }
}

function tipoLabel(value) {
  return escapeHtml(
    {
      PESQUISA: "Pesquisa",
      ENSINO_EXTENSAO: "Ensino/extensao",
      RELATORIO_PARCIAL: "Relatorio parcial",
      RELATORIO_FINAL_PESQUISA: "Relatorio final pesquisa",
      RELATORIO_FINAL_ENSINO_EXTENSAO: "Relatorio final ensino/extensao",
      PRORROGACAO: "Prorrogacao",
      ALTERACAO: "Alteracao",
      DOACAO: "Doacao",
    }[value] || value,
  );
}

function statusLabel(value) {
  return escapeHtml(
    {
      RASCUNHO: "Rascunho",
      SUBMETIDO: "Submetido",
      EM_TRIAGEM: "Em triagem",
      DISTRIBUIDO: "Distribuido",
      EM_JULGAMENTO: "Em julgamento",
      COM_PENDENCIA: "Com pendencia",
      CONCLUIDO: "Concluido",
    }[value] || value,
  );
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

