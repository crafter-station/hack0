import { createOnRequestError, registerCrafterTelemetry } from "@crafter/telemetry/next";

export function register() {
  registerCrafterTelemetry({
    serviceName: process.env.VERCEL_PROJECT_NAME ?? "hack0",
  });
}

export const onRequestError = createOnRequestError({
  app: "hack0",
  repo: "crafter-station/hack0",
  release: process.env.VERCEL_GIT_COMMIT_SHA,
  ingestUrl: process.env.CRAFTER_TELEMETRY_INGEST_URL,
  ingestToken: process.env.CRAFTER_TELEMETRY_INGEST_TOKEN,
});
