import { z } from "zod";

type Article = "o" | "a";

const clean = (v: unknown) => (v === "" || v === null || v === undefined ? undefined : v);

const cap = (txt: string) => txt.charAt(0).toUpperCase() + txt.slice(1);

const requiredMsg = (field: string, art: Article) => `${cap(field)} é obrigatóri${art}`;

export const idRequired = (field: string, art: Article = "a") => {
  const name = cap(field);
  const msg = requiredMsg(field, art);

  return z.preprocess(
    clean,
    z.coerce
      .number({ invalid_type_error: msg, required_error: msg })
      .int(`${name} deve ser um número inteiro`)
      .min(1, msg)
  );
};

export const idOptional = (field: string, art: Article = "a") => {
  const name = cap(field);

  return z.preprocess(
    clean,
    z.coerce
      .number({ invalid_type_error: `${name} deve ser um número` })
      .int(`${name} deve ser um número inteiro`)
      .min(1, `${art.toUpperCase()} ${field.toLowerCase()} deve ser maior que 0`)
      .nullable()
      .optional()
  );
};

export const numRequired = (field: string, art: Article = "a") => {
  const name = cap(field);
  const msg = requiredMsg(field, art);

  return z.preprocess(
    clean,
    z.coerce
      .number({ invalid_type_error: msg, required_error: msg })
      .gt(0, `${name} deve ser maior que 0`)
  );
};