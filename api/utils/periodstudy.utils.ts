import { prisma } from "../lib/prisma.js";

export interface PeriodstudyScopeContext {
  id?: number | string | null;
  schoolId?: number | string | null;
  school_id?: number | null;
  tx?: any;
  data?: {
    id?: number | string | null;
    school_id?: number | null;
    isCurrent?: boolean;
    editable?: boolean;
    [key: string]: any;
  };
  [key: string]: any;
}

export interface OtherActivePeriodstudiesWhere {
  isCurrent: boolean;
  id?: { not: number };
  school_id?: number | null;
}

const NON_MODEL_FIELDS = ["id", "schoolId", "isSuperAdmin", "createdAt", "updatedAt"];
const BOOLEAN_FIELDS = ["editable", "isCurrent"];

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

export function buildOtherActivePeriodstudiesFilter(
  context: PeriodstudyScopeContext = {},
  excludeId?: number | string | null
): OtherActivePeriodstudiesWhere {
  const where: OtherActivePeriodstudiesWhere = {
    isCurrent: true,
  };

  const targetExcludeId = excludeId ?? context?.id ?? context?.data?.id;
  if (targetExcludeId !== null && targetExcludeId !== undefined && targetExcludeId !== "") {
    where.id = { not: Number(targetExcludeId) };
  }

  const rawSchoolId = context?.schoolId ?? context?.school_id ?? context?.data?.school_id;
  if (rawSchoolId !== null && rawSchoolId !== undefined && rawSchoolId !== "") {
    where.school_id = Number(rawSchoolId);
  }

  return where;
}

export async function deactivateOtherActivePeriodstudies(
  repository: any,
  context: PeriodstudyScopeContext = {},
  excludeId?: number | string | null
): Promise<void> {
  const periodstudyDelegate =
    context?.tx?.periodstudy ||
    prisma?.periodstudy ||
    repository?.prisma?.periodstudy ||
    repository?.model;

  const where = buildOtherActivePeriodstudiesFilter(context, excludeId);

  if (typeof periodstudyDelegate?.updateMany === "function") {
    await periodstudyDelegate.updateMany({
      where,
      data: { isCurrent: false },
    });
  }
}