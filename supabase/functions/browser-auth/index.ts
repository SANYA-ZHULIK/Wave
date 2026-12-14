// Supabase Edge Function: browser-auth
// Выдаёт Wave JWT для браузера после подтверждения входа в Telegram-боте @DatingWave_bot.
//
// Настройка в Supabase Dashboard:
//   1. Edge Functions -> browser-auth -> Details -> Verify JWT: ВЫКЛЮЧИТЬ (--no-verify-jwt)
//   2. Edge Functions -> Secrets (используются уже существующие + ALLOWED_ORIGINS):
//        WAVE_JWT_SECRET  — уже задан (используется telegram-auth и report-notify)
//        APP_URL          — HTTPS-адрес приложения
//        ALLOWED_ORIGINS  — дополнительные домены браузера через запятую (например превью/основной домен)
//        BOT_USERNAME     — опционально, по умолчанию DatingWave_bot

const DEFAULT_BOT_USERNAME = "DatingWave_bot";
const CODE_RE = /^auth_[A-Za-z0-9_-]{16,56}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/;
const CHALLENGE_TTL_SEC = 5 * 60;          // 5 минут на подтверждение в боте
const SESSION_TTL_SEC = 30 * 24 * 60 * 60; // 30 дней браузерной сессии
const JWT_TTL_SEC = 60 * 60;               // 1 час жизни рабочего JWT
const START_RATE_WINDOW_MS = 60 * 1000;    // окно 1 минута для лимита start
const START_RATE_MAX_PER_IP = 10;          // макс. 10 стартов входа в минуту с одного IP
const START_GLOBAL_MAX_PER_MIN = 250;      // защита от массового флуда challenge-таблицы

const startRateHits = new Map<string, number[]>();

function getClientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf && cf.trim()) return cf.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff && xff.trim()) return xff.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp && realIp.trim()) return realIp.trim();
  return "unknown";
}

function isStartRateLimited(ip: string): boolean {
  const now = Date.now();
  if (startRateHits.size > 500) {
    for (const [k, list] of startRateHits) {
      const fresh = list.filter((ts) => now - ts < START_RATE_WINDOW_MS);
      if (fresh.length) startRateHits.set(k, fresh);
      else startRateHits.delete(k);
    }
  }
  const prev = (startRateHits.get(ip) || []).filter((ts) => now - ts < START_RATE_WINDOW_MS);
  if (prev.length >= START_RATE_MAX_PER_IP) {
    startRateHits.set(ip, prev);
    return true;
  }
  prev.push(now);
  startRateHits.set(ip, prev);
  return false;
}

interface ChallengeRow {
  code: string;
  status: string;
  tg_id: number | null;
  tg_username: string | null;
  tg_first_name: string | null;
  expires_at: string;
}

interface SessionRow {
  id: string;
  tg_id: number;
  tg_username: string | null;
  tg_first_name: string | null;
  expires_at: string;
}

interface OriginMatcher {
  exact: Set<string>;
  wildcards: Array<{ protocol: string; suffix: string; port: string }>;
}

function addOriginPattern(matcher: OriginMatcher, rawValue: string) {
  const trimmed = rawValue.trim();
  if (!trimmed) return;
  if (trimmed.includes("://*.")) {
    const [proto, rest] = trimmed.split("://*.");
    const protocol = `${proto}:`;
    if ((protocol === "https:" || protocol === "http:") && rest) {
      const slashIdx = rest.indexOf("/");
      const hostPort = slashIdx >= 0 ? rest.slice(0, slashIdx) : rest;
      const colonIdx = hostPort.lastIndexOf(":");
      const host = colonIdx >= 0 ? hostPort.slice(0, colonIdx) : hostPort;
      const port = colonIdx >= 0 ? hostPort.slice(colonIdx + 1) : "";
      if (host && !host.includes("*")) {
        matcher.wildcards.push({ protocol, suffix: `.${host.toLowerCase()}`, port });
      }
    }
    return;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      matcher.exact.add(parsed.origin);
    }
  } catch {
    // ignore invalid origin
  }
}

function getAllowedOrigins(): OriginMatcher {
  const matcher: OriginMatcher = { exact: new Set<string>(), wildcards: [] };
  const appUrl = Deno.env.get("APP_URL");
  if (appUrl) addOriginPattern(matcher, appUrl);
  const extra = Deno.env.get("ALLOWED_ORIGINS") || "";
  for (const raw of extra.split(",")) {
    addOriginPattern(matcher, raw);
  }
  return matcher;
}

