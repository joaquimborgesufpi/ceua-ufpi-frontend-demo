import { api, demoPath } from "./api.js?v=20260618-demo";
import { bootLayout, showMessage } from "./layout.js?v=20260618-demo";

await bootLayout("novo");

const tipoSelect = document.querySelector("#tipo");
const descricao = document.querySelector("#templateDescricao");
const dynamicFields = document.querySelector("#dynamicFields");
const documentosObrigatorios = document.querySelector("#documentosObrigatorios");
let templates = [];

try {
  templates = await api("/api/protocolos/formularios/templates");
  renderTipoOptions();
  renderTemplate();
} catch (error) {
  showMessage(error.message, "error");
}

tipoSelect.addEventListener("change", renderTemplate);

function renderTipoOptions() {
  tipoSelect.innerHTML = templates.length
    ? templates.map((template) => `<option value="${template.tipo_formulario}">${escapeHtml(template.nome)}</option>`).join("")
    : '<option value="">Nenhum formulario CEUA disponivel</option>';
  tipoSelect.disabled = !templates.length;
}

function renderTemplate() {
  const template = currentTemplate();
  if (!template) {
    descricao.textContent = "";
    dynamicFields.innerHTML = "";
    documentosObrigatorios.innerHTML = "";
    return;
  }
  descricao.textContent = template.descricao || "";
  renderDocumentos(template);
  const grouped = template.campos
    .slice()
    .sort((a, b) => a.ordem - b.ordem)
    .reduce((acc, campo) => {
      const secao = campo.secao || "Dados do formulario";
      acc[secao] = acc[secao] || [];
      acc[secao].push(campo);
      return acc;
    }, {});
  dynamicFields.innerHTML = Object.entries(grouped)
    .map(([secao, campos]) => `
      <section class="form-section">
        <h2>${escapeHtml(secao)}</h2>
        <div class="template-grid">
          ${campos.map(renderCampo).join("")}
        </div>
      </section>
    `)
    .join("");
}

function renderDocumentos(template) {
  const docs = template.regras_json?.documentos_obrigatorios || [];
  documentosObrigatorios.innerHTML = `
    <h2>Documentos obrigatorios</h2>
    <div class="tag-list">
      ${docs.map((doc) => `<span class="tag">${escapeHtml(doc)}</span>`).join("") || '<span class="muted">Nenhum documento obrigatorio configurado.</span>'}
    </div>
  `;
}

function renderCampo(campo) {
  const id = `campo-${campo.chave}`;
  const required = campo.obrigatorio ? "required" : "";
  const label = `${escapeHtml(campo.rotulo)}${campo.obrigatorio ? " *" : ""}`;
  const fieldClass = campoLargo(campo) ? "field field-wide" : "field";
  if (campo.tipo_campo === "textarea") {
    return `<div class="${fieldClass}"><label for="${id}">${label}</label><textarea id="${id}" name="${campo.chave}" ${required}></textarea></div>`;
  }
  if (campo.tipo_campo === "select") {
    const options = campo.opcoes_json?.opcoes || [];
    return `
      <div class="${fieldClass}">
        <label for="${id}">${label}</label>
        <select id="${id}" name="${campo.chave}" ${required}>
          <option value="">Selecione</option>
          ${options.map((option) => `<option value="${escapeHtml(option)}">${escapeHtml(option)}</option>`).join("")}
        </select>
      </div>
    `;
  }
  const type = ["date", "number"].includes(campo.tipo_campo) ? campo.tipo_campo : "text";
  const min = type === "number" ? 'min="0"' : "";
  return `<div class="${fieldClass}"><label for="${id}">${label}</label><input id="${id}" name="${campo.chave}" type="${type}" ${min} ${required} /></div>`;
}

function campoLargo(campo) {
  const chavesLongas = [
    "objetivos",
    "justificativa_uso_animais",
    "relevancia",
    "relatorio_resumo",
    "relatorio_resultados",
    "relatorio_animais_utilizados",
    "relatorio_intercorrencias",
    "justificativa_prorrogacao",
    "descricao_alteracao",
    "justificativa_alteracao",
    "descricao_especime",
  ];
  return campo.tipo_campo === "textarea" || chavesLongas.includes(campo.chave);
}

document.querySelector("#formProtocolo").addEventListener("submit", async (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = Object.fromEntries(new FormData(formElement));
  const template = currentTemplate();
  if (!template) {
    showMessage("Selecione um formulario CEUA valido.", "error");
    return;
  }
  const respostas = {};
  for (const campo of template.campos) {
    respostas[campo.chave] = form[campo.chave] || null;
  }
  const payload = {
    titulo_atividade: form.titulo_atividade,
    tipo_formulario: form.tipo_formulario,
    comite_destino: "CEUA",
    data_inicio: form.data_inicio || null,
    data_termino: form.data_termino || null,
    respostas,
  };
  try {
    const protocolo = await api("/api/protocolos", { method: "POST", body: JSON.stringify(payload) });
    location.href = demoPath(`pages/protocolos/detalhe.html?id=${protocolo.id}`);
  } catch (error) {
    showMessage(error.message, "error");
  }
});

function currentTemplate() {
  return templates.find((template) => template.tipo_formulario === tipoSelect.value);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

