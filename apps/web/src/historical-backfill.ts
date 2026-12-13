import { type JobCandidate } from "../../../packages/core/src/types";
import type { StudentConsultingHistoricalApplication } from "../../../packages/studentconsulting/src/provider";
import { ensureMonthlyActivityExport } from "./activity-export";
import { loadVerifiedReportApplications } from "./report-storage";
import { withStudentConsultingProvider, type ProviderEnv } from "./providers";
import { reconcileMonthlyApplicationSlotState } from "./quota";
import { getApplicationForJob, persistJob } from "./storage";

export interface HistoricalBackfillEnv extends ProviderEnv {
  DB: D1Database;
}

export interface StudentConsultingBackfillResult {
  month: string;
  observed: number;
  imported: number;
  externalIds: string[];
  exportCreated: boolean;
}

export async function backfillStudentConsultingMonth(
  env: HistoricalBackfillEnv,
  month: string,
): Promise<StudentConsultingBackfillResult> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error("BACKFILL_MONTH_INVALID");
  }

  const history = await withStudentConsultingProvider(env, async (provider) => {
    const auth = await provider.authenticate();
    if (auth.status !== "authenticated") {
      throw new Error(
        `STUDENTCONSULTING_BACKFILL_AUTH_FAILED: ${
          "message" in auth && auth.message ? auth.message : auth.status
        }`,
      );
    }
    return provider.loadApplicationHistory(month);
  });

  if (history.length === 0) {
    throw new Error(`STUDENTCONSULTING_BACKFILL_EMPTY: no applications found for ${month}`);
  }

  const uniqueHistory = new Map<string, StudentConsultingHistoricalApplication>();
  for (const application of history) {
    if (!/^\d{1,20}$/.test(application.externalId) || !application.title.trim() || application.title.length > 300) {
      throw new Error("STUDENTCONSULTING_BACKFILL_RECORD_INVALID");
    }
    uniqueHistory.set(application.externalId, application);
  }
  const ordered = [...uniqueHistory.values()].sort((left, right) => {
    const time = Date.parse(left.applicationTime) - Date.parse(right.applicationTime);
    if (Number.isFinite(time) && time !== 0) return time;
    return left.externalId.localeCompare(right.externalId, "sv");
  });
  const verifiedAt = new Date().toISOString();
  let imported = 0;

  for (const application of ordered) {
    const appliedAt = normalizeApplicationTime(application.applicationTime, month);
    const existing = await getApplicationForJob(
      env.DB,
      "studentconsulting",
      application.externalId,
    );
    if (existing && existing.report_month !== month) {
      throw new Error(
        `BACKFILL_MONTH_CONFLICT: StudentConsulting ${application.externalId} already belongs to ${existing.report_month}`,
      );
    }

    const job = toJobCandidate(application);
    const jobId = await persistJob(env.DB, job);
    const applicationId = existing?.id ?? `history:studentconsulting:${application.externalId}`;

    await env.DB.prepare(
      `INSERT INTO applications
         (id, job_id, status, applied_at, verified_at, report_month, automation_run_id)
         VALUES (?, ?, 'verified', ?, ?, ?, NULL)
         ON CONFLICT(job_id) DO UPDATE SET
           status = 'verified',
           applied_at = COALESCE(applications.applied_at, excluded.applied_at),
           verified_at = COALESCE(applications.verified_at, excluded.verified_at),
           updated_at = CURRENT_TIMESTAMP`,
    )
      .bind(applicationId, jobId, appliedAt, verifiedAt, month)
      .run();

    await reconcileMonthlyApplicationSlotState(env.DB, applicationId, "verified");

    await env.DB.prepare(
      `INSERT OR IGNORE INTO application_attempts
         (id, application_id, attempt_no, status, started_at, finished_at)
         VALUES (?, ?, 1, 'verified', ?, ?)`,
    )
      .bind(`history-attempt:${application.externalId}`, applicationId, appliedAt, verifiedAt)
      .run();
    imported += 1;
  }

  const verified = await loadVerifiedReportApplications(env.DB, month);
  const exportCreated =
    (await ensureMonthlyActivityExport(env.DB, month, verified))?.created ?? false;

  return {
    month,
    observed: history.length,
    imported,
    externalIds: ordered.map((application) => application.externalId),
    exportCreated,
  };
}

