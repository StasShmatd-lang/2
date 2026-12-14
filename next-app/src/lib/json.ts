import { DbMissingError } from "./db";

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

export function err(message: string, status = 400) {
  return Response.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
}

export class UserError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Known errors → their text; anything else → a calm Russian message, details to the log. */
export function fail(e: unknown) {
  if (e instanceof DbMissingError) return err(e.message, 503);
  if (e instanceof UserError) return err(e.message, e.status);
  console.error(e);
  return err("Что-то пошло не так. Попробуйте ещё раз", 500);
}

export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new UserError("Неверный запрос");
  }
}
