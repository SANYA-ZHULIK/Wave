// Supabase Edge Function: telegram-webhook
// Обрабатывает команды Telegram-бота @DatingWave_bot:
//   /start [payload] — приветствие и кнопка запуска Mini App Wave
//   /open            — быстрый запуск Wave
//   /invite          — персональная ссылка-приглашение для друзей
//   /rules           — короткие правила сообщества
//   /help            — справка и ссылка на поддержку
//
// Настройка:
//   1. Verify JWT: ВЫКЛЮЧЕН (--no-verify-jwt)
//   2. Secrets в Supabase:
//        BOT_TOKEN         (уже задан)
//        APP_URL           (уже задан, HTTPS-адрес Mini App)
//        TG_WEBHOOK_SECRET (новая случайная строка, 32+ символа, [A-Za-z0-9_-])
//        BOT_USERNAME      (опционально, по умолчанию DatingWave_bot)
//        SUPPORT_URL       (опционально, по умолчанию https://t.me/zhul1nsky)

const DEFAULT_BOT_USERNAME = "DatingWave_bot";
const DEFAULT_SUPPORT_URL = "https://t.me/zhul1nsky";
const SAFE_PAYLOAD_RE = /^[A-Za-z0-9_-]{1,64}$/;
const AUTH_CODE_RE = /^auth_[A-Za-z0-9_-]{16,56}$/;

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

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function buildLaunchUrl(baseUrl: string, startPayload: string): string {
  const url = new URL(baseUrl);
  if (url.protocol !== "https:") {
    throw new Error("APP_URL must use https");
  }
  if (startPayload && SAFE_PAYLOAD_RE.test(startPayload)) {
    url.searchParams.set("startapp", startPayload);
  }
  return url.toString();
}

function buildInviteUrl(botUsername: string, userId: number): string {
  const cleanBot = botUsername.trim().replace(/^@/, "") || DEFAULT_BOT_USERNAME;
  const start = Number.isSafeInteger(userId) && userId > 0
    ? `ref_${userId}`
    : "invite";
  return `https://t.me/${encodeURIComponent(cleanBot)}?start=${encodeURIComponent(start)}`;
}

function buildShareUrl(inviteUrl: string): string {
  const shareText = "Заходи в Wave — знакомства и люди на одной волне прямо в Telegram";
  return `https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent(shareText)}`;
}

function getSafeSupportUrl(raw: string | undefined): string {
  const candidate = (raw || DEFAULT_SUPPORT_URL).trim();
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "https:") return parsed.toString();
  } catch {
    // fallback below
  }
  return DEFAULT_SUPPORT_URL;
}

async function sendTelegramMessage(
  botToken: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("Telegram sendMessage failed:", res.status, body.slice(0, 200));
  }
}

async function callTelegramMethod(
  botToken: string,
  method: string,
  payload: Record<string, unknown>,
): Promise<boolean> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`Telegram ${method} failed:`, res.status, body.slice(0, 200));
    return false;
  }
  return true;
}

async function supaAdminFetch(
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

async function handleBrowserAuthStart(
  botToken: string,
  chatId: number,
  firstName: string,
  code: string,
): Promise<void> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey || !AUTH_CODE_RE.test(code)) {
    await sendTelegramMessage(botToken, {
      chat_id: chatId,
      text: "Ссылка для входа недействительна или устарела. Запросите вход в браузере заново.",
    });
    return;
  }

  const qs = new URLSearchParams({
    code: `eq.${code}`,
    select: "code,status,expires_at",
    limit: "1",
  });
  const res = await supaAdminFetch(supabaseUrl, serviceKey, `browser_auth_challenges?${qs.toString()}`);
  const rows = res.ok
    ? (await res.json()) as Array<{ code: string; status: string; expires_at: string }>
    : [];
  const row = Array.isArray(rows) ? rows[0] : null;
  const expMs = row ? Date.parse(row.expires_at) : 0;

  if (!row || row.status !== "pending" || !Number.isFinite(expMs) || expMs <= Date.now()) {
    await sendTelegramMessage(botToken, {
      chat_id: chatId,
      text: "Эта ссылка для входа в браузере уже использована или истекла. Нажмите «Войти через Telegram» на сайте заново.",
    });
    return;
  }

  const nameHint = firstName ? ` как <b>${escapeHtml(firstName)}</b>` : "";
  await sendTelegramMessage(botToken, {
    chat_id: chatId,
    text:
      `<b>Подтверждение входа в Wave</b>\n\n` +
      `Вы входите в свой аккаунт в браузере${nameHint}.\n` +
      `Если это были не вы — нажмите «Отмена».`,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [{ text: "Подтвердить вход", callback_data: `ba_ok:${code}` }],
        [{ text: "Отмена", callback_data: `ba_no:${code}` }],
      ],
    },
  });
}

