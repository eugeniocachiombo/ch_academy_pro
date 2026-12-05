export const RULE = {
    maxScore: 20,
    minPass: 9.5,
    maxRemedial: 2,
    minReprov: 3
  }
  
  export type GradingRule = typeof RULE
  export type TestType = 'MAC' | 'NPP' | 'PP' | 'NPT' | 'OTHER'
  export type FinalStatus =
    | 'TRANSITADO(A)'
    | 'RECURSO'
    | 'NÃO TRANSITADO(A)'
    | 'EM CURSO'
    | 'SEM NOTAS'
  
  const schoolRules: Record<number, Partial<GradingRule>> = {}
  
  const MIN_PASS_BY_SCALE: Record<number, number> = {
    10: 4.5,
    20: 9.5
  }
  
  export function getMinPass(maxScore: number): number {
    if (MIN_PASS_BY_SCALE[maxScore] !== undefined) return MIN_PASS_BY_SCALE[maxScore]
    return Number(((maxScore * 9.5) / 20).toFixed(2))
  }
  
  export function rule(schoolId?: number | null, maxScore?: number | null): GradingRule {
    const base: GradingRule = { ...RULE }
    if (schoolId && schoolRules[Number(schoolId)]) {
      Object.assign(base, schoolRules[Number(schoolId)])
    }
    if (maxScore && maxScore > 0) {
      base.maxScore = maxScore
      base.minPass = getMinPass(maxScore)
    }
    return base
  }
  
  export function normalize(
    score: number,
    testMax: number | null | undefined,
    targetMax: number
  ): number {
    if (!testMax || !Number.isFinite(testMax) || testMax <= 0 || testMax === targetMax) return score
    return Number(((score / testMax) * targetMax).toFixed(2))
  }
  
  export function avg(list: number[]): number | null {
    if (!list.length) return null
    return Number((list.reduce((a, b) => a + b, 0) / list.length).toFixed(2))
  }
  
  export function mac(list: number[]): number | null {
    return avg(list)
  }
  
  export function npp(list: number[]): number | null {
    return avg(list)
  }
  
  export function pp(list: number[]): number | null {
    return avg(list)
  }
  
  export function npt(list: number[]): number | null {
    return avg(list)
  }
  
  export function mt(
    mMac: number | null,
    mNpp: number | null,
    mPp: number | null, // Prova Parcelar Caso Exista
    mNpt: number | null
  ): number | null {
    let sum : number = (Number(mMac) + Number(mNpp) + Number(mNpt));
    return Number((sum/3).toFixed(2));
    // const vals = [mMac, mNpp, mPp, mNpt].filter(
    //   (v): v is number => v !== null && v !== undefined && !Number.isNaN(v)
    // )
    // return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
  }
  
  export function mfd(mts: Array<number | null>, expected = 0): number | null {
    const vals = mts.filter(
      (v): v is number => v !== null && v !== undefined && !Number.isNaN(v)
    )
    if (!vals.length) return null
    if (expected > 0 && vals.length < expected) return null
    return avg(vals)
  }
  
  export function pass(
    score: number | null | undefined,
    r: GradingRule = RULE
  ): boolean {
    if (score === null || score === undefined || Number.isNaN(score)) return false
    return Number(score) >= r.minPass
  }
  
  export function reprov(
    score: number | null | undefined,
    r: GradingRule = RULE
  ): boolean {
    if (score === null || score === undefined || Number.isNaN(score)) return false
    return Number(score) < r.minPass
  }
  
  export function remedial(
    scores: Array<number | null | undefined>,
    r: GradingRule = RULE
  ): boolean {
    const valid = scores.filter(
      (n): n is number => n !== null && n !== undefined && !Number.isNaN(n)
    )
    if (!valid.length) return false
    const bad = valid.filter((n) => reprov(n, r)).length
    return bad > 0 && bad <= r.maxRemedial
  }
  
  export function result(
    scores: Array<number | null | undefined>,
    r: GradingRule = RULE,
    expectedCount = 0
  ): FinalStatus {
    const valid = scores.filter(
      (n): n is number => n !== null && n !== undefined && !Number.isNaN(n)
    )
    if (!valid.length) return 'SEM NOTAS'
    if (expectedCount > 0 && valid.length < expectedCount) return 'EM CURSO'
  
    const bad = valid.filter((n) => reprov(n, r)).length
    const totalAvg = avg(valid) ?? 0
  
    if (bad === 0 && totalAvg >= r.minPass) return 'TRANSITADO(A)'
    if (bad >= r.minReprov) return 'NÃO TRANSITADO(A)'
    if (remedial(valid, r)) return 'RECURSO'
    return 'NÃO TRANSITADO(A)'
  }