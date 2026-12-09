// Supabase Edge Function: report-notify
// Отправляет уведомление администратору в Telegram при новой жалобе на анкету.
//
// Настройка в Supabase Dashboard:
//   1. Edge Functions -> report-notify -> Details -> Verify JWT: ВЫКЛЮЧИТЬ (--no-verify-jwt)
//   2. Edge Functions -> Secrets:
//        WAVE_JWT_SECRET  — уже задан (используется telegram-auth)
//        BOT_TOKEN        — уже задан (токен @DatingWave_bot)
//        APP_URL          — уже задан (HTTPS-адрес Mini App)
//        ADMIN_TG_ID      — НОВЫЙ секрет: ваш числовой Telegram ID (узнать можно у @userinfobot),
//                           либо несколько ID через запятую. Админ должен хотя бы раз нажать /start в боте.
//        NOTIFY_SECRET    — уже задан (опционально, для вызова из триггера БД через pg_net)
//        ALLOWED_ORIGINS  — (опционально) доп. origin-адреса Mini App через запятую

const ALLOWED_REASONS = new Set([
  "fake",
  "spam",
  "inappropriate",
  "scam",
  "other",
]);

const REASON_LABELS: Record<string, string> = {
  fake: "Фейк или чужие фото",
  spam: "Спам или реклама",
  inappropriate: "Оскорбления или 18+ контент",
  scam: "Мошенничество",
  other: "Другая причина",
};

const AVATAR_PATH_RE = /^[-0-9]+\/[A-Za-z0-9_.-]+$/;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const REPORT_FRESHNESS_MS = 10 * 60 * 1000;

interface JwtPayload {
  sub?: string;
  role?: string;
  exp?: number;
}

interface ReportRow {
  from_user: number;
  target_user?: number;
  target_id?: number;
  reason?: string | null;
  details?: string | null;
  created_at?: string | null;
}

interface ProfileRow {
  tg_id: number;
  name?: string | null;
  age?: number | null;
  city?: string | null;
  gender?: string | null;
  tg_username?: string | null;
  bio?: string | null;
  photo_path?: string | null;
  is_hidden?: boolean | null;
}

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

function base64UrlToBytes(input: string): Uint8Array {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function verifyWaveJwt(
  token: string,
  secret: string,
): Promise<{ tgId: number } | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [rawHeader, rawPayload, rawSig] = parts;
  if (!rawHeader || !rawPayload || !rawSig) return null;

  let header: { alg?: string } | null = null;
  let payload: JwtPayload | null = null;
  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(rawHeader)));
    payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(rawPayload)));
  } catch {
    return null;
  }

  if (!header || header.alg !== "HS256" || !payload) return null;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const data = new TextEncoder().encode(`${rawHeader}.${rawPayload}`);
  const sigBytes = base64UrlToBytes(rawSig);
  const validSig = await crypto.subtle.verify("HMAC", key, sigBytes, data);
  if (!validSig) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
  if (payload.role && payload.role !== "authenticated") return null;

  const tgId = Number(payload.sub);
  if (!Number.isSafeInteger(tgId) || tgId === 0) return null;
  return { tgId };
}

function getAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();
  const appUrl = Deno.env.get("APP_URL");
  if (appUrl) {
    try {
      const parsed = new URL(appUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        allowed.add(parsed.origin);
      }
    } catch {
      // ignore invalid APP_URL
    }
  }
  const extra = Deno.env.get("ALLOWED_ORIGINS") || "";
  for (const raw of extra.split(",")) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        allowed.add(parsed.origin);
      }
    } catch {
      // ignore invalid origin
    }
  }
  return allowed;
}

function buildCorsHeaders(req: Request, allowedOrigins: Set<string>): Record<string, string> {
  const headers: Record<string, string> = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  };
  const origin = req.headers.get("origin");
  if (origin && allowedOrigins.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  } else if (origin) {
    console.warn("CORS origin not in allowlist:", origin, "Allowed:", [...allowedOrigins]);
  }
  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function truncateText(value: string, maxLen: number): string {
  const clean = value.trim().replace(/\s+/g, " ");
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function parseAdminChatIds(raw: string | undefined): number[] {
  if (!raw) return [];
  const ids = new Set<number>();
  for (const part of raw.split(/[\s,;]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const n = Number(trimmed);
    if (Number.isSafeInteger(n) && n !== 0) {
      ids.add(n);
    }
    if (ids.size >= 10) break;
  }
  return [...ids];
}

function getSafeAppUrl(raw: string | undefined): string {
  if (!raw) return "";
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === "https:") return parsed.toString();
  } catch {
    // ignore
  }
  return "";
}

