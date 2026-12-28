export function parseVmStat(text) {
  const pageMatch = /page size of (\d+) bytes/i.exec(text);
  const pageSize = pageMatch ? Number(pageMatch[1]) : 16384;
  const grab = (label) => {
    const match = new RegExp(`${label}:\\s+(\\d+)`).exec(text);
    return match ? Number(match[1]) : 0;
  };
  return {
    pageSize,
    anonymous: grab("Anonymous pages"),
    wired: grab("Pages wired down"),
    compressed: grab("Pages occupied by compressor"),
    purgeable: grab("Pages purgeable"),
    fileBacked: grab("File-backed pages"),
    free: grab("Pages free"),
    speculative: grab("Pages speculative"),
  };
}

export function memoryUsedBytes(parsed) {
  const appPages = Math.max(0, parsed.anonymous - parsed.purgeable);
  return (appPages + parsed.wired + parsed.compressed) * parsed.pageSize;
}

export function pressureLabel(level) {
  const value = Number(level);
  if (value >= 4) return "critical";
  if (value >= 2) return "warn";
  if (value === 1) return "normal";
  return "unknown";
}

export function parseNetstat(text) {
  let inBytes = 0;
  let outBytes = 0;
  for (const line of String(text).split("\n")) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 7) continue;
    if (parts[0] === "Name" || parts[0] === "lo0") continue;
    const linkIndex = parts.findIndex((part) => part.startsWith("<Link#"));
    if (linkIndex === -1) continue;
    const ibytes = Number(parts[parts.length - 5]);
    const obytes = Number(parts[parts.length - 2]);
    if (Number.isFinite(ibytes)) inBytes += ibytes;
    if (Number.isFinite(obytes)) outBytes += obytes;
  }
  return { inBytes, outBytes };
}

export function parseDf(text) {
  const rows = [];
  for (const line of String(text).trim().split("\n").slice(1)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 6) continue;
    const mount = parts[parts.length - 1];
    rows.push({
      filesystem: parts[0],
      totalKb: Number(parts[1]),
      usedKb: Number(parts[2]),
      freeKb: Number(parts[3]),
      mount,
    });
  }
  return rows;
}

export function pickDisks(dfRows) {
  const data = dfRows.find((row) => row.mount === "/System/Volumes/Data");
  const root = dfRows.find((row) => row.mount === "/");
  const internal = data || root;
  const disks = [];
  if (internal) {
    const total = internal.totalKb / 1024 / 1024;
    const free = internal.freeKb / 1024 / 1024;
    const used = Math.max(0, total - free);
    disks.push({
      name: "Macintosh HD",
      mount: internal.mount,
      internal: true,
      total_gb: total,
      free_gb: free,
      used_gb: used,
      used_pct: total ? (used / total) * 100 : 0,
    });
  }
  for (const row of dfRows) {
    if (!row.mount.startsWith("/Volumes/")) continue;
    if (/^\/Volumes\/(Recovery|VM|Update|xarts|iSCPreboot|Hardware|Preboot)/.test(row.mount)) continue;
    const total = row.totalKb / 1024 / 1024;
    const free = row.freeKb / 1024 / 1024;
    const used = Math.max(0, total - free);
    disks.push({
      name: row.mount.split("/").pop(),
      mount: row.mount,
      internal: false,
      total_gb: total,
      free_gb: free,
      used_gb: used,
      used_pct: total ? (used / total) * 100 : 0,
    });
  }
  return disks;
}

export function coreBusyDelta(previous, current) {
  if (!previous || previous.length !== current.length) {
    return current.map(() => 0);
  }
  return current.map((cpu, index) => {
    const prev = previous[index];
    const idle = cpu.idle - prev.idle;
    const total = cpu.total - prev.total;
    if (total <= 0) return 0;
    return ((total - idle) / total) * 100;
  });
}
