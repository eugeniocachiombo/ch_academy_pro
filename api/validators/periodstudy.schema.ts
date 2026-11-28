import { z } from "zod";

const periodstudyBaseSchema = z.object({
  name: z
    .string({
      error: "O nome é obrigatório",
      required_error: "O nome é obrigatório",
      invalid_type_error: "O nome é inválido",
    })
    .trim()
    .min(1, "O nome é obrigatório"),
  editable: z
    .boolean({
      invalid_type_error: "O campo editable é inválido",
    })
    .optional(),
  isCurrent: z
    .boolean({
      invalid_type_error: "O campo isCurrent é inválido",
    })
    .optional(),
  school_id: z
    .number({
      error: "O school_id é inválido",
      required_error: "O school_id é obrigatório",
      invalid_type_error: "O school_id é inválido",
    })
    .optional()
    .nullable(),
});

export const createPeriodstudySchema = periodstudyBaseSchema;

export const updatePeriodstudySchema = periodstudyBaseSchema.partial();