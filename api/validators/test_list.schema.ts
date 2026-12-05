import { z } from "zod";

export const createTestListSchema = z.object({
    test_id: z.number({ required_error: "A prova é obrigatória" }).int().positive(),
    student_id: z.number({ required_error: "O aluno é obrigatório" }).int().positive(),
    score: z.coerce.number({ required_error: "A nota é obrigatória" }).min(0, "A nota deve ser maior ou igual a 0"),
    school_id: z.number().int().positive().nullable().optional(),
});

export const updateTestListSchema = createTestListSchema.partial();