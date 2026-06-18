import { api, demoPath, downloadAuthenticatedFile } from "./api.js?v=20260618-demo";
import { bootLayout, fmtDate, showMessage, statusBadge } from "./layout.js?v=20260618-demo";

const user = await bootLayout("dashboard");
const params = new URLSearchParams(location.search);
const protocoloId = params.get("id");
const isStaff = user.perfis.some((p) => ["SECRETARIA", "MEMBRO_CEUA", "ADMIN"].includes(p));

if (!protocoloId) location.href = demoPath("pages/dashboard.html");
if (isStaff) document.querySelector("#statusPanel").classList.remove("hidden");

let protocolo = null;
let templates = [];
let respostas = {};
let documentosObrigatorios = [];
let timeline = [];

await load();
if (isStaff) await loadRelatores();

async function load() {
  try {
    [protocolo, templates, respostas, documentosObrigatorios, timeline] = await Promise.all([
      api(`/api/protocolos/${protocoloId}`),
      api("/api/protocolos/formularios/templates"),
      api(`/api/protocolos/${protocoloId}/respostas`),
      api(`/api/protocolos/${protocoloId}/documentos-obrigatorios`),
      api(`/api/protocolos/${protocoloId}/timeline`),
    ]);
    render();
  } catch (error) {
    showMessage(error.message, "error");
  }
}

async function loadRelatores() {
  try {
    const relatores = await api("/api/protocolos/relatores");
    document.querySelector("#relator").innerHTML = [
      '<option value="">Selecione ao distribuir</option>',
      ...relatores.map((relator) => `<option value="${relator.id}">${escapeHtml(relator.nome)} - ${escapeHtml(relator.email)}</option>`),
    ].join("");
  } catch {
    document.querySelector("#relator").innerHTML = '<option value="">Sem relatores disponiveis</option>';
  }
}

function render() {
  const template = currentTemplate();
  document.querySelector("#titulo").textContent = protocolo.titulo_atividade;
  document.querySelector("#meta").innerHTML = `CEUA | ${escapeHtml(template?.nome || protocolo.tipo_formulario)} | ${statusBadge(protocolo.status)}`;
  document.querySelector("#dados").innerHTML = `
    <p><strong>Numero:</strong> ${protocolo.numero_protocolo || "Ainda nao gerado"}</p>
    <p><strong>Periodo solicitado:</strong> ${fmtDate(protocolo.data_inicio_solicitada || protocolo.data_inicio)} | <strong>Termino:</strong> ${fmtDate(protocolo.data_termino_solicitada || protocolo.data_termino)}</p>
    <p><strong>Periodo aprovado:</strong> ${fmtDate(protocolo.data_inicio_aprovada)} | <strong>Termino:</strong> ${fmtDate(protocolo.data_termino_aprovada)}</p>
    <p><strong>Relator designado:</strong> ${protocolo.relator_designado_id || "-"}</p>
    <p><strong>Distribuicao:</strong> ${fmtDate(protocolo.data_distribuicao)} | <strong>Parecer:</strong> ${fmtDate(protocolo.data_parecer)}</p>
    <p><strong>Previsao de relatorio:</strong> ${fmtDate(protocolo.data_prevista_relatorio)} | <strong>Parecer liberado:</strong> ${protocolo.parecer_liberado_ao_solicitante ? "Sim" : "Nao"}</p>
    ${renderTemplateResponses(template)}
  `;
  const podeBaixarParecer = Boolean(protocolo.data_parecer) && (isStaff || protocolo.parecer_liberado_ao_solicitante);
  document.querySelector("#parecerActions").innerHTML = podeBaixarParecer
    ? '<button class="button secondary" id="downloadParecerPdf" type="button">Baixar parecer em PDF</button>'
    : protocolo.data_parecer
      ? '<span class="muted">Parecer emitido, aguardando liberacao ao solicitante.</span>'
      : '<span class="muted">Nenhum parecer emitido ate o momento.</span>';
  document.querySelector("#submitBtn").disabled = protocolo.status !== "RASCUNHO";
  renderDocumentosObrigatorios();
  renderDocumentoSelect();
  renderDocumentos();
  renderTimeline();
  document.querySelector("#downloadParecerPdf")?.addEventListener("click", downloadParecerPdf);
}

function renderTemplateResponses(template) {
  if (!template) return renderCeuaDetailsFallback();
  const rows = template.campos
    .slice()
    .sort((a, b) => a.ordem - b.ordem)
    .filter((campo) => respostas[campo.chave])
    .map((campo) => `<p><strong>${escapeHtml(campo.rotulo)}:</strong> ${escapeHtml(respostas[campo.chave])}</p>`)
    .join("");
  return rows || renderCeuaDetailsFallback();
}

