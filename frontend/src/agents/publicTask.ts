// Explicit scalar projection. Never spread a response into a model tool result.
export function publicSubtask(row: Record<string, unknown>) {
  const fields = ["taskId", "subtaskId", "rangeLabel", "description", "objective", "reward", "leaseDuration", "state", "createdAt"];
  return Object.fromEntries(fields.flatMap<[string, string | number]>(key => {
    const value = row[key];
    if (typeof value === "string") return [[key, value.slice(0, 1500)]];
    return typeof value === "number" ? [[key, value]] : [];
  }));
}
