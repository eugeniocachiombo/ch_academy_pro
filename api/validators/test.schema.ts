import { z } from "zod";
import { idOptional, idRequired, numRequired } from "../utils/zod.utils";

export const createTestSchema = z.object({
  name: z
    .string({ required_error: "O nome é obrigatório" })
    .trim()
    .min(1, "O nome é obrigatório"),
  date: z.coerce.date().optional(),
  max_value: numRequired("a cotação máxima", "a"),
  groupconfig_id: idRequired("a turma configurada", "a"),
  subject_id: idRequired("a disciplina", "a"),
  testtype_id: idRequired("o tipo de prova", "o"),
  periodstudy_id: idRequired("o período de estudo", "o"),
  year_id: idRequired("o ano lectivo", "o"),
  school_id: idOptional("escola", "a"),
  created_by: idOptional("utilizador criador", "o"),
});

export const updateTestSchema = createTestSchema.partial();