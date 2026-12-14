// Edge Function: проверяет подпись Telegram initData и выдаёт JWT для Supabase.
// Секреты: BOT_TOKEN, WAVE_JWT_SECRET (Legacy JWT secret проекта)

// @ts-nocheck  (Deno-окружение: проверка типов в обычном редакторе не нужна)

const enc = new TextEncoder();
const MAX_AGE_SEC = 60 * 60; // initData старше часа не принимаем

const cors = {
  "Access-Control-Allow-Origin": "*", // в проде заменить на домен приложения
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

async function hmac(key: Uint8Array | ArrayBuffer, msg: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey(
    "raw", new Uint8Array(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return crypto.subtle.sign("HMAC", k, enc.encode(msg));
}

const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

const b64url = (data: string | ArrayBuffer) => {
  const bytes = typeof data === "string" ? enc.encode(data) : new Uint8Array(data);
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

// HS256 JWT без внешних библиотек
async function signJwt(payload: Record<string, unknown>, secret: string) {
  const head = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const sig = await hmac(enc.encode(secret), `${head}.${body}`);
  return `${head}.${body}.${b64url(sig)}`;
}

const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  // Проверка «функция жива»: открыть адрес функции в браузере
  if (req.method === "GET") return json({ ok: true, service: "telegram-auth" });

  try {
    const { initData } = await req.json();
    const params = new URLSearchParams(initData);
    const hash = params.get("hash");
    if (!hash) throw new Error("no hash");
    params.delete("hash");

    const dataCheck = [...params.entries()]
      .map(([k, v]) => `${k}=${v}`).sort().join("\n");

    // Чистим токен от пробелов, переносов и кавычек
    const botToken = (Deno.env.get("BOT_TOKEN") ?? "").trim().replace(/^["']|["']$/g, "");
    if (!botToken) throw new Error("секрет BOT_TOKEN не задан");

    const secret = await hmac(enc.encode("WebAppData"), botToken);
    if (hex(await hmac(secret, dataCheck)) !== hash) {
      // id бота = число до двоеточия в токене (публичная информация)
      throw new Error(`bad signature: токен принадлежит боту с id ${botToken.split(":")[0]}`);
    }

    const authDate = Number(params.get("auth_date"));
    const now = Math.floor(Date.now() / 1000);
    if (!authDate || now - authDate > MAX_AGE_SEC) throw new Error("expired");

    const user = JSON.parse(params.get("user") ?? "{}");
    if (!user.id) throw new Error("no user");

    const jwtSecret = (Deno.env.get("WAVE_JWT_SECRET") ?? "").trim();
    if (!jwtSecret) throw new Error("секрет WAVE_JWT_SECRET не задан");

    const token = await signJwt(
      { role: "authenticated", aud: "authenticated", sub: String(user.id), iat: now, exp: now + 3600 },
      jwtSecret,
    );

    return json({ token, tg_id: user.id });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return json({ error: message }, 401);
  }
});
