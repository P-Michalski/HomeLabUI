const KIB = 1024;
const MIB = 1024 ** 2;
const GIB = 1024 ** 3;
const TIB = 1024 ** 4;

export function formatPercent(value: number): string {
  return `${value < 10 ? value.toFixed(1) : Math.round(value)}%`;
}

export function formatBytes(value: number): string {
  if (value >= TIB) {
    return `${(value / TIB).toFixed(1)} TiB`;
  }
  if (value >= GIB) {
    return `${(value / GIB).toFixed(1)} GiB`;
  }
  return `${Math.round(value / MIB)} MiB`;
}

export function formatRate(bytesPerSecond: number): string {
  if (bytesPerSecond >= MIB) {
    return `${(bytesPerSecond / MIB).toFixed(1)} MiB/s`;
  }
  if (bytesPerSecond >= KIB) {
    return `${(bytesPerSecond / KIB).toFixed(1)} KiB/s`;
  }
  return `${Math.round(bytesPerSecond)} B/s`;
}

export function formatDuration(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}
