const TOKEN_KEY = "ceua_demo_token";
const STATE_KEY = "ceua_demo_state_v2";
const DEFAULT_TOKEN = "demo-token";
const DEMO_PASSWORD = "Demo@123456";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export function demoPath(target = "") {
  const cleanTarget = String(target).replace(/^\/+/, "");
  const parts = location.pathname.replace(/\\/g, "/").split("/").filter(Boolean);
  const pagesIndex = parts.indexOf("pages");
  const depth = pagesIndex === -1 ? 0 : parts.length - pagesIndex - 1;
  return `${"../".repeat(depth)}${cleanTarget}`;
}

export async function logoutSession() {
  clearToken();
}

export async function api(path, options = {}) {
  ensureAuth();
  const state = getState();
  const normalized = normalizePath(path);
  const method = String(options.method || "GET").toUpperCase();
  const url = new URL(`https://demo.local${normalized}`);
  const body = parseBody(options.body, options.headers);

  if (method === "GET" && url.pathname === "/api/auth/me") {
    return clone(currentUserEntity(state));
  }

  if (method === "POST" && url.pathname === "/api/auth/login") {
    const username = body.get ? body.get("username") : body.username;
    const password = body.get ? body.get("password") : body.password;
    const targetUser = state.users.find((item) => item.email.toLowerCase() === String(username || "").toLowerCase());
    if (!targetUser || targetUser.demo_password !== String(password || "")) {
      throw new Error("Credenciais demonstrativas invalidas. Consulte o arquivo de acessos do demo.");
    }
    state.currentUserId = targetUser.id;
    saveState(state);
    setToken(DEFAULT_TOKEN);
    return { access_token: DEFAULT_TOKEN };
  }

  if (method === "POST" && url.pathname === "/api/auth/register") {
    const user = createUser(state, {
      nome: body.nome || "Novo solicitante demo",
      email: body.email || `solicitante.demo.${Date.now()}@ufpi.edu.br`,
      siape_matricula: body.siape_matricula || null,
      perfis: ["ESTUDANTE_PESQUISADOR"],
      cadastro_validado: false,
      status_acesso: "PENDENTE_VALIDACAO",
      demo_password: DEMO_PASSWORD,
    });
    pushAudit(state, "USUARIO_REGISTRADO_DEMO", { usuario_id: user.id, email: user.email });
    saveState(state);
    return clone(user);
  }

  if (method === "POST" && url.pathname === "/api/auth/request-reactivation") {
    const user = currentUserEntity(state);
    user.reativacao_solicitada_em = isoNow();
    pushAudit(state, "REATIVACAO_SOLICITADA_DEMO", { usuario_id: user.id });
    saveState(state);
    return { detail: "Solicitacao registrada no ambiente demonstrativo." };
  }

  if (method === "POST" && url.pathname === "/api/auth/change-password") {
    pushAudit(state, "SENHA_ALTERADA_DEMO", { usuario_id: currentUserEntity(state).id });
    saveState(state);
    return { detail: "Senha alterada no modo demonstrativo." };
  }

  if (method === "GET" && url.pathname === "/api/protocolos/formularios/templates") {
    return clone(state.templates);
  }

  if (method === "GET" && url.pathname === "/api/protocolos/relatores") {
    return clone(
      activeUsers(state).filter((item) => item.perfis.includes("MEMBRO_CEUA")).map(stripUserSummary),
    );
  }

  if (method === "GET" && url.pathname === "/api/protocolos") {
    const result = listProtocols(state, url.searchParams);
    return clone(result);
  }

  if (method === "POST" && url.pathname === "/api/protocolos") {
    const protocolo = createProtocol(state, body);
    saveState(state);
    return clone(protocolo);
  }

  if (url.pathname.startsWith("/api/protocolos/")) {
    return handleProtocolRoutes(state, url, method, body);
  }

  if (method === "GET" && url.pathname === "/api/julgamentos/minhas-atribuicoes") {
    const user = currentUserEntity(state);
    const items = state.protocols.filter(
      (item) => item.relator_designado_id === user.id || user.perfis.includes("ADMIN"),
    );
    return clone(items);
  }

  if (method === "GET" && /^\/api\/julgamentos\/protocolo\/[^/]+$/.test(url.pathname)) {
    const protocoloId = url.pathname.split("/").pop();
    return clone(state.reviews.filter((item) => item.protocolo_id === protocoloId));
  }

  if (method === "POST" && url.pathname === "/api/julgamentos") {
    const review = createReview(state, body);
    saveState(state);
    return clone(review);
  }

  if (url.pathname.startsWith("/api/usuarios")) {
    return handleUserRoutes(state, url, method, body);
  }

  if (method === "GET" && url.pathname === "/api/auditoria/logs") {
    const limit = Number(url.searchParams.get("limit") || 100);
    return clone(state.auditLogs.slice(0, limit));
  }

  throw new Error(`Rota demo nao implementada: ${method} ${url.pathname}`);
}

