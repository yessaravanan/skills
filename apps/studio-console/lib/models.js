const MOE_PATTERNS = [
  /gpt-oss/i,
  /\bA\d+B\b/i,
  /mixtral/i,
  /\bmoe\b/i,
  /deepseek-v[23]/i,
  /qwen[\w.-]*moe/i,
  /llama-?4/i,
  /scout|maverick/i,
];

const DENSE_PATTERNS = [
  /llama-?3/i,
  /llama-?2/i,
  /mistral(?!.*mixtral)/i,
  /gemma/i,
  /\bphi-?\d/i,
  /qwen2(\.5)?(?!.*moe)/i,
  /command-r/i,
];

export function normalizeArch(value) {
  const text = String(value || "").trim().toLowerCase();
  if (text === "moe" || text === "mixture-of-experts") return "moe";
  if (text === "dense") return "dense";
  if (text === "unknown") return "unknown";
  return null;
}

export function labelArchitecture(model, archMap = {}) {
  const keys = [model?.id, model?.identifier, model?.model, model?.name]
    .filter(Boolean)
    .map((item) => String(item));
  for (const key of keys) {
    const mapped = normalizeArch(archMap[key] || archMap[key.toLowerCase()]);
    if (mapped) return mapped;
  }
  const haystack = keys.join(" ");
  if (MOE_PATTERNS.some((pattern) => pattern.test(haystack))) return "moe";
  if (DENSE_PATTERNS.some((pattern) => pattern.test(haystack))) return "dense";
  return "unknown";
}

export function architectureLabel(arch) {
  if (arch === "moe") return "MoE";
  if (arch === "dense") return "Dense";
  return "Unknown";
}

export function decorateModel(raw, source, archMap) {
  const id = String(raw.id || raw.identifier || raw.model || raw.name || "unknown");
  const name = String(raw.model || raw.name || raw.id || id);
  const state = raw.state || raw.status || (raw.loaded ? "loaded" : "not-loaded");
  const decorated = {
    id,
    name,
    source,
    type: raw.type || raw.arch || null,
    quantization: raw.quantization || raw.quant || null,
    state: state === "loaded" ? "loaded" : "not-loaded",
    maxContext: raw.max_context_length || raw.maxContext || null,
    sizeGb: raw.size_gb ?? raw.sizeGb ?? null,
  };
  decorated.architecture = labelArchitecture({ ...raw, id, name }, archMap);
  decorated.architectureLabel = architectureLabel(decorated.architecture);
  return decorated;
}
