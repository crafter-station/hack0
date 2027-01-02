"use client";

import { useUser } from "@clerk/nextjs";
import { useEffect, useId, useRef, useState } from "react";
import {
  CRAFTER_LAUNCHES_CONSENT_ES,
  type LaunchesRef,
  type LaunchesSubscribeOutcome,
  launchesPageUrl,
  pickLaunchesEmail,
  subscribeToCrafterLaunches,
} from "@/lib/crafter-launches";

const REF: LaunchesRef = "hack0";
const FALLBACK_HREF = launchesPageUrl(REF);
const FALLBACK_LINK_TEXT = "Abrir la página de lanzamientos";

const OUTCOME_MESSAGE: Record<LaunchesSubscribeOutcome, string> = {
  queued: "Revisa tu bandeja de entrada y confirma tu suscripción.",
  deferred: "Guardamos tu correo. El correo de confirmación llega en los próximos días.",
  rate_limited: "Demasiados intentos. Intenta de nuevo más tarde.",
  invalid: "La suscripción no está disponible ahora. Puedes suscribirte directo en crafter.run.",
  unavailable: "La suscripción no está disponible ahora. Puedes suscribirte directo en crafter.run.",
};

const NEEDS_FALLBACK: LaunchesSubscribeOutcome[] = ["rate_limited", "invalid", "unavailable"];

/** Crafter.run keeps the address; both of these leave nothing more to confirm on this page. */
function accepted(outcome: LaunchesSubscribeOutcome | null): boolean {
  return outcome === "queued" || outcome === "deferred";
}

function FallbackLink() {
  return (
    <a href={FALLBACK_HREF} target="_blank" rel="noopener noreferrer">
      {FALLBACK_LINK_TEXT}
    </a>
  );
}

function LaunchesStatus({ outcome }: { outcome: LaunchesSubscribeOutcome | null }) {
  if (outcome === null) return <p className="launches-status" role="status" />;
  return (
    <p className="launches-status" role="status">
      {OUTCOME_MESSAGE[outcome]} {NEEDS_FALLBACK.includes(outcome) && <FallbackLink />}
    </p>
  );
}

function LaunchesFallback() {
  return (
    <div className="launches-act">
      <a className="btn primary" href={FALLBACK_HREF} target="_blank" rel="noopener noreferrer">
        Recibir los lanzamientos
      </a>
    </div>
  );
}

/**
 * One-click opt-in for the signed-in address. The caller keys this by Clerk user and email, so a different
 * account starts from a clean slate, and a request that lands after unmount is dropped instead of applied.
 */
function LaunchesOptIn({ email }: { email: string }) {
  const consentId = useId();
  const active = useRef(true);
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<LaunchesSubscribeOutcome | null>(null);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  async function subscribe() {
    if (sending) return;
    setSending(true);
    const result = await subscribeToCrafterLaunches(email, REF);
    if (!active.current) return;
    setSending(false);
    setOutcome(result);
  }

  return (
    <div className="launches-act">
      <button
        type="button"
        className="btn primary"
        disabled={sending || accepted(outcome)}
        aria-describedby={consentId}
        onClick={subscribe}
      >
        {sending ? "Suscribiendo..." : `Suscribirme como ${email}`}
      </button>
      <p className="consent" id={consentId}>
        {CRAFTER_LAUNCHES_CONSENT_ES}
      </p>
      <LaunchesStatus outcome={outcome} />
    </div>
  );
}

/**
 * Opt-in to Crafter Station's weekly launches email.
 * The session is read on the client so the home page keeps prerendering as static.
 */
export function LaunchesCta() {
  const { isLoaded, user } = useUser();
  const email = isLoaded ? pickLaunchesEmail(user) : null;
  const identity = `${user?.id ?? ""}:${email ?? ""}`;

  return (
    <div className="workshop launches">
      <div>
        <h2>Lanzamientos semanales de Crafter Station</h2>
        <p>
          Un correo por semana con los próximos lanzamientos de productos open source y AI de Crafter Station. Sin relleno, y con un enlace
          para darte de baja cuando quieras.
        </p>
      </div>
      {email === null ? <LaunchesFallback /> : <LaunchesOptIn key={identity} email={email} />}
    </div>
  );
}
