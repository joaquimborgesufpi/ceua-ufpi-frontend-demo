import { api } from "./api.js?v=20260618-demo";
import { bootLayout, showMessage } from "./layout.js?v=20260618-demo";

await bootLayout("auditoria");
document.querySelector("#refreshBtn").addEventListener("click", load);
await load();

async function load() {
  try {
    const logs = await api("/api/auditoria/logs?limit=100");
    document.querySelector("#logs").innerHTML =
      logs.length === 0
        ? '<tr><td colspan="5">Nenhum log encontrado.</td></tr>'
        : logs
            .map(
              (log) => `
                <tr>
                  <td>${new Date(log.created_at).toLocaleString("pt-BR")}</td>
                  <td><strong>${log.acao}</strong></td>
                  <td>${log.usuario_id || "-"}</td>
                  <td>${log.ip_address || "-"}</td>
                  <td><code>${JSON.stringify(log.contexto_json)}</code></td>
                </tr>
              `,
            )
            .join("");
  } catch (error) {
    showMessage(error.message, "error");
  }
}

