const NON_MODEL_FIELDS = ["id", "schoolId", "isSuperAdmin", "createdAt", "updatedAt"];
const BOOLEAN_FIELDS = ["editable"];

function normalizeBooleanField(value: unknown): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "boolean") return value;
  if (value === "true" || value === 1) return true;
  if (value === "false" || value === 0) return false;
  return undefined;
}

export function sanitizePeriodstudyData(
  data: Record<string, any>,
  extraIgnoredFields: string[] = []
): Record<string, any> {
  const ignored = new Set([...NON_MODEL_FIELDS, ...extraIgnoredFields]);
  const clean: Record<string, any> = {};

  for (const [key, value] of Object.entries(data || {})) {
    if (ignored.has(key)) continue;
    if (BOOLEAN_FIELDS.includes(key)) {
      const normalized = normalizeBooleanField(value);
      if (normalized !== undefined) {
        clean[key] = normalized;
      }
      continue;
    }
    clean[key] = value;
  }

  return clean;
}