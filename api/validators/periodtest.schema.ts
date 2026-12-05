import { z } from "zod";

export const createPeriodtestSchema = z.object({
    name: z.string({ required_error: "O nome é obrigatório" }).min(1, "O nome é obrigatório"),
    school_id: z.number().int().positive().nullable().optional(),
    year_id: z.number({ required_error: "O ano é obrigatório" }).int().positive(),
    periodstudy_id: z.number({ required_error: "O período de estudo é obrigatório" }).int().positive(),
    startdate: z.coerce.date({ required_error: "A data de início é obrigatória" }),
    enddate: z.coerce.date().nullable().optional(),
    testtype_id: z.number().int().positive().nullable().optional(),
});

export const updatePeriodtestSchema = createPeriodtestSchema.partial();