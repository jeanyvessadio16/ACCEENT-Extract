export class HttpError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export function getHttpStatusMessage(status: number, fallback: string): string {
  switch (status) {
    case 401:
      return "Votre session a expiré. Veuillez vous reconnecter.";
    case 403:
      return "Vous n'êtes pas autorisé à effectuer cette action.";
    case 404:
      return "Élément introuvable.";
    case 408:
    case 504:
      return "Le serveur a mis trop de temps à répondre. Veuillez réessayer.";
    case 413:
      return "Le fichier ou le message est trop volumineux.";
    case 429:
      return "Trop de requêtes envoyées. Patientez quelques instants avant de réessayer.";
    case 502:
    case 503:
      return "Le service est temporairement indisponible. Veuillez réessayer.";
    default:
      return fallback;
  }
}

export async function readApiJson<
  T extends { error?: string; issues?: Array<{ message?: string }> },
>(response: Response, fallbackError: string): Promise<T> {
  let data: T | null = null;
  try {
    data = (await response.json()) as T;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const issueMessage =
      data &&
      Array.isArray(data.issues) &&
      typeof data.issues[0]?.message === "string" &&
      data.issues[0].message.trim().length > 0
        ? data.issues[0].message.trim()
        : null;
    const serverMessage =
      data && typeof data.error === "string" && data.error.trim().length > 0
        ? data.error.trim()
        : null;
    throw new HttpError(
      issueMessage ??
        serverMessage ??
        getHttpStatusMessage(response.status, fallbackError),
      response.status
    );
  }

  if (data === null) {
    throw new HttpError(
      "Réponse inattendue du serveur. Veuillez réessayer.",
      response.status
    );
  }

  return data;
}

export function toUserErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpError) {
    return error.message;
  }
  if (error instanceof DOMException && error.name === "AbortError") {
    return "La requête a expiré ou a été interrompue. Veuillez réessayer.";
  }
  if (error instanceof TypeError) {
    return "Impossible de joindre le serveur. Vérifiez votre connexion internet.";
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 45000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}