function formatUserLine(
  tgId: number,
  profile: ProfileRow | undefined,
  includeBio: boolean,
  withTgLink: boolean,
): string[] {
  const lines: string[] = [];
  const displayName = profile?.name ? profile.name.trim() : `Пользователь ${tgId}`;
  const agePart = typeof profile?.age === "number" && profile.age > 0 ? `, ${profile.age}` : "";
  const cityPart = profile?.city ? ` · ${escapeHtml(profile.city.trim())}` : "";
  const label = `${escapeHtml(displayName)}${agePart}`;
  const profileLink = withTgLink && tgId > 0
    ? `<a href="tg://user?id=${tgId}">${label}</a>${cityPart}`
    : `<b>${label}</b>${cityPart}`;
  lines.push(profileLink);

  const rawUsername = profile?.tg_username ? profile.tg_username.trim().replace(/^@+/, "") : "";
  const usernamePart = rawUsername
    ? `@${escapeHtml(rawUsername)}`
    : "без @username";
  const hiddenPart = profile?.is_hidden ? " · <i>анкета скрыта</i>" : "";
  const testPart = tgId < 0 ? " · <i>тестовый профиль</i>" : "";
  lines.push(`${usernamePart} · ID: <code>${tgId}</code>${hiddenPart}${testPart}`);

  if (includeBio && profile?.bio && profile.bio.trim()) {
    lines.push(`<i>О себе:</i> ${escapeHtml(truncateText(profile.bio, 200))}`);
  }
  return lines;
}

function buildAlertMessage(
  reasonLabel: string,
  details: string,
  targetId: number,
  reporterId: number,
  targetProfile: ProfileRow | undefined,
  reporterProfile: ProfileRow | undefined,
  totalReports: number | null,
  withTgLinks: boolean,
): string {
  const lines: string[] = [
    "⚠️ <b>Новая жалоба в Wave</b>",
    "",
    `<b>Причина:</b> ${escapeHtml(reasonLabel)}`,
  ];
  if (details) {
    lines.push(`<b>Комментарий:</b> ${escapeHtml(details)}`);
  }

  lines.push("");
  lines.push("<b>На кого пожаловались:</b>");
  lines.push(...formatUserLine(targetId, targetProfile, true, withTgLinks));
  if (typeof totalReports === "number") {
    lines.push(`Всего жалоб на анкету: <b>${totalReports}</b>`);
  }

  lines.push("");
  lines.push("<b>Кто отправил:</b>");
  lines.push(...formatUserLine(reporterId, reporterProfile, false, withTgLinks));
  return lines.join("\n");
}

async function fetchLatestReport(
  supabaseUrl: string,
  serviceKey: string,
  reporterId: number,
  targetId: number,
): Promise<ReportRow | null> {
  const qs = new URLSearchParams({
    from_user: `eq.${reporterId}`,
    target_user: `eq.${targetId}`,
    select: "*",
    order: "created_at.desc",
    limit: "1",
  });
  let res = await fetch(`${supabaseUrl}/rest/v1/reports?${qs.toString()}`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    const qsFallback = new URLSearchParams({
      from_user: `eq.${reporterId}`,
      target_user: `eq.${targetId}`,
      select: "*",
      limit: "1",
    });
    res = await fetch(`${supabaseUrl}/rest/v1/reports?${qsFallback.toString()}`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      signal: AbortSignal.timeout(5000),
    });
  }
  if (!res.ok) {
    console.error("Failed to fetch report:", res.status, await res.text().catch(() => ""));
    return null;
  }
  const rows = (await res.json()) as ReportRow[];
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

async function fetchTargetReportCount(
  supabaseUrl: string,
  serviceKey: string,
  targetId: number,
): Promise<number | null> {
  const qs = new URLSearchParams({
    target_user: `eq.${targetId}`,
    select: "target_user",
  });
  const res = await fetch(`${supabaseUrl}/rest/v1/reports?${qs.toString()}`, {
    method: "HEAD",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      Prefer: "count=exact",
    },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return null;
  const contentRange = res.headers.get("content-range") || "";
  const slashIdx = contentRange.lastIndexOf("/");
  if (slashIdx === -1) return null;
  const total = Number(contentRange.slice(slashIdx + 1));
  return Number.isSafeInteger(total) && total >= 0 ? total : null;
}

async function fetchProfiles(
  supabaseUrl: string,
  serviceKey: string,
  ids: number[],
): Promise<Map<number, ProfileRow>> {
  const map = new Map<number, ProfileRow>();
  const qs = new URLSearchParams({
    tg_id: `in.(${ids.join(",")})`,
    select: "tg_id,name,age,city,gender,tg_username,bio,photo_path,is_hidden",
  });
  const res = await fetch(`${supabaseUrl}/rest/v1/profiles?${qs.toString()}`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    console.error("Failed to fetch profiles:", res.status);
    return map;
  }
  const rows = (await res.json()) as ProfileRow[];
  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (row && typeof row.tg_id === "number") {
        map.set(row.tg_id, row);
      }
    }
  }
  return map;
}