export async function apiBlob(path) {
  ensureAuth();
  const state = getState();
  const normalized = normalizePath(path);
  const url = new URL(`https://demo.local${normalized}`);

  if (/\/api\/protocolos\/[^/]+\/documentos\/[^/]+\/download$/.test(url.pathname)) {
    return {
      blob: pdfBlob("Documento demonstrativo CEUA"),
      filename: "documento-demo.pdf",
    };
  }

  if (/\/api\/protocolos\/[^/]+\/parecer\.pdf$/.test(url.pathname)) {
    return {
      blob: pdfBlob("Parecer demonstrativo CEUA"),
      filename: "parecer-demo.pdf",
    };
  }

  if (/\/api\/julgamentos\/[^/]+\/pdf$/.test(url.pathname)) {
    return {
      blob: pdfBlob("Parecer do relator - ambiente demonstrativo"),
      filename: "parecer-relator-demo.pdf",
    };
  }

  return {
    blob: pdfBlob("Arquivo demonstrativo CEUA"),
    filename: "arquivo-demo.pdf",
  };
}

export async function downloadAuthenticatedFile(path, fallbackName) {
  const { blob, filename } = await apiBlob(path);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename || fallbackName || "download-demo.pdf";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function currentUser() {
  ensureAuth();
  return clone(currentUserFromState(getState()));
}

export function requireAuth() {
  ensureAuth();
}

function ensureAuth() {
  if (!getToken()) {
    setToken(DEFAULT_TOKEN);
  }
  const state = getState();
  if (!state.currentUserId || !state.users.some((item) => item.id === state.currentUserId)) {
    state.currentUserId = state.users[0].id;
    saveState(state);
  }
}

function handleProtocolRoutes(state, url, method, body) {
  const segments = url.pathname.split("/").filter(Boolean);
  const protocoloId = segments[2];
  const protocolo = state.protocols.find((item) => item.id === protocoloId);
  if (!protocolo) throw new Error("Protocolo demo nao encontrado");

  if (method === "GET" && segments.length === 3) return clone(protocolo);
  if (method === "GET" && segments[3] === "respostas") return clone(protocolo.respostas || {});
  if (method === "GET" && segments[3] === "timeline") return clone(protocolo.timeline || []);
  if (method === "GET" && segments[3] === "documentos-obrigatorios") {
    const required = requiredDocuments(state, protocolo.tipo_formulario);
    const sent = new Set((protocolo.documentos || []).map((item) => normalizeDocName(item.tipo_documento)));
    return clone(required.map((item) => ({ nome: item, enviado: sent.has(normalizeDocName(item)) })));
  }
  if (method === "POST" && segments[3] === "submeter") {
    updateProtocolStatus(state, protocolo, "SUBMETIDO");
    protocolo.data_submissao = isoNow();
    pushAudit(state, "PROTOCOLO_SUBMETIDO_DEMO", { protocolo_id: protocolo.id });
    saveState(state);
    return clone(protocolo);
  }
  if (method === "POST" && segments[3] === "documentos") {
    const tipoDocumento = url.searchParams.get("tipo_documento") || "Documento complementar";
    protocolo.documentos.unshift({
      id: uid("doc"),
      nome_original: "arquivo-demo.pdf",
      tipo_documento: decodeURIComponent(tipoDocumento),
      mime_type: "application/pdf",
      tamanho_bytes: 2048,
      created_at: isoNow(),
    });
    pushAudit(state, "DOCUMENTO_ANEXADO_DEMO", { protocolo_id: protocolo.id, tipo_documento: tipoDocumento });
    saveState(state);
    return clone(protocolo.documentos[0]);
  }
  if (method === "PATCH" && segments[3] === "status") {
    const previous = protocolo.status;
    updateProtocolStatus(state, protocolo, body.status || protocolo.status);
    protocolo.data_inicio_aprovada = body.data_inicio_aprovada || protocolo.data_inicio_aprovada;
    protocolo.data_termino_aprovada = body.data_termino_aprovada || protocolo.data_termino_aprovada;
    protocolo.data_prevista_relatorio = body.data_prevista_relatorio || protocolo.data_prevista_relatorio;
    protocolo.parecer_liberado_ao_solicitante = Boolean(body.parecer_liberado_ao_solicitante);
    if (body.relator_id) {
      protocolo.relator_designado_id = body.relator_id;
      protocolo.relator_designado_nome =
        state.users.find((item) => item.id === body.relator_id)?.nome || "Relator demo";
      protocolo.data_distribuicao = protocolo.data_distribuicao || isoNow();
    }
    pushTimeline(protocolo, previous, protocolo.status);
    pushAudit(state, "STATUS_PROTOCOLO_ALTERADO_DEMO", { protocolo_id: protocolo.id, status: protocolo.status });
    saveState(state);
    return clone(protocolo);
  }

  throw new Error(`Rota demo de protocolo nao implementada: ${method} ${url.pathname}`);
}

function handleUserRoutes(state, url, method, body) {
  if (method === "GET" && url.pathname === "/api/usuarios/consulta") {
    return clone(listUsers(state, url.searchParams, false));
  }
  if (method === "GET" && url.pathname === "/api/usuarios") {
    return clone(listUsers(state, url.searchParams, true));
  }
  if (method === "POST" && url.pathname === "/api/usuarios") {
    const user = createUser(state, {
      nome: body.nome,
      email: body.email,
      siape_matricula: body.siape_matricula || null,
      funcao: body.funcao || null,
      campus_centro: body.campus_centro || null,
      curso_departamento: body.curso_departamento || null,
      perfis: body.perfis?.length ? body.perfis : ["ESTUDANTE_PESQUISADOR"],
      cadastro_validado: true,
      status_acesso: "ATIVO",
      demo_password: DEMO_PASSWORD,
    });
    pushAudit(state, "USUARIO_CRIADO_DEMO", { usuario_id: user.id, email: user.email });
    saveState(state);
    return clone(user);
  }
  if (method === "POST" && url.pathname === "/api/usuarios/lote/validar") {
    const ids = body.usuario_ids || [];
    const updated = activeUsers(state)
      .filter((item) => ids.includes(item.id))
      .map((item) => {
        item.cadastro_validado = true;
        item.status_acesso = "ATIVO";
        item.cadastro_validado_em = isoNow();
        return item;
      });
    pushAudit(state, "USUARIOS_VALIDADOS_EM_LOTE_DEMO", { usuario_ids: ids });
    saveState(state);
    return clone(updated);
  }

  const segments = url.pathname.split("/").filter(Boolean);
  const userId = segments[2];
  const user = state.users.find((item) => item.id === userId && !item.deleted_at);
  if (!user) throw new Error("Usuario demo nao encontrado");

  if (method === "GET" && segments[3] === "protocolos") {
    return clone(listUserProtocols(state, userId, url.searchParams));
  }
  if (method === "PATCH" && segments.length === 3) {
    Object.assign(user, {
      nome: body.nome ?? user.nome,
      siape_matricula: body.siape_matricula ?? user.siape_matricula,
      funcao: body.funcao ?? user.funcao,
      campus_centro: body.campus_centro ?? user.campus_centro,
      curso_departamento: body.curso_departamento ?? user.curso_departamento,
      cadastro_validado: body.cadastro_validado ?? user.cadastro_validado,
      status_acesso: body.status_acesso ?? user.status_acesso,
      acesso_expira_em: body.acesso_expira_em ?? user.acesso_expira_em,
      motivo_expiracao: body.motivo_expiracao ?? user.motivo_expiracao,
      perfis: body.perfis?.length ? body.perfis : user.perfis,
    });
    pushAudit(state, "USUARIO_ATUALIZADO_DEMO", { usuario_id: user.id });
    saveState(state);
    return clone(user);
  }
  if (method === "DELETE" && segments.length === 3) {
    user.deleted_at = isoNow();
    pushAudit(state, "USUARIO_DESATIVADO_DEMO", { usuario_id: user.id });
    saveState(state);
    return clone(user);
  }
  if (method === "POST" && segments[3] === "reset-password") {
    pushAudit(state, "SENHA_RESETADA_DEMO", { usuario_id: user.id });
    saveState(state);
    return clone(user);
  }

  throw new Error(`Rota demo de usuario nao implementada: ${method} ${url.pathname}`);
}

function listProtocols(state, searchParams) {
  let items = visibleProtocols(state);
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const status = searchParams.get("status");
  const tipo = searchParams.get("tipo");
  const relatorId = searchParams.get("relator_id");
  const somenteTriagem = searchParams.get("somente_triagem") === "true";
  const page = Number(searchParams.get("page") || 1);
  const pageSize = Number(searchParams.get("page_size") || 25);

  if (search) {
    items = items.filter((item) =>
      `${item.titulo_atividade} ${item.numero_protocolo || ""}`.toLowerCase().includes(search),
    );
  }
  if (status) items = items.filter((item) => item.status === status);
  if (tipo) items = items.filter((item) => item.tipo_formulario === tipo);
  if (relatorId) items = items.filter((item) => item.relator_designado_id === relatorId);
  if (somenteTriagem) items = items.filter((item) => item.status === "EM_TRIAGEM");

  items = items.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const total = items.length;
  const paged = paginate(items, page, pageSize);
  return {
    items: paged.items.map(clone),
    total,
    page,
    page_size: pageSize,
    pages: paged.pages,
  };
}

function listUsers(state, searchParams, adminMode) {
  let items = activeUsers(state);
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const perfil = searchParams.get("perfil");
  const statusAcesso = searchParams.get("status_acesso");
  const cadastroValidado = searchParams.get("cadastro_validado");
  const reativacaoPendente = searchParams.get("reativacao_pendente");
  const page = Number(searchParams.get("page") || 1);
  const pageSize = Number(searchParams.get("page_size") || 25);

  if (search) {
    items = items.filter((item) =>
      `${item.nome} ${item.email} ${item.siape_matricula || ""}`.toLowerCase().includes(search),
    );
  }
  if (perfil) items = items.filter((item) => item.perfis.includes(perfil));
  if (adminMode && statusAcesso) items = items.filter((item) => item.status_acesso === statusAcesso);
  if (adminMode && cadastroValidado) items = items.filter((item) => String(item.cadastro_validado) === cadastroValidado);
  if (adminMode && reativacaoPendente) {
    items = items.filter((item) => String(Boolean(item.reativacao_solicitada_em)) === reativacaoPendente);
  }

  items = items
    .map((item) => enrichUser(state, item))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const total = items.length;
  const paged = paginate(items, page, pageSize);
  return {
    items: paged.items.map(clone),
    total,
    page,
    page_size: pageSize,
    pages: paged.pages,
  };
}

function listUserProtocols(state, userId, searchParams) {
  let items = state.protocols.filter((item) => item.responsavel_id === userId);
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const status = searchParams.get("status");
  const page = Number(searchParams.get("page") || 1);
  const pageSize = Number(searchParams.get("page_size") || 10);
  if (search) {
    items = items.filter((item) =>
      `${item.titulo_atividade} ${item.numero_protocolo || ""}`.toLowerCase().includes(search),
    );
  }
  if (status) items = items.filter((item) => item.status === status);
  items = items.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const total = items.length;
  const paged = paginate(items, page, pageSize);
  return {
    items: paged.items.map(clone),
    total,
    page,
    page_size: pageSize,
    pages: paged.pages,
  };
}

function createProtocol(state, payload) {
  const user = currentUserEntity(state);
  const template = state.templates.find((item) => item.tipo_formulario === payload.tipo_formulario) || state.templates[0];
  const animals = payload.respostas?.animal_especie
    ? [
        {
          id: uid("animal"),
          especie: payload.respostas.animal_especie,
          linhagem: payload.respostas.animal_linhagem || null,
          idade: null,
          peso_aproximado: null,
          quantidade_machos: Number(payload.respostas.quantidade_machos || 0),
          quantidade_femeas: Number(payload.respostas.quantidade_femeas || 0),
          procedencia: payload.respostas.animal_procedencia || null,
          metodos_captura: payload.respostas.metodos_captura || null,
        },
      ]
    : [];
  const protocolo = {
    id: uid("protocolo"),
    numero_protocolo: null,
    titulo_atividade: payload.titulo_atividade,
    responsavel_id: user.id,
    responsavel_nome: user.nome,
    parent_protocolo_id: null,
    relator_designado_id: null,
    relator_designado_nome: null,
    tipo_formulario: payload.tipo_formulario,
    comite_destino: "CEUA",
    status: "RASCUNHO",
    data_inicio: payload.data_inicio,
    data_termino: payload.data_termino,
    data_inicio_solicitada: payload.data_inicio,
    data_termino_solicitada: payload.data_termino,
    data_inicio_aprovada: null,
    data_termino_aprovada: null,
    data_submissao: null,
    data_distribuicao: null,
    data_parecer: null,
    data_prevista_relatorio: null,
    parecer_liberado_ao_solicitante: false,
    detalhes: {
      financiamento: payload.respostas?.financiamento || null,
      objetivos: payload.respostas?.objetivos || null,
      justificativa_uso_animais: payload.respostas?.justificativa_uso_animais || null,
      relevancia: payload.respostas?.relevancia || null,
      grau_invasividade: payload.respostas?.grau_invasividade || null,
      dados_especificos: payload.respostas || {},
    },
    animais,
    equipe: [],
    documentos: [],
    respostas: payload.respostas || {},
    timeline: [],
    created_at: isoNow(),
  };
  state.protocols.unshift(protocolo);
  pushAudit(state, "PROTOCOLO_CRIADO_DEMO", { protocolo_id: protocolo.id, tipo_formulario: template.tipo_formulario });
  return protocolo;
}

function createReview(state, payload) {
  const protocolo = state.protocols.find((item) => item.id === payload.protocolo_id);
  if (!protocolo) throw new Error("Protocolo do parecer nao encontrado");
  const review = {
    id: uid("parecer"),
    protocolo_id: protocolo.id,
    tipo_ata: payload.tipo_ata,
    data_ata: payload.data_ata,
    status_julgamento: payload.status_julgamento,
    parecer_textual: payload.parecer_textual,
    created_at: isoNow(),
  };
  state.reviews.unshift(review);
  const previous = protocolo.status;
  protocolo.status = payload.status_julgamento === "COM_PENDENCIA" ? "COM_PENDENCIA" : "CONCLUIDO";
  protocolo.data_parecer = isoNow();
  protocolo.parecer_liberado_ao_solicitante = payload.status_julgamento !== "COM_PENDENCIA";
  pushTimeline(protocolo, previous, protocolo.status);
  pushAudit(state, "PARECER_EMITIDO_DEMO", { protocolo_id: protocolo.id, parecer_id: review.id });
  return review;
}

function updateProtocolStatus(state, protocolo, status) {
  const previous = protocolo.status;
  protocolo.status = status;
  if (status === "EM_TRIAGEM" && !protocolo.numero_protocolo) {
    protocolo.numero_protocolo = `CEUA-DEMO-${String(state.protocols.length).padStart(3, "0")}`;
  }
  if (status === "DISTRIBUIDO") {
    protocolo.data_distribuicao = protocolo.data_distribuicao || isoNow();
  }
  if (status === "CONCLUIDO") {
    protocolo.data_parecer = protocolo.data_parecer || isoNow();
  }
  if (previous !== status) {
    pushTimeline(protocolo, previous, status);
  }
}

function enrichUser(state, user) {
  const protocols = state.protocols
    .filter((item) => item.responsavel_id === user.id)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return {
    ...user,
    total_protocolos: protocols.length,
    protocolos_recentes: protocols.slice(0, 3).map((item) => ({
      id: item.id,
      numero_protocolo: item.numero_protocolo,
      titulo_atividade: item.titulo_atividade,
      tipo_formulario: item.tipo_formulario,
      status: item.status,
      data_submissao: item.data_submissao,
    })),
  };
}

function activeUsers(state) {
  return state.users.filter((item) => !item.deleted_at);
}

function visibleProtocols(state) {
  return state.protocols.map((item) => ({
    ...item,
    responsavel_nome: state.users.find((user) => user.id === item.responsavel_id)?.nome || item.responsavel_nome,
    relator_designado_nome:
      state.users.find((user) => user.id === item.relator_designado_id)?.nome || item.relator_designado_nome,
  }));
}

function currentUserEntity(state) {
  return currentUserFromState(state);
}

function currentUserFromState(state) {
  return state.users.find((item) => item.id === state.currentUserId) || state.users[0];
}

function stripUserSummary(user) {
  return {
    id: user.id,
    nome: user.nome,
    email: user.email,
    perfis: user.perfis,
  };
}

function requiredDocuments(state, tipoFormulario) {
  return state.templates.find((item) => item.tipo_formulario === tipoFormulario)?.regras_json?.documentos_obrigatorios || [];
}

function pushTimeline(protocolo, previous, next) {
  protocolo.timeline = protocolo.timeline || [];
  protocolo.timeline.push({
    status_anterior: previous,
    status_novo: next,
    created_at: isoNow(),
  });
}

function pushAudit(state, acao, contexto) {
  state.auditLogs.unshift({
    id: uid("audit"),
    created_at: isoNow(),
    acao,
    usuario_id: currentUserFromState(state)?.id || null,
    ip_address: "demo.local",
    contexto_json: contexto,
  });
}

function createUser(state, payload) {
  const user = {
    id: uid("user"),
    nome: payload.nome,
    email: payload.email,
    siape_matricula: payload.siape_matricula || null,
    funcao: payload.funcao || "Usuario demonstrativo",
    campus_centro: payload.campus_centro || "CAFS/UFPI",
    curso_departamento: payload.curso_departamento || "CEUA",
    perfis: payload.perfis || ["ESTUDANTE_PESQUISADOR"],
    cadastro_validado: payload.cadastro_validado ?? true,
    cadastro_validado_em: payload.cadastro_validado === false ? null : isoNow(),
    status_acesso: payload.status_acesso || "ATIVO",
    acesso_expira_em: payload.acesso_expira_em || null,
    motivo_expiracao: payload.motivo_expiracao || null,
      reativacao_solicitada_em: null,
      deleted_at: null,
      demo_password: payload.demo_password || DEMO_PASSWORD,
    };
  state.users.unshift(user);
  return user;
}

function getState() {
  const raw = localStorage.getItem(STATE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {
      localStorage.removeItem(STATE_KEY);
    }
  }
  const state = buildSeedState();
  saveState(state);
  return state;
}

function saveState(state) {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

function buildSeedState() {
  const now = new Date();
  const adminId = uid("user");
  const relatorId = uid("user");
  const secretariaId = uid("user");
  const solicitanteId = uid("user");
  const solicitante2Id = uid("user");

  const users = [
    {
      id: adminId,
      nome: "Dra. Helena Ribeiro",
      email: "admin.demo@ufpi.edu.br",
      siape_matricula: "100200",
      funcao: "Coordenacao CEUA",
      campus_centro: "CAFS/UFPI",
      curso_departamento: "CEUA",
      perfis: ["ADMIN", "SECRETARIA", "MEMBRO_CEUA"],
      cadastro_validado: true,
      cadastro_validado_em: isoNow(),
      status_acesso: "ATIVO",
      acesso_expira_em: null,
      motivo_expiracao: null,
      reativacao_solicitada_em: null,
      deleted_at: null,
      demo_password: DEMO_PASSWORD,
    },
    {
      id: relatorId,
      nome: "Prof. Marcos Relator",
      email: "relator.demo@ufpi.edu.br",
      siape_matricula: "200300",
      funcao: "Docente",
      campus_centro: "CAFS/UFPI",
      curso_departamento: "Medicina Veterinaria",
      perfis: ["MEMBRO_CEUA"],
      cadastro_validado: true,
      cadastro_validado_em: isoNow(),
      status_acesso: "ATIVO",
      acesso_expira_em: null,
      motivo_expiracao: null,
      reativacao_solicitada_em: null,
      deleted_at: null,
      demo_password: DEMO_PASSWORD,
    },
    {
      id: secretariaId,
      nome: "Ana Secretaria",
      email: "secretaria.demo@ufpi.edu.br",
      siape_matricula: "300400",
      funcao: "Secretaria administrativa",
      campus_centro: "CAFS/UFPI",
      curso_departamento: "CEUA",
      perfis: ["SECRETARIA"],
      cadastro_validado: true,
      cadastro_validado_em: isoNow(),
      status_acesso: "ATIVO",
      acesso_expira_em: null,
      motivo_expiracao: null,
      reativacao_solicitada_em: null,
      deleted_at: null,
      demo_password: DEMO_PASSWORD,
    },
    {
      id: solicitanteId,
      nome: "Juliana Pesquisadora",
      email: "solicitante.demo@ufpi.edu.br",
      siape_matricula: "MAT-5544",
      funcao: "Pesquisadora",
      campus_centro: "CAFS/UFPI",
      curso_departamento: "Biomedicina",
      perfis: ["ESTUDANTE_PESQUISADOR"],
      cadastro_validado: true,
      cadastro_validado_em: isoNow(),
      status_acesso: "ATIVO",
      acesso_expira_em: null,
      motivo_expiracao: null,
      reativacao_solicitada_em: null,
      deleted_at: null,
      demo_password: DEMO_PASSWORD,
    },
    {
      id: solicitante2Id,
      nome: "Carlos Solicitante",
      email: "pendente.demo@ufpi.edu.br",
      siape_matricula: "MAT-7788",
      funcao: "Mestrando",
      campus_centro: "CAFS/UFPI",
      curso_departamento: "Zootecnia",
      perfis: ["ESTUDANTE_PESQUISADOR"],
      cadastro_validado: false,
      cadastro_validado_em: null,
      status_acesso: "PENDENTE_VALIDACAO",
      acesso_expira_em: null,
      motivo_expiracao: null,
      reativacao_solicitada_em: null,
      deleted_at: null,
      demo_password: DEMO_PASSWORD,
    },
  ];

  const templates = seedTemplates();
  const protocolos = [
    seedProtocol({
      id: uid("prot"),
      numero: "CEUA-DEMO-001",
      titulo: "Efeitos de dieta experimental em camundongos",
      responsavelId: solicitanteId,
      responsavelNome: "Juliana Pesquisadora",
      relatorId,
      relatorNome: "Prof. Marcos Relator",
      tipo: "PESQUISA",
      status: "DISTRIBUIDO",
      submittedAt: shiftDate(now, -8),
      distributedAt: shiftDate(now, -5),
      start: "2026-07-01",
      end: "2026-12-20",
      template: templates[0],
      extra: {
        objetivos: "Avaliar alteracoes metabolicas e comportamentais.",
        justificativa_uso_animais: "Modelo animal necessario para validacao pre-clinica.",
        relevancia: "Projeto institucional com potencial de publicacao.",
        grau_invasividade: "GI2",
        animal_especie: "Mus musculus",
        animal_linhagem: "C57BL/6",
        animal_procedencia: "Bioterio central",
        quantidade_machos: "12",
        quantidade_femeas: "12",
      },
    }),
    seedProtocol({
      id: uid("prot"),
      numero: "CEUA-DEMO-002",
      titulo: "Capacitacao pratica com modelos animais em ensino",
      responsavelId: solicitanteId,
      responsavelNome: "Juliana Pesquisadora",
      relatorId,
      relatorNome: "Prof. Marcos Relator",
      tipo: "ENSINO_EXTENSAO",
      status: "EM_TRIAGEM",
      submittedAt: shiftDate(now, -3),
      distributedAt: null,
      start: "2026-08-10",
      end: "2026-09-30",
      template: templates[1],
      extra: {
        objetivos: "Capacitar discentes em boas praticas.",
        justificativa_uso_animais: "Treinamento supervisionado previsto em disciplina.",
        relevancia: "Apoio ao ensino pratico.",
        grau_invasividade: "GI1",
        animal_especie: "Rattus norvegicus",
        quantidade_machos: "4",
        quantidade_femeas: "4",
      },
    }),
    seedProtocol({
      id: uid("prot"),
      numero: null,
      titulo: "Relatorio parcial do protocolo de pesquisa 2026",
      responsavelId: solicitante2Id,
      responsavelNome: "Carlos Solicitante",
      relatorId: null,
      relatorNome: null,
      tipo: "RELATORIO_PARCIAL",
      status: "RASCUNHO",
      submittedAt: null,
      distributedAt: null,
      start: null,
      end: null,
      template: templates[2],
      extra: {
        protocolo_original: "CEUA-DEMO-001",
        relatorio_resumo: "Resumo parcial das atividades executadas ate o momento.",
        relatorio_resultados: "Resultados preliminares positivos.",
        relatorio_animais_utilizados: "Foram utilizados 8 animais ate esta etapa.",
      },
    }),
    seedProtocol({
      id: uid("prot"),
      numero: "CEUA-DEMO-003",
      titulo: "Estudo concluido sobre bem-estar animal",
      responsavelId: solicitanteId,
      responsavelNome: "Juliana Pesquisadora",
      relatorId,
      relatorNome: "Prof. Marcos Relator",
      tipo: "PESQUISA",
      status: "CONCLUIDO",
      submittedAt: shiftDate(now, -40),
      distributedAt: shiftDate(now, -35),
      start: "2026-03-01",
      end: "2026-05-30",
      template: templates[0],
      extra: {
        objetivos: "Estudo ja finalizado para demonstracao.",
        justificativa_uso_animais: "Acompanhamento controlado em modelo animal.",
        relevancia: "Projeto finalizado com parecer emitido.",
        grau_invasividade: "GI1",
        animal_especie: "Mus musculus",
        quantidade_machos: "6",
        quantidade_femeas: "6",
      },
    }),
  ];

  const review = {
    id: uid("parecer"),
    protocolo_id: protocolos[3].id,
    tipo_ata: "ORDINARIA",
    data_ata: "2026-05-28",
    status_julgamento: "APROVADO",
    parecer_textual: "Parecer demonstrativo emitido para fins de apresentacao institucional da plataforma.",
    created_at: shiftDate(now, -30),
  };

  protocolos[3].data_parecer = shiftDate(now, -30);
  protocolos[3].parecer_liberado_ao_solicitante = true;
  protocolos[3].timeline.push({
    status_anterior: "EM_JULGAMENTO",
    status_novo: "CONCLUIDO",
    created_at: shiftDate(now, -30),
  });

  const auditLogs = [
    {
      id: uid("audit"),
      created_at: isoNow(),
      acao: "LOGIN_DEMO",
      usuario_id: adminId,
      ip_address: "demo.local",
      contexto_json: { origem: "frontend-demo" },
    },
    {
      id: uid("audit"),
      created_at: shiftDate(now, -1),
      acao: "PARECER_EMITIDO_DEMO",
      usuario_id: adminId,
      ip_address: "demo.local",
      contexto_json: { protocolo_id: protocolos[3].id, parecer_id: review.id },
    },
  ];

  return {
    currentUserId: adminId,
    users,
    templates,
    protocols: protocolos,
    reviews: [review],
    auditLogs,
  };
}

function seedProtocol({ id, numero, titulo, responsavelId, responsavelNome, relatorId, relatorNome, tipo, status, submittedAt, distributedAt, start, end, template, extra }) {
  const details = {
    financiamento: "FAPEPI / recurso institucional",
    objetivos: extra.objetivos || null,
    justificativa_uso_animais: extra.justificativa_uso_animais || null,
    relevancia: extra.relevancia || null,
    grau_invasividade: extra.grau_invasividade || null,
    dados_especificos: extra,
  };
  const respostas = {};
  for (const campo of template.campos) {
    respostas[campo.chave] = extra[campo.chave] || null;
  }
  const timeline = [];
  if (submittedAt) timeline.push({ status_anterior: "RASCUNHO", status_novo: "SUBMETIDO", created_at: submittedAt });
  if (status === "EM_TRIAGEM" || status === "DISTRIBUIDO" || status === "EM_JULGAMENTO" || status === "CONCLUIDO") {
    timeline.push({ status_anterior: "SUBMETIDO", status_novo: "EM_TRIAGEM", created_at: submittedAt || isoNow() });
  }
  if (distributedAt) timeline.push({ status_anterior: "EM_TRIAGEM", status_novo: "DISTRIBUIDO", created_at: distributedAt });
  return {
    id,
    numero_protocolo: numero,
    titulo_atividade: titulo,
    responsavel_id: responsavelId,
    responsavel_nome: responsavelNome,
    parent_protocolo_id: null,
    relator_designado_id: relatorId,
    relator_designado_nome: relatorNome,
    tipo_formulario: tipo,
    comite_destino: "CEUA",
    status,
    data_inicio: start,
    data_termino: end,
    data_inicio_solicitada: start,
    data_termino_solicitada: end,
    data_inicio_aprovada: start,
    data_termino_aprovada: end,
    data_submissao: submittedAt,
    data_distribuicao: distributedAt,
    data_parecer: null,
    data_prevista_relatorio: end,
    parecer_liberado_ao_solicitante: false,
    detalhes: details,
    animais: extra.animal_especie
      ? [
          {
            id: uid("animal"),
            especie: extra.animal_especie,
            linhagem: extra.animal_linhagem || null,
            idade: null,
            peso_aproximado: null,
            quantidade_machos: Number(extra.quantidade_machos || 0),
            quantidade_femeas: Number(extra.quantidade_femeas || 0),
            procedencia: extra.animal_procedencia || null,
            metodos_captura: extra.metodos_captura || null,
          },
        ]
      : [],
    equipe: [],
    documentos: requiredDocsFromTemplate(template).map((item) => ({
      id: uid("doc"),
      nome_original: `${slug(item)}.pdf`,
      tipo_documento: item,
      mime_type: "application/pdf",
      tamanho_bytes: 4096,
      created_at: submittedAt || isoNow(),
    })),
    respostas,
    timeline,
    created_at: submittedAt || isoNow(),
  };
}

function requiredDocsFromTemplate(template) {
  return template.regras_json?.documentos_obrigatorios || [];
}

function seedTemplates() {
  return [
    {
      id: uid("tpl"),
      nome: "Solicitacao de pesquisa",
      descricao: "Formulario Unificado de Solicitacao de Pesquisa CEUA.",
      tipo_formulario: "PESQUISA",
      regras_json: { documentos_obrigatorios: ["Projeto detalhado", "Folha de rosto"] },
      campos: [
        field("financiamento", "Financiamento", "textarea", "Identificacao", false, 1),
        field("objetivos", "Objetivos", "textarea", "Identificacao", true, 2),
        field("justificativa_uso_animais", "Justificativa do uso de animais", "textarea", "Etica animal", true, 3),
        field("relevancia", "Relevancia cientifica, didatica ou extensionista", "textarea", "Etica animal", true, 4),
        field("grau_invasividade", "Grau de invasividade", "select", "Etica animal", false, 5, ["GI1", "GI2", "GI3", "GI4"]),
        field("animal_especie", "Especie", "text", "Animais utilizados", true, 6),
        field("animal_linhagem", "Linhagem", "text", "Animais utilizados", false, 7),
        field("animal_procedencia", "Procedencia", "text", "Animais utilizados", false, 8),
        field("quantidade_machos", "Quantidade de machos", "number", "Animais utilizados", false, 9),
        field("quantidade_femeas", "Quantidade de femeas", "number", "Animais utilizados", false, 10),
      ],
    },
    {
      id: uid("tpl"),
      nome: "Ensino, cursos, eventos e extensao",
      descricao: "Formulario Unificado para ensino, cursos, eventos e extensao.",
      tipo_formulario: "ENSINO_EXTENSAO",
      regras_json: { documentos_obrigatorios: ["Resumo", "Cronograma", "Plano de ensino", "Certificados de capacitacao"] },
      campos: [
        field("financiamento", "Financiamento", "textarea", "Identificacao", false, 1),
        field("objetivos", "Objetivos da atividade", "textarea", "Atividade", true, 2),
        field("justificativa_uso_animais", "Justificativa do uso de animais", "textarea", "Etica animal", true, 3),
        field("relevancia", "Relevancia para ensino, extensao ou capacitacao", "textarea", "Atividade", true, 4),
        field("grau_invasividade", "Grau de invasividade", "select", "Etica animal", false, 5, ["GI1", "GI2", "GI3", "GI4"]),
        field("animal_especie", "Especie", "text", "Animais utilizados", true, 6),
        field("quantidade_machos", "Quantidade de machos", "number", "Animais utilizados", false, 7),
        field("quantidade_femeas", "Quantidade de femeas", "number", "Animais utilizados", false, 8),
      ],
    },
    {
      id: uid("tpl"),
      nome: "Relatorio parcial",
      descricao: "Relatorio parcial de protocolo CEUA aprovado.",
      tipo_formulario: "RELATORIO_PARCIAL",
      regras_json: { documentos_obrigatorios: ["Relatorio parcial"] },
      campos: [
        field("protocolo_original", "Protocolo original", "text", "Vinculo", true, 1),
        field("relatorio_resumo", "Resumo das atividades realizadas", "textarea", "Relatorio", true, 2),
        field("relatorio_resultados", "Resultados alcancados", "textarea", "Relatorio", true, 3),
        field("relatorio_animais_utilizados", "Animais efetivamente utilizados", "textarea", "Relatorio", true, 4),
      ],
    },
    {
      id: uid("tpl"),
      nome: "Prorrogacao",
      descricao: "Solicitacao de prorrogacao de protocolo CEUA.",
      tipo_formulario: "PRORROGACAO",
      regras_json: { documentos_obrigatorios: ["Solicitacao de prorrogacao"] },
      campos: [
        field("protocolo_original", "Protocolo original", "text", "Vinculo", true, 1),
        field("nova_data_termino", "Nova data de termino solicitada", "date", "Prorrogacao", true, 2),
        field("justificativa_prorrogacao", "Justificativa da prorrogacao", "textarea", "Prorrogacao", true, 3),
      ],
    },
  ];
}

function field(chave, rotulo, tipo_campo, secao, obrigatorio, ordem, opcoes = []) {
  return {
    id: uid("campo"),
    chave,
    rotulo,
    tipo_campo,
    secao,
    obrigatorio,
    ordem,
    opcoes_json: opcoes.length ? { opcoes } : {},
  };
}

function paginate(items, page, pageSize) {
  const total = items.length;
  const pages = total ? Math.ceil(total / pageSize) : 0;
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    pages,
  };
}

function normalizePath(path) {
  return String(path).replace(/^https?:\/\/[^/]+/i, "");
}

function parseBody(body, headers = {}) {
  if (!body) return {};
  if (body instanceof FormData) return body;
  if (body instanceof URLSearchParams) return body;
  if (typeof body === "string") {
    const contentType = Object.entries(headers).find(([key]) => key.toLowerCase() === "content-type")?.[1] || "";
    if (contentType.includes("application/json")) return JSON.parse(body);
    if (contentType.includes("application/x-www-form-urlencoded")) return new URLSearchParams(body);
    try {
      return JSON.parse(body);
    } catch {
      return {};
    }
  }
  return body;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function uid(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36).slice(-6)}`;
}

function isoNow() {
  return new Date().toISOString();
}

function shiftDate(base, days) {
  const date = new Date(base);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

function slug(value) {
  return String(value).toLowerCase().replaceAll(" ", "-");
}

function normalizeDocName(value) {
  return String(value || "").trim().toLowerCase();
}

function pdfBlob(text) {
  return new Blob([`%PDF-1.4\n% Demo CEUA\n${text}\n%%EOF`], { type: "application/pdf" });
}

