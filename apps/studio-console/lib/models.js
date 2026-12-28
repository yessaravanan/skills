export const DEFAULT_ARCH_MAP = {
  "gpt-oss-20b": "moe",
  "gemma-4-26b-a4b": "moe",
  "nemotron-labs-cascade-3-30b-a3b": "moe",
  "gemma-4-e2b": "dense",
  "gemma-4-e4b": "dense",
  "qwen3.5-9b": "dense",
  "muse-glimmer-1.5-30b-mlx": "dense",
  "inkling-2-mini-mlx": "moe",
  "glm-ocr": "dense",
  "text-embedding-nomic-embed-text-v1.5": "dense",
};

const KNOWN_LMSTUDIO_ARCH = {
  muse_glimmer: "dense",
  inkling2_loop: "moe",
  glm_ocr: "dense",
  "nomic-bert": "dense",
};

const MOE_PATTERNS = [
  /gpt-oss/i,
  /\bA\d+B\b/i,
  /mixtral/i,
  /\bmoe\b/i,
  /deepseek-v[23]/i,
  /qwen[\w.-]*moe/i,
  /llama-?4/i,
];

const DENSE_PATTERNS = [
  /llama-?3(?:\.\d+)?-\d+b/i,
  /llama-?2-\d+b/i,
  /qwen2\.5-\d+b(?!.*moe)/i,
  /qwen3\.5-9b/i,
  /gemma-4-e[24]b/i,
];

export function normalizeArch(value) {
  const text = String(value || "").trim().toLowerCase();
  if (text === "moe" || text === "mixture-of-experts") return "moe";
  if (text === "dense") return "dense";
  if (text === "unknown") return "unknown";
  return null;
}

function lookupMap(archMap, key) {
  if (!key) return null;
  return normalizeArch(archMap[key] || archMap[String(key).toLowerCase()]);
}

export function labelArchitecture(model, archMap = {}) {
  const merged = { ...DEFAULT_ARCH_MAP, ...archMap };
  const keys = [model?.id, model?.identifier, model?.model, model?.name]
    .filter(Boolean)
    .map((item) => String(item));
  for (const key of keys) {
    const mapped = lookupMap(merged, key);
    if (mapped) return mapped;
    const stem = key.split("/").pop();
    const stemMapped = lookupMap(merged, stem);
    if (stemMapped) return stemMapped;
  }
  const arch = String(model?.arch || "").trim().toLowerCase();
  if (KNOWN_LMSTUDIO_ARCH[arch]) return KNOWN_LMSTUDIO_ARCH[arch];
  const haystack = keys.join(" ");
  if (MOE_PATTERNS.some((pattern) => pattern.test(haystack))) return "moe";
  if (DENSE_PATTERNS.some((pattern) => pattern.test(haystack))) return "dense";
  return "unknown";
}

export function isEmbeddingModel(model) {
  const type = String(model?.type || "").trim().toLowerCase();
  const id = String(model?.id || model?.name || "").trim().toLowerCase();
  const stem = id.split("/").pop();
  return type === "embeddings" || type === "embedding" || id.startsWith("text-embedding") || stem.startsWith("text-embedding");
}

export function architectureLabel(arch) {
  if (arch === "moe") return "MoE";
  if (arch === "dense") return "Dense";
  return "Unknown";
}

const FAMILY_PATTERNS = [
  ["gpt-oss", /(?:^|[^a-z0-9])gpt[-_ ]?oss(?:$|[^a-z])/i],
  ["gemma", /(?:^|[^a-z0-9])gemma(?:$|[^a-z])/i],
  ["qwen", /(?:^|[^a-z0-9])qwen/i],
  ["nemotron", /(?:^|[^a-z0-9])nemotron/i],
  ["mistral", /(?:^|[^a-z0-9])(?:mistral|mixtral)/i],
  ["inkling", /(?:^|[^a-z0-9])inkling/i],
];

export function modelFamily(id = "", name = "") {
  const haystack = `${id || ""} ${name || ""}`;
  for (const [family, pattern] of FAMILY_PATTERNS) {
    if (pattern.test(haystack)) return family;
  }
  return null;
}

export function decorateModel(raw, source, archMap, { listedAsLoaded = false } = {}) {
  const id = String(raw.id || raw.identifier || raw.model || raw.name || "unknown");
  const name = String(raw.model || raw.name || raw.id || id);
  const explicit = raw.state || raw.status;
  const loaded = explicit ? explicit === "loaded" : Boolean(raw.loaded) || listedAsLoaded;
  const decorated = {
    id,
    name,
    source,
    type: raw.type || raw.arch || null,
    quantization: raw.quantization || raw.quant || null,
    state: loaded ? "loaded" : "not-loaded",
    maxContext: raw.max_context_length || raw.maxContext || null,
    sizeGb: raw.size_gb ?? raw.sizeGb ?? null,
  };
  decorated.architecture = labelArchitecture({ ...raw, id, name }, archMap);
  decorated.architectureLabel = architectureLabel(decorated.architecture);
  decorated.family = modelFamily(id, name);
  decorated.embedding = isEmbeddingModel({ ...raw, id, name, type: decorated.type });
  return decorated;
}
