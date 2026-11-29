import studentPresenceService from "../services/student-presence.service.js";
import type { ListOptions } from "../services/base.service.js";
import type { ExportDefinition } from "../routes/base/export.router.js";
import { renderTemplate } from "../utils/export.utils.js";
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
        presentes: present,
        faltas: count("ABSENT"),
        justificados: count("JUSTIFICATED"),
        assiduidade: total > 0 ? Math.round((present / total) * 100) : 0,
    };
};

const singlePresenceHtml = (presence: any, blank: boolean): string => {
    const group = presence.groupconfig ?? {};

    const students = [...(presence.student_presence_lists ?? [])].sort((a, b) =>
        studentName(a).localeCompare(studentName(b), "pt")
    );

    return renderTemplate(blank ? "student-presence/blank.html" : "student-presence/single.html", {
        titulo: "Lista de Presenças",
        escola: presence.school?.name ?? "",
        data: formatDate(presence.date),
        turma: groupName(presence),
        curso: group.course?.name,
        classe: group.class?.name,
        turno: group.period?.name,
        sala: group.room?.name,
        anoLectivo: group.year?.name,
        trimestre: presence.periodstudy?.name,
        disciplina: presence.subject?.name,
        professor: teacherName(presence),
        horario: formatSchedule(presence.schedule),
        alunos: students.map((entry) => ({
            processo: studentCode(entry),
            nome: studentName(entry),
            estado: STATUS_LABELS[entry.status] ?? entry.status,
        })),
        resumo: countStatuses(presence),
    });
};

const presenceListHtml = (presences: any[]): string =>
    renderTemplate("student-presence/list.html", {
        titulo: "Relatório de Chamadas",
        escola: presences[0]?.school?.name ?? "",
        total: presences.length,
        chamadas: presences.map((presence) => ({
            data: formatDate(presence.date),
            turma: groupName(presence),
            disciplina: presence.subject?.name,
            professor: teacherName(presence),
            ...countStatuses(presence),
        })),
    });

export const studentPresenceExport: ExportDefinition = {
    name: "student-presences",

    loadOne: async (ctx, id, query) => {
        const [presence] = await studentPresenceService.list(ctx, {
            where: { id: Number(id) },
        } as ListOptions);

        if (!presence) {
            throw new CrudError("NOT_FOUND", "Chamada não encontrada.");
        }

        const blank = query.blank === "true";

        return {
            fileName: blank
                ? `chamada-${presence.id}-em-branco`
                : `chamada-${presence.id}-${formatDate(presence.date)}`,
            html: singlePresenceHtml(presence, blank),
        };
    },

    loadMany: async (ctx, query) => ({
        fileName: "chamadas-presenca",
        html: presenceListHtml(
            await studentPresenceService.list(ctx, query as unknown as ListOptions)
        ),
    }),
};