import studentPresenceService from "../services/student-presence.service.js";
import type { ListOptions } from "../services/base.service.js";
import type { ExportDefinition } from "../routes/base/export.router.js";
import type { ExportDocument } from "../utils/export.utils.js";
import { CrudError } from "../repository/base/crud.errors.js";

const STATUS_LABELS: Record<string, string> = {
    PRESENT: "Presente",
    ABSENT: "Falta",
    JUSTIFICATED: "Justificado",
};

const formatDate = (value?: string | Date | null): string =>
    value
        ? new Date(value).toLocaleDateString("pt-PT", {
              timeZone: "Africa/Luanda",
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
          })
        : "";

const formatSchedule = (schedule: any): string =>
    schedule
        ? [schedule.day_of_week, [schedule.start_time, schedule.end_time].filter(Boolean).join(" - ")]
              .filter(Boolean)
              .join(" · ")
        : "";

const teacherName = (presence: any): string =>
    presence.teacher?.user?.name ?? presence.teacher?.name ?? "";

const groupName = (presence: any): string =>
    presence.groupconfig?.group?.name ?? presence.groupconfig?.name ?? "";

const studentName = (entry: any): string =>
    entry.student?.user?.name ?? entry.student?.name ?? `Aluno #${entry.student_id}`;

const studentCode = (entry: any): string =>
    String(entry.student?.processnum ?? entry.student?.codenumber ?? "");

const countStatuses = (presence: any) => {
    const entries: any[] = presence.student_presence_lists ?? [];
    const count = (status: string) => entries.filter((entry) => entry.status === status).length;
    const present = count("PRESENT");
    const total = entries.length;

    return {
        present,
        absent: count("ABSENT"),
        justified: count("JUSTIFICATED"),
        rate: total > 0 ? Math.round((present / total) * 100) : 0,
    };
};

const singlePresenceDocument = (presence: any): ExportDocument => {
    const group = presence.groupconfig ?? {};
    const counts = countStatuses(presence);

    const students = [...(presence.student_presence_lists ?? [])].sort((a, b) =>
        studentName(a).localeCompare(studentName(b), "pt")
    );

    return {
        fileName: `chamada-${presence.id}-${formatDate(presence.date)}`,
        title: "Lista de Presenças",
        school: presence.school?.name ?? "",
        fields: [
            ["Data", formatDate(presence.date)],
            ["Turma", groupName(presence)],
            ["Curso", group.course?.name],
            ["Classe", group.class?.name],
            ["Turno", group.period?.name],
            ["Sala", group.room?.name],
            ["Ano lectivo", group.year?.name],
            ["Trimestre", presence.periodstudy?.name],
            ["Disciplina", presence.subject?.name],
            ["Professor", teacherName(presence)],
            ["Horário", formatSchedule(presence.schedule)],
        ],
        tables: [
            {
                headers: ["Nº", "Aluno", "Processo", "Estado"],
                rows: students.map((entry, index) => [
                    index + 1,
                    studentName(entry),
                    studentCode(entry),
                    STATUS_LABELS[entry.status] ?? entry.status,
                ]),
            },
        ],
        summary: `Presentes: ${counts.present} · Faltas: ${counts.absent} · Justificados: ${counts.justified} · Assiduidade: ${counts.rate}%`,
    };
};

const presenceListDocument = (presences: any[]): ExportDocument => ({
    fileName: "chamadas-presenca",
    title: "Relatório de Chamadas",
    school: presences[0]?.school?.name ?? "",
    fields: [["Total de chamadas", presences.length]],
    tables: [
        {
            headers: ["Data", "Turma", "Disciplina", "Professor", "Presentes", "Faltas", "Justificados", "Assiduidade"],
            rows: presences.map((presence) => {
                const counts = countStatuses(presence);
                return [
                    formatDate(presence.date),
                    groupName(presence),
                    presence.subject?.name,
                    teacherName(presence),
                    counts.present,
                    counts.absent,
                    counts.justified,
                    `${counts.rate}%`,
                ];
            }),
        },
    ],
});

export const studentPresenceExport: ExportDefinition = {
    name: "student-presences",

    loadOne: async (ctx, id) => {
        const [presence] = await studentPresenceService.list(ctx, {
            where: { id: Number(id) },
        } as ListOptions);

        if (!presence) {
            throw new CrudError("NOT_FOUND", "Chamada não encontrada.");
        }

        return singlePresenceDocument(presence);
    },

    loadMany: async (ctx, query) =>
        presenceListDocument(
            await studentPresenceService.list(ctx, query as unknown as ListOptions)
        ),
};