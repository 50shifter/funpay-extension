function buildExportBody(params, id, keepSecrets) {
  const out = [];
  for (let pair of params || []) {
    const isSecrets = /^secrets=/.test(pair);
    if (isSecrets && !keepSecrets) pair = "secrets=";
    out.push(pair);
    if (isSecrets) out.push("auto_delivery=on");
  }
  return out.join("&") + `&location=&deleted=&active=on&node_id=${id?.part ?? ""}`;
}
function safeFileName(text, fallback = "lots") {
  const clean = String(text ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
  return `${/^_*$/.test(clean) ? fallback : clean}.json`;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = { buildExportBody, safeFileName };
}