function toJobCandidate(application: StudentConsultingHistoricalApplication): JobCandidate {
  const country = normalizeCountry(application.country, application.countryCode);
  const scope = normalizeScope(application.scope, application.title);
  const sourceUrl = `https://www.studentconsulting.com/redirect-job?id=${encodeURIComponent(
    application.externalId,
  )}&language=sv-SE`;
  return {
    provider: "studentconsulting",
    externalId: application.externalId,
    title: application.title,
    employer: "StudentConsulting",
    location: application.location,
    country: country.country,
    countryCode: country.countryCode,
    isInternational: country.countryCode ? country.countryCode !== "SE" : false,
    occupation: application.occupation,
    scope,
    applicationUrl: sourceUrl,
    applicationReference: `studentconsulting-history:${application.externalId}`,
    sourceUrl,
  };
}

const COUNTRY_CODES = new Map<string, { country: string; countryCode: string }>([
  ["SE", { country: "Sverige", countryCode: "SE" }],
  ["SWE", { country: "Sverige", countryCode: "SE" }],
  ["752", { country: "Sverige", countryCode: "SE" }],
  ["NO", { country: "Norge", countryCode: "NO" }],
  ["NOR", { country: "Norge", countryCode: "NO" }],
  ["578", { country: "Norge", countryCode: "NO" }],
  ["DK", { country: "Danmark", countryCode: "DK" }],
  ["DNK", { country: "Danmark", countryCode: "DK" }],
  ["208", { country: "Danmark", countryCode: "DK" }],
]);
const COUNTRY_NAMES = new Map<string, { country: string; countryCode: string }>([
  ["sverige", { country: "Sverige", countryCode: "SE" }],
  ["sweden", { country: "Sverige", countryCode: "SE" }],
  ["norge", { country: "Norge", countryCode: "NO" }],
  ["norway", { country: "Norge", countryCode: "NO" }],
  ["danmark", { country: "Danmark", countryCode: "DK" }],
  ["denmark", { country: "Danmark", countryCode: "DK" }],
]);

function normalizeCountry(
  country?: string,
  countryCode?: string,
): { country?: string; countryCode?: string } {
  const trimmedCountry = country?.trim();
  const normalizedCode = countryCode?.trim().toUpperCase();
  const normalizedName = trimmedCountry?.toLocaleLowerCase("sv-SE") ?? "";
  const resolved =
    (normalizedCode ? COUNTRY_CODES.get(normalizedCode) : undefined) ??
    COUNTRY_NAMES.get(normalizedName);
  if (resolved) {
    return {
      country: trimmedCountry === undefined || trimmedCountry === "" ? resolved.country : trimmedCountry,
      countryCode: resolved.countryCode,
    };
  }
  return {
    country: trimmedCountry === "" ? undefined : trimmedCountry,
    countryCode: normalizedCode === "" ? undefined : normalizedCode,
  };
}

function normalizeScope(scope: string | undefined, title: string): string {
  const value = scope?.trim();
  const normalized = value?.toLocaleLowerCase("sv-SE") ?? "";
  if (/full.?time|heltid/.test(normalized)) return "Heltid";
  if (/part.?time|deltid|extra/.test(normalized)) return "Deltid/Extra";
  const titleNormalized = title.toLocaleLowerCase("sv-SE");
  if (/(^|[^a-zåäö])heltid([^a-zåäö]|$)/u.test(titleNormalized)) return "Heltid";
  if (/(^|[^a-zåäö])deltid([^a-zåäö]|$)/u.test(titleNormalized)) return "Deltid/Extra";
  if (value === undefined || value === "") return "Kontrollera annonsen";
  return value;
}

function normalizeApplicationTime(value: string, month: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) {
    throw new Error(`BACKFILL_APPLICATION_TIME_INVALID: ${value}`);
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Stockholm",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(parsed);
  const year = parts.find((part) => part.type === "year")?.value;
  const monthPart = parts.find((part) => part.type === "month")?.value;
  if (`${year}-${monthPart}` !== month) {
    throw new Error(`BACKFILL_APPLICATION_TIME_OUTSIDE_MONTH: ${value}`);
  }
  return parsed.toISOString();
}