async function fetchAvatarBlob(
  supabaseUrl: string,
  serviceKey: string,
  photoPath: string | null | undefined,
): Promise<Blob | null> {
  if (!photoPath || !AVATAR_PATH_RE.test(photoPath)) return null;
  try {
    const res = await fetch(`${supabaseUrl}/storage/v1/object/avatars/${photoPath}`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.size || blob.size > MAX_PHOTO_BYTES) return null;
    return blob;
  } catch {
    return null;
  }
}

async function sendTelegramMessage(
  botToken: string,
  chatId: number,
  htmlText: string,
  safeAppUrl: string,
): Promise<{ ok: boolean; status: number; body: string }> {
  const replyMarkup = safeAppUrl && chatId > 0
    ? { inline_keyboard: [[{ text: "Открыть Wave", web_app: { url: safeAppUrl } }]] }
    : undefined;
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text: htmlText,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;

  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });
  const body = res.ok ? "" : await res.text().catch(() => "");
  return { ok: res.ok, status: res.status, body };
}

async function sendTelegramAlert(
  botToken: string,
  chatId: number,
  richHtmlText: string,
  plainHtmlText: string,
  safeAppUrl: string,
  photoBlob: Blob | null,
): Promise<boolean> {
  const replyMarkup = safeAppUrl && chatId > 0
    ? { inline_keyboard: [[{ text: "Открыть Wave", web_app: { url: safeAppUrl } }]] }
    : undefined;

  if (photoBlob && richHtmlText.length <= 950) {
    try {
      const form = new FormData();
      form.append("chat_id", String(chatId));
      form.append("photo", photoBlob, "profile.jpg");
      form.append("caption", richHtmlText);
      form.append("parse_mode", "HTML");
      if (replyMarkup) {
        form.append("reply_markup", JSON.stringify(replyMarkup));
      }
      const photoRes = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(8000),
      });
      if (photoRes.ok) return true;
      const errBody = await photoRes.text().catch(() => "");
      console.warn("Telegram sendPhoto failed, falling back to sendMessage:", photoRes.status, errBody.slice(0, 200));
    } catch (err) {
      console.warn("Telegram sendPhoto error:", err);
    }
  }

  const res1 = await sendTelegramMessage(botToken, chatId, richHtmlText, safeAppUrl);
  if (res1.ok) return true;
  console.warn("Telegram sendMessage with tg:// links failed:", res1.status, res1.body.slice(0, 200));

  // Фолбэк без tg://user?id= ссылок и без web_app-кнопки на случай ограничений приватности Telegram
  const res2 = await sendTelegramMessage(botToken, chatId, plainHtmlText, "");
  if (!res2.ok) {
    console.error("Telegram sendMessage fallback failed:", res2.status, res2.body.slice(0, 200));
    return false;
  }
  return true;
}

