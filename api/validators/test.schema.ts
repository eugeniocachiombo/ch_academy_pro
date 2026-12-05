import { z } from "zod";

export const createTestSchema = z.object({
    name: z.string({ required_error: "O nome é obrigatório" }).min(1, "O nome é obrigatório"),
    date: z.coerce.date().optional(),
    max_value: z.coerce.number().positive().nullable().optional(),
    groupconfig_id: z.number({ required_error: "A turma configurada é obrigatória" }).int().positive(),
    subject_id: z.number({ required_error: "A disciplina é obrigatória" }).int().positive(),
    testtype_id: z.number({ required_error: "O tipo de prova é obrigatório" }).int().positive(),
    periodstudy_id: z.number({ required_error: "O período de estudo é obrigatório" }).int().positive(),
    year_id: z.number({ required_error: "O ano lectivo é obrigatório" }).int().positive(),
    school_id: z.number().int().positive().nullable().optional(),
    created_by: z.number().int().positive().nullable().optional(),
});

export const updateTestSchema = createTestSchema.partial();