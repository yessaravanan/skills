const SECRET_KEYS = /^(authorization|cookie|x-omniroute-key|api[_-]?key|token|password|secret)$/i;

export function redact(value) {
  if (value == null) return value;
  if (typeof value === "string") {
    return value
      .replace(/(bearer\s+)[^\s]+/gi, "$1[redacted]")
      .replace(/(api[_-]?key|token|password|secret)=([^&\s]+)/gi, "$1=[redacted]");
  }
  if (Array.isArray(value)) return value.map(redact);
  if (typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = SECRET_KEYS.test(key) ? "[redacted]" : redact(item);
    }
    return out;
  }
  return value;
}

export function logLine(level, message, extra) {
  const stamp = new Date().toISOString();
  const payload = extra === undefined ? "" : ` ${JSON.stringify(redact(extra))}`;
  const line = `${stamp} ${level} ${message}${payload}`;
  if (level === "error") console.error(line);
  else console.log(line);
}
