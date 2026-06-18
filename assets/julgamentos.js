import { api, downloadAuthenticatedFile } from "./api.js?v=20260618-demo";
import { bootLayout, fmtDate, showMessage } from "./layout.js?v=20260618-demo";

const user = await bootLayout("julgamentos");
const podeJulgar = user.perfis.includes("MEMBRO_CEUA");
const assignmentList = document.querySelector("#assignmentList");
const selectedMeta = document.querySelector("#selectedMeta");
const reviewForm = document.querySelector("#reviewForm");
const reviews = document.querySelector("#reviews");
const emptyState = document.querySelector("#emptyState");
const selectionField = document.querySelector("#selectedProtocolId");
const assignmentSearch = document.querySelector("#assignmentSearch");
const assignmentStatus = document.querySelector("#assignmentStatus");
let atribuicoes = [];
let protocoloSelecionado = null;

if (!podeJulgar) {
  showMessage("Pareceres sao restritos a membros CEUA.", "error");
  document.querySelector("#judgmentWorkspace").classList.add("hidden");
} else {
  reviewForm.addEventListener("submit", onSubmitReview);
  assignmentList.addEventListener("click", onSelectAssignment);
  reviews.addEventListener("click", onReviewAction);
  assignmentSearch.addEventListener("input", renderAssignments);
  assignmentStatus.addEventListener("change", renderAssignments);
  await loadAssignments();
}

async function loadAssignments() {
  try {
    atribuicoes = await api("/api/julgamentos/minhas-atribuicoes");
    renderStats();
    renderAssignments();
    const aberta =
      atribuicoes.find((item) => ["DISTRIBUIDO", "EM_JULGAMENTO", "COM_PENDENCIA"].includes(item.status)) ||
      atribuicoes[0];
    if (aberta) {
      await selectProtocol(aberta.id);
    } else {
      emptyState.classList.remove("hidden");
      reviewForm.classList.add("hidden");
    }
  } catch (error) {
    showMessage(error.message, "error");
  }
}

function renderAssignments() {
  const filtered = filteredAssignments();
  document.querySelector("#assignmentSummary").textContent = `${filtered.length} protocolo(s) atribuido(s) na visualizacao atual.`;
  assignmentList.innerHTML = filtered.length
    ? filtered
        .map(
          (item) => `
            <button class="assignment-item${protocoloSelecionado?.id === item.id ? " active" : ""}" type="button" data-protocolo-id="${item.id}">
              <strong>${escapeHtml(item.numero_protocolo || item.id)}</strong>
              <span>${escapeHtml(item.titulo_atividade)}</span>
              <div class="assignment-item__meta">
                <span>${statusLabel(item.status)} | ${tipoLabel(item.tipo_formulario)}</span>
                <span>Distribuicao: ${fmtDate(item.data_distribuicao)}</span>
              </div>
            </button>
          `,
        )
        .join("")
    : '<div class="empty-state compact"><strong>Nenhum protocolo encontrado</strong><span>Revise os filtros ou aguarde nova distribuicao.</span></div>';
}

