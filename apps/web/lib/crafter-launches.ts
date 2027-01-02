const LAUNCHES_PAGE = "https://crafter.run/es/launches";
const SUBSCRIBE_ENDPOINT = "https://crafter.run/api/launches/subscribe";
const EMAIL_MAX_LENGTH = 254;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GITHUB_NOREPLY = /@users\.noreply\.github\.com$/i;
const ACCEPTED_STATUS = 202;
const BAD_REQUEST_STATUS = 400;
const RATE_LIMITED_STATUS = 429;
const REQUEST_TIMEOUT_MS = 15_000;

/** Consent line the crafter.run launches page shows, so both entry points ask for the same thing. */
export const CRAFTER_LAUNCHES_CONSENT_ES =
  "Al suscribirte, aceptas recibir un correo por semana de Crafter Station sobre próximos lanzamientos. Puedes darte de baja cuando quieras.";

export type LaunchesSubscribeOutcome = "queued" | "deferred" | "invalid" | "rate_limited" | "unavailable";

/** Places on hack0 that link to the launches page; the value travels as `ref` and nothing else does. */
export type LaunchesRef = "hack0" | "hack0-footer";

type EmailCandidate = { emailAddress?: string | null; verification?: { status?: string | null } | null };

type LaunchesUser = {
  primaryEmailAddress?: EmailCandidate | null;
  emailAddresses?: readonly (EmailCandidate | null | undefined)[] | null;
};

type SubscribeReply = { status: string | null; delivery: string | null };

/** The launches page, tagged with where the link came from; the address never leaves the browser here. */
export function launchesPageUrl(ref: LaunchesRef): string {
  return `${LAUNCHES_PAGE}?ref=${encodeURIComponent(ref)}`;
}

function verifiedEmail(candidate: EmailCandidate | null | undefined): string | null {
  if (candidate?.verification?.status !== "verified") return null;
  const email = (candidate.emailAddress ?? "").trim().toLowerCase();
  if (email.length > EMAIL_MAX_LENGTH || !EMAIL_SHAPE.test(email) || GITHUB_NOREPLY.test(email)) return null;
  return email;
}

/** First verified address Clerk holds that crafter.run will accept as an opt-in target. */
export function pickLaunchesEmail(user: LaunchesUser | null | undefined): string | null {
  const candidates = [user?.primaryEmailAddress, ...(user?.emailAddresses ?? [])];
  return candidates.map(verifiedEmail).find((email): email is string => email !== null) ?? null;
}

function textOf(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function replyOf(value: unknown): SubscribeReply {
  if (!value || typeof value !== "object") return { status: null, delivery: null };
  const record = value as Record<string, unknown>;
  return { status: textOf(record.status), delivery: textOf(record.delivery) };
}

/** An error page or proxy can answer with HTML; the status code still decides the outcome then. */
async function replyFrom(response: Response): Promise<SubscribeReply> {
  try {
    return replyOf(await response.json());
  } catch {
    // A body that is not JSON carries no fields to read.
    return { status: null, delivery: null };
  }
}

function deliveryOutcome(delivery: string | null): LaunchesSubscribeOutcome {
  if (delivery === "queued") return "queued";
  if (delivery === "deferred") return "deferred";
  return "unavailable";
}

function outcomeOf(status: number, reply: SubscribeReply): LaunchesSubscribeOutcome {
  if (status === RATE_LIMITED_STATUS) return "rate_limited";
  if (status === BAD_REQUEST_STATUS) return "invalid";
  if (status !== ACCEPTED_STATUS || reply.status !== "accepted") return "unavailable";
  return deliveryOutcome(reply.delivery);
}

/** Opts a verified address into the weekly launches email through crafter.run's public endpoint. */
export async function subscribeToCrafterLaunches(
  email: string,
  ref: LaunchesRef,
  fetchImpl: typeof fetch = fetch,
): Promise<LaunchesSubscribeOutcome> {
  try {
    const response = await fetchImpl(SUBSCRIBE_ENDPOINT, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, locale: "es", ref }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return outcomeOf(response.status, await replyFrom(response));
  } catch {
    // Offline, timed out, redirected or blocked by CORS: the visitor still gets the crafter.run link.
    return "unavailable";
  }
}