function isOriginAllowed(origin: string | null, matcher: OriginMatcher): boolean {
  if (!origin) return false;
  if (matcher.exact.size === 0 && matcher.wildcards.length === 0) return true;
  if (matcher.exact.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    return matcher.wildcards.some((w) =>
      parsed.protocol === w.protocol &&
      parsed.port === w.port &&
      host.endsWith(w.suffix) &&
      host.length > w.suffix.length
    );
  } catch {
    return false;
  }
}

function buildCorsHeaders(req: Request, matcher: OriginMatcher): Record<string, string> {
  const headers: Record<string, string> = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  };
  const origin = req.headers.get("origin");
  if (origin && isOriginAllowed(origin, matcher)) {
    headers["Access-Control-Allow-Origin"] = origin;
  } else if (origin) {
    console.warn("browser-auth CORS origin not in allowlist:", origin);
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
      "Cache-Control": "no-store",
    },
  });
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomToken(byteLen = 24): string {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToBase64Url(buf);
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

async function signWaveJwt(tgId: number, secret: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    sub: String(tgId),
    tg_id: tgId,
    role: "authenticated",
    aud: "authenticated",
    iat: now,
    exp: now + JWT_TTL_SEC,
  };
  const enc = new TextEncoder();
  const hPart = bytesToBase64Url(enc.encode(JSON.stringify(header)));
  const pPart = bytesToBase64Url(enc.encode(JSON.stringify(payload)));
  const signingInput = `${hPart}.${pPart}`;

  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(signingInput));
  return `${signingInput}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

async function supaFetch(
  supabaseUrl: string,
  serviceKey: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  return fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    signal: AbortSignal.timeout(8000),
  });
}

async function cleanupExpired(supabaseUrl: string, serviceKey: string): Promise<void> {
  const nowIso = new Date().toISOString();
  await Promise.all([
    supaFetch(
      supabaseUrl,
      serviceKey,
      `browser_auth_challenges?expires_at=lt.${encodeURIComponent(nowIso)}`,
      { method: "DELETE", headers: { Prefer: "return=minimal" } },
    ).catch(() => {}),
    supaFetch(
      supabaseUrl,
      serviceKey,
      `browser_sessions?expires_at=lt.${encodeURIComponent(nowIso)}`,
      { method: "DELETE", headers: { Prefer: "return=minimal" } },
    ).catch(() => {}),
  ]);
}

async function countRecentPendingChallenges(
  supabaseUrl: string,
  serviceKey: string,
): Promise<number | null> {
  const sinceIso = new Date(Date.now() - START_RATE_WINDOW_MS).toISOString();
  const qs = new URLSearchParams({
    status: "eq.pending",
    created_at: `gte.${sinceIso}`,
    select: "code",
  });
  const res = await supaFetch(supabaseUrl, serviceKey, `browser_auth_challenges?${qs.toString()}`, {
    method: "HEAD",
    headers: { Prefer: "count=exact" },
  });
  if (!res.ok) return null;
  const contentRange = res.headers.get("content-range") || "";
  const slashIdx = contentRange.lastIndexOf("/");
  if (slashIdx === -1) return null;
  const total = Number(contentRange.slice(slashIdx + 1));
  return Number.isSafeInteger(total) && total >= 0 ? total : null;
}

async function fetchCurrentUsername(
  supabaseUrl: string,
  serviceKey: string,
  tgId: number,
): Promise<{ found: boolean; username: string | null }> {
  const qs = new URLSearchParams({
    tg_id: `eq.${tgId}`,
    select: "tg_username",
    limit: "1",
  });
  const res = await supaFetch(supabaseUrl, serviceKey, `profiles?${qs.toString()}`);
  if (!res.ok) return { found: false, username: null };
  const rows = (await res.json()) as Array<{ tg_username?: string | null }>;
  if (!Array.isArray(rows) || !rows.length) return { found: false, username: null };
  const u = rows[0]?.tg_username;
  return {
    found: true,
    username: typeof u === "string" && u.trim() ? u.trim().replace(/^@/, "") : null,
  };
}

Deno.serve(async (req) => {
  const allowedOrigins = getAllowedOrigins();
  const corsHeaders = buildCorsHeaders(req, allowedOrigins);

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method === "GET") {
    return jsonResponse({ ok: true, service: "browser-auth" }, 200, corsHeaders);
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method Not Allowed" }, 405, corsHeaders);
  }

  const origin = req.headers.get("origin");
  if (origin && !isOriginAllowed(origin, allowedOrigins)) {
    return jsonResponse({ error: "Origin not allowed" }, 403, corsHeaders);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const jwtSecret = Deno.env.get("WAVE_JWT_SECRET");
  const botUsername = (Deno.env.get("BOT_USERNAME") || DEFAULT_BOT_USERNAME).trim().replace(/^@/, "");

  if (!supabaseUrl || !serviceKey || !jwtSecret) {
    console.error("Missing required secrets for browser-auth");
    return jsonResponse({ error: "Server misconfigured" }, 500, corsHeaders);
  }

  let body: { action?: unknown; code?: unknown; browser_token?: unknown } | null = null;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Bad Request" }, 400, corsHeaders);
  }

  const action = typeof body?.action === "string" ? body.action.trim() : "";

  if (action === "start") {
    const clientIp = getClientIp(req);
    if (isStartRateLimited(clientIp)) {
      return jsonResponse({ error: "Too many auth requests, try again shortly" }, 429, corsHeaders);
    }
    const recentPending = await countRecentPendingChallenges(supabaseUrl, serviceKey).catch(() => null);
    if (typeof recentPending === "number" && recentPending >= START_GLOBAL_MAX_PER_MIN) {
      return jsonResponse({ error: "Auth service busy, try again shortly" }, 429, corsHeaders);
    }
    if (Math.random() < 0.15) {
      cleanupExpired(supabaseUrl, serviceKey).catch(() => {});
    }
    const code = `auth_${randomToken(18)}`;
    const expiresAt = new Date(Date.now() + CHALLENGE_TTL_SEC * 1000).toISOString();
    const ins = await supaFetch(supabaseUrl, serviceKey, "browser_auth_challenges", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        code,
        status: "pending",
        expires_at: expiresAt,
      }),
    });
    if (!ins.ok) {
      const errBody = await ins.text().catch(() => "");
      console.error("Failed to insert auth challenge:", ins.status, errBody);
      let dbCode = "";
      try {
        const parsed = JSON.parse(errBody) as { code?: unknown };
        if (typeof parsed?.code === "string") dbCode = parsed.code;
      } catch {
        // ignore non-json
      }
      const isMissingTable = ins.status === 404 || dbCode === "PGRST205" || dbCode === "42P01";
      if (isMissingTable) {
        return jsonResponse({
          error: "Database schema missing: run supabase/sql/browser_auth.sql",
          code: "SCHEMA_MISSING",
          dbStatus: ins.status,
          dbCode,
        }, 503, corsHeaders);
      }
      if (dbCode === "42501") {
        return jsonResponse({
          error: "Permission denied for browser_auth_challenges: grant to service_role",
          code: "PERMISSION_DENIED",
          dbStatus: ins.status,
          dbCode,
        }, 500, corsHeaders);
      }
      return jsonResponse({
        error: "Failed to start auth",
        code: dbCode || "DB_INSERT_ERROR",
        dbStatus: ins.status,
      }, 500, corsHeaders);
    }
    const botUrl = `https://t.me/${encodeURIComponent(botUsername)}?start=${encodeURIComponent(code)}`;
    return jsonResponse({
      code,
      botUrl,
      botUsername,
      expiresIn: CHALLENGE_TTL_SEC,
    }, 200, corsHeaders);
  }

  if (action === "poll") {
    const code = typeof body?.code === "string" ? body.code.trim() : "";
    if (!CODE_RE.test(code)) {
      return jsonResponse({ error: "Invalid code" }, 400, corsHeaders);
    }

    const qs = new URLSearchParams({
      code: `eq.${code}`,
      select: "code,status,tg_id,tg_username,tg_first_name,expires_at",
      limit: "1",
    });
    const res = await supaFetch(supabaseUrl, serviceKey, `browser_auth_challenges?${qs.toString()}`);
    if (!res.ok) {
      return jsonResponse({ error: "Database error" }, 500, corsHeaders);
    }
    const rows = (await res.json()) as ChallengeRow[];
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) {
      return jsonResponse({ status: "expired" }, 200, corsHeaders);
    }

    const expiresMs = Date.parse(row.expires_at);
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      return jsonResponse({ status: "expired" }, 200, corsHeaders);
    }

    if (row.status === "cancelled") {
      return jsonResponse({ status: "cancelled" }, 200, corsHeaders);
    }

    if (row.status === "pending") {
      return jsonResponse({ status: "pending" }, 200, corsHeaders);
    }

    if (row.status !== "confirmed" || !row.tg_id || !Number.isSafeInteger(row.tg_id)) {
      return jsonResponse({ status: "expired" }, 200, corsHeaders);
    }

    // Атомарно забираем подтверждённый challenge, чтобы исключить повторное использование
    const consumeRes = await supaFetch(
      supabaseUrl,
      serviceKey,
      `browser_auth_challenges?code=eq.${encodeURIComponent(code)}&status=eq.confirmed`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status: "consumed" }),
      },
    );
    if (!consumeRes.ok) {
      return jsonResponse({ error: "Database error" }, 500, corsHeaders);
    }
    const consumedRows = (await consumeRes.json()) as ChallengeRow[];
    if (!Array.isArray(consumedRows) || !consumedRows.length) {
      return jsonResponse({ status: "expired" }, 200, corsHeaders);
    }

    const tgId = Number(row.tg_id);
    const tgUsername = row.tg_username ? row.tg_username.trim().replace(/^@/, "") : null;
    const tgFirstName = row.tg_first_name ? row.tg_first_name.trim().slice(0, 64) : null;

    const browserToken = randomToken(32);
    const tokenHash = await sha256Hex(browserToken);
    const sessExpiresAt = new Date(Date.now() + SESSION_TTL_SEC * 1000).toISOString();

    const sessRes = await supaFetch(supabaseUrl, serviceKey, "browser_sessions", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        token_hash: tokenHash,
        tg_id: tgId,
        tg_username: tgUsername,
        tg_first_name: tgFirstName,
        expires_at: sessExpiresAt,
      }),
    });
    if (!sessRes.ok) {
      console.error("Failed to create browser session:", sessRes.status, await sessRes.text().catch(() => ""));
      return jsonResponse({ error: "Failed to create session" }, 500, corsHeaders);
    }

    const token = await signWaveJwt(tgId, jwtSecret);
    return jsonResponse({
      status: "authenticated",
      token,
      tg_id: tgId,
      browser_token: browserToken,
      user: {
        id: tgId,
        username: tgUsername || undefined,
        first_name: tgFirstName || undefined,
      },
    }, 200, corsHeaders);
  }

  if (action === "refresh") {
    const browserToken = typeof body?.browser_token === "string" ? body.browser_token.trim() : "";
    if (!TOKEN_RE.test(browserToken)) {
      return jsonResponse({ error: "Unauthorized" }, 401, corsHeaders);
    }
    const tokenHash = await sha256Hex(browserToken);
    const qs = new URLSearchParams({
      token_hash: `eq.${tokenHash}`,
      select: "id,tg_id,tg_username,tg_first_name,expires_at",
      limit: "1",
    });
    const res = await supaFetch(supabaseUrl, serviceKey, `browser_sessions?${qs.toString()}`);
    if (!res.ok) {
      return jsonResponse({ error: "Database error" }, 500, corsHeaders);
    }
    const rows = (await res.json()) as SessionRow[];
    const sessRow = Array.isArray(rows) ? rows[0] : null;
    if (!sessRow || !Number.isSafeInteger(sessRow.tg_id)) {
      return jsonResponse({ error: "Unauthorized" }, 401, corsHeaders);
    }
    const expiresMs = Date.parse(sessRow.expires_at);
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      await supaFetch(
        supabaseUrl,
        serviceKey,
        `browser_sessions?id=eq.${encodeURIComponent(sessRow.id)}`,
        { method: "DELETE", headers: { Prefer: "return=minimal" } },
      ).catch(() => {});
      return jsonResponse({ error: "Session expired" }, 401, corsHeaders);
    }

    const profileInfo = await fetchCurrentUsername(supabaseUrl, serviceKey, sessRow.tg_id)
      .catch(() => ({ found: false, username: null }));
    const nextUsername = profileInfo.found
      ? profileInfo.username
      : (sessRow.tg_username || null);

    // Скользящее продление сессии, обновление last_used_at и синхронизация актуального tg_username
    const nextExpires = new Date(Date.now() + SESSION_TTL_SEC * 1000).toISOString();
    const patchBody: Record<string, unknown> = {
      last_used_at: new Date().toISOString(),
      expires_at: nextExpires,
    };
    if (profileInfo.found && nextUsername !== (sessRow.tg_username || null)) {
      patchBody.tg_username = nextUsername;
    }
    await supaFetch(
      supabaseUrl,
      serviceKey,
      `browser_sessions?id=eq.${encodeURIComponent(sessRow.id)}`,
      {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(patchBody),
      },
    ).catch(() => {});

    const username = nextUsername || undefined;
    const token = await signWaveJwt(sessRow.tg_id, jwtSecret);

    return jsonResponse({
      token,
      tg_id: sessRow.tg_id,
      user: {
        id: sessRow.tg_id,
        username,
        first_name: sessRow.tg_first_name || undefined,
      },
    }, 200, corsHeaders);
  }

  if (action === "logout") {
    const browserToken = typeof body?.browser_token === "string" ? body.browser_token.trim() : "";
    if (TOKEN_RE.test(browserToken)) {
      const tokenHash = await sha256Hex(browserToken);
      await supaFetch(
        supabaseUrl,
        serviceKey,
        `browser_sessions?token_hash=eq.${encodeURIComponent(tokenHash)}`,
        { method: "DELETE", headers: { Prefer: "return=minimal" } },
      ).catch(() => {});
    }
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  return jsonResponse({ error: "Unknown action" }, 400, corsHeaders);
});