function renderStats() {
  const stats = [
    ["Atribuidos", atribuicoes.length, "Protocolos hoje sob responsabilidade do relator"],
    ["Distribuidos", atribuicoes.filter((item) => item.status === "DISTRIBUIDO").length, "Aguardando inicio de julgamento"],
    ["Em julgamento", atribuicoes.filter((item) => item.status === "EM_JULGAMENTO").length, "Analises em curso"],
    ["Concluidos", atribuicoes.filter((item) => item.status === "CONCLUIDO").length, "Pareceres ja encerrados"],
  ];
  document.querySelector("#reviewStats").innerHTML = stats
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

async function selectProtocol(protocoloId) {
  protocoloSelecionado = atribuicoes.find((item) => item.id === protocoloId) || null;
  if (!protocoloSelecionado) return;
  selectionField.value = protocoloSelecionado.id;
  reviewForm.classList.remove("hidden");
  emptyState.classList.add("hidden");
  document.querySelector("#emitButton").disabled = !["DISTRIBUIDO", "EM_JULGAMENTO"].includes(protocoloSelecionado.status);
  selectedMeta.innerHTML = `
    <strong>${escapeHtml(protocoloSelecionado.titulo_atividade)}</strong>
    <div class="split-inline">
      <span>${escapeHtml(protocoloSelecionado.numero_protocolo || protocoloSelecionado.id)}</span>
      <span>${tipoLabel(protocoloSelecionado.tipo_formulario)}</span>
      <span>Status atual: ${statusLabel(protocoloSelecionado.status)}</span>
    </div>
    <span>Distribuicao: ${fmtDate(protocoloSelecionado.data_distribuicao)}</span>
  `;
  renderAssignments();
  await loadReviews();
}

async function loadReviews() {
  if (!protocoloSelecionado) return;
  try {
    const pareceres = await api(`/api/julgamentos/protocolo/${protocoloSelecionado.id}`);
    reviews.innerHTML =
      pareceres.length === 0
        ? '<div class="empty-state compact"><strong>Nenhum parecer emitido</strong><span>Quando a relatoria registrar uma decisao, o historico aparecera aqui.</span></div>'
        : pareceres
            .map(
              (p) => `
                <article class="card">
                  <strong>${escapeHtml(p.status_julgamento)}</strong>
                  <span>${escapeHtml(p.tipo_ata)} | ${fmtDate(p.data_ata)}</span>
                  <p>${escapeHtml(p.parecer_textual)}</p>
                  <div class="actions">
                    <button class="button ghost" type="button" data-review-pdf="${p.id}">Baixar PDF</button>
                  </div>
                </article>
              `,
            )
            .join("");
  } catch (error) {
    reviews.innerHTML = "";
    showMessage(error.message, "error");
  }
}

async function onSubmitReview(event) {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.currentTarget));
  try {
    await api("/api/julgamentos", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    selectionField.value = protocoloSelecionado.id;
    showMessage("Parecer emitido e fluxo do protocolo atualizado.", "ok");
    await loadAssignments();
    await selectProtocol(protocoloSelecionado.id);
  } catch (error) {
    showMessage(error.message, "error");
  }
}

async function onSelectAssignment(event) {
  const button = event.target.closest("[data-protocolo-id]");
  if (!button) return;
  await selectProtocol(button.dataset.protocoloId);
}

async function onReviewAction(event) {
  const button = event.target.closest("[data-review-pdf]");
  if (!button) return;
  try {
    await downloadAuthenticatedFile(`/api/julgamentos/${button.dataset.reviewPdf}/pdf`, "parecer.pdf");
  } catch (error) {
    showMessage(error.message, "error");
  }
}

function filteredAssignments() {
  const search = assignmentSearch.value.trim().toLowerCase();
  const status = assignmentStatus.value;
  return atribuicoes.filter((item) => {
    if (search) {
      const haystack = `${item.titulo_atividade} ${item.numero_protocolo || ""}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    if (status && item.status !== status) return false;
    return true;
  });
}

function statusLabel(value) {
  return {
    DISTRIBUIDO: "Distribuido",
    EM_JULGAMENTO: "Em julgamento",
    COM_PENDENCIA: "Com pendencia",
    CONCLUIDO: "Concluido",
  }[value] || value;
}

function tipoLabel(value) {
  return {
    PESQUISA: "Pesquisa",
    ENSINO_EXTENSAO: "Ensino/extensao",
    RELATORIO_PARCIAL: "Relatorio parcial",
    RELATORIO_FINAL_PESQUISA: "Relatorio final pesquisa",
    RELATORIO_FINAL_ENSINO_EXTENSAO: "Relatorio final ensino/extensao",
    PRORROGACAO: "Prorrogacao",
    ALTERACAO: "Alteracao",
    DOACAO: "Doacao",
  }[value] || value;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

