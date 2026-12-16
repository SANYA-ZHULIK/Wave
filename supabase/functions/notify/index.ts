// @ts-nocheck  (Deno-окружение)
// Edge Function: отправляет push-сообщение пользователю через Telegram-бота.
// Вызывается из базы (триггер на таблице notifications и cron-дайджест flush_like_pushes).
// Verify JWT — ОТКЛЮЧИТЬ (--no-verify-jwt), защита — общий секрет x-notify-secret.
// Секреты: BOT_TOKEN, NOTIFY_SECRET, APP_URL (необязательно — адрес Mini App для кнопки «Открыть Wave»)

const enc = new TextEncoder();

function timingSafeEqual(a, b) {
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

function peopleWord(n) {
  const m10 = n % 10;
  const m100 = n % 100;
  return (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? 'человека' : 'человек';
}

function daysWord(n) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'день';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'дня';
  return 'дней';
}

const TEXT = {
  like: (d) => {
    const count = Math.max(1, Number(d.count) || 1);
    const total = Number(d.total) || 0;
    if (count > 1) {
      const extra = total > count ? ` (всего ждут ответа: ${total})` : '';
      return `💌 Вас лайкнули ещё ${count} ${peopleWord(count)}${extra}! Загляните в раздел «Уведомления» — возможно, это взаимно.`;
    }
    if (total > 1) {
      return `💌 Новый лайк (всего ждут ответа: ${total})! Загляните в раздел «Уведомления» — возможно, это взаимно.`;
    }
    return '💌 Вас лайкнули! Загляните в раздел «Уведомления» — возможно, это взаимно.';
  },
  match: (d) => `🌊 Взаимно! У вас началась волна${d.name ? ' с ' + d.name : ''}. Напишите первым!`,
  ended: (d) => `Волна${d.name ? ' с ' + d.name : ''} завершена — слот свободен.`,
  streak_risk: (d) => {
    const days = Math.max(1, Number(d.days) || 2);
    return `🌊 Твоя волна (${days} дн.) остынет через 3 часа. Загляни в ленту на минуту, чтобы сохранить приоритет анкеты.`;
  },
  streak_frozen: (d) => {
    const days = Math.max(1, Number(d.days) || 2);
    const freezes = Math.max(0, Number(d.freezes) || 0);
    return `❄️ Вчера был пропуск, но сработала заморозка — твоя серия (${days} дн.) сохранена. Осталось заморозок: ${freezes}.`;
  },
  streak_lost: (d) => {
    const days = Math.max(3, Number(d.days) || 3);
    return `🌊 Серия из ${days} ${daysWord(days)} прервалась. В течение 24 часов её можно вернуть и не терять прогресс до следующей награды.`;
  },
  streak_reward_7: () => '🔥 7 дней на волне! Твоя анкета получила мини-буст в ленте города на 24 часа.',
  streak_reward_14: () => '🌊 14 дней подряд! Открыли для тебя +1 временный слот для волн на 3 дня.',
};

const BTN_LABEL = {
  streak_risk: 'Открыть ленту',
  streak_frozen: 'Перейти в Wave',
  streak_lost: 'Восстановить за 35 ⭐',
  streak_reward_7: 'Посмотреть статистику',
  streak_reward_14: 'Открыть Wave',
};

Deno.serve(async (req) => {
  if (req.method === 'GET') return new Response('ok');
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });

  const secret = (Deno.env.get('NOTIFY_SECRET') ?? '').trim();
  const incomingSecret = req.headers.get('x-notify-secret') ?? '';
  if (!secret || !timingSafeEqual(incomingSecret, secret)) {
    return new Response('forbidden', { status: 403 });
  }

  let payload;
  try {
    payload = await req.json();
  } catch {
    return new Response('Bad Request', { status: 400 });
  }

  const uid = Number(payload?.user_id);
  const kind = payload?.kind;
  const data = payload?.data;
  const make = typeof kind === 'string' ? TEXT[kind] : null;
  if (!make || !Number.isSafeInteger(uid) || uid <= 0) return new Response('skip');   // фейкам не пишем

  const token = (Deno.env.get('BOT_TOKEN') ?? '').trim().replace(/^["']|["']$/g, '');
  if (!token) {
    console.error('Missing BOT_TOKEN secret in notify');
    return new Response('Server misconfigured', { status: 500 });
  }

  const app = (Deno.env.get('APP_URL') ?? '').trim();
  const body = { chat_id: uid, text: make(data ?? {}) };           // без parse_mode: имя — обычный текст
  if (app.startsWith('https://')) {
    const btnText = BTN_LABEL[kind] || 'Открыть Wave';
    body.reply_markup = { inline_keyboard: [[{ text: btnText, web_app: { url: app } }]] };
  }

  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    // 403 = человек не разрешил боту писать или заблокировал его — это нормально, не ошибка
    return new Response(await r.text(), { status: r.ok || r.status === 403 ? 200 : 502 });
  } catch (err) {
    console.error('notify sendMessage error:', err);
    return new Response('upstream timeout', { status: 504 });
  }
});
