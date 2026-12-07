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
