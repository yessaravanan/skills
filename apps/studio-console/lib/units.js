export function normalizeTs(ts) {
  const value = Number(ts);
  if (!Number.isFinite(value) || value <= 0) return Date.now();
  return value < 1e12 ? Math.round(value * 1000) : Math.round(value);
}

export function roundNumber(value, digits = 1) {
  if (value == null || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  const factor = 10 ** digits;
  return Math.round(number * factor) / factor;
}

export function normalizeStats(raw = {}) {
  const ts = normalizeTs(raw.ts);
  const stats = {
    ...raw,
    ts,
    iso: raw.iso || new Date(ts).toISOString(),
    uptime_s: roundNumber(raw.uptime_s, 0),
    cpu: raw.cpu
      ? {
          ...raw.cpu,
          busy: roundNumber(raw.cpu.busy),
          cores: Array.isArray(raw.cpu.cores) ? raw.cpu.cores.map((item) => roundNumber(item)) : [],
          load: Array.isArray(raw.cpu.load) ? raw.cpu.load.map((item) => roundNumber(item, 2)) : raw.cpu.load,
        }
      : raw.cpu,
    gpu: raw.gpu
      ? {
          ...raw.gpu,
          util: roundNumber(raw.gpu.util),
          in_use_mb: roundNumber(raw.gpu.in_use_mb, 0),
          alloc_mb: roundNumber(raw.gpu.alloc_mb, 0),
        }
      : raw.gpu,
    mem: raw.mem
      ? {
          ...raw.mem,
          total_gb: roundNumber(raw.mem.total_gb),
          used_gb: roundNumber(raw.mem.used_gb),
          free_gb: roundNumber(raw.mem.free_gb),
          used_pct: roundNumber(raw.mem.used_pct),
          app_gb: roundNumber(raw.mem.app_gb),
          wired_gb: roundNumber(raw.mem.wired_gb),
          compressed_gb: roundNumber(raw.mem.compressed_gb),
          cached_gb: roundNumber(raw.mem.cached_gb),
          swap: raw.mem.swap
            ? {
                total_mb: roundNumber(raw.mem.swap.total_mb, 0),
                used_mb: roundNumber(raw.mem.swap.used_mb, 0),
                free_mb: roundNumber(raw.mem.swap.free_mb, 0),
              }
            : raw.mem.swap,
        }
      : raw.mem,
    net: raw.net
      ? {
          in_bps: roundNumber(raw.net.in_bps, 0),
          out_bps: roundNumber(raw.net.out_bps, 0),
        }
      : raw.net,
    disk: Array.isArray(raw.disk)
      ? raw.disk.map((disk) => ({
          ...disk,
          total_gb: roundNumber(disk.total_gb),
          free_gb: roundNumber(disk.free_gb),
          used_gb: roundNumber(disk.used_gb),
          used_pct: roundNumber(disk.used_pct),
        }))
      : [],
  };
  return stats;
}

export function normalizeHistoryRow(row = {}) {
  const ts = normalizeTs(row.ts);
  return {
    ...row,
    ts,
    iso: row.iso || new Date(ts).toISOString(),
    cpu: roundNumber(row.cpu),
    gpu: roundNumber(row.gpu),
    mem_pct: roundNumber(row.mem_pct),
    mem_used_gb: roundNumber(row.mem_used_gb),
    swap_mb: roundNumber(row.swap_mb, 0),
    net_in: roundNumber(row.net_in, 0),
    net_out: roundNumber(row.net_out, 0),
    disk_free_gb: roundNumber(row.disk_free_gb),
    load1: roundNumber(row.load1, 2),
  };
}
