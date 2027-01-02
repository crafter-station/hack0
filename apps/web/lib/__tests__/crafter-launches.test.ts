import { expect, test } from "bun:test";
import {
  CRAFTER_LAUNCHES_CONSENT_ES,
  type LaunchesSubscribeOutcome,
  launchesPageUrl,
  pickLaunchesEmail,
  subscribeToCrafterLaunches,
} from "../crafter-launches";

const originalFetch = globalThis.fetch;
const DOMAIN = "@example.com";

/** Types a stub as `fetch` without a double cast; the tests only call it. */
function asFetch(fn: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>): typeof fetch {
  return Object.assign(fn, { preconnect: originalFetch.preconnect });
}

function stubFetch(answer: () => Promise<Response>) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const impl = asFetch((input, init) => {
    calls.push({ url: String(input), init });
    return answer();
  });
  return { calls, impl };
}

function reply(status: number, body: unknown) {
  return () => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
}

function verifiedWith(emailAddress: string) {
  return { emailAddress, verification: { status: "verified" } };
}

function addressOfLength(length: number): string {
  return `${"a".repeat(length - DOMAIN.length)}${DOMAIN}`;
}

const verifiedSecondary = verifiedWith("Ana@Example.COM");

test("pickLaunchesEmail skips an unverified primary and takes the verified secondary", () => {
  const user = {
    primaryEmailAddress: { emailAddress: "viejo@example.com", verification: { status: "unverified" } },
    emailAddresses: [{ emailAddress: "viejo@example.com", verification: { status: "unverified" } }, verifiedSecondary],
  };
  expect(pickLaunchesEmail(user)).toBe("ana@example.com");
});

test("pickLaunchesEmail normalises case and surrounding whitespace", () => {
  expect(pickLaunchesEmail({ emailAddresses: [verifiedWith("  Ana@Example.COM  ")] })).toBe("ana@example.com");
});

test("pickLaunchesEmail refuses a GitHub noreply address", () => {
  const user = { primaryEmailAddress: verifiedWith("123+ana@users.noreply.github.com") };
  expect(pickLaunchesEmail(user)).toBeNull();
});

test("pickLaunchesEmail treats a missing verification as ineligible", () => {
  expect(pickLaunchesEmail({ primaryEmailAddress: { emailAddress: "ana@example.com" } })).toBeNull();
  expect(pickLaunchesEmail({ primaryEmailAddress: { emailAddress: "ana@example.com", verification: null } })).toBeNull();
});

test("pickLaunchesEmail returns null without a user or without a shaped address", () => {
  expect(pickLaunchesEmail(null)).toBeNull();
  expect(pickLaunchesEmail(undefined)).toBeNull();
  expect(pickLaunchesEmail({ emailAddresses: [] })).toBeNull();
  expect(pickLaunchesEmail({ primaryEmailAddress: verifiedWith("ana@example") })).toBeNull();
});

test("pickLaunchesEmail keeps 254 characters and drops 255", () => {
  expect(addressOfLength(254)).toHaveLength(254);
  expect(pickLaunchesEmail({ primaryEmailAddress: verifiedWith(addressOfLength(254)) })).toBe(addressOfLength(254));
  expect(addressOfLength(255)).toHaveLength(255);
  expect(pickLaunchesEmail({ primaryEmailAddress: verifiedWith(addressOfLength(255)) })).toBeNull();
});

test("launchesPageUrl carries the ref and nothing else", () => {
  const url = new URL(launchesPageUrl("hack0"));
  expect(url.origin + url.pathname).toBe("https://crafter.run/es/launches");
  expect(Array.from(url.searchParams.entries())).toEqual([["ref", "hack0"]]);
  expect(Array.from(new URL(launchesPageUrl("hack0-footer")).searchParams.entries())).toEqual([["ref", "hack0-footer"]]);
});

test("the consent line matches the one crafter.run shows", () => {
  expect(CRAFTER_LAUNCHES_CONSENT_ES).toBe(
    "Al suscribirte, aceptas recibir un correo por semana de Crafter Station sobre próximos lanzamientos. Puedes darte de baja cuando quieras.",
  );
});

test("subscribeToCrafterLaunches posts the opted-in address with the hack0 ref", async () => {
  const { calls, impl } = stubFetch(reply(202, { status: "accepted", delivery: "queued" }));
  expect(await subscribeToCrafterLaunches("ana@example.com", "hack0", impl)).toBe("queued");
  const [call] = calls;
  expect(call?.url).toBe("https://crafter.run/api/launches/subscribe");
  expect(call?.init?.method).toBe("POST");
  expect(call?.init?.mode).toBe("cors");
  expect(call?.init?.credentials).toBe("omit");
  expect(call?.init?.cache).toBe("no-store");
  expect(call?.init?.redirect).toBe("error");
  expect(call?.init?.headers).toEqual({ "Content-Type": "application/json" });
  expect(JSON.parse(String(call?.init?.body))).toEqual({ email: "ana@example.com", locale: "es", ref: "hack0" });
  expect(call?.init?.signal).toBeInstanceOf(AbortSignal);
});

test("a deferred delivery is an accepted outcome", async () => {
  const { impl } = stubFetch(reply(202, { status: "accepted", delivery: "deferred" }));
  expect(await subscribeToCrafterLaunches("ana@example.com", "hack0", impl)).toBe("deferred");
});

test("400 is invalid and 429 is rate limited", async () => {
  const invalid = stubFetch(reply(400, { error: { code: "invalid_email" } }));
  expect(await subscribeToCrafterLaunches("ana@example.com", "hack0", invalid.impl)).toBe("invalid");
  const limited = stubFetch(reply(429, { error: { code: "rate_limited" } }));
  expect(await subscribeToCrafterLaunches("ana@example.com", "hack0", limited.impl)).toBe("rate_limited");
});

test("403, 503, an unexpected 202, a redirect and a network failure all fall back to unavailable", async () => {
  const outcomes: LaunchesSubscribeOutcome[] = [];
  for (const status of [307, 403, 503]) {
    const stub = stubFetch(reply(status, { error: { code: "nope" } }));
    outcomes.push(await subscribeToCrafterLaunches("ana@example.com", "hack0", stub.impl));
  }
  const odd = stubFetch(reply(202, { status: "accepted" }));
  outcomes.push(await subscribeToCrafterLaunches("ana@example.com", "hack0", odd.impl));
  const offline = stubFetch(() => Promise.reject(new Error("offline")));
  outcomes.push(await subscribeToCrafterLaunches("ana@example.com", "hack0", offline.impl));
  expect(outcomes).toEqual(["unavailable", "unavailable", "unavailable", "unavailable", "unavailable"]);
});

test("a non-JSON error body still maps by status", async () => {
  const html = stubFetch(() => Promise.resolve(new Response("<html>too many</html>", { status: 429 })));
  expect(await subscribeToCrafterLaunches("ana@example.com", "hack0", html.impl)).toBe("rate_limited");
});
