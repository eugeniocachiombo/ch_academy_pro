import { z } from "zod";

export const createTesttypeSchema = z.object({
    name: z.string({ required_error: "O nome é obrigatório" }).min(1, "O nome é obrigatório"),
    school_id: z.number().int().positive().nullable().optional(),
});

export const updateTesttypeSchema = createTesttypeSchema.partial();