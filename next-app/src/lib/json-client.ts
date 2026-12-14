export async function readJson<T = unknown>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) throw new Error(res.ok ? "Пустой ответ сервера" : `Ошибка сервера ${res.status}`);
  try {
    return JSON.parse(text) as T;
  } catch {
    if (res.status === 413) throw new Error("Фото слишком большое");
    throw new Error(res.ok ? "Сервер вернул не JSON" : `Ошибка сервера ${res.status}`);
  }
}