Deno.serve(async (req) => {
  const allowedOrigins = getAllowedOrigins();
  const corsHeaders = buildCorsHeaders(req, allowedOrigins);

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method === "GET") {
    return jsonResponse({ ok: true, service: "report-notify" }, 200, corsHeaders);
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method Not Allowed" }, 405, corsHeaders);
  }

  const jwtSecret = Deno.env.get("WAVE_JWT_SECRET");
  const notifySecret = Deno.env.get("NOTIFY_SECRET") || "";
  const botToken = Deno.env.get("BOT_TOKEN");
  const adminIds = parseAdminChatIds(Deno.env.get("ADMIN_TG_ID"));
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const safeAppUrl = getSafeAppUrl(Deno.env.get("APP_URL"));

  if (!botToken || !adminIds.length || !supabaseUrl || !serviceKey) {
    console.error("Missing required config:", {
      hasBotToken: !!botToken,
      adminCount: adminIds.length,
      hasSupabaseUrl: !!supabaseUrl,
      hasServiceKey: !!serviceKey,
    });
    return jsonResponse({ error: "Server misconfigured" }, 500, corsHeaders);
  }

  let body: {
    from_user?: unknown;
    reporter_id?: unknown;
    target_user?: unknown;
    target_id?: unknown;
    reason?: unknown;
    details?: unknown;
  } | null = null;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Bad Request" }, 400, corsHeaders);
  }

  const incomingNotifySecret = req.headers.get("x-notify-secret") || "";
  const isInternalTrigger = !!(
    notifySecret &&
    incomingNotifySecret &&
    timingSafeEqual(incomingNotifySecret, notifySecret)
  );

  let reporterId = 0;
  if (isInternalTrigger) {
    reporterId = Number(body?.from_user ?? body?.reporter_id);
    if (!Number.isSafeInteger(reporterId) || reporterId === 0) {
      return jsonResponse({ error: "Invalid from_user" }, 400, corsHeaders);
    }
  } else {
    if (!jwtSecret) {
      console.error("Missing WAVE_JWT_SECRET");
      return jsonResponse({ error: "Server misconfigured" }, 500, corsHeaders);
    }
    const authHeader = req.headers.get("authorization") || "";
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!match) {
      console.warn("Missing Bearer token");
      return jsonResponse({ error: "Unauthorized" }, 401, corsHeaders);
    }
    const authUser = await verifyWaveJwt(match[1], jwtSecret);
    if (!authUser) {
      console.warn("Invalid or expired Wave JWT");
      return jsonResponse({ error: "Unauthorized" }, 401, corsHeaders);
    }
    reporterId = authUser.tgId;
  }

  const targetId = Number(body?.target_user ?? body?.target_id);
  if (!Number.isSafeInteger(targetId) || targetId === 0 || targetId === reporterId) {
    console.warn("Invalid target_user/target_id:", body?.target_user ?? body?.target_id);
    return jsonResponse({ error: "Invalid target_user" }, 400, corsHeaders);
  }

  const reportRow = await fetchLatestReport(supabaseUrl, serviceKey, reporterId, targetId);
  if (!reportRow && !isInternalTrigger) {
    console.warn("Report not found in DB:", { reporterId, targetId });
    return jsonResponse({ error: "Report not found" }, 404, corsHeaders);
  }

  if (reportRow && !isInternalTrigger && reportRow.created_at) {
    const createdMs = Date.parse(reportRow.created_at);
    if (Number.isFinite(createdMs) && Date.now() - createdMs > REPORT_FRESHNESS_MS) {
      console.log("Skipping stale report notification:", { reporterId, targetId });
      return jsonResponse({ ok: true, skipped: "stale" }, 200, corsHeaders);
    }
  }

  const rawReason = typeof reportRow?.reason === "string" && reportRow.reason
    ? reportRow.reason
    : (typeof body?.reason === "string" ? body.reason : "other");
  const reasonCode = ALLOWED_REASONS.has(rawReason) ? rawReason : "other";
  const reasonLabel = REASON_LABELS[reasonCode] || REASON_LABELS.other;

  const rawDetails = typeof reportRow?.details === "string" && reportRow.details.trim()
    ? reportRow.details
    : (typeof body?.details === "string" ? body.details : "");
  const details = rawDetails.trim() ? truncateText(rawDetails, 400) : "";

  const [profiles, totalReports] = await Promise.all([
    fetchProfiles(supabaseUrl, serviceKey, [reporterId, targetId]),
    fetchTargetReportCount(supabaseUrl, serviceKey, targetId),
  ]);

  const targetProfile = profiles.get(targetId);
  const reporterProfile = profiles.get(reporterId);
  const photoBlob = await fetchAvatarBlob(supabaseUrl, serviceKey, targetProfile?.photo_path);

  const richMessage = buildAlertMessage(
    reasonLabel,
    details,
    targetId,
    reporterId,
    targetProfile,
    reporterProfile,
    totalReports,
    true,
  );
  const plainMessage = buildAlertMessage(
    reasonLabel,
    details,
    targetId,
    reporterId,
    targetProfile,
    reporterProfile,
    totalReports,
    false,
  );

  const results = await Promise.all(
    adminIds.map((chatId) =>
      sendTelegramAlert(botToken, chatId, richMessage, plainMessage, safeAppUrl, photoBlob)
    ),
  );
  const sentCount = results.filter(Boolean).length;
  console.log("report-notify processed:", { reporterId, targetId, sentCount, totalAdmins: adminIds.length });

  if (!sentCount) {
    return jsonResponse({ error: "Failed to deliver notification" }, 502, corsHeaders);
  }

  return jsonResponse({ ok: true, sent: sentCount, total: adminIds.length }, 200, corsHeaders);
});
