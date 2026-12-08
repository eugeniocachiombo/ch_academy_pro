import { z } from "zod";
import { idOptional, idRequired } from "../utils/zod.utils";

export const createScheduleSchema = z.object({
  groupconfig_id: idRequired("a configuração da turma", "a"),
  subject_id: idRequired("a disciplina", "a"),
  teacher_id: idOptional("professor", "o"),
  year_id: idRequired("o ano lectivo", "o"),
  day_of_week: z.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"], {
    required_error: "O dia da semana é obrigatório",
  }),
  start_time: z
    .string({ required_error: "A hora de início é obrigatória" })
    .trim()
    .min(1, "A hora de início é obrigatória"),
  end_time: z
    .string({ required_error: "A hora de término é obrigatória" })
    .trim()
    .min(1, "A hora de término é obrigatória"),
  school_id: idOptional("escola", "a"),
});

export const updateScheduleSchema = createScheduleSchema.partial();