interface TelegramCallbackQuery {
  id?: string;
  from?: { id?: number; is_bot?: boolean; username?: string; first_name?: string };
  data?: string;
  message?: { chat?: { id?: number }; message_id?: number };
}

async function handleBrowserAuthCallback(
  botToken: string,
  cq: TelegramCallbackQuery,
): Promise<void> {
  const cqId = typeof cq.id === "string" ? cq.id : "";
  const from = cq.from;
  const data = typeof cq.data === "string" ? cq.data : "";
  const chatId = cq.message?.chat?.id;
  const messageId = cq.message?.message_id;

  if (!cqId || !from || from.is_bot || typeof from.id !== "number" || !Number.isSafeInteger(from.id)) {
    return;
  }

  const isApprove = data.startsWith("ba_ok:");
  const isCancel = data.startsWith("ba_no:");
  if (!isApprove && !isCancel) {
    await callTelegramMethod(botToken, "answerCallbackQuery", { callback_query_id: cqId });
    return;
  }

  const code = data.slice(6).trim();
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey || !AUTH_CODE_RE.test(code)) {
    await callTelegramMethod(botToken, "answerCallbackQuery", {
      callback_query_id: cqId,
      text: "Ссылка устарела — запросите вход на сайте заново.",
      show_alert: true,
    });
    return;
  }

  const nowIso = new Date().toISOString();
  if (isCancel) {
    await supaAdminFetch(
      supabaseUrl,
      serviceKey,
      `browser_auth_challenges?code=eq.${encodeURIComponent(code)}&status=eq.pending`,
      {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ status: "cancelled" }),
      },
    ).catch(() => {});

    await callTelegramMethod(botToken, "answerCallbackQuery", {
      callback_query_id: cqId,
      text: "Вход отменён",
    });
    if (typeof chatId === "number" && typeof messageId === "number") {
      await callTelegramMethod(botToken, "editMessageText", {
        chat_id: chatId,
        message_id: messageId,
        text: "Вход через браузер отменён.",
      });
    }
    return;
  }

  const tgUsername = typeof from.username === "string" && from.username.trim()
    ? from.username.trim().replace(/^@/, "").slice(0, 64)
    : null;
  const tgFirstName = typeof from.first_name === "string" && from.first_name.trim()
    ? from.first_name.trim().slice(0, 64)
    : null;

  const patchRes = await supaAdminFetch(
    supabaseUrl,
    serviceKey,
    `browser_auth_challenges?code=eq.${encodeURIComponent(code)}&status=eq.pending&expires_at=gt.${encodeURIComponent(nowIso)}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        status: "confirmed",
        tg_id: from.id,
        tg_username: tgUsername,
        tg_first_name: tgFirstName,
        confirmed_at: nowIso,
      }),
    },
  );
  const updated = patchRes.ok ? (await patchRes.json()) as Array<{ code?: string }> : [];
  if (!Array.isArray(updated) || !updated.length) {
    await callTelegramMethod(botToken, "answerCallbackQuery", {
      callback_query_id: cqId,
      text: "Код уже использован или истёк. Запросите вход в браузере заново.",
      show_alert: true,
    });
    if (typeof chatId === "number" && typeof messageId === "number") {
      await callTelegramMethod(botToken, "editMessageText", {
        chat_id: chatId,
        message_id: messageId,
        text: "Ссылка для входа устарела. Запросите новую на сайте Wave.",
      });
    }
    return;
  }

  await callTelegramMethod(botToken, "answerCallbackQuery", {
    callback_query_id: cqId,
    text: "Вход подтверждён!",
  });
  if (typeof chatId === "number" && typeof messageId === "number") {
    await callTelegramMethod(botToken, "editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: "<b>Вход в Wave подтверждён</b>\n\nВернитесь во вкладку браузера — приложение откроется автоматически.",
      parse_mode: "HTML",
    });
  }
}

function parseCommand(text: string): { cmd: string; arg: string } {
  const trimmed = text.trim();
  if (!trimmed.startsWith("/")) return { cmd: "", arg: "" };
  const [rawCmd, ...rest] = trimmed.split(/\s+/);
  // Поддержка вида /start@DatingWave_bot
  const cmd = rawCmd.split("@")[0].toLowerCase();
  const arg = (rest[0] || "").trim();
  return { cmd, arg };
}

Deno.serve(async (req) => {
  if (req.method === "GET") {
    return new Response(
      JSON.stringify({ ok: true, service: "telegram-webhook" }),
      { headers: { "Content-Type": "application/json" } },
    );
  }

  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const webhookSecret = Deno.env.get("TG_WEBHOOK_SECRET");
  const botToken = Deno.env.get("BOT_TOKEN");
  const appUrl = Deno.env.get("APP_URL");

  if (!webhookSecret || !botToken || !appUrl) {
    console.error("Missing required secrets: TG_WEBHOOK_SECRET, BOT_TOKEN, or APP_URL");
    return new Response("Server misconfigured", { status: 500 });
  }

  const incomingSecret = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!timingSafeEqual(incomingSecret, webhookSecret)) {
    return new Response("Unauthorized", { status: 401 });
  }

  let update: Record<string, unknown> | null = null;
  try {
    update = await req.json();
  } catch {
    return new Response("Bad Request", { status: 400 });
  }

  if (update?.callback_query) {
    await handleBrowserAuthCallback(botToken, update.callback_query as TelegramCallbackQuery);
    return new Response("ok");
  }

  const msg = (update?.message ?? null) as {
    chat?: { id?: number; type?: string };
    from?: { id?: number; first_name?: string; is_bot?: boolean };
    text?: string;
  } | null;

  // Отвечаем только на личные текстовые сообщения от пользователей
  if (
    !msg ||
    msg.chat?.type !== "private" ||
    typeof msg.chat.id !== "number" ||
    !Number.isSafeInteger(msg.chat.id) ||
    msg.from?.is_bot
  ) {
    return new Response("ok");
  }

  const chatId = msg.chat.id;
  const userId = typeof msg.from?.id === "number" ? msg.from.id : chatId;
  const firstName = typeof msg.from?.first_name === "string"
    ? msg.from.first_name.trim().slice(0, 64)
    : "";
  const text = typeof msg.text === "string" ? msg.text : "";

  const botUsername = Deno.env.get("BOT_USERNAME") || DEFAULT_BOT_USERNAME;
  const supportUrl = getSafeSupportUrl(Deno.env.get("SUPPORT_URL"));
  const inviteUrl = buildInviteUrl(botUsername, userId);
  const shareUrl = buildShareUrl(inviteUrl);

  const { cmd, arg } = parseCommand(text);
  const safePayload = SAFE_PAYLOAD_RE.test(arg) ? arg : "";

  let launchUrl: string;
  try {
    launchUrl = buildLaunchUrl(appUrl, cmd === "/start" ? safePayload : "");
  } catch (err) {
    console.error("Invalid APP_URL:", err);
    return new Response("Server misconfigured", { status: 500 });
  }

  if (cmd === "/start") {
    if (safePayload.startsWith("auth_")) {
      await handleBrowserAuthStart(botToken, chatId, firstName, safePayload);
      return new Response("ok");
    }

    const greeting = firstName
      ? `Привет, ${escapeHtml(firstName)}!`
      : "Привет!";
    const invitedNote = safePayload.startsWith("ref_") || safePayload === "invite"
      ? "\nТебя пригласили в <b>Wave</b> — здесь знакомятся по общим интересам и без лишнего шума."
      : "\n<b>Wave</b> — знакомства и люди на одной волне прямо в Telegram.";

    const bodyText =
      `${greeting}${invitedNote}\n\n` +
      `• Подбор анкет по городу, возрасту и интересам\n` +
      `• До 3 активных волн одновременно — больше внимания каждому диалогу\n` +
      `• Контакт открывается только при взаимной симпатии\n\n` +
      `Нажми кнопку ниже, чтобы открыть приложение.`;

    await sendTelegramMessage(botToken, {
      chat_id: chatId,
      text: bodyText,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "Открыть Wave", web_app: { url: launchUrl } }],
          [{ text: "Пригласить друзей", url: shareUrl }],
        ],
      },
    });
    return new Response("ok");
  }

  if (cmd === "/open" || cmd === "/app") {
    await sendTelegramMessage(botToken, {
      chat_id: chatId,
      text: "Нажми кнопку ниже, чтобы перейти в Wave:",
      reply_markup: {
        inline_keyboard: [
          [{ text: "Открыть Wave", web_app: { url: launchUrl } }],
        ],
      },
    });
    return new Response("ok");
  }

  if (cmd === "/invite") {
    const bodyText =
      `<b>Пригласить друзей в Wave</b>\n\n` +
      `Отправь другу свою ссылку или нажми кнопку ниже:\n` +
      `${escapeHtml(inviteUrl)}`;

    await sendTelegramMessage(botToken, {
      chat_id: chatId,
      text: bodyText,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      reply_markup: {
        inline_keyboard: [
          [{ text: "Отправить в Telegram", url: shareUrl }],
          [{ text: "Открыть Wave", web_app: { url: launchUrl } }],
        ],
      },
    });
    return new Response("ok");
  }

  if (cmd === "/rules") {
    const bodyText =
      `<b>Правила сообщества Wave</b>\n\n` +
      `• Сервис предназначен только для пользователей 18+\n` +
      `• Используй реальные фото и честное описание профиля\n` +
      `• Общайся уважительно — спам, реклама и оскорбления запрещены\n` +
      `• Нарушителей можно заблокировать или отправить жалобу прямо в приложении`;

    await sendTelegramMessage(botToken, {
      chat_id: chatId,
      text: bodyText,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "Открыть Wave", web_app: { url: launchUrl } }],
        ],
      },
    });
    return new Response("ok");
  }

  if (cmd === "/help" || cmd === "/support") {
    const bodyText =
      `<b>Помощь по Wave</b>\n\n` +
      `Доступные команды бота:\n` +
      `/start — запустить бота и открыть Wave\n` +
      `/open — быстро открыть приложение\n` +
      `/invite — ссылка для приглашения друзей\n` +
      `/rules — правила сообщества\n` +
      `/help — эта справка\n\n` +
      `Если возник вопрос или проблема, напиши в поддержку.`;

    await sendTelegramMessage(botToken, {
      chat_id: chatId,
      text: bodyText,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "Открыть Wave", web_app: { url: launchUrl } }],
          [{ text: "Написать в поддержку", url: supportUrl }],
        ],
      },
    });
    return new Response("ok");
  }

  // На обычные сообщения или неизвестные команды мягко предлагаем открыть приложение
  await sendTelegramMessage(botToken, {
    chat_id: chatId,
    text: "Все анкеты, волны и настройки находятся внутри мини-приложения Wave. Для списка команд отправь /help.",
    reply_markup: {
      inline_keyboard: [
        [{ text: "Открыть Wave", web_app: { url: launchUrl } }],
      ],
    },
  });

  return new Response("ok");
});
