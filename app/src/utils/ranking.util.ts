import {
    avg,
    pass,
    reprov,
    result,
    type GradingRule,
    type FinalStatus
  } from '@/utils/grading.util'
  import { mix } from '@/utils/presence.util'
  
  export type RankingMode = 'final' | 'period'
  
  export interface RankingInput {
    student_id: number
    processnum: string | number
    student_name: string
    values: Record<number, number | null>
    hasRec?: Record<number, boolean>
    presence?: number | null
  }
  
  export interface RankingRow {
    student_id: number
    processnum: string | number
    student_name: string
    position: number | null
    average: number | null
    pctAvg: number | null
    presence: number | null
    score: number | null
    evaluated: number
    expected: number
    positives: number
    negatives: number
    performance: number | null
    complete: boolean
    status: FinalStatus | null
  }
  
  export interface RankingOptions {
    onlyComplete?: boolean
    weight?: number
  }
  
  export interface ClassPerformance {
    totalStudents: number
    evaluated: number
    classAverage: number | null
    withoutNegatives: number
    withNegatives: number
    transitados: number
    recurso: number
    naoTransitados: number
    emCurso: number
    semNotas: number
    approvalRate: number | null
  }
  
  export interface SubjectItemInput {
    id: number
    code?: string
    name: string
  }
  
  export interface SubjectPerformance {
    subject_id: number
    code: string
    name: string
    evaluated: number
    positives: number
    negatives: number
    performance: number | null
    average: number | null
    best: number | null
    worst: number | null
  }
  
  const isNum = (v: unknown): v is number => typeof v === 'number' && !Number.isNaN(v)
  
  export function percent(part: number, total: number): number | null {
    if (total <= 0) return null
    return Number(((part / total) * 100).toFixed(1))
  }
  
  export function buildRanking(
    inputs: RankingInput[],
    subjectIds: number[],
    r: GradingRule,
    mode: RankingMode = 'final',
    options: RankingOptions = {}
  ): RankingRow[] {
    const expected = subjectIds.length
    const weight = options.weight ?? 0
  
    const rows: RankingRow[] = (inputs || []).map((input) => {
      const ordered = subjectIds.map((id) => input.values?.[id] ?? null)
      const valid = ordered.filter(isNum)
      const positives = valid.filter((v) => pass(v, r)).length
      const negatives = valid.filter((v) => reprov(v, r)).length
      const complete = expected > 0 && valid.length === expected
      const average = avg(valid)
      const presence = input.presence ?? null
  
      let pendingRec = 0
      if (mode === 'final') {
        for (const id of subjectIds) {
          const v = input.values?.[id]
          if (isNum(v) && reprov(v, r) && !input.hasRec?.[id]) pendingRec++
        }
      }
  
      return {
        student_id: input.student_id,
        processnum: input.processnum,
        student_name: input.student_name,
        position: null,
        average,
        pctAvg: average === null ? null : percent(average, r.maxScore),
        presence,
        score: mix(average, presence, weight, r.maxScore),
        evaluated: valid.length,
        expected,
        positives,
        negatives,
        performance: percent(positives, valid.length),
        complete,
        status: mode === 'final' ? result(ordered, r, expected, pendingRec) : null
      }
    })
  
    const eligible = rows.filter(
      (row) => row.score !== null && (!options.onlyComplete || row.complete)
    )
    const others = rows.filter((row) => !eligible.includes(row))
  
    eligible.sort((a, b) => {
      const diff = (b.score as number) - (a.score as number)
      if (diff !== 0) return diff
      return a.student_name.localeCompare(b.student_name, 'pt-PT')
    })
  
    let lastScore: number | null = null
    let lastPosition = 0
    eligible.forEach((row, index) => {
      if (row.score !== lastScore) {
        lastPosition = index + 1
        lastScore = row.score
      }
      row.position = lastPosition
    })
  
    others.sort((a, b) => a.student_name.localeCompare(b.student_name, 'pt-PT'))
  
    return [...eligible, ...others]
  }
  
  export function summarizeClass(rows: RankingRow[], mode: RankingMode = 'final'): ClassPerformance {
    const list = rows || []
    const evaluatedRows = list.filter((row) => row.average !== null)
  
    const withoutNegatives = evaluatedRows.filter((row) => row.negatives === 0).length
    const withNegatives = evaluatedRows.length - withoutNegatives
  
    const count = (status: FinalStatus) => list.filter((row) => row.status === status).length
    const transitados = count('TRANSITADO(A)')
    const recurso = count('RECURSO')
    const naoTransitados = count('NÃO TRANSITADO(A)')
    const emCurso = count('EM CURSO')
    const semNotas = count('SEM NOTAS')
  
    const approvalRate =
      mode === 'final'
        ? percent(transitados, transitados + recurso + naoTransitados)
        : percent(withoutNegatives, evaluatedRows.length)
  
    return {
      totalStudents: list.length,
      evaluated: evaluatedRows.length,
      classAverage: avg(evaluatedRows.map((row) => row.average as number)),
      withoutNegatives,
      withNegatives,
      transitados,
      recurso,
      naoTransitados,
      emCurso,
      semNotas,
      approvalRate
    }
  }
  
  export function subjectPerformance(
    inputs: RankingInput[],
    subjects: SubjectItemInput[],
    r: GradingRule
  ): SubjectPerformance[] {
    return (subjects || []).map((sub) => {
      const values = (inputs || [])
        .map((input) => input.values?.[sub.id] ?? null)
        .filter(isNum)
  
      const positives = values.filter((v) => pass(v, r)).length
      const negatives = values.filter((v) => reprov(v, r)).length
  
      return {
        subject_id: sub.id,
        code: sub.code || '',
        name: sub.name,
        evaluated: values.length,
        positives,
        negatives,
        performance: percent(positives, values.length),
        average: avg(values),
        best: values.length ? Math.max(...values) : null,
        worst: values.length ? Math.min(...values) : null
      }
    })
  }