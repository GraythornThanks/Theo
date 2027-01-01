const HOST_NAME = "李娃";

// Older snapshots and offline orders used the role as the diner's name.
export function isHostName(name: string): boolean {
  return name === HOST_NAME || name === "主理人";
}

export function formatOrderers(value?: string): string {
  const names = String(value || "").split("、").map(name => name.trim()).filter(Boolean);
  const diners = new Set(names.map(name => isHostName(name) ? HOST_NAME : name));
  return [...diners].join("、") || HOST_NAME;
}