function renderCeuaDetailsFallback() {
  const extras = protocolo.detalhes?.dados_especificos || {};
  return `
    <p><strong>Objetivos:</strong> ${escapeHtml(protocolo.detalhes?.objetivos || "-")}</p>
    <p><strong>Justificativa do uso de animais:</strong> ${escapeHtml(protocolo.detalhes?.justificativa_uso_animais || "-")}</p>
    <p><strong>Grau de invasividade:</strong> ${escapeHtml(protocolo.detalhes?.grau_invasividade || "-")}</p>
    <p><strong>Animais:</strong> ${escapeHtml(protocolo.animais.map((a) => `${a.especie} (${a.quantidade_machos}M/${a.quantidade_femeas}F)`).join(", ") || "-")}</p>
    ${Object.entries(extras).map(([key, value]) => `<p><strong>${escapeHtml(labelize(key))}:</strong> ${escapeHtml(value)}</p>`).join("")}
  `;
}

function renderDocumentosObrigatorios() {
  document.querySelector("#documentosStatus").innerHTML = documentosObrigatorios.length
    ? documentosObrigatorios
        .map((doc) => `<span class="tag ${doc.enviado ? "ok-tag" : "warn-tag"}">${doc.enviado ? "OK" : "Pendente"} - ${escapeHtml(doc.nome)}</span>`)
        .join("")
    : '<span class="muted">Sem documentos obrigatorios configurados para este formulario.</span>';
}

function renderDocumentoSelect() {
  const base = documentosObrigatorios.map((doc) => doc.nome);
  const extras = ["Documento complementar", "Parecer ou resposta a pendencia"];
  const options = [...new Set([...base, ...extras])];
  document.querySelector("#tipoDocumento").innerHTML = options
    .map((doc) => `<option value="${escapeHtml(doc)}">${escapeHtml(doc)}</option>`)
    .join("");
}

function renderDocumentos() {
  document.querySelector("#documentos").innerHTML =
    protocolo.documentos.length === 0
      ? '<tr><td colspan="5">Nenhum documento anexado.</td></tr>'
      : protocolo.documentos
          .map(
            (d) => `
              <tr>
                <td>${escapeHtml(d.nome_original)}</td>
                <td>${escapeHtml(d.tipo_documento)}</td>
                <td>${escapeHtml(d.mime_type)}</td>
                <td>${Math.ceil(d.tamanho_bytes / 1024)} KB</td>
                <td><button class="button ghost" type="button" data-document-id="${d.id}" data-document-name="${escapeHtml(d.nome_original)}">Baixar</button></td>
              </tr>
            `,
          )
          .join("");
}

function renderTimeline() {
  document.querySelector("#timeline").innerHTML = timeline.length
    ? timeline
        .map(
          (item) => `
            <div class="timeline-item">
              <strong>${escapeHtml(item.status_anterior || "INICIO")} -> ${escapeHtml(item.status_novo)}</strong>
              <span class="muted">${fmtDate(item.created_at)}</span>
            </div>
          `,
        )
        .join("")
    : '<p class="muted">Ainda nao ha alteracoes de status registradas.</p>';
}

document.querySelector("#submitBtn").addEventListener("click", async () => {
  try {
    await api(`/api/protocolos/${protocoloId}/submeter`, { method: "POST" });
    showMessage("Protocolo submetido para triagem.", "ok");
    await load();
  } catch (error) {
    showMessage(error.message, "error");
  }
});

document.querySelector("#uploadForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  const tipo = encodeURIComponent(form.get("tipo_documento"));
  const body = new FormData();
  body.append("arquivo", form.get("arquivo"));
  try {
    await api(`/api/protocolos/${protocoloId}/documentos?tipo_documento=${tipo}`, { method: "POST", body });
    formElement.reset();
    showMessage("Documento anexado com seguranca.", "ok");
    await load();
  } catch (error) {
    showMessage(error.message, "error");
  }
});

document.querySelector("#documentos").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-document-id]");
  if (!button) return;
  try {
    await downloadAuthenticatedFile(
      `/api/protocolos/${protocoloId}/documentos/${button.dataset.documentId}/download`,
      button.dataset.documentName || "documento",
    );
  } catch (error) {
    showMessage(error.message, "error");
  }
});

document.querySelector("#statusForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = Object.fromEntries(new FormData(formElement));
  const payload = {
    status: form.status,
    relator_id: form.relator_id || null,
    data_inicio_aprovada: form.data_inicio_aprovada || null,
    data_termino_aprovada: form.data_termino_aprovada || null,
    data_prevista_relatorio: form.data_prevista_relatorio || null,
    parecer_liberado_ao_solicitante: form.parecer_liberado_ao_solicitante === "on",
  };
  try {
    await api(`/api/protocolos/${protocoloId}/status`, { method: "PATCH", body: JSON.stringify(payload) });
    showMessage("Status atualizado.", "ok");
    await load();
  } catch (error) {
    showMessage(error.message, "error");
  }
});

async function downloadParecerPdf() {
  try {
    await downloadAuthenticatedFile(`/api/protocolos/${protocoloId}/parecer.pdf`, "parecer.pdf");
  } catch (error) {
    showMessage(error.message, "error");
  }
}

function currentTemplate() {
  return templates.find((template) => template.tipo_formulario === protocolo.tipo_formulario);
}

function labelize(key) {
  return key
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

