/* =========================================
   WAVE — колода анкет, волны, слоты, мэтчи
   Зависит от landing.js (INTENTS, show, FEED, WAVES, DONE, DEBUG, dbOn, changeCityFromFeed) и supabase.js
========================================= */
const ICEBREAKERS = {
    sport: [
        'Каким спортом занимаешься?',
        'Утренняя тренировка или вечерняя?',
        'Какой вид спорта давно хочешь попробовать?',
        'Зал, пробежка на свежем воздухе или командные игры?'
    ],
    gaming: [
        'Во что сейчас чаще всего играешь?',
        'Кооп с друзьями или соло-сюжетки?',
        'Какая игра затянула тебя больше всего?',
        'ПК, консоль или мобильные игры?'
    ],
    travel: [
        'Какое место запомнилось больше всего?',
        'Море и пляж или горы и маршруты?',
        'Куда бы улетел(а) хоть завтра?',
        'Любишь планировать поездку по часам или ехать спонтанно?'
    ],
    events: [
        'На какое событие ходил(а) в последний раз?',
        'Концерты, выставки или стендап?',
        'На что хочешь сходить в ближайшее время?',
        'Какое мероприятие оставило самые сильные эмоции?'
    ],
    hobby: [
        'Чем увлекаешься в свободное время?',
        'Какое хобби появилось у тебя недавно?',
        'Что может увлечь тебя на несколько часов подряд?',
        'Чему новому давно хочется научиться?'
    ],
    party: [
        'Какие тусовки тебе по душе?',
        'Уютный бар с друзьями или громкий танцпол?',
        'Идеальный вечер пятницы — это…?',
        'Какая музыка точно вытянет тебя танцевать?'
    ],
    drives: [
        'На чём катаешься и какой маршрут любимый?',
        'Ночной город под музыку или трасса за город?',
        'Какой трек обязательно играет в дороге?',
        'Любимое место, куда приятно заехать на ночной поездке?'
    ],
    chat: [
        'О чём тебе интереснее всего поговорить?',
        'Какая тема может затянуть разговор до ночи?',
        'Что хорошего случилось на этой неделе?',
        'Кофе и живая беседа или долгая переписка?'
    ],
    friendship: [
        'Что для тебя важнее всего в друзьях?',
        'Как обычно проводишь выходные с близкими?',
        'Спонтанная встреча или всё по плану?',
        'Какая совместная активность с друзьями тебе ближе всего?'
    ],
    relationship: [
        'Что для тебя главное в близком человеке?',
        'Идеальное первое свидание — какое оно?',
        'Что сразу подкупает тебя в людях?',
        'Какой жест внимания всегда поднимает тебе настроение?'
    ]
};

const HINT_NEXT_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-13.8-5.5L4 7.7"/><path d="M4 4v3.8h3.8"/><path d="M4 13a8 8 0 0 0 13.8 5.5L20 16.3"/><path d="M20 20v-3.8h-3.8"/></svg>`;
const HINT_SEND_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>`;

const EMPTY_WAVE_SVG = `
<svg viewBox="0 0 320 180" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
        <filter id="glowStrong" filterUnits="userSpaceOnUse" x="-120" y="-120" width="560" height="420">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
            </feMerge>
        </filter>
        <linearGradient id="waveMainGrad" x1="20" y1="100" x2="300" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--sec)" stop-opacity="0" />
            <stop offset="22%" style="stop-color: var(--sec-bright)" />
            <stop offset="58%" style="stop-color: var(--accent-glow)" />
            <stop offset="88%" style="stop-color: var(--accent)" />
            <stop offset="100%" style="stop-color: var(--accent)" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="leftProfileGrad" x1="70" y1="30" x2="155" y2="125" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--sec)" stop-opacity="0.15" />
            <stop offset="45%" style="stop-color: var(--sec-soft)" />
            <stop offset="100%" style="stop-color: var(--accent)" />
        </linearGradient>
        <linearGradient id="rightProfileGrad" x1="190" y1="55" x2="275" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--accent-hi)" />
            <stop offset="55%" style="stop-color: var(--accent)" />
            <stop offset="100%" style="stop-color: var(--accent)" stop-opacity="0.1" />
        </linearGradient>
        <linearGradient id="subWaveGrad" x1="40" y1="115" x2="285" y2="95" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--sec)" stop-opacity="0" />
            <stop offset="35%" style="stop-color: var(--sec)" stop-opacity="0.55" />
            <stop offset="75%" style="stop-color: var(--accent)" stop-opacity="0.5" />
            <stop offset="100%" style="stop-color: var(--accent)" stop-opacity="0" />
        </linearGradient>
    </defs>

    <!-- Вторичная полупрозрачная волна -->
    <path d="M22 118 C 68 86, 118 92, 156 116 C 188 136, 226 78, 296 92"
          stroke="url(#subWaveGrad)" stroke-width="2" stroke-linecap="round" />

    <!-- Левый силуэт (профиль девушки, смотрит вправо) -->
    <path d="M58 96
             C 72 52, 96 32, 120 34
             C 136 35, 144 45, 143 56
             C 143 61, 149 66, 149 69
             C 149 72, 144 73, 145 76
             C 146 78, 144 81, 145 83
             C 145 87, 139 91, 134 91
             C 129 91, 127 99, 132 108"
          stroke="url(#leftProfileGrad)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" filter="url(#glowStrong)" />

    <!-- Правый силуэт (профиль, смотрит влево) -->
    <path d="M214 118
             C 212 112, 205 110, 205 105
             C 205 102, 203 100, 204 98
             C 205 96, 201 94, 201 91
             C 201 88, 206 83, 206 77
             C 206 66, 218 58, 236 62
             C 256 66, 272 82, 292 80"
          stroke="url(#rightProfileGrad)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" filter="url(#glowStrong)" />

    <!-- Внутренняя линия волос правого силуэта -->
    <path d="M206 76 C 214 66, 232 68, 252 78 C 266 85, 280 86, 294 84"
          stroke="url(#rightProfileGrad)" stroke-width="1.4" stroke-opacity="0.7" stroke-linecap="round" />

    <!-- Главная светящаяся волна, соединяющая профили -->
    <path d="M18 112
             C 56 82, 92 84, 130 112
             C 162 136, 188 148, 222 122
             C 246 103, 268 94, 302 96"
          stroke="url(#waveMainGrad)" stroke-width="4" stroke-linecap="round" filter="url(#glowStrong)" />

    <!-- Светящиеся частицы вокруг волны -->
    <circle cx="48"  cy="84"  r="2"   style="fill: var(--accent-hi)" opacity="0.85" />
    <circle cx="84"  cy="118" r="2.5" style="fill: var(--sec-soft)" opacity="0.75" />
    <circle cx="154" cy="36"  r="2.2" style="fill: var(--sec-soft)" opacity="0.7" />
    <circle cx="186" cy="58"  r="1.8" style="fill: var(--accent-glow)" opacity="0.8" />
    <circle cx="168" cy="116" r="1.5" style="fill: var(--accent-hi)" opacity="0.75" />
    <circle cx="248" cy="52"  r="1.8" style="fill: var(--accent-glow)" opacity="0.75" />
    <circle cx="258" cy="114" r="2.4" style="fill: var(--sec-bright)" opacity="0.75" />
    <circle cx="232" cy="136" r="1.4" style="fill: var(--accent-hi)" opacity="0.6" />
</svg>`;

const PIN_ICON_SVG = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 21s-7-5.686-7-11a7 7 0 1 1 14 0c0 5.314-7 11-7 11z" />
    <circle cx="12" cy="10" r="2.5" />
</svg>`;

const INVITE_ICON_SVG = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <line x1="19" y1="8" x2="19" y2="14" />
    <line x1="22" y1="11" x2="16" y2="11" />
</svg>`;

const FILTER_ICON_SVG = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <line x1="4" y1="7" x2="20" y2="7" />
    <circle cx="9" cy="7" r="2.2" fill="currentColor" stroke="none" />
    <line x1="4" y1="17" x2="20" y2="17" />
    <circle cx="15" cy="17" r="2.2" fill="currentColor" stroke="none" />
</svg>`;

const RESET_ICON_SVG = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
</svg>`;

const GLOBE_PIN_SVG = `
<svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="16" cy="19" r="11" stroke="currentColor" stroke-width="1.7" />
    <ellipse cx="16" cy="19" rx="5.2" ry="11" stroke="currentColor" stroke-width="1.6" />
    <path d="M5.5 16h19M5.5 22h19" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
    <path d="M25 6c-2.5 0-4.5 1.95-4.5 4.35 0 3.1 4.5 7.15 4.5 7.15s4.5-4.05 4.5-7.15C29.5 7.95 27.5 6 25 6z"
          style="fill: var(--toast-svg-bg, rgb(var(--bg-elev-rgb)))" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
    <circle cx="25" cy="10.3" r="1.4" fill="currentColor" />
</svg>`;

const TOAST_ICONS = {
    globe: GLOBE_PIN_SVG,
    wave: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18c3.5-4.5 7.5-4.5 11 0s7.5 4.5 11 0 4.5-3 6-1.5"/><path d="M4 24c3.5-4.5 7.5-4.5 11 0s7.5 4.5 11 0 4.5-3 6-1.5" opacity=".55"/></svg>`,
    heart: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 29s-10-6.35-10-13.5A5.5 5.5 0 0 1 18 12a5.5 5.5 0 0 1 10 3.5C28 22.65 18 29 18 29z"/></svg>`,
    check: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="18" r="11" opacity=".32"/><path d="M12.5 18.5l3.7 3.7 7.3-7.8"/></svg>`,
    error: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="18" r="11"/><path d="M18 12.5v6.5M18 23h.01"/></svg>`,
    info: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="18" r="11"/><path d="M18 16v7M18 12.5h.01"/></svg>`
};

const TOAST_CHEV_SVG = `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7.5 4.5L13 10L7.5 15.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function pickToastIcon(msg, type, explicitIcon) {
    if (explicitIcon && TOAST_ICONS[explicitIcon]) return TOAST_ICONS[explicitIcon];
    if (type === 'error') return TOAST_ICONS.error;
    if (type === 'ok') return TOAST_ICONS.check;
    const m = (msg || '').toLowerCase();
    if (m.includes('город') || m.includes('поиск') || m.includes('ближайш')) return TOAST_ICONS.globe;
    if (m.includes('волна') || m.includes('взаимно') || m.includes('слот')) return TOAST_ICONS.wave;
    if (m.includes('лайк')) return TOAST_ICONS.heart;
    return TOAST_ICONS.info;
}

const MORE_ICON_SVG = `
<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="6" cy="12" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="18" cy="12" r="1.8" />
</svg>`;

const MSG_ICON_SVG = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
</svg>`;

const TG_PLANE_SVG = `
<svg class="w-btn-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M20.665 3.717l-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l.002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8-1.282-1.434z" />
</svg>`;

const CHEV_RIGHT_SVG = `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7.5 4.5L13 10L7.5 15.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const EMPTY_WAVES_SLOTS_SVG = `
<svg viewBox="0 0 300 190" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
        <filter id="wsGlow" filterUnits="userSpaceOnUse" x="-120" y="-120" width="540" height="430">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
            </feMerge>
        </filter>
        <linearGradient id="wsSlotBorder" x1="68" y1="92" x2="232" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--sec-bright)" />
            <stop offset="50%" style="stop-color: var(--sec-soft)" />
            <stop offset="100%" style="stop-color: var(--accent-glow)" />
        </linearGradient>
        <linearGradient id="wsBarGrad" x1="80" y1="0" x2="175" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--sec)" />
            <stop offset="55%" style="stop-color: var(--sec-soft)" />
            <stop offset="100%" style="stop-color: var(--accent-glow)" />
        </linearGradient>
        <linearGradient id="wsBarShort" x1="80" y1="0" x2="122" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--sec)" />
            <stop offset="100%" style="stop-color: var(--sec-pale)" />
        </linearGradient>
        <linearGradient id="wsWaveGrad" x1="18" y1="96" x2="282" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--sec)" stop-opacity="0" />
            <stop offset="22%" style="stop-color: var(--sec-bright)" stop-opacity="0.9" />
            <stop offset="52%" style="stop-color: var(--sec-soft)" stop-opacity="0.6" />
            <stop offset="78%" style="stop-color: var(--accent-glow)" stop-opacity="0.9" />
            <stop offset="100%" style="stop-color: var(--accent)" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="wsWaveDim" x1="20" y1="100" x2="280" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--sec)" stop-opacity="0" />
            <stop offset="30%" style="stop-color: var(--sec)" stop-opacity="0.34" />
            <stop offset="70%" style="stop-color: var(--accent)" stop-opacity="0.34" />
            <stop offset="100%" style="stop-color: var(--accent)" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="wsHeartGrad" x1="132" y1="78" x2="168" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--sec-pale)" />
            <stop offset="55%" style="stop-color: var(--sec-soft)" />
            <stop offset="100%" style="stop-color: var(--accent-glow)" />
        </linearGradient>
    </defs>

    <g transform="translate(0 2)">
        <!-- Волны за слотами -->
        <path d="M18 98 C 52 124, 80 76, 122 96 C 166 116, 198 76, 232 104 C 254 120, 268 86, 286 96"
              stroke="url(#wsWaveDim)" stroke-width="1.5" stroke-linecap="round" />
        <path d="M16 100 C 44 124, 62 108, 82 78 C 98 54, 114 78, 134 94 C 154 110, 174 84, 194 108 C 210 128, 224 122, 238 92 C 252 64, 268 74, 286 88"
              stroke="url(#wsWaveGrad)" stroke-width="2.2" stroke-linecap="round" filter="url(#wsGlow)" />

        <!-- Слот 1 (верхний) -->
        <rect x="68" y="34" width="164" height="28" rx="14"
              style="fill: rgba(var(--bg-elev-rgb), 0.56)" stroke="url(#wsSlotBorder)" stroke-width="1.7" stroke-dasharray="6 4.5" opacity="0.9" />
        <rect x="78" y="43" width="144" height="10" rx="5" fill="rgba(255, 255, 255, 0.08)" />
        <rect x="78" y="43" width="92" height="10" rx="5" fill="url(#wsBarGrad)" filter="url(#wsGlow)" />

        <!-- Слот 2 (средний с неоновым сердцем) -->
        <rect x="68" y="78" width="164" height="28" rx="14"
              style="fill: rgba(var(--bg-elev-rgb), 0.56)" stroke="url(#wsSlotBorder)" stroke-width="1.7" stroke-dasharray="6 4.5" opacity="0.9" />
        <rect x="78" y="87" width="144" height="10" rx="5" fill="rgba(255, 255, 255, 0.08)" />
        <rect x="78" y="87" width="40" height="10" rx="5" fill="url(#wsBarShort)" filter="url(#wsGlow)" />

        <!-- Слот 3 (нижний) -->
        <rect x="68" y="122" width="164" height="28" rx="14"
              style="fill: rgba(var(--bg-elev-rgb), 0.56)" stroke="url(#wsSlotBorder)" stroke-width="1.7" stroke-dasharray="6 4.5" opacity="0.9" />
        <rect x="78" y="131" width="144" height="10" rx="5" fill="rgba(255, 255, 255, 0.08)" />
        <rect x="78" y="131" width="92" height="10" rx="5" fill="url(#wsBarGrad)" filter="url(#wsGlow)" />

        <!-- Центральное светящееся сердце -->
        <path d="M150 109.5
                 C 150 109.5, 130 97.5, 130 85.2
                 C 130 79.2, 134.8 75, 140.4 75
                 C 144.4 75, 147.8 77.2, 150 80.5
                 C 152.2 77.2, 155.6 75, 159.6 75
                 C 165.2 75, 170 79.2, 170 85.2
                 C 170 97.5, 150 109.5, 150 109.5 Z"
              style="fill: rgba(var(--bg-elev-rgb), 0.78)" stroke="url(#wsHeartGrad)" stroke-width="2.6" stroke-linejoin="round" filter="url(#wsGlow)" />

        <!-- Звёздочки и искры -->
        <path d="M52 122 L54 127.5 L59.5 129.5 L54 131.5 L52 137 L50 131.5 L44.5 129.5 L50 127.5 Z" style="fill: var(--sec-bright)" opacity="0.9" filter="url(#wsGlow)" />
        <path d="M248 58 L249.6 62.2 L253.8 63.8 L249.6 65.4 L248 69.6 L246.4 65.4 L242.2 63.8 L246.4 62.2 Z" style="fill: var(--accent-glow)" opacity="0.88" filter="url(#wsGlow)" />
        <circle cx="58"  cy="50"  r="2"   style="fill: var(--sec-soft)" opacity="0.72" />
        <circle cx="38"  cy="82"  r="1.4" style="fill: var(--sec-pale)" opacity="0.52" />
        <circle cx="246" cy="134" r="2"   style="fill: var(--accent-glow)" opacity="0.78" />
        <circle cx="212" cy="24"  r="1.4" style="fill: var(--accent)" opacity="0.55" />
    </g>
</svg>`;

const Feed = (() => {
    const PREFS_KEY = 'wave_search_prefs';
    const BLOCKED_KEY = 'wave_blocked_local';
    const SEEN_WAVES_KEY = 'wave_seen_waves';
    const ONBOARD_KEY = 'wave_feed_onboard_seen';
    const AUTO_EXPAND_KEY = 'wave_city_auto_expanded';
    const hasAutoExpanded = () => {
        try { return localStorage.getItem(AUTO_EXPAND_KEY) === '1'; } catch (e) { return true; }
    };
    const markAutoExpanded = () => {
        try { localStorage.setItem(AUTO_EXPAND_KEY, '1'); } catch (e) {}
    };
    const prefs = { ageMode: 'peer', sameCity: false, isHidden: false, onlyWithBio: false };
    try {
        const savedPrefs = JSON.parse(localStorage.getItem(PREFS_KEY));
        if (savedPrefs && typeof savedPrefs === 'object') {
            if (savedPrefs.ageMode) prefs.ageMode = savedPrefs.ageMode;
            if (typeof savedPrefs.sameCity === 'boolean') prefs.sameCity = savedPrefs.sameCity;
            if (typeof savedPrefs.isHidden === 'boolean') prefs.isHidden = savedPrefs.isHidden;
            if (typeof savedPrefs.onlyWithBio === 'boolean') prefs.onlyWithBio = savedPrefs.onlyWithBio;
        }
    } catch (e) {}

    let localBlocked = [];
    try {
        const sb = JSON.parse(localStorage.getItem(BLOCKED_KEY));
        if (Array.isArray(sb)) localBlocked = sb;
    } catch (e) {}

    function saveBlockedLocal() {
        try { localStorage.setItem(BLOCKED_KEY, JSON.stringify(localBlocked)); } catch (e) {}
    }
    function isBlockedLocal(id) {
        return localBlocked.some((b) => String(b.id) === String(id));
    }
    function addBlockedLocal(person) {
        if (!person || person.id === undefined || person.id === null) return;
        if (!isBlockedLocal(person.id)) {
            localBlocked.unshift({
                id: person.id,
                name: person.name || 'Пользователь',
                age: person.age || null,
                city: person.city || '',
                photo_path: person.photo_path || '',
                blocked_at: new Date().toISOString()
            });
            saveBlockedLocal();
        }
    }
    function unblockLocal(id) {
        localBlocked = localBlocked.filter((b) => String(b.id) !== String(id));
        saveBlockedLocal();
    }
    function getLocalBlocked() {
        return localBlocked.slice();
    }

    function savePrefs() {
        try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {}
    }

    function ageBounds() {
        const myAge = Number(profile.age) || 22;
        if (prefs.ageMode === '18-24') return { min: 18, max: 24 };
        if (prefs.ageMode === '25-34') return { min: 25, max: 34 };
        if (prefs.ageMode === 'any')   return { min: 18, max: null };
        return { min: Math.max(18, myAge - 5), max: myAge + 5 }; // 'peer' (±5 лет)
    }

    function matchAgePref(age) {
        const a = Number(age) || 22;
        const { min, max } = ageBounds();
        if (min !== null && a < min) return false;
        if (max !== null && a > max) return false;
        return true;
    }

    function matchCardPrefs(r) {
        if (isBlockedLocal(r.id)) return false;
        if (!matchAgePref(r.age)) return false;
        if (prefs.onlyWithBio && !(r.bio && r.bio.trim().length > 0)) return false;
        return true;
    }

    let seenWaves = new Set();
    try {
        const sw = JSON.parse(localStorage.getItem(SEEN_WAVES_KEY));
        if (Array.isArray(sw)) seenWaves = new Set(sw.map(String));
    } catch (e) {}
    function saveSeenWaves() {
        try { localStorage.setItem(SEEN_WAVES_KEY, JSON.stringify([...seenWaves])); } catch (e) {}
    }
    const waveKeyOf = (r) => (r ? String(r.wave_id != null ? r.wave_id : r.id) : '');
    function markWavesSeen(mat) {
        const nextSet = new Set();
        (Array.isArray(mat) ? mat : []).forEach((r) => {
            const k = waveKeyOf(r);
            if (k) nextSet.add(k);
        });
        seenWaves = nextSet;
        saveSeenWaves();
        st.newWaves = 0;
        st.matchesSynced = true;
        st.lastSyncedUsed = nextSet.size;
    }
    function syncUnseenWaves(mat) {
        const list = Array.isArray(mat) ? mat : [];
        const activeKeys = new Set();
        let unseen = 0;
        list.forEach((r) => {
            const k = waveKeyOf(r);
            if (!k) return;
            activeKeys.add(k);
            if (!seenWaves.has(k)) unseen++;
        });
        // Убираем из сохранённых завершённые волны, которых больше нет среди активных
        let pruned = false;
        seenWaves.forEach((k) => {
            if (!activeKeys.has(k)) { seenWaves.delete(k); pruned = true; }
        });
        if (pruned) saveSeenWaves();
        st.newWaves = step === WAVES ? 0 : unseen;
        if (step === WAVES) markWavesSeen(list);
        st.matchesSynced = true;
        st.lastSyncedUsed = list.length;
    }

    const st = {
        queue: [], cur: null, intent: null, sameCity: prefs.sameCity, lastZone: null,
        seenInCity: 0, autoExpandedFromCity: false, cityExhaustedAfterSwipe: false,
        loading: false, busy: false, exhausted: false, err: '', gen: 0, nameSent: false,
        status: { used: 0, max: 3, incoming: 0, unread: 0, unread_events: 0 },
        newWaves: 0, matchesSynced: false, lastSyncedUsed: -1,
        wavesTab: 'active', wavesData: { matches: [], incoming: [] }
    };
    let wavesLoadedOnce = false;
    let lastWavesRenderKey = '';
    const urlCache = new Map();
    const actedIds = new Set();
    let lastPassed = null;
    let pendingPassReq = Promise.resolve();
    let onboardTimer = null;
    let onboardSwapTimer = null;
    let onboardActive = false;
    let onboardStep = 0;
    let onboardSteps = [];
    let toastTimer;
    let toastHideAnimTimer;
    let toastNextTimer;
    let toastRemainingMs = 3000;
    let toastShownAt = 0;
    let activeToast = null;
    const toastQueue = [];

    /* ---------- помощники ---------- */
    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text; // только textContent: тексты пишут пользователи
        return e;
    }
    const dbg = (e) => (DEBUG ? ' (' + e.message + ')' : '');
    function pumpToastQueue() {
        clearTimeout(toastNextTimer);
        if (activeToast || !toastQueue.length) return;
        const nextItem = toastQueue.shift();
        toastNextTimer = setTimeout(() => {
            if (!activeToast && nextItem) renderToast(nextItem);
        }, 120);
    }
    function scheduleToastHide(ms) {
        clearTimeout(toastTimer);
        toastRemainingMs = Math.max(800, ms);
        toastShownAt = Date.now();
        toastTimer = setTimeout(() => {
            const t = $('toast');
            if (t) {
                t.hidden = true;
                t.classList.remove('dragging', 'snap-back', 'dismiss-left', 'dismiss-right', 'dismiss-up', 'is-event', 'is-error', 'is-ok', 'is-actionable');
            }
            activeToast = null;
            pumpToastQueue();
        }, toastRemainingMs);
    }
    function hideToast() {
        const t = $('toast');
        clearTimeout(toastTimer);
        clearTimeout(toastHideAnimTimer);
        clearTimeout(toastNextTimer);
        activeToast = null;
        toastQueue.length = 0;
        if (!t || t.hidden) return;
        t.hidden = true;
        t.classList.remove('dragging', 'snap-back', 'dismiss-left', 'dismiss-right', 'dismiss-up', 'is-event', 'is-error', 'is-ok', 'is-actionable');
        t.style.transform = '';
        t.style.opacity = '';
        t.style.top = '';
    }
    function positionToast(t) {
        if (!t) return;
        const deck = step === FEED ? $('deck') : null;
        if (deck) {
            const rect = deck.getBoundingClientRect();
            if (rect.height > 40 && rect.top >= 0) {
                t.style.top = Math.round(rect.top + 12) + 'px';
                return;
            }
        }
        t.style.top = '';
    }
    function dismissToast(dir) {
        const t = $('toast');
        if (!t || t.hidden) return;
        clearTimeout(toastTimer);
        clearTimeout(toastHideAnimTimer);
        activeToast = null;
        t.classList.remove('dragging', 'snap-back');
        t.style.transform = '';
        t.style.opacity = '';
        const cls = dir === 'up' ? 'dismiss-up' : (dir === 'left' ? 'dismiss-left' : 'dismiss-right');
        t.classList.add(cls);
        TG.pick();
        toastHideAnimTimer = setTimeout(() => {
            t.hidden = true;
            t.classList.remove('dismiss-left', 'dismiss-right', 'dismiss-up', 'is-event', 'is-error', 'is-ok', 'is-actionable');
            pumpToastQueue();
        }, 210);
    }
    function initToastSwipe() {
        const t = $('toast');
        if (!t) return;
        let startX = 0, startY = 0, dx = 0, dy = 0, startTime = 0;
        let tracking = false, dragging = false, axis = null, pointerId = null;
        let rafId = 0, needsDraw = false;

        function cancelToastRaf() {
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
            needsDraw = false;
        }
        function drawToastFrame() {
            rafId = 0;
            if (!dragging || !needsDraw) return;
            needsDraw = false;
            if (axis === 'y') {
                const clampedY = Math.min(0, dy);
                t.style.transform = `translate3d(-50%, ${clampedY.toFixed(1)}px, 0)`;
                t.style.opacity = Math.max(0.18, 1 - Math.abs(clampedY) / 96).toFixed(3);
            } else {
                t.style.transform = `translate3d(calc(-50% + ${dx.toFixed(1)}px), 0, 0)`;
                t.style.opacity = Math.max(0.18, 1 - Math.abs(dx) / 160).toFixed(3);
            }
        }

        function bindActive() {
            t.addEventListener('pointermove', onMove);
            t.addEventListener('pointerup', onEnd);
            t.addEventListener('pointercancel', onEnd);
        }
        function unbindActive() {
            t.removeEventListener('pointermove', onMove);
            t.removeEventListener('pointerup', onEnd);
            t.removeEventListener('pointercancel', onEnd);
        }

        function onMove(e) {
            if (!tracking || e.pointerId !== pointerId) return;
            dx = e.clientX - startX;
            dy = e.clientY - startY;
            if (!dragging) {
                if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
                if (Math.abs(dy) > Math.abs(dx) * 1.15) {
                    if (dy > 0) {
                        tracking = false;
                        unbindActive();
                        scheduleToastHide(toastRemainingMs);
                        return;
                    }
                    axis = 'y';
                } else {
                    axis = 'x';
                }
                dragging = true;
                t.classList.add('dragging');
                try { t.setPointerCapture(pointerId); } catch (err) {}
            }
            e.preventDefault();
            needsDraw = true;
            if (!rafId) rafId = requestAnimationFrame(drawToastFrame);
        }

        function onEnd(e) {
            if (!tracking || e.pointerId !== pointerId) return;
            tracking = false;
            unbindActive();
            if (!dragging) {
                cancelToastRaf();
                if (e.type === 'pointerup' && activeToast && typeof activeToast.onClick === 'function') {
                    const fn = activeToast.onClick;
                    hideToast();
                    TG.tap();
                    try { fn(); } catch (err) { console.error('Toast click error:', err); }
                    return;
                }
                scheduleToastHide(toastRemainingMs);
                return;
            }
            if (needsDraw) {
                cancelToastRaf();
                needsDraw = true;
                drawToastFrame();
            } else {
                cancelToastRaf();
            }
            dragging = false;
            try { t.releasePointerCapture(pointerId); } catch (err) {}

            const elapsed = Math.max(1, Date.now() - startTime);
            if (axis === 'y') {
                const velY = Math.abs(Math.min(0, dy)) / elapsed;
                if (dy <= -32 || (velY > 0.28 && dy <= -14)) {
                    dismissToast('up');
                    return;
                }
            } else {
                const velocity = Math.abs(dx) / elapsed;
                if (Math.abs(dx) >= 54 || (velocity > 0.35 && Math.abs(dx) >= 22)) {
                    dismissToast(dx < 0 ? 'left' : 'right');
                    return;
                }
            }
            t.classList.remove('dragging');
            t.classList.add('snap-back');
            t.style.transform = '';
            t.style.opacity = '';
            setTimeout(() => t.classList.remove('snap-back'), 250);
            scheduleToastHide(toastRemainingMs);
        }

        t.addEventListener('pointerdown', (e) => {
            if (t.hidden || (e.pointerType === 'mouse' && e.button !== 0)) return;
            cancelToastRaf();
            tracking = true;
            dragging = false;
            axis = null;
            pointerId = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
            dx = 0;
            dy = 0;
            startTime = Date.now();
            clearTimeout(toastTimer);
            toastRemainingMs = Math.max(1200, toastRemainingMs - (Date.now() - toastShownAt));
            t.classList.remove('snap-back', 'dismiss-left', 'dismiss-right', 'dismiss-up');
            bindActive();
        });
        window.addEventListener('resize', () => {
            if (!t.hidden) positionToast(t);
        });
    }
    function renderToast(item) {
        const t = $('toast');
        if (!t || !item) return;
        clearTimeout(toastTimer);
        clearTimeout(toastHideAnimTimer);
        clearTimeout(toastNextTimer);
        activeToast = item;
        t.classList.remove('dragging', 'snap-back', 'dismiss-left', 'dismiss-right', 'dismiss-up', 'is-event', 'is-error', 'is-ok', 'is-actionable');
        if (item.type === 'event') t.classList.add('is-event');
        else if (item.type === 'error') t.classList.add('is-error');
        else if (item.type === 'ok') t.classList.add('is-ok');
        if (typeof item.onClick === 'function') t.classList.add('is-actionable');
        t.style.transform = '';
        t.style.opacity = '';
        t.innerHTML = '';
        const ico = el('div', 'toast-icon');
        ico.innerHTML = pickToastIcon(item.msg, item.type, item.icon);
        const sep = el('div', 'toast-sep');
        const txt = el('div', 'toast-text', item.msg);
        t.append(ico, sep, txt);
        if (typeof item.onClick === 'function') {
            const chev = el('div', 'toast-chev');
            chev.innerHTML = TOAST_CHEV_SVG;
            t.appendChild(chev);
        }
        positionToast(t);
        t.hidden = false;
        scheduleToastHide(item.ms);
    }
    function toast(msg, optsOrMs = 3000) {
        const cleanMsg = String(msg || '').replace(/^[💌🌊🎉👋]+\s*|\s*[♥🌊🎉]+$/g, '').trim();
        if (!cleanMsg) return;
        const opts = typeof optsOrMs === 'number' ? { ms: optsOrMs } : (optsOrMs || {});
        const inferredError = !opts.type && /^(не удалось|не получилось|ошибка)/i.test(cleanMsg);
        const type = opts.type || (inferredError ? 'error' : 'info');
        const priority = typeof opts.priority === 'number'
            ? opts.priority
            : (type === 'event' ? 2 : (type === 'error' ? 1 : 0));
        const defaultMs = typeof opts.onClick === 'function' ? 4600 : (type === 'error' ? 3800 : 3000);
        const item = {
            msg: cleanMsg,
            type,
            priority,
            ms: opts.ms || defaultMs,
            icon: opts.icon || null,
            onClick: typeof opts.onClick === 'function' ? opts.onClick : null
        };

        if (activeToast) {
            if (activeToast.msg === item.msg && activeToast.type === item.type) {
                scheduleToastHide(item.ms);
                return;
            }
            if (item.priority < activeToast.priority) {
                if (item.priority >= 1 && toastQueue.length < 3 && !toastQueue.some((q) => q.msg === item.msg)) {
                    toastQueue.push(item);
                }
                return;
            }
            if (item.priority >= 2 && activeToast.priority >= 2) {
                if (toastQueue.length < 3 && !toastQueue.some((q) => q.msg === item.msg)) {
                    toastQueue.push(item);
                }
                return;
            }
        }
        renderToast(item);
    }
    const imgPreloads = new Map();
    const imgCache = new Map(); // Держим ссылки на декодированные Image, чтобы WebView не выгружал их до свайпа
    const IMG_CACHE_MAX = 18;
    function rememberImage(path, im) {
        if (imgCache.has(path)) imgCache.delete(path);
        imgCache.set(path, im);
        while (imgCache.size > IMG_CACHE_MAX) {
            const oldest = imgCache.keys().next().value;
            imgCache.delete(oldest);
        }
    }
    const URL_CACHE_TTL = 50 * 60 * 1000;
    function getCachedUrl(path) {
        if (!path) return '';
        const item = urlCache.get(path);
        if (!item) return '';
        if (item.exp <= Date.now()) {
            urlCache.delete(path);
            return '';
        }
        return item.url;
    }
    function setCachedUrl(path, url) {
        if (!path || !url) return;
        urlCache.set(path, { url, exp: Date.now() + URL_CACHE_TTL });
    }
    async function photoUrl(path) {
        const cached = getCachedUrl(path);
        if (cached) return cached;
        const url = await Supa.signedUrl(path);
        setCachedUrl(path, url);
        return url;
    }
    function preloadImage(path) {
        if (!path) return Promise.resolve();
        if (imgCache.has(path)) return Promise.resolve();
        if (imgPreloads.has(path)) return imgPreloads.get(path);
        const p = photoUrl(path).then((u) => new Promise((res) => {
            if (!u) { imgPreloads.delete(path); return res(); }
            const im = new Image();
            im.decoding = 'async';
            const finishOk = () => { imgPreloads.delete(path); rememberImage(path, im); res(); };
            im.onload = () => (im.decode ? im.decode().then(finishOk, finishOk) : finishOk());
            im.onerror = () => { imgPreloads.delete(path); res(); };
            im.src = u;
        })).catch(() => { imgPreloads.delete(path); });
        imgPreloads.set(path, p);
        return p;
    }
    async function preloadPhotos(list, timeoutMs = 0, signOnly = false) {
        const paths = [...new Set((list || []).map((r) => r && r.photo_path).filter(Boolean))];
        if (!paths.length) return;
        const missing = paths.filter((p) => !getCachedUrl(p));
        const signWork = (missing.length && dbOn() && typeof Supa.signedUrls === 'function')
            ? Supa.signedUrls(missing).then((signed) => {
                Object.keys(signed).forEach((k) => { if (signed[k]) setCachedUrl(k, signed[k]); });
            }).catch(() => {})
            : Promise.resolve();
        if (signOnly) {
            await signWork;
            paths.forEach((p) => preloadImage(p));
            return;
        }
        const work = signWork.then(() => Promise.all(paths.map((p) => preloadImage(p)))).catch(() => {});
        if (timeoutMs > 0) {
            await Promise.race([work, new Promise((r) => setTimeout(r, timeoutMs))]);
        } else {
            await work;
        }
    }
    const SWIPE_HEART_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
    const SWIPE_PASS_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>`;

    let viewerSourceEl = null;
    let viewerCloseTimer = null;
    let viewerClosing = false;

    function openPhotoViewer(url, caption, sourceEl = null) {
        const viewer = $('photoViewer');
        const img = $('photoViewerImg');
        const cap = $('photoViewerCaption');
        if (!viewer || !img || !url) return;
        hideToast();
        TG.tap();
        clearTimeout(viewerCloseTimer);
        viewerClosing = false;
        viewerSourceEl = sourceEl && sourceEl.isConnected ? sourceEl : null;

        const srcRect = viewerSourceEl ? viewerSourceEl.getBoundingClientRect() : null;
        img.style.transition = 'none';
        img.style.transform = '';
        img.style.borderRadius = '';
        img.style.width = '';
        img.style.height = '';
        img.style.opacity = '0';
        viewer.style.background = '';
        img.src = url;
        if (cap) {
            cap.textContent = caption || '';
            cap.hidden = !caption;
        }
        viewer.classList.remove('is-open', 'is-dragging');
        viewer.hidden = false;

        const runFlip = () => {
            if (viewerClosing || viewer.hidden) return;
            const stage = $('photoViewerStage');
            const nw = img.naturalWidth || 0;
            const nh = img.naturalHeight || 0;
            if (stage && nw > 0 && nh > 0) {
                const capReserve = cap && !cap.hidden ? Math.max(44, cap.offsetHeight + 24) : 44;
                const availW = Math.min(540, Math.max(200, stage.clientWidth));
                const availH = Math.max(220, stage.clientHeight - capReserve);
                const ratio = nw / nh;
                let fitW = availW;
                let fitH = fitW / ratio;
                if (fitH > availH) {
                    fitH = availH;
                    fitW = fitH * ratio;
                }
                img.style.width = Math.round(fitW) + 'px';
                img.style.height = Math.round(fitH) + 'px';
            }
            const dst = img.getBoundingClientRect();
            const startRadius = viewerSourceEl && viewerSourceEl.classList.contains('deck-photo') ? '26px' : '50%';
            if (srcRect && dst.width > 10 && dst.height > 10) {
                const dx = (srcRect.left + srcRect.width / 2) - (dst.left + dst.width / 2);
                const dy = (srcRect.top + srcRect.height / 2) - (dst.top + dst.height / 2);
                const scale = Math.max(0.14, Math.min(0.85, srcRect.width / dst.width));
                img.style.transition = 'none';
                img.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
                img.style.borderRadius = startRadius;
                img.style.opacity = '0.55';
                void img.offsetWidth;
                requestAnimationFrame(() => {
                    if (viewerClosing || viewer.hidden) return;
                    viewer.classList.add('is-open');
                    img.style.transition = 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease';
                    img.style.transform = 'translate3d(0, 0, 0) scale(1)';
                    img.style.borderRadius = '20px';
                    img.style.opacity = '1';
                });
            } else {
                img.style.transition = 'none';
                img.style.transform = 'translate3d(0, 18px, 0) scale(0.86)';
                img.style.opacity = '0';
                void img.offsetWidth;
                requestAnimationFrame(() => {
                    if (viewerClosing || viewer.hidden) return;
                    viewer.classList.add('is-open');
                    img.style.transition = 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease';
                    img.style.transform = 'translate3d(0, 0, 0) scale(1)';
                    img.style.opacity = '1';
                });
            }
        };

        if (img.complete && img.naturalWidth > 0) requestAnimationFrame(runFlip);
        else img.addEventListener('load', () => requestAnimationFrame(runFlip), { once: true });

        TG.back(closePhotoViewer);
    }

    function closePhotoViewer() {
        const viewer = $('photoViewer');
        const img = $('photoViewerImg');
        if (!viewer || viewer.hidden || viewerClosing) return;
        viewerClosing = true;
        viewer.classList.remove('is-open', 'is-dragging');
        viewer.style.background = '';

        if (img) {
            const dst = img.getBoundingClientRect();
            const srcRect = viewerSourceEl && viewerSourceEl.isConnected ? viewerSourceEl.getBoundingClientRect() : null;
            const endRadius = viewerSourceEl && viewerSourceEl.classList.contains('deck-photo') ? '26px' : '50%';
            if (srcRect && srcRect.width > 0 && dst.width > 10) {
                const dx = (srcRect.left + srcRect.width / 2) - (dst.left + dst.width / 2);
                const dy = (srcRect.top + srcRect.height / 2) - (dst.top + dst.height / 2);
                const scale = Math.max(0.14, Math.min(0.85, srcRect.width / dst.width));
                img.style.transition = 'transform 0.26s cubic-bezier(0.4, 0, 0.2, 1), border-radius 0.26s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.22s ease';
                img.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
                img.style.borderRadius = endRadius;
                img.style.opacity = '0';
            } else {
                img.style.transition = 'transform 0.24s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease';
                img.style.transform = 'translate3d(0, 26px, 0) scale(0.88)';
                img.style.opacity = '0';
            }
        }

        clearTimeout(viewerCloseTimer);
        viewerCloseTimer = setTimeout(() => {
            viewer.hidden = true;
            viewerClosing = false;
            if (img) {
                img.style.transition = '';
                img.style.transform = '';
                img.style.borderRadius = '';
                img.style.width = '';
                img.style.height = '';
                img.style.opacity = '';
                img.removeAttribute('src');
            }
            applyBack();
        }, 270);
    }

    function initPhotoViewerDrag() {
        const viewer = $('photoViewer');
        const img = $('photoViewerImg');
        if (!viewer || !img) return;
        let startX = 0, startY = 0, dy = 0;
        let mode = null; // 'touch' | 'pointer' | null
        let pointerId = null, activeTouchId = null, dragging = false;
        let rafId = 0, needsDraw = false;

        function cancelViewerRaf() {
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
            needsDraw = false;
        }
        function drawViewerFrame() {
            rafId = 0;
            if (!dragging || !needsDraw) return;
            needsDraw = false;
            const progress = Math.min(1, Math.abs(dy) / 220);
            const scale = Math.max(0.76, 1 - progress * 0.22);
            img.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
            viewer.style.background = `rgba(var(--bg-deep-rgb), ${(0.94 * (1 - progress * 0.72)).toFixed(2)})`;
        }

        function handleMove(clientX, clientY, ev) {
            const dx = clientX - startX;
            dy = clientY - startY;
            if (!dragging) {
                if (Math.abs(dy) < 10 && Math.abs(dx) < 10) return;
                if (Math.abs(dx) > Math.abs(dy) * 1.25) {
                    mode = null;
                    pointerId = null;
                    activeTouchId = null;
                    return;
                }
                dragging = true;
                viewer.classList.add('is-dragging');
                img.style.transition = 'none';
                if (mode === 'pointer' && pointerId !== null) {
                    try { img.setPointerCapture(pointerId); } catch (err) {}
                }
            }
            if (ev && ev.cancelable) ev.preventDefault();
            needsDraw = true;
            if (!rafId) rafId = requestAnimationFrame(drawViewerFrame);
        }

        function finish(cancelled) {
            const prevMode = mode;
            const prevPid = pointerId;
            mode = null;
            pointerId = null;
            activeTouchId = null;
            if (!dragging) {
                cancelViewerRaf();
                return;
            }
            cancelViewerRaf();
            dragging = false;
            if (prevMode === 'pointer' && prevPid !== null) {
                try { img.releasePointerCapture(prevPid); } catch (err) {}
            }
            viewer.classList.remove('is-dragging');

            if (!cancelled && Math.abs(dy) >= 85) {
                closePhotoViewer();
            } else {
                viewer.style.background = '';
                img.style.transition = 'transform 0.3s cubic-bezier(0.22, 1, 0.36, 1)';
                img.style.transform = 'translate3d(0, 0, 0) scale(1)';
            }
        }

        img.addEventListener('touchstart', (e) => {
            if (viewerClosing || e.touches.length !== 1) {
                if (mode === 'touch') finish(true);
                return;
            }
            const t = e.touches[0];
            mode = 'touch';
            activeTouchId = t.identifier;
            dragging = false;
            startX = t.clientX;
            startY = t.clientY;
            dy = 0;
        }, { passive: true });

        img.addEventListener('touchmove', (e) => {
            if (mode !== 'touch') return;
            let t = null;
            for (let i = 0; i < e.touches.length; i++) {
                if (e.touches[i].identifier === activeTouchId) { t = e.touches[i]; break; }
            }
            if (!t) return;
            handleMove(t.clientX, t.clientY, e);
        }, { passive: false });

        img.addEventListener('touchend', (e) => {
            if (mode !== 'touch') return;
            let stillActive = false;
            for (let i = 0; i < e.touches.length; i++) {
                if (e.touches[i].identifier === activeTouchId) { stillActive = true; break; }
            }
            if (!stillActive) finish(false);
        }, { passive: true });

        img.addEventListener('touchcancel', () => {
            if (mode === 'touch') finish(true);
        }, { passive: true });

        img.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'touch' || mode === 'touch') return;
            if (viewerClosing || (e.pointerType === 'mouse' && e.button !== 0)) return;
            mode = 'pointer';
            dragging = false;
            pointerId = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
            dy = 0;
        });

        img.addEventListener('pointermove', (e) => {
            if (mode !== 'pointer' || e.pointerId !== pointerId) return;
            handleMove(e.clientX, e.clientY, e);
        });

        function onPointerEnd(e) {
            if (mode !== 'pointer' || e.pointerId !== pointerId) return;
            finish(e.type === 'pointercancel');
        }

        img.addEventListener('pointerup', onPointerEnd);
        img.addEventListener('pointercancel', onPointerEnd);
    }

    const isAndroidSwipe = () => document.documentElement.classList.contains('is-android');

    function avatar(r, cls, zoomable = false, reusedImg = null) {
        const fallbackChar = (r.name || '?').slice(0, 1).toUpperCase();
        const a = el('div', cls, r.photo_path ? '' : fallbackChar);
        if (!r.photo_path) return a;
        const showFallback = () => {
            a.classList.remove('is-photo-loading', 'is-zoomable', 'is-tap-zoomable');
            a.removeAttribute('role');
            a.removeAttribute('tabindex');
            a.removeAttribute('aria-label');
            a.dataset.photoUrl = '';
            a.textContent = fallbackChar;
        };
        const mount = (u, existingImg = null) => {
            if (!u && !existingImg) { showFallback(); return; }
            const ready = !!existingImg || imgCache.has(r.photo_path);
            const im = existingImg || new Image();
            im.alt = r.name || '';
            im.draggable = false;
            if (!existingImg) {
                im.decoding = ready ? 'sync' : 'async';
                im.src = u;
            }
            const resolvedUrl = u || im.currentSrc || im.src || '';
            const isLoaded = ready || (im.complete && im.naturalWidth > 0);
            if (!isLoaded) {
                im.classList.add('is-loading');
                a.classList.add('is-photo-loading');
                const reveal = () => {
                    rememberImage(r.photo_path, im);
                    im.classList.remove('is-loading');
                    a.classList.remove('is-photo-loading');
                    a.dataset.photoUrl = resolvedUrl;
                    if (zoomable) a.classList.add('is-zoomable');
                    else if (cls === 'deck-photo') a.classList.add('is-tap-zoomable');
                };
                im.onload = () => (im.decode ? im.decode().then(reveal, reveal) : reveal());
                im.onerror = () => showFallback();
            } else {
                im.classList.remove('is-loading');
                rememberImage(r.photo_path, im);
                a.classList.remove('is-photo-loading');
                a.dataset.photoUrl = resolvedUrl;
                if (zoomable) a.classList.add('is-zoomable');
                else if (cls === 'deck-photo') a.classList.add('is-tap-zoomable');
            }
            a.textContent = '';
            a.appendChild(im);
            if (zoomable) {
                a.setAttribute('role', 'button');
                a.setAttribute('tabindex', '0');
                a.setAttribute('aria-label', 'Открыть фото профиля');
                const cap = [r.name ? (r.age ? `${r.name}, ${r.age}` : r.name) : '', r.city || ''].filter(Boolean).join(' · ');
                a.addEventListener('click', (e) => {
                    if (!a.dataset.photoUrl) return;
                    e.stopPropagation();
                    openPhotoViewer(a.dataset.photoUrl, cap, a);
                });
                a.addEventListener('keydown', (e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && a.dataset.photoUrl) {
                        e.preventDefault();
                        openPhotoViewer(a.dataset.photoUrl, cap, a);
                    }
                });
            }
        };
        if (reusedImg && reusedImg.complete && reusedImg.naturalWidth > 0) {
            mount(getCachedUrl(r.photo_path) || reusedImg.currentSrc || reusedImg.src, reusedImg);
            return a;
        }
        const cached = getCachedUrl(r.photo_path);
        if (cached) {
            mount(cached);
        } else {
            a.classList.add('is-photo-loading');
            photoUrl(r.photo_path).then((u) => mount(u)).catch(() => showFallback());
        }
        return a;
    }
    function hashKey(str) {
        let h = 2166136261;
        const s = String(str || '');
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }
    function sharedSetOf(r) {
        const mine = Array.isArray(profile.intents) ? profile.intents : [];
        const theirs = Array.isArray(r.intents) ? r.intents : [];
        if (mine.length && theirs.length) {
            return new Set(theirs.filter((k) => mine.includes(k)));
        }
        return new Set(Array.isArray(r.shared) ? r.shared : []);
    }
    function tagsOf(r) {
        const box = el('div', 'tags');
        const shared = sharedSetOf(r);
        (r.intents || []).forEach((k) => box.appendChild(el('span', 'tag' + (shared.has(k) ? ' shared' : ''), INTENTS[k] || k)));
        return box;
    }
    function promptsFor(r) {
        const sharedSet = sharedSetOf(r);
        const seen = new Set();
        const allKeys = [];
        [...(Array.isArray(r.intents) ? r.intents : []), ...(Array.isArray(r.shared) ? r.shared : [])].forEach((k) => {
            if (ICEBREAKERS[k] && !seen.has(k)) {
                seen.add(k);
                allKeys.push(k);
            }
        });
        if (!allKeys.length) return [];

        const seedStr = String(r.id || r.name || 'wave');
        const seed = hashKey(seedStr);
        const rotateKeys = (arr, preferred) => {
            if (arr.length <= 1) return arr.slice();
            const offset = seed % arr.length;
            const rotated = arr.slice(offset).concat(arr.slice(0, offset));
            if (preferred) {
                const idx = rotated.indexOf(preferred);
                if (idx > 0) {
                    rotated.splice(idx, 1);
                    rotated.unshift(preferred);
                }
            }
            return rotated;
        };

        const sharedKeys = rotateKeys(allKeys.filter((k) => sharedSet.has(k)), st.intent);
        const otherKeys = rotateKeys(allKeys.filter((k) => !sharedSet.has(k)), st.intent);
        const orderedKeys = [...sharedKeys, ...otherKeys];

        const maxLen = Math.max(...orderedKeys.map((k) => (Array.isArray(ICEBREAKERS[k]) ? ICEBREAKERS[k].length : 1)));
        const list = [];
        for (let round = 0; round < maxLen; round++) {
            orderedKeys.forEach((k) => {
                const arr = Array.isArray(ICEBREAKERS[k]) ? ICEBREAKERS[k] : [ICEBREAKERS[k]];
                if (round < arr.length) {
                    const qIdx = (hashKey(seedStr + ':' + k) + round) % arr.length;
                    list.push({
                        key: k,
                        topic: INTENTS[k] || k,
                        text: arr[qIdx],
                        isShared: sharedSet.has(k)
                    });
                }
            });
        }
        return list;
    }

    /* ---------- слоты ---------- */
    // Лайки без ограничений. Слот занимает только ВОЛНА — взаимный мэтч (у обоих людей).
    const hasPremium = () => typeof isPremium === 'function' && isPremium();

    function makeNameEl(tag, cls, text, isPrem, compactBadge = false) {
        const node = el(tag, cls + (isPrem ? ' has-prem' : ''));
        node.appendChild(document.createTextNode(text));
        if (isPrem && typeof createPremiumBadge === 'function') {
            node.appendChild(createPremiumBadge(compactBadge));
        }
        return node;
    }

    function renderStatus() {
        const s = st.status, box = $('slots');
        box.innerHTML = '';
        const max = s.max || 3;
        box.classList.remove('is-five');
        const bars = el('span', 'slots-bars');
        for (let i = 0; i < max; i++) bars.appendChild(el('span', 'slot-bar' + (i < s.used ? ' full' : '')));
        box.append(bars);
        box.setAttribute('aria-label', `Слоты волн: ${s.used || 0} из ${max}`);
        box.classList.toggle('is-full', s.used >= max);
        const newWaves = st.newWaves || 0;
        const wb = $('wavesBadge');
        if (wb) {
            wb.hidden = !newWaves;
            wb.textContent = String(newWaves);
        }
        document.dispatchEvent(new CustomEvent('wave:status', { detail: { ...s, newWaves } }));
    }
    let offlineMatchChecked = false;
    async function checkOfflineMatches(mat) {
        if (!Array.isArray(mat) || !mat.length || !dbOn()) return;
        try {
            const notifs = await Supa.rpc('my_notifications', { p_limit: 12 });
            if (!Array.isArray(notifs)) return;
            const unreadMatches = notifs.filter((n) => n && !n.is_read && n.kind === 'match');
            if (!unreadMatches.length) return;
            const newest = unreadMatches[0];
            const hintId = newest.data && (newest.data.from_user || newest.data.user_id || newest.data.other_id || newest.data.id);
            const hintName = newest.data && newest.data.name ? newest.data.name : '';
            const partner = (hintId && mat.find((m) => String(m.id) === String(hintId)))
                || (hintName && mat.find((m) => m.name === hintName))
                || mat[0];
            if (!partner) return;

            const showIt = () => {
                setTimeout(() => {
                    if (step !== FEED || matchActive || onboardActive) return;
                    const ids = unreadMatches.map((n) => n.id).filter((id) => id != null);
                    if (ids.length) Supa.rpc('mark_notifications_read', { p_ids: ids }).catch(() => {});
                    const wk = waveKeyOf(partner);
                    if (wk) {
                        seenWaves.add(wk);
                        saveSeenWaves();
                    }
                    openMatchOverlay(partner);
                    refreshStatus(true);
                }, 320);
            };
            if (window.__waveSplashDone && typeof window.__waveSplashDone.then === 'function') {
                window.__waveSplashDone.then(showIt);
            } else {
                showIt();
            }
        } catch (e) {
            console.warn('Offline match check error:', e);
        }
    }
    let lastStatusAt = 0;
    async function refreshStatus(forceMatches = false) {
        lastStatusAt = Date.now();
        try {
            st.status = await Supa.rpc('wave_status');
            if (typeof syncPremiumFromStatus === 'function') syncPremiumFromStatus(st.status);
            const used = st.status.used || 0;
            let loadedMatches = null;
            if (used === 0) {
                if (seenWaves.size || st.newWaves) {
                    seenWaves.clear();
                    saveSeenWaves();
                }
                st.newWaves = 0;
                st.matchesSynced = true;
                st.lastSyncedUsed = 0;
            } else if (step !== WAVES && (forceMatches || !st.matchesSynced || used !== st.lastSyncedUsed)) {
                try {
                    loadedMatches = await Supa.rpc('my_matches');
                    syncUnseenWaves(loadedMatches);
                } catch (err) {
                    console.error('Matches sync error:', err);
                }
            }
            if (!offlineMatchChecked && step === FEED) {
                offlineMatchChecked = true;
                const unreadEv = Number(st.status.unread_events !== undefined ? st.status.unread_events : st.status.unread) || 0;
                if (unreadEv > 0 && used > 0) {
                    const mat = loadedMatches || await Supa.rpc('my_matches').catch(() => []);
                    checkOfflineMatches(mat);
                }
            }
        } catch (e) { console.error('Status error:', e); }
        renderStatus();
    }
    function explainSlots() {
        TG.tap();
        const extra = hasPremium() ? '' : ' С Wave Premium доступно до 5 слотов.';
        toast(`Слот занимает взаимная волна (${st.status.used} из ${st.status.max}). Лайкать можно сколько угодно, а освободить слот — в разделе «Волны».${extra}`, {
            type: 'info',
            icon: 'wave',
            ms: 5600,
            priority: 1,
            onClick: () => openWaves()
        });
    }

    /* ---------- очередь анкет ---------- */
    let discoverSupportsFilters = true;
    async function fetchDiscoverPage(offset = 0) {
        const baseArgs = { p_intent: st.intent, p_same_city: st.sameCity, p_limit: 20, p_offset: offset };
        if (!discoverSupportsFilters) return Supa.rpc('discover', baseArgs);
        const bounds = ageBounds();
        try {
            return await Supa.rpc('discover', {
                ...baseArgs,
                p_age_min: bounds.min,
                p_age_max: bounds.max,
                p_only_with_bio: !!prefs.onlyWithBio
            });
        } catch (e) {
            if (String((e && e.message) || '').includes('db 404')) {
                discoverSupportsFilters = false;
                return Supa.rpc('discover', baseArgs);
            }
            throw e;
        }
    }

    async function loadQueue() {
        if (st.loading || st.exhausted) {
            if (!st.loading && window.__waveBoot && typeof window.__waveBoot.done === 'function') {
                window.__waveBoot.done();
            }
            return;
        }
        st.loading = true; st.err = '';
        const gen = st.gen;
        if (!st.cur) renderDeck();
        const waitMin = Promise.resolve();
        try {
            if (!dbOn()) {
                await waitMin;
                if (gen === st.gen) {
                    st.err = (typeof TG.isBrowser === 'function' && TG.isBrowser())
                        ? 'Войдите через Telegram, чтобы видеть анкеты'
                        : 'Лента доступна только внутри Telegram';
                }
            } else {
                const have = new Set(st.queue.map((r) => String(r.id)));
                if (st.cur) have.add(String(st.cur.id));
                const added = [];
                let pageOffset = 0;
                let attempts = 0;
                while (attempts < 4) {
                    attempts++;
                    const rows = await fetchDiscoverPage(pageOffset);
                    if (gen !== st.gen) return;
                    const batch = Array.isArray(rows) ? rows : [];
                    batch.forEach((r) => {
                        const idKey = String(r.id);
                        if (!have.has(idKey) && !actedIds.has(idKey) && matchCardPrefs(r)) {
                            have.add(idKey);
                            st.queue.push(r);
                            added.push(r);
                        }
                    });
                    if (batch.length < 20) {
                        st.exhausted = true;
                        break;
                    }
                    if (added.length > 0) break;
                    pageOffset += batch.length;
                }

                // Пакетно подписываем URL пачки, но байты фото предзагружаем только на 2 анкеты вперёд (экономия трафика)
                if (added.length) {
                    const missing = [...new Set(added.map((r) => r.photo_path).filter((p) => p && !getCachedUrl(p)))];
                    const batchSign = (missing.length && typeof Supa.signedUrls === 'function')
                        ? Supa.signedUrls(missing).then((signed) => {
                            Object.keys(signed).forEach((k) => { if (signed[k]) setCachedUrl(k, signed[k]); });
                        }).catch(() => {})
                        : Promise.resolve();

                    if (!st.cur && st.queue.length) {
                        const firstReady = batchSign.then(() => {
                            st.queue.slice(1, 3).forEach((r) => preloadImage(r.photo_path));
                            return preloadImage(st.queue[0].photo_path);
                        });
                        await Promise.all([
                            waitMin,
                            Promise.race([firstReady, new Promise((r) => setTimeout(r, 900))])
                        ]);
                    } else {
                        batchSign.then(() => {
                            st.queue.slice(0, 2).forEach((r) => preloadImage(r.photo_path));
                        });
                        await waitMin;
                    }
                } else {
                    await waitMin;
                }
                if (gen !== st.gen) return;
            }
        } catch (e) {
            await waitMin;
            console.error('Feed error:', e);
            if (gen === st.gen) st.err = 'Не удалось загрузить анкеты' + dbg(e);
        } finally {
            if (gen === st.gen) st.loading = false;
        }
        if (gen === st.gen && !st.cur) next();
        if (window.__waveBoot && typeof window.__waveBoot.done === 'function') {
            window.__waveBoot.done();
        }
    }
    // Лента идёт от своего города к ближайшим, затем дальше. При переходе говорим об этом.
    function announceZone() {
        const z = st.cur ? st.cur.zone : null;
        if (z === null || z === undefined) return;
        if (z > 0 && st.autoExpandedFromCity) {
            toast(st.cityExhaustedAfterSwipe
                ? 'В вашем городе анкеты закончились — показываем людей из ближайших городов'
                : 'В вашем городе пока нет новых анкет — показываем людей из ближайших городов', 4500);
        } else if (z > 0 && st.lastZone === null) {
            toast('Показываем людей из ближайших городов', 4500);
        } else if (z > 0 && st.lastZone === 0) {
            toast('В вашем городе анкеты закончились — показываем людей из ближайших городов', 4500);
        } else if (st.lastZone !== null && z > st.lastZone && z > 1) {
            toast('Расширяем поиск — показываем города подальше', 4500);
        }
        st.autoExpandedFromCity = false;
        st.cityExhaustedAfterSwipe = false;
        st.lastZone = z;
    }
    function expandToNearbyCities() {
        st.sameCity = false;
        prefs.sameCity = false;
        savePrefs();
        st.exhausted = false;
        st.autoExpandedFromCity = true;
        st.cityExhaustedAfterSwipe = st.seenInCity > 0;
        buildChips();
        if (typeof Nav !== 'undefined' && Nav.renderSettings) Nav.renderSettings();
        loadQueue();
    }
    function next() {
        const hadUnder = !!document.querySelector('#deck .deck-card-under');
        st.cur = st.queue.shift() || null;
        if (!st.cur && !st.queue.length && st.sameCity && st.exhausted && !st.err && dbOn() && !hasAutoExpanded()) {
            markAutoExpanded();
            expandToNearbyCities();
            return;
        }
        if (st.cur && (st.cur.zone === 0 || st.sameCity)) st.seenInCity++;
        announceZone();
        renderDeck({ enter: !hadUnder });
        if (st.queue.length) preloadPhotos(st.queue.slice(0, 2));
        if (st.cur && st.queue.length < 6) loadQueue();
    }
    function resetDeck() {
        lastPassed = null;
        st.queue = []; st.cur = null; st.lastZone = null; st.seenInCity = 0;
        st.autoExpandedFromCity = false; st.cityExhaustedAfterSwipe = false;
        st.exhausted = false; st.err = ''; st.loading = false; st.gen++;
        syncFeedActions();
        loadQueue();
    }

    /* ---------- колода ---------- */
    function renderEmptyDeck(deck) {
        const wrap = el('div', 'deck-empty-state');
        if (st.loading) {
            wrap.appendChild(waveLoader('Ищем людей на волне…', 'Подбираем анкеты по интересам и городу'));
            deck.appendChild(wrap);
            return;
        }
        const main = el('div', 'empty-main');

        const art = el('div', 'empty-art');
        art.innerHTML = EMPTY_WAVE_SVG;
        main.appendChild(art);

        const titleEl = el('h3', 'empty-title', 'Пока тихо на волнах');
        const desc = el('p', 'empty-desc');
        const primaryBtn = el('button', 'empty-refresh-btn');
        primaryBtn.type = 'button';

        const secActions = el('div', 'empty-secondary-actions');
        const addSecBtn = (svg, label, onClick) => {
            const b = el('button', 'empty-city-btn');
            b.type = 'button';
            b.innerHTML = svg;
            b.appendChild(el('span', '', label));
            b.addEventListener('click', onClick);
            secActions.appendChild(b);
        };

        if (st.err) {
            if (!dbOn() && typeof TG.isBrowser === 'function' && TG.isBrowser()) {
                titleEl.textContent = 'Требуется вход';
                desc.textContent = st.err;
                primaryBtn.textContent = 'Войти через Telegram';
                primaryBtn.addEventListener('click', () => {
                    TG.tap();
                    document.dispatchEvent(new CustomEvent('wave:open-browser-auth'));
                });
            } else {
                titleEl.textContent = 'Что-то пошло не так';
                desc.textContent = st.err;
                primaryBtn.textContent = 'Попробовать снова';
                primaryBtn.addEventListener('click', () => { TG.tap(); resetDeck(); });
                addSecBtn(PIN_ICON_SVG, 'Изменить город', () => {
                    TG.tap();
                    if (typeof changeCityFromFeed === 'function') changeCityFromFeed();
                    else show(4);
                });
            }
        } else {
            const ageMode = prefs.ageMode || 'peer';
            const hasIntent = !!st.intent;
            const hasCityOnly = !!st.sameCity;
            const hasBioOnly = !!prefs.onlyWithBio;
            const hasCustomAge = ageMode !== 'peer' && ageMode !== 'any';
            const hasAnyNarrow = hasIntent || hasCityOnly || hasBioOnly || hasCustomAge;

            if (hasCityOnly && !hasIntent && !hasBioOnly && !hasCustomAge) {
                desc.append(
                    document.createTextNode(`В городе ${profile.city || 'вашем городе'} анкеты закончились.`),
                    document.createElement('br'),
                    document.createTextNode('Можно расширить поиск на ближайшие города.')
                );
                primaryBtn.textContent = 'Искать по всем городам';
                primaryBtn.addEventListener('click', () => {
                    TG.tap();
                    setSearchPrefs({ sameCity: false });
                    if (typeof Nav !== 'undefined' && Nav.renderSettings) Nav.renderSettings();
                });
                addSecBtn(RESET_ICON_SVG, 'Обновить', () => { TG.tap(); resetDeck(); });
                addSecBtn(PIN_ICON_SVG, 'Изменить город', () => {
                    TG.tap();
                    if (typeof changeCityFromFeed === 'function') changeCityFromFeed();
                    else show(4);
                });
                if (lastPassed && hasPremium()) {
                    addSecBtn(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>`, 'Вернуть анкету', () => undoLastPass());
                }
                addSecBtn(INVITE_ICON_SVG, 'Пригласить друзей', () => {
                    if (typeof Nav !== 'undefined' && Nav.openInvite) Nav.openInvite();
                });
            } else if (hasAnyNarrow) {
                titleEl.textContent = 'По фильтрам пока пусто';
                const activeParts = [];
                if (hasCityOnly) activeParts.push(`город ${profile.city || 'свой'}`);
                if (hasIntent) activeParts.push(`интерес «${INTENTS[st.intent] || st.intent}»`);
                if (hasCustomAge) activeParts.push(`возраст ${ageMode}`);
                if (hasBioOnly) activeParts.push('только с описанием');
                desc.append(
                    document.createTextNode(`Активны: ${activeParts.join(', ')}.`),
                    document.createElement('br'),
                    document.createTextNode('Сбросьте фильтры или настройте поиск шире.')
                );
                primaryBtn.textContent = 'Сбросить фильтры';
                primaryBtn.addEventListener('click', () => { TG.tap(); resetFeedFilters(); });
                addSecBtn(FILTER_ICON_SVG, 'Фильтры', () => openFilterSheet());
                addSecBtn(RESET_ICON_SVG, 'Обновить', () => { TG.tap(); resetDeck(); });
                if (lastPassed && hasPremium()) {
                    addSecBtn(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>`, 'Вернуть анкету', () => undoLastPass());
                }
            } else if (ageMode === 'peer') {
                desc.append(
                    document.createTextNode('В диапазоне ±5 лет новые анкеты закончились.'),
                    document.createElement('br'),
                    document.createTextNode('Можно открыть любой возраст (18+) или заглянуть позже.')
                );
                primaryBtn.textContent = 'Показать любой возраст (18+)';
                primaryBtn.addEventListener('click', () => {
                    TG.tap();
                    setSearchPrefs({ ageMode: 'any' });
                    if (typeof Nav !== 'undefined' && Nav.renderSettings) Nav.renderSettings();
                });
                addSecBtn(RESET_ICON_SVG, 'Обновить', () => { TG.tap(); resetDeck(); });
                addSecBtn(FILTER_ICON_SVG, 'Фильтры', () => openFilterSheet());
                if (lastPassed && hasPremium()) {
                    addSecBtn(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>`, 'Вернуть анкету', () => undoLastPass());
                }
            } else {
                desc.append(
                    document.createTextNode('Новые анкеты закончились.'),
                    document.createElement('br'),
                    document.createTextNode('Загляни чуть позже — новые люди появляются каждый день.')
                );
                primaryBtn.textContent = 'Обновить анкеты';
                primaryBtn.addEventListener('click', () => { TG.tap(); resetDeck(); });
                addSecBtn(PIN_ICON_SVG, 'Изменить город', () => {
                    TG.tap();
                    if (typeof changeCityFromFeed === 'function') changeCityFromFeed();
                    else show(4);
                });
                if (lastPassed && hasPremium()) {
                    addSecBtn(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>`, 'Вернуть анкету', () => undoLastPass());
                }
                addSecBtn(INVITE_ICON_SVG, 'Пригласить друзей', () => {
                    if (typeof Nav !== 'undefined' && Nav.openInvite) Nav.openInvite();
                });
            }
        }

        main.append(art, titleEl, desc, primaryBtn, secActions);
        wrap.appendChild(main);
        deck.appendChild(wrap);
    }

    function attachSwipe(card, onTapPhoto) {
        const auraLike = card.querySelector('.swipe-aura-like');
        const auraPass = card.querySelector('.swipe-aura-pass');
        const badgeLike = card.querySelector('.swipe-badge-like');
        const badgePass = card.querySelector('.swipe-badge-pass');
        const getUnder = () => card.parentElement && card.parentElement.querySelector('.deck-card-under');
        let underCard = null;
        let startX = 0, startY = 0, dx = 0, dy = 0, startTime = 0;
        let effDx = 0, moveY = 0, rot = 0, dragBiasX = 0;
        let prevX = 0, prevY = 0, prevT = 0, vx = 0, vy = 0;
        let rafId = 0, needsDraw = false;
        let underActivated = false, activeSide = 0, activeReady = false;
        let mode = null; // 'touch' | 'pointer' | null
        let dragging = false, tapEligible = false, pointerId = null, activeTouchId = null, readyDir = null;

        function cancelDragRaf() {
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
            needsDraw = false;
        }

        function clearFeedback() {
            readyDir = null;
            activeSide = 0;
            activeReady = false;
            underActivated = false;
            if (auraLike) auraLike.style.opacity = '0';
            if (auraPass) auraPass.style.opacity = '0';
            if (badgeLike) {
                badgeLike.style.opacity = '0';
                badgeLike.style.transform = 'translate3d(0, 0, 0) scale(0.55)';
                badgeLike.classList.remove('is-ready', 'is-commit');
            }
            if (badgePass) {
                badgePass.style.opacity = '0';
                badgePass.style.transform = 'translate3d(0, 0, 0) scale(0.55)';
                badgePass.classList.remove('is-ready', 'is-commit');
            }
            const under = underCard || getUnder();
            if (under) {
                under.classList.remove('is-tracking', 'is-promoting');
                under.style.transform = '';
                under.style.opacity = '';
            }
        }

        function resetCard() {
            cancelDragRaf();
            card.classList.remove('dragging', 'is-entering', 'is-undo-entering', 'leave-left', 'leave-right');
            card.style.transition = '';
            card.style.opacity = '';
            card.style.pointerEvents = '';
            card.classList.add('snap-back');
            card.style.transform = '';
            clearFeedback();
            setTimeout(() => {
                card.classList.remove('snap-back');
            }, 280);
        }

        function updateDragMath() {
            const blend = Math.max(0, 1 - Math.abs(dx) / 34);
            effDx = dx - dragBiasX * blend;
            rot = Math.max(-16, Math.min(16, effDx * 0.048));
            moveY = dy * 0.14;
        }

        function renderDragFrame() {
            rafId = 0;
            if (!dragging || !needsDraw) return;
            needsDraw = false;
            updateDragMath();

            card.style.transform = `translate3d(${effDx.toFixed(2)}px, ${moveY.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;

            const absX = Math.abs(effDx);
            const progress = Math.min(1, absX / 92);
            const eased = Math.pow(progress, 0.85);
            const scale = 0.56 + eased * 0.5;
            const shiftX = Math.max(-22, Math.min(22, effDx * 0.14));
            const isReady = progress >= 0.88;

            const under = !isAndroidSwipe() ? (underCard || (underCard = getUnder())) : null;
            if (under) {
                if (!underActivated) {
                    underActivated = true;
                    under.classList.remove('is-under-enter');
                    under.classList.add('is-tracking');
                }
                const underP = Math.min(1, absX / 110);
                const uScale = 0.95 + underP * 0.05;
                const uY = 8 * (1 - underP);
                const uOpacity = 0.72 + underP * 0.28;
                under.style.transform = `translate3d(0, ${uY.toFixed(2)}px, 0) scale(${uScale.toFixed(4)})`;
                under.style.opacity = uOpacity.toFixed(3);
            }

            const side = effDx >= 0 ? 1 : -1;
            if (side !== activeSide) {
                activeSide = side;
                activeReady = false;
                if (side > 0) {
                    if (auraPass) auraPass.style.opacity = '0';
                    if (badgePass) { badgePass.style.opacity = '0'; badgePass.classList.remove('is-ready'); }
                } else {
                    if (auraLike) auraLike.style.opacity = '0';
                    if (badgeLike) { badgeLike.style.opacity = '0'; badgeLike.classList.remove('is-ready'); }
                }
            }

            if (side > 0) {
                if (isReady && readyDir !== 'right') { readyDir = 'right'; TG.pick(); }
                else if (!isReady && readyDir === 'right') readyDir = null;

                if (auraLike) auraLike.style.opacity = eased.toFixed(3);
                if (badgeLike) {
                    badgeLike.style.opacity = Math.min(1, eased * 1.15).toFixed(3);
                    badgeLike.style.transform = `translate3d(${shiftX.toFixed(1)}px, 0, 0) scale(${scale.toFixed(3)}) rotate(${(-8 * (1 - eased)).toFixed(1)}deg)`;
                    if (isReady !== activeReady) {
                        activeReady = isReady;
                        badgeLike.classList.toggle('is-ready', isReady);
                    }
                }
            } else {
                if (isReady && readyDir !== 'left') { readyDir = 'left'; TG.pick(); }
                else if (!isReady && readyDir === 'left') readyDir = null;

                if (auraPass) auraPass.style.opacity = eased.toFixed(3);
                if (badgePass) {
                    badgePass.style.opacity = Math.min(1, eased * 1.15).toFixed(3);
                    badgePass.style.transform = `translate3d(${shiftX.toFixed(1)}px, 0, 0) scale(${scale.toFixed(3)}) rotate(${(8 * (1 - eased)).toFixed(1)}deg)`;
                    if (isReady !== activeReady) {
                        activeReady = isReady;
                        badgePass.classList.toggle('is-ready', isReady);
                    }
                }
            }
        }

        function beginTracking(nextMode, target, clientX, clientY) {
            if (st.busy || (target && target.closest('button, a, input, textarea, .hint'))) return false;
            cancelDragRaf();
            mode = nextMode;
            dragging = false;
            underActivated = false;
            activeSide = 0;
            activeReady = false;
            underCard = getUnder();
            tapEligible = !(target && target.closest('.deck-head-row, .tags, .deck-bio-wrap, .deck-more-btn'));
            startX = prevX = clientX;
            startY = prevY = clientY;
            dx = 0; dy = 0; effDx = 0; moveY = 0; rot = 0; dragBiasX = 0;
            vx = 0; vy = 0;
            readyDir = null;
            startTime = Date.now();
            prevT = performance.now();
            if (card.style.transition) card.style.transition = '';
            if (card.style.opacity) card.style.opacity = '';
            if (card.style.pointerEvents) card.style.pointerEvents = '';
            if (card.classList.contains('snap-back') || card.classList.contains('is-entering') || card.classList.contains('is-undo-entering')) {
                card.classList.remove('snap-back', 'is-entering', 'is-undo-entering');
            }
            return true;
        }

        function handleMove(clientX, clientY, ev) {
            dx = clientX - startX;
            dy = clientY - startY;

            const now = performance.now();
            const dt = now - prevT;
            if (dt > 0 && dt < 120) {
                const instVx = (clientX - prevX) / dt;
                const instVy = (clientY - prevY) / dt;
                vx = vx * 0.45 + instVx * 0.55;
                vy = vy * 0.45 + instVy * 0.55;
            }
            prevX = clientX;
            prevY = clientY;
            prevT = now;

            if (tapEligible && (Math.abs(dx) >= 7 || Math.abs(dy) >= 7)) {
                tapEligible = false;
            }

            if (!dragging) {
                if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
                if (Math.abs(dy) > Math.abs(dx) * 1.25) {
                    mode = null;
                    pointerId = null;
                    activeTouchId = null;
                    underCard = null;
                    return;
                }
                dragging = true;
                dragBiasX = dx;
                card.classList.add('dragging');
                if (underCard && !isAndroidSwipe()) {
                    underActivated = true;
                    underCard.classList.remove('is-under-enter');
                    underCard.classList.add('is-tracking');
                }
                if (mode === 'pointer' && pointerId !== null) {
                    try { card.setPointerCapture(pointerId); } catch (err) {}
                }
            }

            if (ev && ev.cancelable) ev.preventDefault();
            needsDraw = true;
            if (!rafId) rafId = requestAnimationFrame(renderDragFrame);
        }

        function finishSwipe(cancelled) {
            const prevMode = mode;
            const prevPid = pointerId;
            mode = null;
            pointerId = null;
            activeTouchId = null;
            if (!dragging) {
                cancelDragRaf();
                underCard = null;
                if (!cancelled && tapEligible && typeof onTapPhoto === 'function') {
                    onTapPhoto();
                }
                return;
            }
            dragging = false;
            if (needsDraw) {
                cancelDragRaf();
                updateDragMath();
                card.style.transform = `translate3d(${effDx.toFixed(2)}px, ${moveY.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;
            } else {
                cancelDragRaf();
            }
            if (prevMode === 'pointer' && prevPid !== null) {
                try { card.releasePointerCapture(prevPid); } catch (err) {}
            }

            if (cancelled) {
                resetCard();
                underCard = null;
                return;
            }

            const elapsed = Math.max(1, Date.now() - startTime);
            const avgVel = Math.abs(dx) / elapsed;
            const instantVel = Math.abs(vx);
            const peakVel = Math.max(avgVel, instantVel);
            const triggered = Math.abs(dx) >= 88 || (peakVel > 0.48 && Math.abs(dx) >= 42);
            const exitOpts = { startX: effDx, startY: moveY, startRot: rot, vx, vy };

            if (triggered && dx > 0) {
                if (badgeLike) {
                    badgeLike.style.opacity = '1';
                    badgeLike.classList.add('is-ready', 'is-commit');
                }
                wave(null, resetCard, exitOpts);
            } else if (triggered && dx < 0) {
                if (badgePass) {
                    badgePass.style.opacity = '1';
                    badgePass.classList.add('is-ready', 'is-commit');
                }
                pass(exitOpts);
            } else {
                resetCard();
            }
            underCard = null;
        }

        card.addEventListener('touchstart', (e) => {
            if (e.touches.length !== 1) {
                if (mode === 'touch') finishSwipe(true);
                return;
            }
            const t = e.touches[0];
            if (!beginTracking('touch', e.target, t.clientX, t.clientY)) return;
            activeTouchId = t.identifier;
        }, { passive: true });

        card.addEventListener('touchmove', (e) => {
            if (mode !== 'touch') return;
            let t = null;
            for (let i = 0; i < e.touches.length; i++) {
                if (e.touches[i].identifier === activeTouchId) { t = e.touches[i]; break; }
            }
            if (!t) return;
            handleMove(t.clientX, t.clientY, e);
        }, { passive: false });

        card.addEventListener('touchend', (e) => {
            if (mode !== 'touch') return;
            let stillActive = false;
            for (let i = 0; i < e.touches.length; i++) {
                if (e.touches[i].identifier === activeTouchId) { stillActive = true; break; }
            }
            if (!stillActive) finishSwipe(false);
        }, { passive: true });

        card.addEventListener('touchcancel', () => {
            if (mode === 'touch') finishSwipe(true);
        }, { passive: true });

        card.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'touch' || mode === 'touch') return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (!beginTracking('pointer', e.target, e.clientX, e.clientY)) return;
            pointerId = e.pointerId;
        });

        card.addEventListener('pointermove', (e) => {
            if (mode !== 'pointer' || e.pointerId !== pointerId) return;
            handleMove(e.clientX, e.clientY, e);
        });

        function onPointerEnd(e) {
            if (mode !== 'pointer' || e.pointerId !== pointerId) return;
            finishSwipe(e.type === 'pointercancel');
        }

        card.addEventListener('pointerup', onPointerEnd);
        card.addEventListener('pointercancel', onPointerEnd);
    }

    let onboardMode = 'tour';
    let onboardBackCb = null;
    let onboardCloseCb = null;

    function shouldShowOnboard() {
        try { return localStorage.getItem(ONBOARD_KEY) !== '1'; } catch (e) { return false; }
    }
    function markOnboardSeen() {
        try { localStorage.setItem(ONBOARD_KEY, '1'); } catch (e) {}
    }
    function buildOnboardSteps() {
        const cardEl = document.querySelector('#deck .deck-card');
        const slotsEl = $('slots');
        const chipsEl = $('feedChipsBar') || $('feedChips');
        const hintEl = cardEl ? cardEl.querySelector('.hint') : null;
        const msgEl = cardEl ? cardEl.querySelector('.deck-msg-btn') : null;
        const list = [];

        if (cardEl) {
            list.push({
                id: 'swipe',
                el: cardEl,
                padX: 0,
                padY: 0,
                radius: 26,
                placement: 'bottom',
                title: 'Свайпайте анкеты',
                desc: 'Свайп вправо — отправить лайк, влево — пропустить анкету.'
            });
        }
        if (slotsEl) {
            list.push({
                id: 'slots',
                el: slotsEl,
                padX: 6,
                padY: 5,
                radius: 15,
                placement: 'below',
                title: '3 слота для взаимных волн',
                desc: 'Лайкать можно без ограничений. Слот занимает только взаимная симпатия — чтобы общаться осознанно.'
            });
        }
        if (chipsEl && chipsEl.getBoundingClientRect().height > 10) {
            list.push({
                id: 'filters',
                el: chipsEl,
                padX: -10,
                padY: 0,
                radius: 16,
                placement: 'below',
                title: 'Фильтры города и интересов',
                desc: 'Ищите в своём городе или по всей карте и выбирайте общие интересы в одно касание.'
            });
        }
        if (hintEl) {
            list.push({
                id: 'icebreaker',
                el: hintEl,
                padX: 6,
                padY: 5,
                radius: 16,
                placement: 'above',
                title: 'Готовый вопрос для старта',
                desc: 'Нажмите на подсказку по общему интересу, чтобы начать диалог без неловкости, или на иконку сообщения справа от имени.'
            });
        } else if (msgEl) {
            list.push({
                id: 'message',
                el: msgEl,
                padX: 6,
                padY: 6,
                radius: 999,
                placement: 'above',
                title: 'Первое сообщение',
                desc: 'Нажмите на иконку сообщения, чтобы отправить лайк сразу с личным текстом.'
            });
        }
        return list;
    }
    function syncOnboardBack() {
        if (!onboardActive) return;
        TG.back(() => {
            if (onboardMode === 'feature') {
                const cb = onboardBackCb;
                closeFeedOnboard(true);
                if (typeof cb === 'function') cb();
                return;
            }
            if (onboardStep > 0) goOnboardStep(onboardStep - 1);
            else closeFeedOnboard();
        });
    }
    function positionOnboardStep(instant = false) {
        const overlay = $('feedOnboard');
        const spot = $('onboardSpotlight');
        const cardBox = $('onboardCard');
        const caret = $('onboardCaret');
        const gesture = $('onboardGesture');
        if (!overlay || !spot || !cardBox || overlay.hidden || !onboardSteps.length) return;

        const cur = onboardSteps[onboardStep];
        if (!cur || (!cur.getRect && (!cur.el || !cur.el.isConnected))) {
            closeFeedOnboard(true);
            return;
        }

        if (instant) overlay.classList.add('no-anim');

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const isDesktopInApp = vw >= 960 && document.body.classList.contains('in-app');
        const drawerEl = $('drawer');
        const areaLeft = isDesktopInApp && drawerEl
            ? Math.max(0, Math.round(drawerEl.getBoundingClientRect().width || 264))
            : 0;
        const areaRight = vw;
        const areaW = Math.max(260, areaRight - areaLeft);

        const r = typeof cur.getRect === 'function' ? cur.getRect() : cur.el.getBoundingClientRect();
        if (!r || r.width <= 0 || r.height <= 0) {
            closeFeedOnboard(true);
            return;
        }
        const padX = cur.id === 'filters' && isDesktopInApp ? 2 : (cur.padX || 0);
        const padY = cur.id === 'filters' && isDesktopInApp ? 4 : (cur.padY || 0);

        const sx = Math.max(4, r.left - padX);
        const sy = Math.max(4, r.top - padY);
        const sw = Math.min(vw - sx - 4, Math.max(24, r.width + padX * 2));
        const sh = Math.min(vh - sy - 4, Math.max(24, r.height + padY * 2));

        spot.style.left = sx.toFixed(1) + 'px';
        spot.style.top = sy.toFixed(1) + 'px';
        spot.style.width = sw.toFixed(1) + 'px';
        spot.style.height = sh.toFixed(1) + 'px';
        spot.style.borderRadius = (cur.radius >= 999 ? Math.round(Math.max(sw, sh) / 2) : cur.radius) + 'px';
        spot.classList.toggle('is-dimmed', cur.id === 'swipe');

        // Позиционируем компактную карточку подсказки внутри рабочей области ленты
        const isFeatureBottom = onboardMode === 'feature' && cur.placement === 'bottom';
        const cardW = isFeatureBottom
            ? Math.round(Math.min(408, Math.max(240, sw - 24)))
            : Math.round(Math.min(380, areaW - 32));
        cardBox.style.width = cardW + 'px';
        cardBox.style.right = 'auto';
        cardBox.style.margin = '0';

        const cardRect = cardBox.getBoundingClientRect();
        const cardH = Math.max(150, cardBox.offsetHeight || cardRect.height || 184);
        const targetCx = sx + sw / 2;
        const desiredLeft = targetCx - cardW / 2;
        const cardLeft = isFeatureBottom
            ? Math.round(sx + (sw - cardW) / 2)
            : Math.max(areaLeft + 16, Math.min(areaRight - cardW - 16, desiredLeft));

        const deckCard = step === FEED ? document.querySelector('#deck .deck-card') : null;
        const deckRect = deckCard ? deckCard.getBoundingClientRect() : null;
        const deckBottom = deckRect && deckRect.height > 20 ? deckRect.bottom : vh - 12;
        const cssSafeTop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0;
        const tgSafeTop = (typeof TG !== 'undefined' && TG.safeTop ? TG.safeTop() : 0) || 0;
        const safeTop = Math.max(22, Math.ceil(Math.max(cssSafeTop, tgSafeTop)) + 16);
        const safeBottom = Math.max(16, Math.round(vh - deckBottom + 10));
        const gap = 14;
        let cardTop;
        let caretMode = 'is-none';

        if (cur.placement === 'bottom') {
            if (onboardMode === 'feature') {
                const sideInset = Math.max(10, Math.round(cardLeft - sx));
                cardTop = Math.max(safeTop, Math.round(sy + sh - cardH - sideInset));
            } else {
                const anchorBottom = deckRect && deckRect.height > 20 ? Math.min(vh - 20, deckBottom - 14) : (vh - 24);
                cardTop = Math.max(safeTop, Math.min(vh - cardH - 16, anchorBottom - cardH));
            }
            caretMode = 'is-none';
        } else if (cur.placement === 'below') {
            cardTop = sy + sh + gap;
            if (cardTop + cardH > vh - 16) {
                const aboveTop = sy - cardH - gap;
                if (aboveTop >= safeTop) {
                    cardTop = aboveTop;
                    caretMode = 'is-bottom';
                } else {
                    cardTop = Math.max(safeTop, Math.min(vh - cardH - 16, sy + sh - cardH));
                    caretMode = 'is-none';
                }
            } else {
                caretMode = 'is-top';
            }
        } else {
            cardTop = sy - cardH - gap;
            if (cardTop < safeTop) {
                const belowTop = sy + sh + gap;
                if (belowTop + cardH <= vh - 16) {
                    cardTop = belowTop;
                    caretMode = 'is-top';
                } else {
                    cardTop = Math.max(safeTop, Math.min(vh - cardH - 16, sy + sh - cardH));
                    caretMode = 'is-none';
                }
            } else {
                caretMode = 'is-bottom';
            }
        }
        cardTop = Math.max(safeTop, Math.min(vh - cardH - 12, cardTop));

        cardBox.style.left = Math.round(cardLeft) + 'px';
        cardBox.style.top = Math.round(cardTop) + 'px';

        if (caret) {
            caret.classList.remove('is-top', 'is-bottom', 'is-none');
            caret.classList.add(caretMode);
            if (caretMode !== 'is-none') {
                const localX = Math.max(26, Math.min(cardW - 26, targetCx - cardLeft));
                caret.style.left = Math.round(localX) + 'px';
            }
        }

        if (gesture) {
            const isSwipe = cur.id === 'swipe';
            gesture.hidden = !isSwipe;
            if (isSwipe) {
                gesture.style.left = Math.round(targetCx) + 'px';
                gesture.style.maxWidth = Math.round(Math.min(360, Math.max(240, sw - 24))) + 'px';
                const freeTop = sy + 24;
                const freeBot = cardTop - 14;
                const gy = freeBot > freeTop + 44
                    ? Math.round((freeTop + freeBot) / 2)
                    : Math.round(sy + sh * 0.32);
                gesture.style.top = Math.max(sy + 44, gy) + 'px';
            }
        }

        if (instant) {
            void spot.offsetWidth;
            requestAnimationFrame(() => overlay.classList.remove('no-anim'));
        }
    }
    function renderOnboardStep(instant = false) {
        const cur = onboardSteps[onboardStep];
        if (!cur) return;
        const total = onboardSteps.length;
        const prog = $('onboardProgress');
        const content = $('onboardContent');
        const stepLbl = $('onboardStepLabel');
        const titleEl = $('onboardTitle');
        const descEl = $('onboardDesc');
        const backBtn = $('feedOnboardBack');
        const nextBtn = $('feedOnboardNext');
        const skipBtn = $('feedOnboardSkip');

        if (prog) {
            prog.hidden = onboardMode === 'feature';
            if (!prog.hidden) {
                if (prog.children.length !== total) {
                    prog.innerHTML = '';
                    for (let i = 0; i < total; i++) prog.appendChild(el('span', 'onboard-prog-seg'));
                }
                Array.prototype.forEach.call(prog.children, (seg, i) => {
                    seg.classList.toggle('is-active', i === onboardStep);
                    seg.classList.toggle('is-done', i < onboardStep);
                });
            }
        }

        const applyText = () => {
            const isFeature = onboardMode === 'feature';
            if (stepLbl) stepLbl.textContent = isFeature ? (cur.label || 'Wave Premium') : `Шаг ${onboardStep + 1} из ${total}`;
            if (titleEl) titleEl.textContent = cur.title;
            if (descEl) descEl.textContent = cur.desc;
            if (backBtn) {
                if (isFeature) {
                    backBtn.hidden = typeof onboardBackCb !== 'function';
                    backBtn.textContent = cur.backText || 'В Premium';
                } else {
                    backBtn.hidden = onboardStep === 0;
                    backBtn.textContent = 'Назад';
                }
            }
            if (nextBtn) nextBtn.textContent = isFeature ? (cur.nextText || 'Понятно') : (onboardStep === total - 1 ? 'Понятно, погнали' : 'Далее');
            if (skipBtn) skipBtn.hidden = isFeature || onboardStep === total - 1;
            positionOnboardStep(instant);
        };

        clearTimeout(onboardSwapTimer);
        if (instant || !content) {
            if (content) content.classList.remove('is-swap');
            applyText();
        } else {
            content.classList.add('is-swap');
            onboardSwapTimer = setTimeout(() => {
                applyText();
                requestAnimationFrame(() => content.classList.remove('is-swap'));
            }, 120);
        }
        syncOnboardBack();
    }
    function goOnboardStep(idx) {
        if (!onboardActive) return;
        if (idx >= onboardSteps.length) {
            TG.ok();
            closeFeedOnboard(true);
            return;
        }
        const nextIdx = Math.max(0, Math.min(onboardSteps.length - 1, idx));
        if (nextIdx === onboardStep) return;
        onboardStep = nextIdx;
        TG.pick();
        renderOnboardStep(false);
    }
    function initOnboardSwipe() {
        const cardBox = $('onboardCard');
        if (!cardBox) return;
        let startX = 0, startY = 0, tracking = false, pointerId = null;
        cardBox.addEventListener('pointerdown', (e) => {
            if (!onboardActive || (e.pointerType === 'mouse' && e.button !== 0)) return;
            if (e.target.closest('button')) return;
            tracking = true;
            pointerId = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
        });
        function onEnd(e) {
            if (!tracking || e.pointerId !== pointerId) return;
            tracking = false;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                if (dx < 0) goOnboardStep(onboardStep + 1);
                else if (onboardStep > 0) goOnboardStep(onboardStep - 1);
            }
        }
        cardBox.addEventListener('pointerup', onEnd);
        cardBox.addEventListener('pointercancel', onEnd);
    }
    function closeFeedOnboard(silent = false) {
        clearTimeout(onboardTimer);
        clearTimeout(onboardSwapTimer);
        const overlay = $('feedOnboard');
        const scr = $('screen-feed');
        if (!onboardActive && (!overlay || overlay.hidden)) return;
        const closeCb = onboardCloseCb;
        onboardActive = false;
        onboardMode = 'tour';
        onboardBackCb = null;
        onboardCloseCb = null;
        onboardSteps = [];
        onboardStep = 0;
        if (!silent) TG.tap();
        if (overlay) overlay.classList.remove('is-open');
        if (scr) scr.classList.remove('is-onboarding');
        onboardTimer = setTimeout(() => {
            if (overlay) overlay.hidden = true;
            if ($('onboardGesture')) $('onboardGesture').hidden = true;
            if (typeof closeCb === 'function') closeCb();
            applyBack();
        }, 260);
    }
    function showFeatureSpot(opts) {
        if (!opts || (!opts.getRect && (!opts.el || !opts.el.isConnected))) return false;
        const overlay = $('feedOnboard');
        if (!overlay) return false;
        clearTimeout(onboardTimer);
        clearTimeout(onboardSwapTimer);
        onboardMode = 'feature';
        onboardBackCb = typeof opts.onBack === 'function' ? opts.onBack : null;
        onboardCloseCb = typeof opts.onClose === 'function' ? opts.onClose : null;
        onboardSteps = [{
            id: opts.id || 'feature',
            el: opts.el || null,
            getRect: typeof opts.getRect === 'function' ? opts.getRect : null,
            padX: opts.padX != null ? opts.padX : 6,
            padY: opts.padY != null ? opts.padY : 6,
            radius: opts.radius != null ? opts.radius : 16,
            placement: opts.placement || 'below',
            label: opts.label || 'Wave Premium',
            title: opts.title || '',
            desc: opts.desc || '',
            backText: opts.backText || 'В Premium',
            nextText: opts.nextText || 'Понятно'
        }];
        onboardStep = 0;
        onboardActive = true;
        hideToast();
        overlay.hidden = false;
        overlay.classList.remove('is-open');
        requestAnimationFrame(() => {
            if (!onboardActive) return;
            renderOnboardStep(true);
            requestAnimationFrame(() => {
                if (!onboardActive) return;
                overlay.classList.add('is-open');
            });
        });
        return true;
    }
    function maybeShowSwipeHint(card) {
        if (!card || step !== FEED || onboardActive || !shouldShowOnboard()) return;
        clearTimeout(onboardTimer);
        const start = () => {
            onboardTimer = setTimeout(() => {
                if (step !== FEED || !card.isConnected || onboardActive || !shouldShowOnboard()) return;
                const overlay = $('feedOnboard');
                const scr = $('screen-feed');
                if (!overlay || !scr) return;
                const steps = buildOnboardSteps();
                if (!steps.length) return;
                onboardMode = 'tour';
                onboardBackCb = null;
                onboardSteps = steps;
                onboardStep = 0;
                onboardActive = true;
                markOnboardSeen();
                hideToast();
                scr.classList.add('is-onboarding');
                overlay.hidden = false;
                overlay.classList.remove('is-open');
                requestAnimationFrame(() => {
                    if (!onboardActive || !card.isConnected) return;
                    renderOnboardStep(true);
                    requestAnimationFrame(() => {
                        if (!onboardActive) return;
                        overlay.classList.add('is-open');
                    });
                });
            }, 260);
        };
        if (window.__waveSplashDone && typeof window.__waveSplashDone.then === 'function') {
            window.__waveSplashDone.then(start);
        } else {
            start();
        }
    }
    function replayOnboard() {
        try { localStorage.removeItem(ONBOARD_KEY); } catch (e) {}
        closeFeedOnboard(true);
        show(FEED);
        const curCard = document.querySelector('#deck .deck-card');
        if (curCard) {
            maybeShowSwipeHint(curCard);
        } else if (!st.cur && !st.loading) {
            toast('Обучение откроется, как только в ленте появится анкета', 3500);
        }
    }

    function syncFeedActions() {
        const scr = $('screen-feed');
        const box = $('feedActions');
        const passBtn = $('feedActPass');
        const undoBtn = $('feedActUndo');
        const waveBtn = $('feedActWave');
        const prem = hasPremium();
        const visible = !!(st.cur && !st.loading);
        if (scr) scr.classList.toggle('has-actions', visible);
        if (box) box.hidden = !visible;
        if (passBtn) passBtn.disabled = !st.cur || st.busy;
        if (undoBtn) {
            undoBtn.hidden = !prem;
            undoBtn.disabled = !prem || !lastPassed || st.busy || st.loading;
        }
        if (waveBtn) waveBtn.disabled = !st.cur || st.busy;
    }

    function syncPremiumUI() {
        if (!hasPremium()) lastPassed = null;
        if (st.status) {
            st.status.max = hasPremium() ? 5 : 3;
            renderStatus();
            if (step === WAVES) renderWaves(true);
        }
        syncFeedActions();
        syncBoostUI();
    }

    function buildUnderCard(r, animateIn) {
        const under = el('article', 'deck-card-under' + (animateIn ? ' is-under-enter' : ''));
        under.setAttribute('aria-hidden', 'true');
        under.dataset.profileId = r.id !== undefined && r.id !== null ? String(r.id) : '';
        under.dataset.photoPath = r.photo_path || '';
        if (animateIn) {
            under.addEventListener('animationend', () => under.classList.remove('is-under-enter'), { once: true });
            setTimeout(() => under.classList.remove('is-under-enter'), 300);
        }
        under.appendChild(avatar(r, 'deck-photo'));
        const info = el('div', 'deck-info');
        const headRow = el('div', 'deck-head-row');
        const headMain = el('div', 'deck-head-main');
        headMain.append(
            makeNameEl('div', 'deck-name', `${r.name}, ${r.age}`, !!r.is_premium, true),
            el('div', 'deck-city', (r.city || '') + (r.distance_km ? ' · ~' + r.distance_km + ' км от вас' : ''))
        );
        headRow.appendChild(headMain);
        info.append(headRow, tagsOf(r));
        under.appendChild(info);
        return under;
    }

    const PulseTracker = (() => {
        const pending = new Map(); // idStr -> { target_id, lingered, opened_photo }
        let active = null; // { id, shownAt, lingered, openedPhoto }
        let flushing = false;
        let disabled = false;

        function enqueue(targetId, lingered, openedPhoto) {
            if (disabled || !dbOn() || targetId === undefined || targetId === null) return;
            const numId = Number(targetId);
            if (!Number.isSafeInteger(numId)) return;
            const key = String(numId);
            const prev = pending.get(key);
            if (prev) {
                if (lingered || openedPhoto) prev.lingered = true;
                if (openedPhoto) prev.opened_photo = true;
            } else {
                pending.set(key, {
                    target_id: numId,
                    lingered: !!(lingered || openedPhoto),
                    opened_photo: !!openedPhoto
                });
            }
            if (pending.size >= 8) flush();
        }

        function commitCurrent(forceCount = false) {
            if (!active) return;
            const elapsed = performance.now() - active.shownAt;
            const didLinger = active.lingered || active.openedPhoto || elapsed >= 7500;
            if (forceCount || didLinger || elapsed >= 1200) {
                enqueue(active.id, didLinger, active.openedPhoto);
            }
            active = null;
        }

        function onCardShown(r) {
            if (!r || r.id === undefined || r.id === null) {
                commitCurrent(false);
                return;
            }
            if (active && String(active.id) === String(r.id)) return;
            commitCurrent(false);
            active = { id: r.id, shownAt: performance.now(), lingered: false, openedPhoto: false };
        }

        function markEngaged(targetId, openedPhoto = false) {
            if (targetId === undefined || targetId === null) return;
            if (active && String(active.id) === String(targetId)) {
                active.lingered = true;
                if (openedPhoto) active.openedPhoto = true;
            }
            enqueue(targetId, true, !!openedPhoto);
        }

        async function flush() {
            if (disabled || flushing || !dbOn()) return;
            if (active) {
                const elapsed = performance.now() - active.shownAt;
                if (active.lingered || active.openedPhoto || elapsed >= 1200) {
                    enqueue(active.id, active.lingered || active.openedPhoto || elapsed >= 7500, active.openedPhoto);
                }
            }
            if (!pending.size) return;
            flushing = true;
            const batch = [];
            for (const [k, item] of pending) {
                batch.push(item);
                pending.delete(k);
                if (batch.length >= 30) break;
            }
            try {
                await Supa.rpc('track_profile_views', { p_items: batch });
                if (typeof loadProfileStreak === 'function' && typeof streakState !== 'undefined' && (!streakState.data || !streakState.data.done_today)) {
                    loadProfileStreak(true, true).catch(() => {});
                }
            } catch (e) {
                const msg = String((e && e.message) || '');
                if (/^db\s+404\b/i.test(msg) || msg.includes('PGRST202')) {
                    disabled = true;
                    pending.clear();
                } else {
                    batch.forEach((item) => enqueue(item.target_id, item.lingered, item.opened_photo));
                }
            } finally {
                flushing = false;
            }
        }

        function reset() {
            active = null;
            pending.clear();
            flushing = false;
            disabled = false;
        }

        setInterval(() => {
            if (pending.size > 0 || (active && performance.now() - active.shownAt >= 7500)) {
                flush();
            }
        }, 15000);

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') {
                commitCurrent(false);
                flush();
            }
        });
        window.addEventListener('pagehide', () => {
            commitCurrent(false);
            flush();
        });

        return { onCardShown, markEngaged, commitCurrent, flush, reset };
    })();

    function renderDeck(opts = {}) {
        const deck = $('deck'), r = st.cur;
        const enterMode = opts.enter === undefined ? true : opts.enter;
        const deckKey = r
            ? `${r.id}|${r.photo_path || ''}|${(profile.intents || []).join(',')}|${st.queue[0] ? st.queue[0].id : ''}`
            : `empty|${st.loading ? 1 : 0}|${st.err || ''}|${st.intent || ''}|${st.sameCity ? 1 : 0}|${prefs.ageMode}|${prefs.onlyWithBio ? 1 : 0}|${lastPassed ? 1 : 0}`;
        if (opts.skipIfSame && deck.dataset.renderKey === deckKey && deck.childElementCount > 0) {
            syncFeedActions();
            const existingCard = deck.querySelector('.deck-card');
            if (existingCard) maybeShowSwipeHint(existingCard);
            return;
        }
        let reusedUnderImg = null;
        if (r && r.photo_path) {
            const existingUnder = deck.querySelector('.deck-card-under');
            if (existingUnder && existingUnder.dataset.profileId === String(r.id) && existingUnder.dataset.photoPath === r.photo_path) {
                const candidateImg = existingUnder.querySelector('.deck-photo img');
                if (candidateImg && candidateImg.complete && candidateImg.naturalWidth > 0) {
                    reusedUnderImg = candidateImg;
                }
            }
        }
        deck.dataset.renderKey = deckKey;
        deck.innerHTML = '';
        syncFeedActions();
        if (!r) {
            PulseTracker.onCardShown(null);
            renderEmptyDeck(deck);
            return;
        }
        PulseTracker.onCardShown(r);
        if (st.queue.length && st.queue[0]) {
            deck.appendChild(buildUnderCard(st.queue[0], enterMode !== 'undo'));
        }
        const enterCls = enterMode === 'undo' ? ' is-undo-entering' : (enterMode ? ' is-entering' : '');
        const card = el('article', 'deck-card' + enterCls);
        if (enterCls) {
            card.addEventListener('animationend', () => card.classList.remove('is-entering', 'is-undo-entering'), { once: true });
            setTimeout(() => card.classList.remove('is-entering', 'is-undo-entering'), 340);
        }
        const photoEl = avatar(r, 'deck-photo', false, reusedUnderImg);
        card.appendChild(photoEl);

        const auraLike = el('div', 'swipe-aura swipe-aura-like');
        const auraPass = el('div', 'swipe-aura swipe-aura-pass');
        const badgeLike = el('div', 'swipe-badge swipe-badge-like');
        badgeLike.innerHTML = SWIPE_HEART_SVG;
        const badgePass = el('div', 'swipe-badge swipe-badge-pass');
        badgePass.innerHTML = SWIPE_PASS_SVG;
        card.append(auraLike, auraPass, badgeLike, badgePass);

        const moreBtn = el('button', 'deck-more-btn');
        moreBtn.type = 'button';
        moreBtn.setAttribute('aria-label', 'Действия с анкетой');
        moreBtn.innerHTML = MORE_ICON_SVG;
        moreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openPersonMenu(r, false);
        });
        card.appendChild(moreBtn);

        const info = el('div', 'deck-info');
        const headRow = el('div', 'deck-head-row');
        const headMain = el('div', 'deck-head-main');
        headMain.append(
            makeNameEl('div', 'deck-name', `${r.name}, ${r.age}`, !!r.is_premium, true),
            el('div', 'deck-city', (r.city || '') + (r.distance_km ? ' · ~' + r.distance_km + ' км от вас' : ''))
        );
        const prompts = promptsFor(r);
        let promptIdx = 0;
        const curPrompt = () => (prompts.length ? prompts[promptIdx % prompts.length] : null);

        const msgBtn = el('button', 'deck-msg-btn');
        msgBtn.type = 'button';
        msgBtn.setAttribute('aria-label', 'Написать сообщение');
        msgBtn.title = 'Написать сообщение';
        msgBtn.innerHTML = MSG_ICON_SVG;
        msgBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            TG.tap();
            openSheet('');
        });
        headRow.append(headMain, msgBtn);
        info.append(headRow, tagsOf(r));

        if (r.bio) {
            const bioWrap = el('div', 'deck-bio-wrap');
            const bioEl = el('p', 'deck-bio', r.bio);
            const bioToggle = el('button', 'deck-bio-toggle', 'Развернуть');
            bioToggle.type = 'button';
            bioToggle.hidden = true;
            const toggleBio = (e) => {
                e.stopPropagation();
                if (!bioEl.classList.contains('is-expandable')) return;
                TG.pick();
                const expanded = bioEl.classList.toggle('is-expanded');
                if (expanded) PulseTracker.markEngaged(r.id, false);
                bioToggle.textContent = expanded ? 'Свернуть' : 'Развернуть';
                bioEl.setAttribute('aria-expanded', expanded ? 'true' : 'false');
            };
            bioEl.addEventListener('click', toggleBio);
            bioToggle.addEventListener('click', toggleBio);
            bioWrap.append(bioEl, bioToggle);
            info.appendChild(bioWrap);
            requestAnimationFrame(() => {
                if (!bioEl.isConnected) return;
                if (bioEl.scrollHeight > bioEl.clientHeight + 2) {
                    bioEl.classList.add('is-expandable');
                    bioEl.setAttribute('aria-expanded', 'false');
                    bioToggle.hidden = false;
                }
            });
        }
        if (prompts.length) {
            const h = el('div', 'hint');
            h.setAttribute('role', 'button');
            h.setAttribute('tabindex', '0');
            h.setAttribute('aria-label', prompts[0].isShared ? 'Отправить вопрос по общему интересу' : 'Отправить вопрос по интересу');

            const body = el('div', 'hint-body');
            const top = el('div', 'hint-top');
            const labelEl = el('span', 'hint-label', prompts[0].isShared ? 'Общий интерес' : 'Интерес');
            const topic = el('span', 'hint-topic', prompts[0].topic);
            top.append(labelEl, el('span', 'hint-dot', '·'), topic);

            const ask = el('div', 'hint-ask', prompts[0].text);
            body.append(top, ask);

            const actions = el('div', 'hint-actions');
            if (prompts.length > 1) {
                const nextBtn = el('button', 'hint-next');
                nextBtn.type = 'button';
                nextBtn.setAttribute('aria-label', 'Другой вопрос');
                nextBtn.title = 'Другой вопрос';
                nextBtn.innerHTML = HINT_NEXT_SVG;
                let spin = 0;
                nextBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    TG.pick();
                    promptIdx = (promptIdx + 1) % prompts.length;
                    const nextP = prompts[promptIdx];
                    spin += 180;
                    const svg = nextBtn.querySelector('svg');
                    if (svg) svg.style.transform = `rotate(${spin}deg)`;
                    ask.classList.add('is-swap');
                    setTimeout(() => {
                        labelEl.textContent = nextP.isShared ? 'Общий интерес' : 'Интерес';
                        topic.textContent = nextP.topic;
                        ask.textContent = nextP.text;
                        h.setAttribute('aria-label', nextP.isShared ? 'Отправить вопрос по общему интересу' : 'Отправить вопрос по интересу');
                        ask.classList.remove('is-swap');
                    }, 110);
                });
                actions.append(nextBtn, el('span', 'hint-sep'));
            }

            const sendCue = el('span', 'hint-send');
            sendCue.setAttribute('aria-hidden', 'true');
            sendCue.innerHTML = HINT_SEND_SVG;
            actions.appendChild(sendCue);

            h.append(body, actions);
            const triggerOpen = () => {
                TG.tap();
                const p = curPrompt();
                openSheet(p ? p.text : '');
            };
            h.addEventListener('click', triggerOpen);
            h.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerOpen(); }
            });
            info.appendChild(h);
        }
        card.appendChild(info);
        const onTapPhoto = () => {
            if (!r.photo_path) return;
            const imgEl = photoEl.querySelector('img');
            const readyUrl = photoEl.dataset.photoUrl
                || (imgEl && imgEl.complete && imgEl.naturalWidth > 0 ? imgEl.src : '')
                || getCachedUrl(r.photo_path);
            if (!readyUrl) return;
            const cap = [r.name ? (r.age ? `${r.name}, ${r.age}` : r.name) : '', r.city || ''].filter(Boolean).join(' · ');
            PulseTracker.markEngaged(r.id, true);
            openPhotoViewer(readyUrl, cap, photoEl);
        };
        attachSwipe(card, onTapPhoto);
        deck.appendChild(card);
        maybeShowSwipeHint(card);
    }
    function leave(dir, exitOpts = null) {
        return new Promise((res) => {
            const c = document.querySelector('#deck .deck-card');
            const under = document.querySelector('#deck .deck-card-under');
            if (!c) {
                res();
                return;
            }
            if (under) {
                under.classList.remove('is-tracking', 'is-under-enter');
                under.style.transform = '';
                under.style.opacity = '';
                under.classList.add('is-promoting');
            }
            const badge = c.querySelector(dir === 'right' ? '.swipe-badge-like' : '.swipe-badge-pass');
            const aura = c.querySelector(dir === 'right' ? '.swipe-aura-like' : '.swipe-aura-pass');
            if (aura) aura.style.opacity = '1';
            if (badge) { badge.style.opacity = '1'; badge.classList.add('is-ready', 'is-commit'); }
            c.classList.remove('snap-back', 'is-entering', 'is-undo-entering', 'is-hint-sway');
            c.style.pointerEvents = 'none';

            let dur = 245;
            if (exitOpts) {
                const speed = Math.min(2.2, Math.abs(exitOpts.vx || 0));
                dur = Math.round(Math.max(175, Math.min(245, 240 - speed * 36)));
                const flyDist = Math.round(Math.max(380, window.innerWidth || 390) * 1.24);
                const targetX = (dir === 'right' ? 1 : -1) * flyDist;
                const targetY = Math.round(Math.max(-95, Math.min(115, (exitOpts.startY || 0) + (exitOpts.vy || 0) * 90)));
                const baseRot = exitOpts.startRot || 0;
                const targetRot = dir === 'right'
                    ? Math.max(15, Math.min(24, baseRot + 9))
                    : Math.min(-15, Math.max(-24, baseRot - 9));
                const opDur = Math.max(130, dur - 45);
                requestAnimationFrame(() => {
                    if (!c.isConnected) return;
                    c.classList.remove('dragging');
                    c.style.transition = `transform ${dur}ms cubic-bezier(0.16, 1, 0.3, 1), opacity ${opDur}ms ease 35ms`;
                    c.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) rotate(${targetRot.toFixed(1)}deg)`;
                    c.style.opacity = '0';
                });
            } else {
                c.classList.remove('dragging');
                requestAnimationFrame(() => {
                    if (c.isConnected) c.classList.add('leave-' + dir);
                });
            }
            setTimeout(() => {
                res();
            }, dur + 20);
        });
    }
    function restoreDeckCard() {
        const c = document.querySelector('#deck .deck-card');
        const under = document.querySelector('#deck .deck-card-under');
        if (under) {
            under.classList.remove('is-tracking', 'is-promoting');
            under.style.transform = '';
            under.style.opacity = '';
        }
        if (!c) {
            return;
        }
        c.classList.remove('dragging', 'is-entering', 'is-undo-entering', 'leave-left', 'leave-right');
        c.style.transition = '';
        c.style.opacity = '';
        c.style.pointerEvents = '';
        c.classList.add('snap-back');
        c.style.transform = '';
        c.querySelectorAll('.swipe-aura').forEach((a) => { a.style.opacity = '0'; });
        c.querySelectorAll('.swipe-badge').forEach((b) => {
            b.style.opacity = '0';
            b.style.transform = 'translate3d(0, 0, 0) scale(0.55)';
            b.classList.remove('is-ready', 'is-commit');
        });
        setTimeout(() => {
            c.classList.remove('snap-back');
        }, 280);
    }

    /* ---------- действия ---------- */
    async function pass(exitOpts = null) {
        if (!st.cur || st.busy) return;
        st.busy = true;
        PulseTracker.commitCurrent(true);
        syncFeedActions();
        TG.pick();
        const passedCard = st.cur;
        const targetId = passedCard.id;
        lastPassed = hasPremium() ? passedCard : null;
        actedIds.add(String(targetId));
        const passReq = Supa.rpc('pass_profile', { p_target: targetId }).then(() => {
            if (typeof loadProfileStreak === 'function' && typeof streakState !== 'undefined' && (!streakState.data || !streakState.data.done_today)) {
                const curAct = (streakState.data && Number(streakState.data.daily_actions)) || 0;
                if (streakState.data) streakState.data.daily_actions = curAct + 1;
                if (!streakState.data || curAct + 1 >= 3) {
                    loadProfileStreak(true, true).catch(() => {});
                }
            }
        }).catch((e) => console.error('Pass error:', e));
        pendingPassReq = passReq;
        if (!st.queue.length) {
            await Promise.all([leave('left', exitOpts), Promise.race([passReq, new Promise((r) => setTimeout(r, 600))])]);
        } else {
            await leave('left', exitOpts);
        }
        st.busy = false;
        next();
    }
    function undoLastPass() {
        if (!hasPremium() || !lastPassed || st.busy || st.loading) return;
        st.busy = true;
        TG.pick();
        const restored = lastPassed;
        lastPassed = null;
        actedIds.delete(String(restored.id));
        if (dbOn() && typeof Supa.unpassProfile === 'function') {
            Promise.resolve(pendingPassReq)
                .then(() => Supa.unpassProfile(restored.id))
                .catch(() => {});
        }
        if (st.cur) st.queue.unshift(st.cur);
        st.cur = restored;
        st.busy = false;
        renderDeck({ enter: 'undo' });
    }
    /* ---------- праздничный экран взаимной волны (Match) ---------- */
    let matchActive = false;
    let matchUsername = '';
    let matchUsernamePromise = null;
    let matchCloseTimer = null;
    let lastMatchShown = { id: null, at: 0 };

    function fillMatchAvatar(box, name, directUrl, storagePath) {
        if (!box) return;
        box.textContent = (name || '?')[0].toUpperCase();
        const mount = (u) => {
            if (!u) return;
            const im = document.createElement('img');
            im.alt = name || '';
            im.src = u;
            box.textContent = '';
            box.appendChild(im);
        };
        if (directUrl) {
            mount(directUrl);
            return;
        }
        if (storagePath) {
            const cached = getCachedUrl(storagePath);
            if (cached) mount(cached);
            else photoUrl(storagePath).then(mount).catch(() => {});
        }
    }
    function spawnMatchConfetti(container) {
        if (!container) return;
        container.innerHTML = '';
        const cs = getComputedStyle(document.documentElement);
        const pick = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
        const palette = [
            pick('--accent', '#B5C680'),
            pick('--accent-glow', '#D9F99D'),
            pick('--sec-bright', '#A855F7'),
            pick('--sec-soft', '#C4B5FD'),
            pick('--sec-pale', '#E9D5FF'),
            '#FFFFFF'
        ];
        const count = 18;
        for (let i = 0; i < count; i++) {
            const dot = el('span', 'match-dot');
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
            const r1 = 56 + Math.random() * 44;
            const r2 = 128 + Math.random() * 88;
            const size = 4 + Math.random() * 5;
            dot.style.setProperty('--mx1', `${Math.round(Math.cos(angle) * r1)}px`);
            dot.style.setProperty('--my1', `${Math.round(Math.sin(angle) * r1 - 12)}px`);
            dot.style.setProperty('--mx2', `${Math.round(Math.cos(angle) * r2)}px`);
            dot.style.setProperty('--my2', `${Math.round(Math.sin(angle) * r2 + 26)}px`);
            dot.style.setProperty('--mr', `${Math.round((Math.random() - 0.5) * 260)}deg`);
            dot.style.setProperty('--ms', `${size.toFixed(1)}px`);
            dot.style.setProperty('--mrad', i % 3 === 0 ? '2px' : '50%');
            dot.style.setProperty('--mc', palette[i % palette.length]);
            dot.style.setProperty('--md', `${(0.14 + Math.random() * 0.2).toFixed(2)}s`);
            dot.style.setProperty('--mdur', `${(1.1 + Math.random() * 0.45).toFixed(2)}s`);
            container.appendChild(dot);
        }
    }
    function updateMatchCta(hasUsername) {
        const txt = $('matchWriteText');
        const note = $('matchNote');
        if (hasUsername) {
            if (txt) txt.textContent = 'Написать в Telegram';
            if (note) note.textContent = 'Волна занимает 1 слот · общение сразу в Telegram';
        } else {
            if (txt) txt.textContent = 'Открыть в «Волнах»';
            if (note) note.textContent = 'У пользователя не указан @username в Telegram';
        }
    }
    function closeMatchOverlay(instant = false) {
        const overlay = $('matchOverlay');
        clearTimeout(matchCloseTimer);
        if (!overlay || overlay.hidden) {
            matchActive = false;
            return;
        }
        matchActive = false;
        matchUsername = '';
        matchUsernamePromise = null;
        if (instant) {
            overlay.hidden = true;
            overlay.classList.remove('is-open', 'is-closing');
            const conf = $('matchConfetti');
            if (conf) conf.innerHTML = '';
            if (typeof applyBack === 'function') applyBack();
            return;
        }
        overlay.classList.remove('is-open');
        overlay.classList.add('is-closing');
        matchCloseTimer = setTimeout(() => {
            overlay.hidden = true;
            overlay.classList.remove('is-closing');
            const conf = $('matchConfetti');
            if (conf) conf.innerHTML = '';
            if (typeof applyBack === 'function') applyBack();
        }, 280);
    }
    function openMatchOverlay(partner, opts = {}) {
        const overlay = $('matchOverlay');
        if (!overlay || !partner) return false;
        const pid = partner.id ? String(partner.id) : null;
        if (pid && lastMatchShown.id === pid && Date.now() - lastMatchShown.at < 8000) return false;
        lastMatchShown = { id: pid, at: Date.now() };

        clearTimeout(matchCloseTimer);
        hideToast();
        matchActive = true;
        matchUsername = (partner.tg_username || (opts.res && opts.res.tg_username) || '').replace(/^@/, '').trim();
        matchUsernamePromise = null;

        fillMatchAvatar($('matchAvaMe'), profile.name || 'Я', profile.photo_url || '', profile.photo_path || '');
        fillMatchAvatar($('matchAvaThem'), partner.name || 'Волна', partner.photo_url || '', partner.photo_path || '');

        const sub = $('matchSub');
        if (sub) {
            sub.innerHTML = '';
            if (partner.name) {
                sub.append(
                    document.createTextNode('Вы и '),
                    el('b', '', partner.name),
                    document.createTextNode(' понравились друг другу')
                );
            } else {
                sub.textContent = 'Вы понравились друг другу';
            }
        }
        const closeBtn = $('matchCloseBtn');
        if (closeBtn) closeBtn.textContent = step === FEED ? 'Продолжить поиск' : 'Готово';

        const writeBtn = $('matchWriteBtn');
        if (writeBtn) writeBtn.disabled = false;
        updateMatchCta(true);

        if (!matchUsername && dbOn()) {
            matchUsernamePromise = Supa.rpc('my_matches').then((list) => {
                if (!Array.isArray(list)) return '';
                const found = (pid && list.find((m) => String(m.id) === pid))
                    || (partner.name && list.find((m) => m.name === partner.name))
                    || null;
                const uname = found && found.tg_username ? String(found.tg_username).replace(/^@/, '').trim() : '';
                if (matchActive) {
                    matchUsername = uname;
                    updateMatchCta(!!uname);
                }
                return uname;
            }).catch(() => '');
        } else if (!matchUsername) {
            updateMatchCta(false);
        }

        spawnMatchConfetti($('matchConfetti'));
        overlay.hidden = false;
        overlay.classList.remove('is-open', 'is-closing');
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                if (matchActive) overlay.classList.add('is-open');
            });
        });

        TG.ok();
        setTimeout(() => { if (matchActive) TG.pick(); }, 240);
        TG.back(() => closeMatchOverlay());
        return true;
    }
    async function onMatchWriteClick() {
        if (!matchActive) return;
        TG.tap();
        const btn = $('matchWriteBtn');
        let uname = matchUsername;
        if (!uname && matchUsernamePromise) {
            if (btn) btn.disabled = true;
            try { uname = await matchUsernamePromise; } catch (e) { uname = ''; }
            if (btn) btn.disabled = false;
        }
        if (uname) {
            closeMatchOverlay();
            openChat(uname);
        } else {
            closeMatchOverlay(true);
            openWaves();
        }
    }

    async function wave(msg, onFail, exitOpts = null) {
        if (!st.cur || st.busy) return;
        st.busy = true;
        PulseTracker.commitCurrent(true);
        syncFeedActions();
        const partner = st.cur;
        const targetId = partner.id;
        const leaveP = leave('right', exitOpts);
        try {
            const [res] = await Promise.all([
                Supa.rpc('send_wave', { p_to: targetId, p_message: msg || null }),
                leaveP
            ]);
            if (!['sent', 'matched', 'liked_no_slot', 'liked_target_full', 'exists', 'blocked'].includes(res.result)) {
                toast('Не получилось отправить лайк', { type: 'error', priority: 1 });
                if (onFail) onFail(); else restoreDeckCard();
                st.busy = false;
                syncFeedActions();
                return;
            } else {
                lastPassed = null;
                actedIds.add(String(targetId));
                st.busy = false;
                next();
                if (res.result === 'matched') {
                    openMatchOverlay(partner, { res });
                } else if (res.result === 'sent') {
                    if (msg) {
                        TG.ok();
                        toast('Сообщение отправлено', { type: 'ok', icon: 'check', ms: 2400, priority: 0 });
                    } else {
                        TG.pick();
                    }
                } else if (res.result === 'liked_no_slot') {
                    TG.ok();
                    toast('Взаимно! Освободите слот в «Волнах», чтобы начать общение', {
                        type: 'event', icon: 'wave', priority: 2, ms: 5400,
                        onClick: () => openWaves()
                    });
                } else if (res.result === 'liked_target_full') {
                    TG.ok();
                    toast('Взаимно! У человека заняты все слоты — волна начнётся позже', {
                        type: 'event', icon: 'wave', priority: 1, ms: 4800
                    });
                }
                if (res.streak && res.streak.credited && typeof onStreakEvent === 'function') {
                    onStreakEvent(res.streak);
                }
                refreshStatus(res.result === 'matched');
                return;
            }
        } catch (e) {
            await leaveP;
            console.error('Wave error:', e); TG.fail(); toast('Не удалось отправить лайк' + dbg(e), { type: 'error', priority: 1 });
            if (onFail) onFail(); else restoreDeckCard();
        }
        st.busy = false;
        syncFeedActions();
    }
    let menuTarget = null;
    let menuFromWaves = false;
    let reportTarget = null;
    let reportFromWaves = false;
    let reportReason = 'fake';

    function openPersonMenu(r, fromWaves) {
        if (!r || st.busy) return;
        hideToast();
        TG.tap();
        menuTarget = r;
        menuFromWaves = !!fromWaves;
        const title = $('personMenuTitle');
        if (title) title.textContent = r.name ? `${r.name}${r.age ? ', ' + r.age : ''}` : 'Действия с анкетой';
        const sh = $('personMenuSheet');
        if (sh) {
            resetSheetState(sh);
            sh.hidden = false;
        }
    }
    function closePersonMenu() {
        const sh = $('personMenuSheet');
        if (sh) {
            resetSheetState(sh);
            sh.hidden = true;
        }
        menuTarget = null;
    }

    function openReportSheet(r, fromWaves) {
        if (!r) return;
        hideToast();
        TG.tap();
        reportTarget = r;
        reportFromWaves = !!fromWaves;
        reportReason = 'fake';
        const sub = $('reportTargetSub');
        if (sub) sub.textContent = `Жалоба на ${r.name || 'пользователя'} — мы проверим анкету и скроем её из вашей ленты`;
        const box = $('reportReasons');
        if (box) {
            box.querySelectorAll('.report-reason').forEach((b) => {
                b.classList.toggle('selected', b.dataset.reason === reportReason);
            });
        }
        const commentEl = $('reportComment');
        if (commentEl) {
            commentEl.value = '';
            commentEl.classList.remove('is-scrollable');
        }
        const sh = $('reportSheet');
        if (sh) {
            resetSheetState(sh);
            sh.hidden = false;
        }
    }
    function closeReportSheet() {
        const commentEl = $('reportComment');
        if (commentEl) commentEl.blur();
        const sh = $('reportSheet');
        if (sh) {
            resetSheetState(sh);
            sh.hidden = true;
        }
        reportTarget = null;
    }
    async function submitReport() {
        if (!reportTarget || st.busy) return;
        const target = reportTarget;
        const fromWaves = reportFromWaves;
        const reason = reportReason || 'other';
        const comment = ($('reportComment') && $('reportComment').value.trim()) || '';
        const btn = $('reportSendBtn');
        if (btn) btn.disabled = true;
        st.busy = true;
        try {
            if (dbOn() && typeof Supa.reportUser === 'function') {
                await Supa.reportUser(target.id, reason, comment).catch((e) => console.error('Report error:', e));
            }
            // Скрываем анкету из ленты, чтобы не попадалась повторно
            actedIds.add(String(target.id));
            if (!fromWaves && dbOn()) {
                await Supa.rpc('pass_profile', { p_target: target.id }).catch(() => {});
            }
            closeReportSheet();
            TG.ok();
            toast('Жалоба отправлена на модерацию. Спасибо!', 4000);
            if (!fromWaves && st.cur && String(st.cur.id) === String(target.id)) {
                lastPassed = null;
                await leave('left');
                st.busy = false;
                next();
                return;
            }
        } finally {
            if (btn) btn.disabled = false;
            st.busy = false;
            syncFeedActions();
        }
    }

    async function blockPerson(r, fromWaves) {
        if (!r || st.busy) return;
        TG.tap();
        const ok = await ask({
            title: 'Добавить в чёрный список?',
            text: `Вы и ${r.name || 'пользователь'} больше не увидите друг друга в ленте и волнах.`,
            okText: 'Заблокировать',
            danger: true
        });
        if (!ok) return;
        st.busy = true;
        syncFeedActions();
        try {
            addBlockedLocal(r);
            if (dbOn() && typeof Supa.blockUser === 'function') {
                await Supa.blockUser(r.id).catch((e) => console.error('Block error:', e));
            }
            toast(`${r.name} добавлен(а) в чёрный список`);
            if (personPreviewTarget && String(personPreviewTarget.id) === String(r.id)) {
                closePersonCard();
            }
            if (fromWaves) {
                if (step === WAVES) loadWaves(false, st.wavesTab);
                if (step === NOTIFS && typeof Nav !== 'undefined' && Nav.reloadNotifs) Nav.reloadNotifs();
            } else {
                lastPassed = null;
                await leave('left');
                st.busy = false;
                next();
            }
            refreshStatus();
        } finally {
            st.busy = false;
            syncFeedActions();
        }
    }

    /* ---------- окно сообщения и свайп-закрытие нижних шторок ---------- */
    function resetSheetState(sheet) {
        if (!sheet) return;
        clearTimeout(sheet._sheetTimer);
        sheet.classList.remove('is-dragging', 'is-snapping', 'is-closing');
        sheet.style.background = '';
        const box = sheet.querySelector('.sheet-box');
        if (box) {
            box.style.transform = '';
            box.style.animation = '';
        }
    }

    function syncTextareaScrollable(ta) {
        if (!ta) return;
        ta.classList.toggle('is-scrollable', ta.scrollHeight > ta.clientHeight + 2);
    }

    function syncSheetScrollable(el) {
        if (!el) return;
        el.classList.toggle('is-scrollable', el.scrollHeight > el.clientHeight + 2);
    }

    function initSheetSwipe(sheet, closeFn) {
        if (!sheet || sheet.dataset.swipeBound === '1') return;
        const box = sheet.querySelector('.sheet-box');
        if (!box) return;
        sheet.dataset.swipeBound = '1';

        let startX = 0, startY = 0, dy = 0, startTime = 0, sheetHeight = 260;
        let mode = null; // 'touch' | 'pointer' | null
        let pointerId = null;
        let activeTouchId = null;
        let dragging = false;
        let fromInput = null;
        let fromScroll = null;
        let isHandleZone = false;
        let rafId = 0, needsDraw = false;

        function cancelSheetRaf() {
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
            needsDraw = false;
        }

        function canDragStart(target) {
            if (sheet.hidden || sheet.classList.contains('is-closing')) return false;
            if (target && target.closest('.wheel-list')) return false;
            isHandleZone = !!(target && target.closest('.sheet-handle, .filter-sheet-head, .theme-sheet-head, .prof-edit-head'));
            fromInput = target ? target.closest('textarea, input, select, [contenteditable]') : null;
            fromScroll = isHandleZone || !target ? null : target.closest('.filter-sheet-body, .prof-edit-body, .sheet-body');
            if (fromScroll) syncSheetScrollable(fromScroll);
            if (!isHandleZone && fromScroll && fromScroll.scrollHeight > fromScroll.clientHeight + 2 && fromScroll.scrollTop > 2) {
                return false;
            }
            return true;
        }

        function setBackdropAlpha(progress) {
            const isLight = document.documentElement.getAttribute('data-theme') === 'light';
            const rgb = isLight ? '18, 16, 36' : '0, 0, 0';
            const base = isLight ? 0.36 : 0.62;
            const alpha = Math.max(0, base * (1 - progress * 0.85));
            sheet.style.background = `rgba(${rgb}, ${alpha.toFixed(3)})`;
        }

        function drawSheetFrame() {
            rafId = 0;
            if (!dragging || !needsDraw) return;
            needsDraw = false;
            box.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;
            const progress = Math.min(1, Math.max(0, dy) / sheetHeight);
            setBackdropAlpha(progress);
        }

        function beginDrag() {
            cancelSheetRaf();
            sheetHeight = Math.max(180, box.offsetHeight || 260);
            dragging = true;
            clearTimeout(sheet._sheetTimer);
            const active = document.activeElement;
            if (active && sheet.contains(active) && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')) {
                active.blur();
            }
            sheet.classList.remove('is-snapping');
            sheet.classList.add('is-dragging');
            box.style.animation = 'none';
        }

        function handleMove(clientX, clientY, ev) {
            const dx = clientX - startX;
            const rawDy = clientY - startY;

            if (!dragging) {
                const threshold = isHandleZone ? 4 : 7;
                if (Math.abs(rawDy) < threshold && Math.abs(dx) < threshold) return;
                if (rawDy <= 0 || Math.abs(dx) > rawDy * 1.15) {
                    mode = null;
                    pointerId = null;
                    activeTouchId = null;
                    return;
                }
                if (fromInput && (mode === 'pointer' || fromInput.scrollTop > 2)) {
                    mode = null;
                    pointerId = null;
                    activeTouchId = null;
                    return;
                }
                if (!isHandleZone && fromScroll && fromScroll.scrollHeight > fromScroll.clientHeight + 2 && fromScroll.scrollTop > 2) {
                    mode = null;
                    pointerId = null;
                    activeTouchId = null;
                    return;
                }
                beginDrag();
                if (mode === 'pointer' && pointerId !== null) {
                    try { box.setPointerCapture(pointerId); } catch (err) {}
                }
            }

            if (ev && ev.cancelable) ev.preventDefault();
            dy = rawDy < 0 ? rawDy * 0.16 : rawDy;
            needsDraw = true;
            if (!rafId) rafId = requestAnimationFrame(drawSheetFrame);
        }

        function finishDrag(cancelled) {
            const prevMode = mode;
            const prevPid = pointerId;
            mode = null;
            pointerId = null;
            activeTouchId = null;
            if (!dragging) {
                cancelSheetRaf();
                return;
            }
            cancelSheetRaf();
            dragging = false;
            if (prevMode === 'pointer' && prevPid !== null) {
                try { box.releasePointerCapture(prevPid); } catch (err) {}
            }
            sheet.classList.remove('is-dragging');

            const elapsed = Math.max(1, Date.now() - startTime);
            const velocity = dy / elapsed;
            const h = sheetHeight;
            const shouldClose = !cancelled && (dy >= Math.min(104, h * 0.26) || (velocity > 0.38 && dy >= 30));

            if (shouldClose) {
                TG.pick();
                sheet.classList.add('is-closing');
                setBackdropAlpha(1 / 0.85);
                box.style.transform = 'translate3d(0, 105%, 0)';
                clearTimeout(sheet._sheetTimer);
                sheet._sheetTimer = setTimeout(() => closeFn(), 220);
            } else {
                sheet.classList.add('is-snapping');
                sheet.style.background = '';
                box.style.transform = 'translate3d(0, 0, 0)';
                clearTimeout(sheet._sheetTimer);
                sheet._sheetTimer = setTimeout(() => {
                    sheet.classList.remove('is-snapping');
                    box.style.transform = '';
                }, 260);
            }
        }

        box.addEventListener('touchstart', (e) => {
            if (e.touches.length !== 1) {
                if (mode === 'touch') finishDrag(true);
                return;
            }
            const t = e.touches[0];
            if (!canDragStart(e.target)) return;
            mode = 'touch';
            activeTouchId = t.identifier;
            dragging = false;
            startX = t.clientX;
            startY = t.clientY;
            dy = 0;
            startTime = Date.now();
        }, { passive: true });

        box.addEventListener('touchmove', (e) => {
            if (mode !== 'touch') return;
            let t = null;
            for (let i = 0; i < e.touches.length; i++) {
                if (e.touches[i].identifier === activeTouchId) { t = e.touches[i]; break; }
            }
            if (!t) return;
            handleMove(t.clientX, t.clientY, e);
        }, { passive: false });

        box.addEventListener('touchend', (e) => {
            if (mode !== 'touch') return;
            let stillActive = false;
            for (let i = 0; i < e.touches.length; i++) {
                if (e.touches[i].identifier === activeTouchId) { stillActive = true; break; }
            }
            if (!stillActive) finishDrag(false);
        }, { passive: true });

        box.addEventListener('touchcancel', () => {
            if (mode === 'touch') finishDrag(true);
        }, { passive: true });

        box.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'touch' || mode === 'touch') return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (!canDragStart(e.target)) return;
            if (fromInput) return;
            mode = 'pointer';
            pointerId = e.pointerId;
            dragging = false;
            startX = e.clientX;
            startY = e.clientY;
            dy = 0;
            startTime = Date.now();
        });

        box.addEventListener('pointermove', (e) => {
            if (mode !== 'pointer' || e.pointerId !== pointerId) return;
            handleMove(e.clientX, e.clientY, e);
        });

        function onPointerEnd(e) {
            if (mode !== 'pointer' || e.pointerId !== pointerId) return;
            finishDrag(e.type === 'pointercancel');
        }
        box.addEventListener('pointerup', onPointerEnd);
        box.addEventListener('pointercancel', onPointerEnd);
    }

    function openSheet(prefill) {
        if (!st.cur) return;
        hideToast();
        const sh = $('waveSheet');
        const ta = $('sheetText');
        resetSheetState(sh);
        if (ta) {
            ta.value = prefill || '';
            syncTextareaScrollable(ta);
        }
        sh.hidden = false;
        setTimeout(() => {
            if (!sh.hidden && ta) {
                ta.focus();
                syncTextareaScrollable(ta);
            }
        }, 60);
    }
    const closeSheet = () => {
        const sh = $('waveSheet');
        const ta = $('sheetText');
        if (ta) ta.blur();
        resetSheetState(sh);
        if (sh) sh.hidden = true;
    };

    /* ---------- фильтры ---------- */
    let filterDraft = null;

    function renderFilterSheet() {
        if (!filterDraft) return;
        const lookBox = $('filterLookingChips');
        if (lookBox) {
            lookBox.querySelectorAll('.chip').forEach((c) => {
                c.classList.toggle('selected', c.dataset.value === filterDraft.looking);
            });
        }
        const myAge = Number(profile.age);
        const peerSpan = myAge >= 18 ? (Math.max(18, myAge - 5) + '–' + (myAge + 5)) : '';
        const peerSub = $('filterAgePeerSub');
        if (peerSub) peerSub.textContent = peerSpan ? ('Ровесники · ' + peerSpan) : 'Ровесники';
        const ageSum = $('filterAgeSummary');
        if (ageSum) {
            const sumMap = {
                peer: peerSpan ? (peerSpan + ' лет') : '±5 лет',
                '18-24': '18–24 года',
                '25-34': '25–34 года',
                any: 'Любой (18+)'
            };
            ageSum.textContent = sumMap[filterDraft.ageMode] || '±5 лет';
        }
        const ageBox = $('filterAgeChips');
        if (ageBox) {
            ageBox.querySelectorAll('.chip').forEach((c) => {
                c.classList.toggle('selected', c.dataset.value === filterDraft.ageMode);
            });
        }
        const myCityBtn = $('filterMyCityBtn');
        if (myCityBtn) myCityBtn.textContent = profile.city || 'Мой город';
        const geoBox = $('filterGeoChips');
        if (geoBox) {
            geoBox.querySelectorAll('.chip').forEach((c) => {
                const wantCity = c.dataset.value === 'city';
                c.classList.toggle('selected', wantCity === !!filterDraft.sameCity);
            });
        }
        const bioToggle = $('filterBioToggle');
        if (bioToggle) {
            const on = !!filterDraft.onlyWithBio;
            bioToggle.classList.toggle('on', on);
            bioToggle.setAttribute('aria-checked', on ? 'true' : 'false');
        }
        const incogRow = $('filterIncognitoRow');
        const incogToggle = $('filterIncognitoToggle');
        const resetPassesRow = $('filterResetPassesRow');
        const prem = hasPremium();
        if (incogRow) incogRow.hidden = !prem;
        if (resetPassesRow) resetPassesRow.hidden = !prem;
        if (incogToggle) {
            const incogOn = prem && !!filterDraft.incognito;
            incogToggle.classList.toggle('on', incogOn);
            incogToggle.setAttribute('aria-checked', incogOn ? 'true' : 'false');
        }
        const resetBtn = $('filterResetBtn');
        if (resetBtn) {
            const canReset = !!(filterDraft.sameCity || filterDraft.onlyWithBio || filterDraft.ageMode !== 'peer' || filterDraft.intent !== null);
            resetBtn.disabled = !canReset;
        }
    }

    function openFilterSheet() {
        const sh = $('filterSheet');
        if (!sh) return;
        hideToast();
        TG.tap();
        filterDraft = {
            looking: profile.looking || 'any',
            sameCity: !!st.sameCity,
            ageMode: prefs.ageMode || 'peer',
            onlyWithBio: !!prefs.onlyWithBio,
            intent: st.intent || null,
            incognito: !!(hasPremium() && profile.is_incognito)
        };
        const body = $('filterSheetBody');
        if (body) body.scrollTop = 0;
        renderFilterSheet();
        resetSheetState(sh);
        sh.hidden = false;
        TG.back(closeFilterSheet);
        requestAnimationFrame(() => syncSheetScrollable(body));
    }

    function closeFilterSheet() {
        const sh = $('filterSheet');
        if (!sh) return;
        resetSheetState(sh);
        sh.hidden = true;
        filterDraft = null;
        if (typeof applyBack === 'function') applyBack();
    }

    async function applyFilterDraft() {
        if (!filterDraft) { closeFilterSheet(); return; }
        const draft = { ...filterDraft };
        const lookingChanged = draft.looking !== (profile.looking || 'any');
        const intentChanged = draft.intent !== st.intent;
        const prefsChanged = draft.sameCity !== st.sameCity || draft.ageMode !== prefs.ageMode || draft.onlyWithBio !== !!prefs.onlyWithBio;
        const incognitoChanged = hasPremium() && !!draft.incognito !== !!profile.is_incognito;
        const applyBtn = $('filterApplyBtn');

        if (incognitoChanged) {
            const prevIncog = !!profile.is_incognito;
            profile.is_incognito = !!draft.incognito;
            if (typeof saveProfile === 'function') saveProfile();
            if (dbOn() && typeof Supa.setIncognito === 'function') {
                try {
                    const res = await Supa.setIncognito(!!draft.incognito);
                    if (!res || !res.ok) {
                        profile.is_incognito = prevIncog;
                        if (typeof saveProfile === 'function') saveProfile();
                        if (res && res.error === 'boost_active') {
                            toast('Нельзя включить невидимку во время активного буста', { type: 'info', ms: 3400 });
                        } else {
                            toast('Не удалось обновить режим невидимки', { type: 'error' });
                        }
                    } else {
                        profile.is_incognito = !!res.is_incognito;
                        if (typeof saveProfile === 'function') saveProfile();
                    }
                } catch (err) {
                    console.error('Incognito filter error:', err);
                    profile.is_incognito = prevIncog;
                    if (typeof saveProfile === 'function') saveProfile();
                    toast('Не удалось обновить режим невидимки', { type: 'error' });
                }
            }
            if (typeof Nav !== 'undefined' && typeof Nav.syncPremiumUI === 'function') Nav.syncPremiumUI();
            syncBoostUI();
        }

        if (lookingChanged) {
            profile.looking = draft.looking;
            if (typeof saveProfile === 'function') saveProfile();
            const formGroup = $('lookingChips');
            if (formGroup) {
                formGroup.querySelectorAll('.chip').forEach((c) => c.classList.toggle('selected', c.dataset.value === draft.looking));
            }
            if (dbOn() && typeof isComplete === 'function' && isComplete() && typeof Supa.saveProfile === 'function') {
                if (applyBtn) applyBtn.disabled = true;
                try {
                    await Supa.saveProfile(profile);
                } catch (err) {
                    console.error('Save looking error:', err);
                    toast('Сохранено локально (нет сети)', { type: 'error' });
                } finally {
                    if (applyBtn) applyBtn.disabled = false;
                }
            }
        }

        st.intent = draft.intent;
        prefs.sameCity = draft.sameCity;
        st.sameCity = draft.sameCity;
        prefs.ageMode = draft.ageMode;
        prefs.onlyWithBio = draft.onlyWithBio;
        savePrefs();
        buildChips();
        if (typeof Nav !== 'undefined' && Nav.renderSettings) Nav.renderSettings();
        closeFilterSheet();
        if (lookingChanged || intentChanged || prefsChanged) resetDeck();
    }

    /* ---------- буст анкеты (Premium, 1 раз/день на 30 мин) ---------- */
    let boostBusy = false;
    let boostTicker = null;
    let boostWasActive = false;

    function formatBoostCountdown(ms) {
        const totalSec = Math.max(0, Math.ceil(ms / 1000));
        const m = Math.floor(totalSec / 60);
        const s = totalSec % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    function formatBoostCooldown(ms) {
        const totalMin = Math.max(1, Math.ceil(ms / 60000));
        const h = Math.floor(totalMin / 60);
        const m = totalMin % 60;
        if (h > 0 && m > 0) return `${h} ч ${m} м`;
        if (h > 0) return `${h} ч`;
        return `${m} мин`;
    }

    function getBoostState() {
        const now = Date.now();
        const prem = hasPremium();
        const untilMs = (prem && profile.boost_until) ? new Date(profile.boost_until).getTime() : 0;
        const activeLeftMs = (Number.isFinite(untilMs) && untilMs > now) ? (untilMs - now) : 0;
        const active = activeLeftMs > 0;
        const nextMs = (prem && profile.boost_next_at) ? new Date(profile.boost_next_at).getTime() : 0;
        const cooldownLeftMs = (!active && Number.isFinite(nextMs) && nextMs > now) ? (nextMs - now) : 0;
        const cooldown = cooldownLeftMs > 0;
        const hiddenConflict = !!prefs.isHidden;
        const incognitoConflict = !!(prem && profile.is_incognito);
        const ready = prem && !active && !cooldown && !hiddenConflict && !incognitoConflict;
        const views = Math.max(0, Number(profile.boost_views) || 0);
        return { prem, active, activeLeftMs, cooldown, cooldownLeftMs, ready, hiddenConflict, incognitoConflict, views };
    }

    function stopBoostTicker() {
        if (boostTicker) {
            clearInterval(boostTicker);
            boostTicker = null;
        }
    }

    function syncBoostUI() {
        const btn = $('feedBoostBtn');
        const timerEl = $('feedBoostTimer');
        const dotEl = $('feedBoostDot');
        const bs = getBoostState();
        const sh = $('boostSheet');
        const sheetOpen = !!(sh && !sh.hidden);

        if (bs.active) {
            boostWasActive = true;
        } else if (boostWasActive) {
            boostWasActive = false;
            if (profile.boost_until) {
                profile.boost_until = null;
                if (typeof saveProfile === 'function') saveProfile();
            }
            refreshStatus();
            const viewsSuffix = bs.views > 0 ? ` · +${bs.views} просм.` : '';
            toast(`Буст завершён${viewsSuffix}`, { type: 'info', ms: 4200 });
        }

        if (btn) {
            btn.classList.toggle('is-active', bs.active);
            btn.classList.toggle('is-ready', bs.ready);
            btn.classList.toggle('is-cooldown', bs.cooldown);
            btn.classList.toggle('is-locked', !bs.prem);
            if (bs.active) {
                const text = formatBoostCountdown(bs.activeLeftMs);
                if (timerEl) { timerEl.textContent = text; timerEl.hidden = false; }
                if (dotEl) dotEl.hidden = true;
                btn.setAttribute('aria-label', `Буст активен: ${text}`);
                btn.title = `Буст активен (${text})`;
            } else {
                if (timerEl) timerEl.hidden = true;
                if (dotEl) dotEl.hidden = !bs.ready;
                btn.setAttribute('aria-label', bs.cooldown ? 'Буст на сегодня использован' : 'Буст анкеты');
                btn.title = bs.cooldown ? `Следующий буст через ${formatBoostCooldown(bs.cooldownLeftMs)}` : 'Буст анкеты';
            }
        }

        if (sheetOpen) renderBoostSheet(bs);

        const needTick = bs.active || (sheetOpen && bs.cooldown);
        if (needTick && !boostTicker) {
            boostTicker = setInterval(() => syncBoostUI(), 1000);
        } else if (!needTick && boostTicker) {
            stopBoostTicker();
        }
    }

    function renderBoostSheet(stateOverride) {
        const bs = stateOverride || getBoostState();
        const icon = $('boostSheetIcon');
        const title = $('boostSheetTitle');
        const sub = $('boostSheetSub');
        const statusBox = $('boostSheetStatus');
        const statLbl = $('boostStatLabel');
        const statVal = $('boostStatValue');
        const viewsRow = $('boostViewsRow');
        const viewsLbl = $('boostViewsLabel');
        const viewsVal = $('boostViewsValue');
        const warn = $('boostSheetWarn');
        const facts = $('boostSheetFacts');
        const actBtn = $('boostActionBtn');

        if (icon) {
            icon.classList.toggle('is-active', bs.active);
            icon.classList.toggle('is-cooldown', bs.cooldown);
        }

        if (!bs.prem) {
            if (title) title.textContent = 'Буст анкеты';
            if (sub) sub.textContent = 'Поднимайте анкету на первые позиции ленты на 30 минут раз в день';
            if (statusBox) statusBox.hidden = true;
            if (warn) warn.hidden = true;
            if (facts) facts.hidden = false;
            if (actBtn) {
                actBtn.disabled = false;
                actBtn.textContent = 'Открыть Wave Premium';
            }
            return;
        }

        if (bs.active) {
            const left = formatBoostCountdown(bs.activeLeftMs);
            if (title) title.textContent = 'Буст активен';
            if (sub) sub.textContent = 'Ваша анкета сейчас показывается первой в ленте вашего города';
            if (statusBox) statusBox.hidden = false;
            if (statLbl) statLbl.textContent = 'Осталось';
            if (statVal) statVal.textContent = left;
            if (viewsRow) viewsRow.hidden = false;
            if (viewsLbl) viewsLbl.textContent = 'Просмотры за буст';
            if (viewsVal) viewsVal.textContent = String(bs.views);
            if (warn) warn.hidden = true;
            if (facts) facts.hidden = true;
            if (actBtn) {
                actBtn.disabled = true;
                actBtn.textContent = `Буст идёт · ${left}`;
            }
            return;
        }

        if (bs.cooldown) {
            const left = formatBoostCooldown(bs.cooldownLeftMs);
            if (title) title.textContent = 'Буст на сегодня использован';
            if (sub) sub.textContent = 'Новый запуск откроется через 24 часа после прошлого буста';
            if (statusBox) statusBox.hidden = false;
            if (statLbl) statLbl.textContent = 'Следующий буст через';
            if (statVal) statVal.textContent = left;
            if (viewsRow) viewsRow.hidden = bs.views <= 0;
            if (viewsLbl) viewsLbl.textContent = 'Просмотры за прошлый буст';
            if (viewsVal) viewsVal.textContent = String(bs.views);
            if (warn) warn.hidden = true;
            if (facts) facts.hidden = true;
            if (actBtn) {
                actBtn.disabled = true;
                actBtn.textContent = `Доступно через ${left}`;
            }
            return;
        }

        if (bs.hiddenConflict) {
            if (title) title.textContent = 'Анкета скрыта';
            if (sub) sub.textContent = 'Буст работает только для видимых анкет';
            if (statusBox) statusBox.hidden = true;
            if (warn) {
                warn.textContent = 'Сейчас включено скрытие анкеты из ленты. Включите показ анкеты в настройках, чтобы запустить буст.';
                warn.hidden = false;
            }
            if (facts) facts.hidden = true;
            if (actBtn) {
                actBtn.disabled = false;
                actBtn.textContent = 'Открыть настройки';
            }
            return;
        }

        if (bs.incognitoConflict) {
            if (title) title.textContent = 'Включён режим невидимки';
            if (sub) sub.textContent = 'В невидимке анкета не показывается в ленте';
            if (statusBox) statusBox.hidden = true;
            if (warn) {
                warn.textContent = 'Чтобы буст вывел анкету в топ ленты, нужно сначала отключить режим невидимки.';
                warn.hidden = false;
            }
            if (facts) facts.hidden = true;
            if (actBtn) {
                actBtn.disabled = boostBusy;
                actBtn.textContent = boostBusy ? 'Отключаем...' : 'Отключить невидимку';
            }
            return;
        }

        if (title) title.textContent = 'Буст анкеты';
        if (sub) sub.textContent = 'Анкета окажется на самых первых позициях ленты на 30 минут';
        if (statusBox) statusBox.hidden = true;
        if (warn) warn.hidden = true;
        if (facts) facts.hidden = false;
        if (actBtn) {
            actBtn.disabled = boostBusy;
            actBtn.textContent = boostBusy ? 'Запускаем...' : 'Запустить буст · 30 мин';
        }
    }

    function openBoostSheet() {
        const sh = $('boostSheet');
        if (!sh) return;
        TG.tap();
        resetSheetState(sh);
        renderBoostSheet();
        sh.hidden = false;
        syncBoostUI();
        if (dbOn() && hasPremium()) {
            refreshStatus().catch(() => {});
        }
        TG.back(closeBoostSheet);
    }

    function closeBoostSheet() {
        const sh = $('boostSheet');
        if (!sh || sh.hidden) return;
        resetSheetState(sh);
        sh.hidden = true;
        syncBoostUI();
        if (typeof applyBack === 'function') applyBack();
    }

    async function onBoostAction() {
        if (boostBusy) return;
        const bs = getBoostState();

        if (!bs.prem) {
            TG.tap();
            closeBoostSheet();
            if (typeof Nav !== 'undefined' && Nav.openPremium) Nav.openPremium();
            return;
        }

        if (bs.active || bs.cooldown) return;

        if (bs.hiddenConflict) {
            TG.tap();
            closeBoostSheet();
            if (typeof Nav !== 'undefined' && Nav.go) Nav.go('settings');
            return;
        }

        if (bs.incognitoConflict) {
            TG.pick();
            if (!dbOn() || typeof Supa.setIncognito !== 'function') {
                profile.is_incognito = false;
                if (typeof saveProfile === 'function') saveProfile();
                if (typeof Nav !== 'undefined' && Nav.syncPremiumUI) Nav.syncPremiumUI();
                syncBoostUI();
                return;
            }
            boostBusy = true;
            renderBoostSheet();
            try {
                const res = await Supa.setIncognito(false);
                if (res && res.ok) {
                    profile.is_incognito = false;
                    if (typeof saveProfile === 'function') saveProfile();
                    if (typeof Nav !== 'undefined' && Nav.syncPremiumUI) Nav.syncPremiumUI();
                    toast('Режим невидимки отключён — можно запускать буст', { type: 'info', ms: 2800 });
                } else {
                    toast('Не удалось отключить режим невидимки', { type: 'error' });
                }
            } catch (e) {
                console.error('Boost incognito off error:', e);
                toast('Не удалось отключить режим невидимки', { type: 'error' });
            } finally {
                boostBusy = false;
                syncBoostUI();
            }
            return;
        }

        if (!dbOn() || typeof Supa.activateBoost !== 'function') {
            toast('Буст доступен при подключении к серверу', { type: 'info' });
            return;
        }

        TG.tap();
        boostBusy = true;
        renderBoostSheet();
        try {
            const res = await Supa.activateBoost();
            if (res && res.ok) {
                profile.boost_until = res.boost_until || new Date(Date.now() + 30 * 60000).toISOString();
                profile.boost_next_at = res.boost_next_at || new Date(Date.now() + 24 * 3600000).toISOString();
                profile.boost_views = Number(res.boost_views) || 0;
                boostWasActive = true;
                if (typeof saveProfile === 'function') saveProfile();
                TG.ok();
                closeBoostSheet();
                syncBoostUI();
                toast('Буст запущен на 30 минут!', { type: 'ok', ms: 3400 });
                return;
            }
            const code = (res && res.error) || '';
            if (code === 'premium_required') {
                closeBoostSheet();
                if (typeof Nav !== 'undefined' && Nav.openPremium) Nav.openPremium();
                toast('Буст анкеты доступен в Wave Premium', { type: 'info', ms: 3200 });
            } else if (code === 'profile_hidden') {
                prefs.isHidden = true;
                savePrefs();
                toast('Включите показ анкеты в настройках, чтобы запустить буст', { type: 'info', ms: 3400 });
            } else if (code === 'incognito_active') {
                profile.is_incognito = true;
                if (typeof saveProfile === 'function') saveProfile();
                toast('Отключите режим невидимки, чтобы запустить буст', { type: 'info', ms: 3400 });
            } else if (code === 'already_active' && res.boost_until) {
                profile.boost_until = res.boost_until;
                if (res.boost_next_at) profile.boost_next_at = res.boost_next_at;
                if (typeof saveProfile === 'function') saveProfile();
            } else if (code === 'cooldown' && res.boost_next_at) {
                profile.boost_next_at = res.boost_next_at;
                if (typeof saveProfile === 'function') saveProfile();
                toast(`Следующий буст через ${formatBoostCooldown(new Date(res.boost_next_at).getTime() - Date.now())}`, { type: 'info', ms: 3400 });
            } else {
                toast('Не удалось запустить буст', { type: 'error' });
            }
        } catch (e) {
            console.error('Activate boost error:', e);
            const msg = String((e && e.message) || '');
            if (/^db\s+404\b/i.test(msg) || msg.includes('PGRST202')) {
                toast('Примените миграцию 011_boost_and_discover_ranking.sql в Supabase', { type: 'info', ms: 4200 });
            } else {
                toast('Не удалось запустить буст' + dbg(e), { type: 'error' });
            }
        } finally {
            boostBusy = false;
            syncBoostUI();
        }
    }

    function resetFeedFilters() {
        st.intent = null;
        prefs.sameCity = false;
        st.sameCity = false;
        prefs.ageMode = 'peer';
        prefs.onlyWithBio = false;
        savePrefs();
        buildChips();
        if (typeof Nav !== 'undefined' && Nav.renderSettings) Nav.renderSettings();
        resetDeck();
    }

    function syncChipsNav() {
        const bar = $('feedChipsBar');
        const box = $('feedChips');
        const prev = $('feedChipsPrev');
        const next = $('feedChipsNext');
        if (!bar || !box) return;
        const maxScroll = Math.max(0, box.scrollWidth - box.clientWidth);
        const canLeft = box.scrollLeft > 4;
        const canRight = maxScroll > 4 && box.scrollLeft < maxScroll - 4;
        bar.classList.toggle('has-scroll-left', canLeft);
        bar.classList.toggle('has-scroll-right', canRight);
        if (prev) prev.hidden = !canLeft;
        if (next) next.hidden = !canRight;
    }

    function initChipsScroll() {
        const box = $('feedChips');
        const prev = $('feedChipsPrev');
        const next = $('feedChipsNext');
        if (!box) return;
        let dragDown = false;
        let dragMoved = false;
        let startX = 0;
        let startLeft = 0;

        box.addEventListener('scroll', syncChipsNav, { passive: true });
        window.addEventListener('resize', syncChipsNav, { passive: true });

        box.addEventListener('wheel', (e) => {
            if (box.scrollWidth <= box.clientWidth + 2) return;
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.preventDefault();
                box.scrollLeft += e.deltaY;
            }
        }, { passive: false });

        const onMouseMove = (e) => {
            if (!dragDown) return;
            const dx = e.clientX - startX;
            if (!dragMoved && Math.abs(dx) > 5) {
                dragMoved = true;
                box.classList.add('is-dragging');
            }
            if (dragMoved) {
                box.scrollLeft = startLeft - dx;
            }
        };
        const endDrag = () => {
            if (!dragDown) return;
            dragDown = false;
            window.removeEventListener('pointermove', onMouseMove);
            window.removeEventListener('pointerup', endDrag);
            window.removeEventListener('pointercancel', endDrag);
            box.classList.remove('is-dragging');
            if (dragMoved) {
                setTimeout(() => { dragMoved = false; }, 0);
            }
        };
        box.addEventListener('pointerdown', (e) => {
            if (e.pointerType !== 'mouse' || e.button !== 0) return;
            dragDown = true;
            dragMoved = false;
            startX = e.clientX;
            startLeft = box.scrollLeft;
            window.addEventListener('pointermove', onMouseMove);
            window.addEventListener('pointerup', endDrag);
            window.addEventListener('pointercancel', endDrag);
        });
        box.addEventListener('click', (e) => {
            if (dragMoved) {
                e.preventDefault();
                e.stopPropagation();
            }
        }, true);

        if (prev) {
            prev.addEventListener('click', () => {
                box.scrollBy({ left: -200, behavior: 'smooth' });
            });
        }
        if (next) {
            next.addEventListener('click', () => {
                box.scrollBy({ left: 200, behavior: 'smooth' });
            });
        }
    }

    let lastChipsSig = '';
    function buildChips(force = false) {
        const box = $('feedChips');
        const mine = (profile.intents || []).filter((k) => INTENTS[k]);          // только интересы из вашей анкеты
        if (st.intent && !mine.includes(st.intent)) st.intent = null;            // выбранной темы больше нет в анкете — сбрасываем
        const sig = `${profile.city || ''}|${st.sameCity ? 1 : 0}|${st.intent || ''}|${mine.join(',')}`;
        if (!force && sig === lastChipsSig && box.children.length) return;
        lastChipsSig = sig;
        const prevScroll = box.scrollLeft;
        box.innerHTML = '';
        const mk = (label, key, sel, parent) => {
            const b = el('button', 'chip sm' + (sel ? ' selected' : ''), label);
            b.type = 'button'; b.dataset.key = key; (parent || box).appendChild(b);
            return b;
        };
        const sep = () => {
            const s = el('span', 'chips-sep');
            s.setAttribute('aria-hidden', 'true');
            box.appendChild(s);
        };
        const fBtn = el('button', 'chip sm feed-filter-chip');
        fBtn.type = 'button';
        fBtn.dataset.key = 'open_filters';
        fBtn.setAttribute('aria-label', 'Фильтры поиска');
        fBtn.setAttribute('title', 'Фильтры поиска (F)');
        fBtn.innerHTML = FILTER_ICON_SVG;
        box.appendChild(fBtn);

        const geoGroup = el('div', 'chips-geo-group');
        mk((profile.city || 'Мой город'), 'city', st.sameCity, geoGroup);        // только ваш город
        mk('Все города', 'all_cities', !st.sameCity, geoGroup);                  // поиск по всем городам
        box.appendChild(geoGroup);
        if (mine.length) sep();
        mine.forEach((k) => mk(INTENTS[k], k, st.intent === k));
        box.scrollLeft = prevScroll;
        requestAnimationFrame(syncChipsNav);
    }
    function onChip(e) {
        const c = e.target.closest('.chip');
        if (!c) return;
        const key = c.dataset.key;
        if (key === 'open_filters') {
            openFilterSheet();
            return;
        }
        TG.pick();
        if (key === 'city') {
            if (st.sameCity) return;
            st.sameCity = true; prefs.sameCity = true; savePrefs();
        } else if (key === 'all_cities') {
            if (!st.sameCity) return;
            st.sameCity = false; prefs.sameCity = false; savePrefs();
        } else {
            st.intent = st.intent === key ? null : (key || null);
        }
        buildChips();
        if (typeof Nav !== 'undefined' && Nav.renderSettings) Nav.renderSettings();
        resetDeck();
    }
    function onCityChanged() {
        buildChips();
        resetDeck();
    }
    function setSearchPrefs(next) {
        let reload = false;
        if (typeof next.sameCity === 'boolean' && next.sameCity !== st.sameCity) {
            prefs.sameCity = next.sameCity;
            st.sameCity = next.sameCity;
            reload = true;
        }
        if (next.ageMode && next.ageMode !== prefs.ageMode) {
            prefs.ageMode = next.ageMode;
            reload = true;
        }
        if (typeof next.isHidden === 'boolean') {
            prefs.isHidden = next.isHidden;
        }
        if (typeof next.onlyWithBio === 'boolean' && next.onlyWithBio !== prefs.onlyWithBio) {
            prefs.onlyWithBio = next.onlyWithBio;
            reload = true;
        }
        savePrefs();
        buildChips();
        if (reload) resetDeck();
    }
    function getSearchPrefs() {
        return { ageMode: prefs.ageMode, sameCity: st.sameCity, isHidden: !!prefs.isHidden, onlyWithBio: !!prefs.onlyWithBio };
    }

    /* ---------- экран «Волны» ---------- */
    function formatWaveRelTime(iso) {
        if (!iso) return '';
        const t = new Date(iso).getTime();
        if (!t || Number.isNaN(t)) return '';
        const diffSec = Math.max(0, Math.floor((Date.now() - t) / 1000));
        if (diffSec < 60) return 'сейчас';
        const mins = Math.floor(diffSec / 60);
        if (mins < 60) return mins + ' мин';
        const hours = Math.floor(mins / 60);
        if (hours < 24) return hours + ' ч';
        const days = Math.floor(hours / 24);
        if (days === 1) return 'вчера';
        if (days < 7) return days + ' дн';
        const d = new Date(t);
        const months = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
        return d.getDate() + ' ' + months[d.getMonth()];
    }

    function openChat(username) {
        const url = 'https://t.me/' + encodeURIComponent(username);
        if (typeof TG.isMiniApp === 'function' && TG.isMiniApp() && tg && tg.openTelegramLink) {
            tg.openTelegramLink(url);
        } else {
            const a = document.createElement('a');
            a.href = url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.click();
        }
    }

    let personPreviewTarget = null;

    function closePersonCard() {
        const modal = $('personPreviewModal');
        if (!modal || modal.hidden) return;
        modal.hidden = true;
        if ($('personPreviewCard')) $('personPreviewCard').innerHTML = '';
        if ($('personPreviewActions')) {
            $('personPreviewActions').innerHTML = '';
            $('personPreviewActions').hidden = true;
        }
        personPreviewTarget = null;
        if (typeof applyBack === 'function') applyBack();
    }

    function openPersonCard(r, opts = {}) {
        const modal = $('personPreviewModal');
        const card = $('personPreviewCard');
        const actionsBar = $('personPreviewActions');
        const titleEl = $('personPreviewTitle');
        if (!modal || !card || !r) return;

        TG.tap();
        personPreviewTarget = r;
        const mode = opts.mode || 'active';
        if (titleEl) {
            titleEl.textContent = mode === 'likes' ? 'Входящий лайк' : 'Взаимная волна';
        }

        card.innerHTML = '';
        const photoEl = avatar(r, 'deck-photo', false);
        if (r.photo_path) {
            photoEl.addEventListener('click', () => {
                const imgEl = photoEl.querySelector('img');
                const readyUrl = photoEl.dataset.photoUrl
                    || (imgEl && imgEl.complete && imgEl.naturalWidth > 0 ? imgEl.src : '')
                    || getCachedUrl(r.photo_path);
                if (!readyUrl) return;
                const cap = [r.name ? (r.age ? `${r.name}, ${r.age}` : r.name) : '', r.city || ''].filter(Boolean).join(' · ');
                openPhotoViewer(readyUrl, cap, photoEl);
            });
        }
        card.appendChild(photoEl);

        const moreBtn = el('button', 'deck-more-btn');
        moreBtn.type = 'button';
        moreBtn.setAttribute('aria-label', 'Действия с анкетой');
        moreBtn.innerHTML = MORE_ICON_SVG;
        moreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openPersonMenu(r, true);
        });
        card.appendChild(moreBtn);

        const info = el('div', 'deck-info');
        const headRow = el('div', 'deck-head-row');
        const headMain = el('div', 'deck-head-main');
        headMain.append(
            makeNameEl('div', 'deck-name', `${r.name || 'Пользователь'}${r.age ? ', ' + r.age : ''}`, !!r.is_premium, true),
            el('div', 'deck-city', r.city || '')
        );
        headRow.appendChild(headMain);
        info.appendChild(headRow);

        const tagsNode = tagsOf(r);
        if (tagsNode.childNodes.length) info.appendChild(tagsNode);

        const bioText = (r.bio || '').trim();
        if (bioText) {
            const bioWrap = el('div', 'deck-bio-wrap');
            const bioEl = el('p', 'deck-bio', bioText);
            const bioToggle = el('button', 'deck-bio-toggle', 'Развернуть');
            bioToggle.type = 'button';
            bioToggle.hidden = true;
            const toggleBio = (e) => {
                e.stopPropagation();
                if (!bioEl.classList.contains('is-expandable')) return;
                TG.pick();
                const expanded = bioEl.classList.toggle('is-expanded');
                if (expanded) PulseTracker.markEngaged(r.id, false);
                bioToggle.textContent = expanded ? 'Свернуть' : 'Развернуть';
                bioEl.setAttribute('aria-expanded', expanded ? 'true' : 'false');
            };
            bioEl.addEventListener('click', toggleBio);
            bioToggle.addEventListener('click', toggleBio);
            bioWrap.append(bioEl, bioToggle);
            info.appendChild(bioWrap);
            requestAnimationFrame(() => {
                if (!bioEl.isConnected) return;
                if (bioEl.scrollHeight > bioEl.clientHeight + 2) {
                    bioEl.classList.add('is-expandable');
                    bioEl.setAttribute('aria-expanded', 'false');
                    bioToggle.hidden = false;
                }
            });
        }

        if (r.message) {
            const msgBox = el('div', 'person-preview-msg');
            msgBox.append(
                el('span', 'person-preview-msg-lbl', mode === 'likes' ? 'Сообщение с лайком' : 'Первое сообщение'),
                el('p', 'person-preview-msg-txt', '«' + r.message + '»')
            );
            info.appendChild(msgBox);
        }

        card.appendChild(info);

        if (actionsBar) {
            actionsBar.innerHTML = '';
            actionsBar.classList.toggle('is-single', mode !== 'likes' && !r.tg_username);
            if (mode === 'likes') {
                const ok = el('button', 'w-btn ok', 'Взаимно');
                ok.type = 'button';
                ok.addEventListener('click', () => {
                    closePersonCard();
                    respond(r.wave_id, true, opts.onDone, r);
                });
                const no = el('button', 'w-btn w-btn-subtle', 'Пропустить');
                no.type = 'button';
                no.addEventListener('click', () => {
                    closePersonCard();
                    respond(r.wave_id, false, opts.onDone, r);
                });
                actionsBar.append(ok, no);
            } else {
                if (r.tg_username) {
                    const writeBtn = el('button', 'w-btn ok');
                    writeBtn.type = 'button';
                    writeBtn.innerHTML = TG_PLANE_SVG;
                    writeBtn.appendChild(el('span', '', 'Написать'));
                    writeBtn.addEventListener('click', () => { TG.tap(); openChat(r.tg_username); });
                    actionsBar.appendChild(writeBtn);
                }
                const endBtn = el('button', 'w-btn w-btn-end', r.tg_username ? 'Завершить' : 'Завершить волну');
                endBtn.type = 'button';
                endBtn.addEventListener('click', async () => {
                    await endWave(r, () => closePersonCard());
                });
                actionsBar.appendChild(endBtn);
            }
            actionsBar.hidden = false;
        }

        modal.hidden = false;
        TG.back(closePersonCard);
    }

    function personCard(r, opts = {}) {
        const card = el('article', 'card is-clickable');
        const top = el('div', 'card-top');
        top.appendChild(avatar(r, 'card-ava', true));

        const info = el('div', 'card-info');
        const head = el('div', 'card-head');
        const title = el('div', 'card-title');
        title.append(makeNameEl('b', 'card-name', `${r.name}, ${r.age}`, !!r.is_premium, true));

        const more = el('button', 'card-more-btn');
        more.type = 'button';
        more.setAttribute('aria-label', 'Действия');
        more.innerHTML = MORE_ICON_SVG;
        more.addEventListener('click', (e) => {
            e.stopPropagation();
            openPersonMenu(r, true);
        });
        head.append(title, more);
        info.appendChild(head);

        const rel = formatWaveRelTime(r.matched_at || r.created_at || r.liked_at || r.wave_created_at);
        if (r.city || rel) {
            const meta = el('div', 'card-meta');
            if (r.city) meta.appendChild(el('span', 'card-city', r.city));
            if (r.city && rel) meta.appendChild(el('span', 'card-meta-dot', '·'));
            if (rel) meta.appendChild(el('span', 'card-time', rel));
            info.appendChild(meta);
        }

        if (Array.isArray(r.intents) && r.intents.length) {
            const mine = Array.isArray(profile.intents) ? profile.intents : [];
            const sharedSet = new Set(r.intents.filter((k) => mine.includes(k)));
            const ordered = [
                ...r.intents.filter((k) => sharedSet.has(k)),
                ...r.intents.filter((k) => !sharedSet.has(k))
            ].slice(0, 3);
            const tagsWrap = el('div', 'tags card-tags');
            ordered.forEach((k) => {
                tagsWrap.appendChild(el('span', 'tag' + (sharedSet.has(k) ? ' shared' : ''), INTENTS[k] || k));
            });
            if (r.intents.length > 3) {
                tagsWrap.appendChild(el('span', 'card-tags-more', `+${r.intents.length - 3}`));
            }
            info.appendChild(tagsWrap);
        }

        top.appendChild(info);
        card.appendChild(top);

        card.addEventListener('click', (e) => {
            if (e.target.closest('button, a, .card-ava.is-zoomable')) return;
            openPersonCard(r, opts);
        });

        return { card, body: info };
    }

    function incomingCard(r, onDone) {
        const { card } = personCard(r, { mode: 'likes', onDone });
        if (r.message) card.appendChild(el('p', 'w-msg', '«' + r.message + '»'));
        const btns = el('div', 'w-btns');
        const ok = el('button', 'w-btn ok', 'Взаимно');
        ok.type = 'button';
        const no = el('button', 'w-btn w-btn-subtle', 'Пропустить');
        no.type = 'button';
        ok.addEventListener('click', (e) => { e.stopPropagation(); respond(r.wave_id, true, onDone, r); });
        no.addEventListener('click', (e) => { e.stopPropagation(); respond(r.wave_id, false, onDone, r); });
        btns.append(ok, no); card.appendChild(btns);
        return card;
    }

    let confirmResolver = null;
    function resolveConfirm(ok) {
        const sh = $('confirmSheet');
        if (sh) {
            resetSheetState(sh);
            sh.hidden = true;
        }
        const fn = confirmResolver;
        confirmResolver = null;
        if (fn) fn(!!ok);
    }
    function openConfirmSheet(opts) {
        const cfg = typeof opts === 'string' ? { text: opts } : (opts || {});
        const sh = $('confirmSheet');
        const box = $('confirmSheetBox');
        const titleEl = $('confirmTitle');
        const textEl = $('confirmText');
        const okBtn = $('confirmOkBtn');
        const cancelBtn = $('confirmCancelBtn');
        if (!sh || !okBtn || !cancelBtn) return Promise.resolve(true);
        if (confirmResolver) resolveConfirm(false);
        hideToast();
        const isDanger = !!cfg.danger;
        if (box) box.classList.toggle('is-danger', isDanger);
        if (titleEl) titleEl.textContent = cfg.title || 'Подтверждение';
        if (textEl) textEl.textContent = cfg.text || '';
        okBtn.textContent = cfg.okText || 'Подтвердить';
        okBtn.classList.toggle('danger', isDanger);
        okBtn.classList.toggle('ok', !isDanger);
        cancelBtn.textContent = cfg.cancelText || 'Отмена';
        resetSheetState(sh);
        sh.hidden = false;
        return new Promise((res) => { confirmResolver = res; });
    }
    function ask(opts) {
        return openConfirmSheet(opts);
    }

    function activeCard(r) {
        const { card } = personCard(r, { mode: 'active' });
        if (r.message) card.appendChild(el('p', 'w-msg', '«' + r.message + '»'));
        const btns = el('div', 'w-btns' + (r.tg_username ? '' : ' is-single'));
        if (r.tg_username) {
            const b = el('button', 'w-btn ok');
            b.type = 'button';
            b.innerHTML = TG_PLANE_SVG;
            b.appendChild(el('span', '', 'Написать'));
            b.addEventListener('click', (e) => { e.stopPropagation(); TG.tap(); openChat(r.tg_username); });
            btns.appendChild(b);
        } else {
            card.appendChild(el('p', 'sec-note', 'У человека нет @username в Telegram'));
        }
        const end = el('button', 'w-btn w-btn-end', r.tg_username ? 'Завершить' : 'Завершить волну');
        end.type = 'button';
        end.addEventListener('click', (e) => { e.stopPropagation(); endWave(r); });
        btns.appendChild(end); card.appendChild(btns);
        return card;
    }

    function syncWavesTabs() {
        const tabsBox = $('wavesTabs');
        const s = st.status || { used: 0, max: 3 };
        const mat = (st.wavesData && st.wavesData.matches) || [];
        const inc = (st.wavesData && st.wavesData.incoming) || [];
        if (tabsBox) {
            tabsBox.querySelectorAll('.waves-tab').forEach((btn) => {
                const isSel = btn.dataset.tab === st.wavesTab;
                btn.classList.toggle('selected', isSel);
                btn.setAttribute('aria-selected', isSel ? 'true' : 'false');
            });
        }
        const actCnt = $('wavesTabActiveCnt');
        if (actCnt) actCnt.textContent = `${mat.length}/${s.max || 3}`;
        const likesCnt = $('wavesTabLikesCnt');
        if (likesCnt) {
            likesCnt.textContent = String(inc.length);
            likesCnt.hidden = inc.length === 0;
        }
    }

    function renderWaves(force = false) {
        const scr = $('screen-waves');
        const body = $('wavesBody');
        const s = st.status || { used: 0, max: 3 };
        const mat = (st.wavesData && st.wavesData.matches) || [];
        const inc = (st.wavesData && st.wavesData.incoming) || [];
        const hasCards = st.wavesTab === 'likes' ? inc.length > 0 : mat.length > 0;
        const renderKey = [
            st.wavesTab,
            s.used, s.max,
            (profile.intents || []).join(','),
            mat.map((r) => `${r.id}:${r.tg_username || ''}:${r.photo_path || ''}:${r.message || ''}`).join(','),
            inc.map((r) => `${r.wave_id}:${r.photo_path || ''}:${r.message || ''}`).join(','),
            hasCards ? Math.floor(Date.now() / 60000) : 0
        ].join('|');
        syncWavesTabs();
        if (!force && !body.querySelector('.wave-loader') && lastWavesRenderKey === renderKey && body.childElementCount > 0) {
            if (scr) scr.classList.toggle('is-empty', !hasCards);
            return;
        }
        lastWavesRenderKey = renderKey;
        body.innerHTML = '';

        if (st.wavesTab === 'likes') {
            if (!inc.length) {
                if (scr) scr.classList.add('is-empty');
                const wrap = el('div', 'notif-empty-state');
                const art = el('div', 'notif-empty-art');
                art.innerHTML = EMPTY_WAVES_SLOTS_SVG;
                const title = el('h3', 'notif-empty-title', 'Входящих лайков пока нет');
                const desc = el('p', 'notif-empty-desc');
                desc.append(
                    document.createTextNode('Когда кто-то поставит вам лайк в ленте,'),
                    document.createElement('br'),
                    document.createTextNode('анкета сразу появится здесь.')
                );
                const cta = el('button', 'notif-empty-cta', 'Перейти к анкетам');
                cta.type = 'button';
                cta.addEventListener('click', () => { TG.tap(); show(FEED); });
                wrap.append(art, title, desc, cta);
                body.appendChild(wrap);
                return;
            }
            if (scr) scr.classList.remove('is-empty');
            body.appendChild(el('p', 'sec-note', `Ответ взаимностью откроет волну (1 из ${s.max || 3} слотов)`));
            const incGrid = el('div', 'waves-incoming-grid');
            incGrid.dataset.count = String(inc.length);
            inc.forEach((r) => incGrid.appendChild(incomingCard(r, () => loadWaves(false, 'likes'))));
            body.appendChild(incGrid);
            return;
        }

        if (!mat.length) {
            if (scr) scr.classList.add('is-empty');
            if (inc.length > 0) {
                const incCallout = el('button', 'waves-inc-callout');
                incCallout.type = 'button';
                const titleRow = el('span', 'waves-inc-title-row');
                titleRow.append(
                    el('span', 'waves-inc-dot'),
                    el('span', 'waves-inc-title', `Вас лайкнули · ${inc.length}`)
                );
                const arrow = el('span', 'waves-inc-arrow');
                arrow.innerHTML = CHEV_RIGHT_SVG;
                incCallout.append(titleRow, arrow);
                incCallout.addEventListener('click', () => {
                    TG.tap();
                    st.wavesTab = 'likes';
                    renderWaves();
                });
                body.appendChild(incCallout);
            }
            const wrap = el('div', 'notif-empty-state');
            const art = el('div', 'notif-empty-art');
            art.innerHTML = EMPTY_WAVES_SLOTS_SVG;
            const title = el('h3', 'notif-empty-title', 'Пока волн нет');
            const slotsInfo = el('div', 'waves-empty-slots', `Слоты свободны — ${s.used} из ${s.max}`);
            const desc = el('p', 'notif-empty-desc', 'Здесь появятся люди, с которыми совпадут лайки.');
            const cta = el('button', 'notif-empty-cta', 'Найти людей в ленте');
            cta.type = 'button';
            cta.addEventListener('click', () => { TG.tap(); show(FEED); });
            wrap.append(art, title, slotsInfo, desc, cta);
            body.appendChild(wrap);
            return;
        }

        if (scr) scr.classList.remove('is-empty');
        const maxSlots = s.max || 3;
        const headStrip = el('div', 'waves-slot-head');
        const headTop = el('div', 'waves-slot-top');
        headTop.appendChild(el('span', 'sec-title', `Активные волны · ${s.used} из ${maxSlots}`));
        const meter = el('span', 'waves-slot-meter');
        meter.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < maxSlots; i++) {
            meter.appendChild(el('i', 'waves-slot-pip' + (i < s.used ? ' is-used' : '')));
        }
        headTop.appendChild(meter);
        headStrip.append(headTop, el('p', 'sec-note', 'Нажмите на карточку, чтобы открыть анкету'));
        body.appendChild(headStrip);

        const cardsList = el('div', 'waves-cards-list');
        mat.forEach((r) => cardsList.appendChild(activeCard(r)));
        body.appendChild(cardsList);

        if (mat.length < maxSlots) {
            const freeGrid = el('div', 'waves-free-grid');
            freeGrid.dataset.count = String(maxSlots - mat.length);
            for (let i = mat.length; i < maxSlots; i++) {
                const freeSlot = el('button', 'slot-empty is-clickable');
                freeSlot.type = 'button';
                freeSlot.append(
                    el('span', 'slot-empty-lbl', 'Свободный слот'),
                    el('span', 'slot-empty-cta', 'Найти в ленте')
                );
                freeSlot.addEventListener('click', () => { TG.tap(); show(FEED); });
                freeGrid.appendChild(freeSlot);
            }
            body.appendChild(freeGrid);
        }
    }

    async function loadWaves(withDelay = false, explicitTab = null) {
        if (!dbOn()) {
            st.wavesData = { matches: [], incoming: [] };
            if (explicitTab) st.wavesTab = explicitTab;
            wavesLoadedOnce = true;
            markWavesSeen([]);
            renderStatus();
            renderWaves();
            return;
        }
        try {
            const [status, rawMat, rawInc] = await Promise.all([
                Supa.rpc('wave_status'),
                Supa.rpc('my_matches'),
                Supa.rpc('my_incoming').catch(() => [])
            ]);
            const mat = Array.isArray(rawMat) ? rawMat : [];
            const inc = Array.isArray(rawInc) ? rawInc : [];
            const preloadList = [...mat, ...inc];
            if (preloadList.length) await preloadPhotos(preloadList, 0, true);
            st.status = status;
            if (typeof syncPremiumFromStatus === 'function') syncPremiumFromStatus(st.status);
            st.wavesData = { matches: mat, incoming: inc };
            wavesLoadedOnce = true;
            if (explicitTab === 'active' || explicitTab === 'likes') {
                st.wavesTab = explicitTab;
            } else if (!mat.length && inc.length > 0) {
                st.wavesTab = 'likes';
            }
            markWavesSeen(mat);
            renderStatus();
            renderWaves();
        } catch (e) {
            console.error('Waves error:', e);
            const scr = $('screen-waves');
            if (scr) scr.classList.remove('is-empty');
            lastWavesRenderKey = '';
            const b = $('wavesBody'); b.innerHTML = '';
            b.appendChild(el('p', 'feed-empty', 'Не удалось загрузить' + dbg(e)));
        }
    }
    function openWaves(tab = null) {
        TG.tap();
        if (tab === 'active' || tab === 'likes') st.wavesTab = tab;
        else st.wavesTab = 'active';
        syncWavesTabs();
        const scr = $('screen-waves');
        const body = $('wavesBody');
        if (!wavesLoadedOnce) {
            lastWavesRenderKey = '';
            if (scr) scr.classList.add('is-empty');
            body.innerHTML = '';
            body.appendChild(waveLoader('Загружаем волны…'));
        } else {
            renderWaves();
        }
        show(WAVES);
        loadWaves(false, tab);
    }
    async function respond(id, accept, onDone, partner) {
        try {
            const res = await Supa.rpc('respond_wave', { p_wave_id: id, p_accept: accept });
            if (res && res.streak && res.streak.credited && typeof onStreakEvent === 'function') {
                onStreakEvent(res.streak);
            }
            if (res.result === 'matched') {
                if (!openMatchOverlay(partner, { res })) {
                    TG.ok();
                    toast('Взаимно! Началась волна', { type: 'event', icon: 'wave', priority: 2, ms: 4500, onClick: () => openWaves('active') });
                }
            } else if (res.result === 'no_slots') {
                toast('Все слоты заняты — освободите один в «Волнах»', {
                    type: 'event', icon: 'wave', priority: 2, ms: 5000,
                    onClick: () => openWaves('active')
                });
            } else if (res.result === 'declined') {
                TG.pick();
            } else {
                toast({
                    target_full: 'У человека пока нет свободного слота. Попробуйте позже',
                    gone: 'Этот лайк уже неактуален',
                    blocked: 'Пользователь недоступен'
                }[res.result] || 'Готово', { type: 'info', priority: 1, ms: 4200 });
            }
        } catch (e) { console.error('Respond error:', e); toast('Не получилось ответить' + dbg(e), { type: 'error', priority: 1 }); }
        if (typeof onDone === 'function') onDone();
        else if (step === WAVES) loadWaves(false, st.wavesTab);
        refreshStatus(true);
    }
    async function endWave(r, onEnded) {
        if (!(await ask({
            title: 'Завершить волну?',
            text: `Волна с ${r.name || 'пользователем'} завершится, слот освободится у вас обоих. Вернуть её будет нельзя.`,
            okText: 'Завершить волну',
            danger: true
        }))) return;
        try {
            const res = await Supa.rpc('end_wave', { p_other: r.id });
            toast(res.result === 'ended' ? 'Волна завершена · слот свободен' : 'Эта волна уже завершена', {
                type: res.result === 'ended' ? 'ok' : 'info',
                icon: 'wave',
                ms: 3000
            });
            if (typeof onEnded === 'function') onEnded();
        } catch (e) { console.error('End wave error:', e); toast('Не получилось завершить волну' + dbg(e), { type: 'error', priority: 1 }); }
        loadWaves(false, 'active');
    }

    // Один раз предлагаем разрешить боту писать — иначе push-уведомления не дойдут
    function askNotifyPermission() {
        const u = TG.user();
        if (!dbOn() || typeof TG.isMiniApp !== 'function' || !TG.isMiniApp() || !tg || !tg.requestWriteAccess || !tg.showConfirm || !(tg.isVersionAtLeast && tg.isVersionAtLeast('6.2')) || !u || u.allows_write_to_pm) return;
        try { if (localStorage.getItem('wave_wa')) return; localStorage.setItem('wave_wa', '1'); } catch (e) { return; }
        setTimeout(() => {
            try { tg.showConfirm('Присылать уведомления о лайках и волнах в Telegram?', (ok) => { if (ok) tg.requestWriteAccess(() => {}); }); } catch (e) {}
        }, 1800);
    }

    /* ---------- уведомления в реальном времени ---------- */
    function onNotification(n) {
        if (n && n.kind === 'match' && step !== WAVES) {
            st.newWaves = Math.max(st.newWaves || 0, 1);
            renderStatus();
        }
        refreshStatus(n && (n.kind === 'match' || n.kind === 'ended'));
        const name = n.data && n.data.name ? n.data.name : '';
        if (n && n.kind === 'match' && dbOn() && !matchActive && !onboardActive && (Date.now() - lastMatchShown.at > 8000)) {
            const hintId = n.data && (n.data.from_user || n.data.user_id || n.data.other_id || n.data.id);
            Supa.rpc('my_matches').then((list) => {
                const found = Array.isArray(list) && (
                    (hintId && list.find((m) => String(m.id) === String(hintId)))
                    || (name && list.find((m) => m.name === name))
                    || list[0]
                );
                if (found && !matchActive && !onboardActive) {
                    if (n.id != null) Supa.rpc('mark_notifications_read', { p_ids: [n.id] }).catch(() => {});
                    openMatchOverlay(found);
                } else if (step !== NOTIFS && step !== WAVES) {
                    TG.tap();
                    toast('Взаимно!' + (name ? ' Волна с ' + name : ' Началась волна'), {
                        type: 'event', icon: 'wave', priority: 2, ms: 4600,
                        onClick: () => openWaves()
                    });
                }
            }).catch(() => {
                if (step !== NOTIFS && step !== WAVES) {
                    TG.tap();
                    toast('Взаимно!' + (name ? ' Волна с ' + name : ' Началась волна'), {
                        type: 'event', icon: 'wave', priority: 2, ms: 4600,
                        onClick: () => openWaves()
                    });
                }
            });
        } else if (n && n.kind === 'like' && step !== NOTIFS) {
            TG.tap();
            toast('Вас лайкнули — посмотреть', {
                type: 'event', icon: 'heart', priority: 2, ms: 4600,
                onClick: () => { if (typeof Nav !== 'undefined') Nav.go('notifs'); }
            });
        } else if (n && n.kind === 'ended' && step !== WAVES) {
            TG.tap();
            toast('Волна' + (name ? ' с ' + name : '') + ' завершена · слот свободен', {
                type: 'event', icon: 'wave', priority: 2, ms: 4600,
                onClick: () => openWaves()
            });
        }
        if (step === WAVES) loadWaves(false, st.wavesTab);
        document.dispatchEvent(new CustomEvent('wave:notification', { detail: n }));
    }
    let rtHideTimer = null;
    function startRealtime() {
        clearTimeout(rtHideTimer);
        if (st.rtStarted || !dbOn() || document.visibilityState === 'hidden') return;
        if (document.documentElement.classList.contains('is-splashing') && window.__waveSplashDone && typeof window.__waveSplashDone.then === 'function') {
            window.__waveSplashDone.then(() => {
                if (!st.rtStarted && dbOn() && document.visibilityState !== 'hidden') startRealtime();
            });
            return;
        }
        st.rtStarted = true;
        Supa.subscribeNotifications(onNotification).then((on) => { if (!on) st.rtStarted = false; })
            .catch((e) => { st.rtStarted = false; console.error('Realtime error:', e); });
    }
    function stopRealtime() {
        clearTimeout(rtHideTimer);
        st.rtStarted = false;
        if (typeof Supa.unsubscribeNotifications === 'function') Supa.unsubscribeNotifications();
    }

    /* ---------- вход и привязка ---------- */
    function open() {
        const u = TG.user();
        if (dbOn() && u && u.username && !st.nameSent) {   // username нужен, чтобы после мэтча можно было написать
            st.nameSent = true;
            if (profile.tg_username !== u.username) {
                Supa.setUsername(u.username).catch(() => {});
            }
        }
        const prevIntent = st.intent;
        buildChips(); renderStatus(); syncBoostUI();
        requestAnimationFrame(() => requestAnimationFrame(syncChipsNav));
        if (prevIntent !== st.intent) { resetDeck(); return; }
        if (dbOn()) {
            if (typeof Supa.touchLastSeen === 'function') Supa.touchLastSeen();
            if (!lastStatusAt || Date.now() - lastStatusAt > 6000) refreshStatus();
            askNotifyPermission(); startRealtime();
        }
        if (!st.cur && !st.queue.length) {
            st.exhausted = false;
            loadQueue();
        } else {
            renderDeck({ skipIfSame: true, enter: false });
            if (!st.loading && window.__waveBoot && typeof window.__waveBoot.done === 'function') {
                window.__waveBoot.done();
            }
        }
    }
    function resetSession() {
        if (confirmResolver) resolveConfirm(false);
        closeFeedOnboard(true);
        hideToast();
        stopRealtime();
        offlineMatchChecked = false;
        lastStatusAt = 0;
        lastChipsSig = '';
        localBlocked = [];
        Object.assign(prefs, { ageMode: 'peer', sameCity: false, isHidden: false, onlyWithBio: false });
        st.queue = []; st.cur = null; st.intent = null; st.sameCity = false; st.lastZone = null;
        st.seenInCity = 0; st.autoExpandedFromCity = false; st.cityExhaustedAfterSwipe = false;
        st.loading = false; st.busy = false; st.exhausted = false; st.err = ''; st.gen++;
        st.nameSent = false; st.rtStarted = false;
        st.status = { used: 0, max: 3, incoming: 0, unread: 0, unread_events: 0 };
        st.newWaves = 0; st.matchesSynced = false; st.lastSyncedUsed = -1;
        st.wavesTab = 'active'; st.wavesData = { matches: [], incoming: [] };
        wavesLoadedOnce = false;
        lastWavesRenderKey = '';
        stopBoostTicker();
        boostWasActive = false;
        boostBusy = false;
        if ($('boostSheet')) { resetSheetState($('boostSheet')); $('boostSheet').hidden = true; }
        closePersonCard();
        seenWaves.clear();
        actedIds.clear();
        lastPassed = null;
        PulseTracker.reset();
        pendingPassReq = Promise.resolve();
        urlCache.clear();
        imgPreloads.clear();
        imgCache.clear();
        syncFeedActions();
        syncBoostUI();
    }
    function clearActed() {
        actedIds.clear();
        lastPassed = null;
        syncFeedActions();
    }
    function init() {
        initToastSwipe();
        initOnboardSwipe();
        if ($('feedOnboardNext')) $('feedOnboardNext').addEventListener('click', (e) => { e.stopPropagation(); goOnboardStep(onboardStep + 1); });
        if ($('feedOnboardBack')) $('feedOnboardBack').addEventListener('click', (e) => {
            e.stopPropagation();
            if (onboardMode === 'feature') {
                const cb = onboardBackCb;
                closeFeedOnboard(true);
                if (typeof cb === 'function') cb();
                return;
            }
            goOnboardStep(onboardStep - 1);
        });
        if ($('feedOnboardSkip')) $('feedOnboardSkip').addEventListener('click', (e) => { e.stopPropagation(); closeFeedOnboard(); });
        if ($('feedOnboard')) $('feedOnboard').addEventListener('click', (e) => {
            if (onboardActive && onboardMode === 'feature' && e.target === $('feedOnboard')) closeFeedOnboard();
        });
        window.addEventListener('resize', () => { if (onboardActive) positionOnboardStep(true); });
        if ($('feedActPass')) $('feedActPass').addEventListener('click', () => pass());
        if ($('feedActUndo')) $('feedActUndo').addEventListener('click', () => undoLastPass());
        if ($('feedActWave')) $('feedActWave').addEventListener('click', () => wave(null));
        if ($('feedNotifsBtn')) {
            $('feedNotifsBtn').addEventListener('click', () => {
                if (typeof Nav !== 'undefined' && Nav.openNotifs) Nav.openNotifs();
            });
        }
        if ($('feedBoostBtn')) {
            $('feedBoostBtn').addEventListener('click', openBoostSheet);
        }
        if ($('boostActionBtn')) $('boostActionBtn').addEventListener('click', onBoostAction);
        if ($('boostCloseBtn')) $('boostCloseBtn').addEventListener('click', () => { TG.tap(); closeBoostSheet(); });
        if ($('boostSheet')) {
            $('boostSheet').addEventListener('click', (e) => {
                if (e.target === $('boostSheet') && !$('boostSheet').classList.contains('is-closing')) closeBoostSheet();
            });
            initSheetSwipe($('boostSheet'), closeBoostSheet);
        }
        if ($('wavesTabs')) {
            $('wavesTabs').addEventListener('click', (e) => {
                const btn = e.target.closest('.waves-tab');
                if (!btn || !btn.dataset.tab) return;
                if (btn.dataset.tab === st.wavesTab) return;
                TG.pick();
                st.wavesTab = btn.dataset.tab;
                renderWaves();
            });
        }
        if ($('personPreviewCloseBtn')) $('personPreviewCloseBtn').addEventListener('click', () => { TG.tap(); closePersonCard(); });
        $('slots').addEventListener('click', explainSlots);
        $('sheetSend').addEventListener('click', () => { const t = $('sheetText').value.trim(); closeSheet(); wave(t); });
        $('sheetCancel').addEventListener('click', closeSheet);
        if ($('sheetText')) $('sheetText').addEventListener('input', () => syncTextareaScrollable($('sheetText')));
        if ($('waveSheet')) {
            $('waveSheet').addEventListener('click', (e) => { if (e.target === $('waveSheet') && !$('waveSheet').classList.contains('is-closing')) closeSheet(); });
            initSheetSwipe($('waveSheet'), closeSheet);
        }
        if ($('filterLookingChips')) $('filterLookingChips').addEventListener('click', (e) => {
            const c = e.target.closest('.chip');
            if (!c || !filterDraft) return;
            TG.pick();
            filterDraft.looking = c.dataset.value || 'any';
            renderFilterSheet();
        });
        if ($('filterAgeChips')) $('filterAgeChips').addEventListener('click', (e) => {
            const c = e.target.closest('.chip');
            if (!c || !filterDraft) return;
            TG.pick();
            filterDraft.ageMode = c.dataset.value || 'peer';
            renderFilterSheet();
        });
        if ($('filterGeoChips')) $('filterGeoChips').addEventListener('click', (e) => {
            const c = e.target.closest('.chip');
            if (!c || !filterDraft) return;
            TG.pick();
            filterDraft.sameCity = c.dataset.value === 'city';
            renderFilterSheet();
        });
        if ($('filterBioRow')) $('filterBioRow').addEventListener('click', () => {
            if (!filterDraft) return;
            TG.pick();
            filterDraft.onlyWithBio = !filterDraft.onlyWithBio;
            renderFilterSheet();
        });
        if ($('filterIncognitoRow')) $('filterIncognitoRow').addEventListener('click', () => {
            if (!filterDraft || !hasPremium()) return;
            if (!filterDraft.incognito && typeof isBoostActive === 'function' && isBoostActive()) {
                TG.fail();
                toast('Нельзя включить невидимку во время активного буста', { type: 'info', ms: 3400 });
                return;
            }
            TG.pick();
            filterDraft.incognito = !filterDraft.incognito;
            renderFilterSheet();
        });
        if ($('filterResetPassesBtn')) $('filterResetPassesBtn').addEventListener('click', async () => {
            if (!hasPremium()) return;
            const btn = $('filterResetPassesBtn');
            if (btn && btn.disabled) return;
            TG.tap();
            if (btn) btn.disabled = true;
            try {
                if (dbOn() && typeof Supa.resetPasses === 'function') {
                    await Supa.resetPasses();
                }
                clearActed();
                closeFilterSheet();
                onCityChanged();
                toast('Пропущенные анкеты возвращены в ленту', { type: 'ok' });
            } catch (err) {
                console.error('Filter reset passes error:', err);
                toast('Не удалось вернуть пропущенные анкеты', { type: 'error' });
            } finally {
                if (btn) btn.disabled = false;
            }
        });
        if ($('filterCityChangeBtn')) $('filterCityChangeBtn').addEventListener('click', () => {
            TG.tap();
            closeFilterSheet();
            if (typeof changeCityFromFeed === 'function') changeCityFromFeed();
            else show(4);
        });
        if ($('filterResetBtn')) $('filterResetBtn').addEventListener('click', () => {
            if (!filterDraft) return;
            TG.pick();
            filterDraft.sameCity = false;
            filterDraft.ageMode = 'peer';
            filterDraft.onlyWithBio = false;
            filterDraft.intent = null;
            renderFilterSheet();
        });
        if ($('filterApplyBtn')) $('filterApplyBtn').addEventListener('click', () => {
            TG.tap();
            applyFilterDraft();
        });
        if ($('filterSheet')) {
            $('filterSheet').addEventListener('click', (e) => {
                if (e.target === $('filterSheet') && !$('filterSheet').classList.contains('is-closing')) closeFilterSheet();
            });
            initSheetSwipe($('filterSheet'), closeFilterSheet);
        }
        if ($('personMenuCancel')) $('personMenuCancel').addEventListener('click', closePersonMenu);
        if ($('personMenuSheet')) {
            $('personMenuSheet').addEventListener('click', (e) => { if (e.target === $('personMenuSheet') && !$('personMenuSheet').classList.contains('is-closing')) closePersonMenu(); });
            initSheetSwipe($('personMenuSheet'), closePersonMenu);
        }
        if ($('personMenuReport')) $('personMenuReport').addEventListener('click', () => {
            const target = menuTarget;
            const fromWaves = menuFromWaves;
            closePersonMenu();
            if (target) openReportSheet(target, fromWaves);
        });
        if ($('personMenuBlock')) $('personMenuBlock').addEventListener('click', () => {
            const target = menuTarget;
            const fromWaves = menuFromWaves;
            closePersonMenu();
            if (target) blockPerson(target, fromWaves);
        });
        if ($('reportReasons')) $('reportReasons').addEventListener('click', (e) => {
            const b = e.target.closest('.report-reason');
            if (!b) return;
            TG.pick();
            reportReason = b.dataset.reason || 'other';
            $('reportReasons').querySelectorAll('.report-reason').forEach((x) => x.classList.toggle('selected', x === b));
        });
        if ($('reportComment')) $('reportComment').addEventListener('input', () => syncTextareaScrollable($('reportComment')));
        if ($('reportSendBtn')) $('reportSendBtn').addEventListener('click', submitReport);
        if ($('reportCancelBtn')) $('reportCancelBtn').addEventListener('click', closeReportSheet);
        if ($('reportSheet')) {
            $('reportSheet').addEventListener('click', (e) => { if (e.target === $('reportSheet') && !$('reportSheet').classList.contains('is-closing')) closeReportSheet(); });
            initSheetSwipe($('reportSheet'), closeReportSheet);
        }
        if ($('confirmOkBtn')) $('confirmOkBtn').addEventListener('click', () => { TG.tap(); resolveConfirm(true); });
        if ($('confirmCancelBtn')) $('confirmCancelBtn').addEventListener('click', () => { TG.pick(); resolveConfirm(false); });
        if ($('confirmSheet')) {
            $('confirmSheet').addEventListener('click', (e) => {
                if (e.target === $('confirmSheet') && !$('confirmSheet').classList.contains('is-closing')) {
                    TG.pick();
                    resolveConfirm(false);
                }
            });
            initSheetSwipe($('confirmSheet'), () => resolveConfirm(false));
        }
        if ($('matchWriteBtn')) $('matchWriteBtn').addEventListener('click', onMatchWriteClick);
        if ($('matchCloseBtn')) $('matchCloseBtn').addEventListener('click', () => { TG.tap(); closeMatchOverlay(); });
        if ($('matchBackdrop')) $('matchBackdrop').addEventListener('click', () => closeMatchOverlay());
        if ($('photoViewerClose')) $('photoViewerClose').addEventListener('click', closePhotoViewer);
        if ($('photoViewer')) {
            $('photoViewer').addEventListener('click', (e) => {
                if (e.target === $('photoViewer') || e.target === $('photoViewerStage')) closePhotoViewer();
            });
            document.addEventListener('keydown', (e) => {
                if ($('confirmSheet') && !$('confirmSheet').hidden) {
                    if (e.key === 'Escape') resolveConfirm(false);
                    return;
                }
                if ($('personPreviewModal') && !$('personPreviewModal').hidden) {
                    if (e.key === 'Escape') closePersonCard();
                    return;
                }
                if ($('filterSheet') && !$('filterSheet').hidden) {
                    if (e.key === 'Escape') closeFilterSheet();
                    return;
                }
                if ($('boostSheet') && !$('boostSheet').hidden) {
                    if (e.key === 'Escape') closeBoostSheet();
                    return;
                }
                if ($('waveSheet') && !$('waveSheet').hidden) {
                    if (e.key === 'Escape') closeSheet();
                    return;
                }
                if ($('personMenuSheet') && !$('personMenuSheet').hidden) {
                    if (e.key === 'Escape') closePersonMenu();
                    return;
                }
                if ($('reportSheet') && !$('reportSheet').hidden) {
                    if (e.key === 'Escape') closeReportSheet();
                    return;
                }
                if (matchActive) {
                    if (e.key === 'Escape') closeMatchOverlay();
                    return;
                }
                if (onboardActive) {
                    if (e.key === 'Escape') closeFeedOnboard();
                    else if (e.key === 'ArrowRight' || e.key === 'Enter') goOnboardStep(onboardStep + 1);
                    else if (e.key === 'ArrowLeft' && onboardStep > 0) goOnboardStep(onboardStep - 1);
                    return;
                }
                if ($('photoViewer') && !$('photoViewer').hidden) {
                    if (e.key === 'Escape') closePhotoViewer();
                    return;
                }
                if (e.key === 'Escape') {
                    closePhotoViewer();
                    return;
                }

                // Клавиатурные сокращения в ленте для ПК
                if (step !== FEED || e.ctrlKey || e.metaKey || e.altKey) return;
                const activeEl = document.activeElement;
                if (activeEl && activeEl.closest('input, textarea, select, [contenteditable]')) return;
                const hasBlockingOverlay = !!document.querySelector(
                    '.sheet:not([hidden]), .photo-viewer:not([hidden]), .match-overlay:not([hidden]), .crop-modal:not([hidden]), .prof-preview-modal:not([hidden]), .drawer.open'
                );
                if (hasBlockingOverlay) return;

                if (e.key === 'ArrowLeft') {
                    if (!st.cur || st.busy) return;
                    e.preventDefault();
                    pass();
                } else if (e.key === 'ArrowRight') {
                    if (!st.cur || st.busy) return;
                    e.preventDefault();
                    wave(null);
                } else if (e.code === 'KeyZ' || (e.key === 'Backspace' && !activeEl?.closest('button'))) {
                    if (!lastPassed || st.busy || st.loading) return;
                    e.preventDefault();
                    undoLastPass();
                } else if (e.code === 'KeyF') {
                    e.preventDefault();
                    openFilterSheet();
                } else if (e.key === 'ArrowUp' || (e.key === 'Enter' && (!activeEl || activeEl === document.body))) {
                    if (!st.cur || st.busy) return;
                    e.preventDefault();
                    openSheet('');
                }
            });
            initPhotoViewerDrag();
        }
        if ($('doneAvatar')) {
            $('doneAvatar').style.cursor = 'pointer';
            $('doneAvatar').addEventListener('click', () => {
                const src = $('doneAvatar').src;
                if (src && !$('doneAvatar').hidden) {
                    const cap = [profile.name ? (profile.age ? `${profile.name}, ${profile.age}` : profile.name) : '', profile.city || ''].filter(Boolean).join(' · ');
                    openPhotoViewer(src, cap, $('doneAvatar'));
                }
            });
        }
        $('feedChips').addEventListener('click', onChip);
        initChipsScroll();
        document.addEventListener('visibilitychange', () => {
            if (!dbOn() || !isComplete()) return;
            if (document.visibilityState === 'visible') {
                clearTimeout(rtHideTimer);
                startRealtime();
                if (typeof Supa.touchLastSeen === 'function') Supa.touchLastSeen();
                if (Date.now() - lastStatusAt > 8000) refreshStatus();
            } else {
                // Освобождаем Realtime-соединение, если приложение свернули больше чем на 10 сек
                clearTimeout(rtHideTimer);
                rtHideTimer = setTimeout(() => {
                    if (document.visibilityState === 'hidden') stopRealtime();
                }, 10000);
            }
        });
        window.addEventListener('pagehide', () => stopRealtime());
        setInterval(() => {
            if (!dbOn() || !isComplete() || document.visibilityState !== 'visible') return;
            if (typeof Supa.touchLastSeen === 'function') Supa.touchLastSeen();
            const rtOn = typeof Supa.isRealtimeConnected === 'function' && Supa.isRealtimeConnected();
            const pollGap = rtOn ? 120000 : 30000;
            if (Date.now() - lastStatusAt >= pollGap) refreshStatus();
        }, 30000);
    }
    function renderPreviewCard(card, p) {
        if (!card || !p) return;
        card.innerHTML = '';

        const photoEl = el('div', 'deck-photo');
        if (p.photo_url) {
            const im = new Image();
            im.src = p.photo_url;
            im.alt = p.name || '';
            photoEl.appendChild(im);
            photoEl.classList.add('is-tap-zoomable');
            photoEl.addEventListener('click', () => {
                const cap = [p.name ? (p.age ? `${p.name}, ${p.age}` : p.name) : '', p.city || ''].filter(Boolean).join(' · ');
                openPhotoViewer(p.photo_url, cap, photoEl);
            });
        } else {
            photoEl.textContent = (p.name || '?').slice(0, 1).toUpperCase();
        }
        card.appendChild(photoEl);

        const moreBtn = el('button', 'deck-more-btn');
        moreBtn.type = 'button';
        moreBtn.setAttribute('aria-label', 'Действия с анкетой (предпросмотр)');
        moreBtn.innerHTML = MORE_ICON_SVG;
        moreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            TG.pick();
            toast('Так другие смогут пожаловаться или скрыть анкету', 2400);
        });
        card.appendChild(moreBtn);

        const info = el('div', 'deck-info');
        const headRow = el('div', 'deck-head-row');
        const headMain = el('div', 'deck-head-main');
        headMain.append(
            makeNameEl('div', 'deck-name', `${p.name || 'Без имени'}${p.age ? ', ' + p.age : ''}`, !!p.is_premium, true),
            el('div', 'deck-city', p.city || '')
        );

        const msgBtn = el('button', 'deck-msg-btn');
        msgBtn.type = 'button';
        msgBtn.setAttribute('aria-label', 'Написать сообщение (предпросмотр)');
        msgBtn.innerHTML = MSG_ICON_SVG;
        msgBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            TG.pick();
            toast('Так вам смогут отправить первое сообщение вместе с лайком', 2600);
        });
        headRow.append(headMain, msgBtn);
        info.append(headRow, tagsOf({ intents: Array.isArray(p.intents) ? p.intents : [], shared: [] }));

        const bioText = (p.bio || '').trim();
        if (bioText) {
            const bioWrap = el('div', 'deck-bio-wrap');
            const bioEl = el('p', 'deck-bio', bioText);
            const bioToggle = el('button', 'deck-bio-toggle', 'Развернуть');
            bioToggle.type = 'button';
            bioToggle.hidden = true;
            const toggleBio = (e) => {
                e.stopPropagation();
                if (!bioEl.classList.contains('is-expandable')) return;
                TG.pick();
                const expanded = bioEl.classList.toggle('is-expanded');
                bioToggle.textContent = expanded ? 'Свернуть' : 'Развернуть';
                bioEl.setAttribute('aria-expanded', expanded ? 'true' : 'false');
            };
            bioEl.addEventListener('click', toggleBio);
            bioToggle.addEventListener('click', toggleBio);
            bioWrap.append(bioEl, bioToggle);
            info.appendChild(bioWrap);
            requestAnimationFrame(() => {
                if (!bioEl.isConnected) return;
                if (bioEl.scrollHeight > bioEl.clientHeight + 2) {
                    bioEl.classList.add('is-expandable');
                    bioEl.setAttribute('aria-expanded', 'false');
                    bioToggle.hidden = false;
                }
            });
        }

        const prompts = promptsFor({ id: 'self', name: p.name, intents: p.intents || [], shared: [] });
        if (prompts.length) {
            let promptIdx = 0;
            const h = el('div', 'hint');
            h.setAttribute('role', 'button');
            h.setAttribute('tabindex', '0');

            const body = el('div', 'hint-body');
            const top = el('div', 'hint-top');
            const labelEl = el('span', 'hint-label', 'Интерес');
            const topic = el('span', 'hint-topic', prompts[0].topic);
            top.append(labelEl, el('span', 'hint-dot', '·'), topic);

            const ask = el('div', 'hint-ask', prompts[0].text);
            body.append(top, ask);

            const actions = el('div', 'hint-actions');
            if (prompts.length > 1) {
                const nextBtn = el('button', 'hint-next');
                nextBtn.type = 'button';
                nextBtn.setAttribute('aria-label', 'Другой вопрос');
                nextBtn.innerHTML = HINT_NEXT_SVG;
                let spin = 0;
                nextBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    TG.pick();
                    promptIdx = (promptIdx + 1) % prompts.length;
                    const nextP = prompts[promptIdx];
                    spin += 180;
                    const svg = nextBtn.querySelector('svg');
                    if (svg) svg.style.transform = `rotate(${spin}deg)`;
                    ask.classList.add('is-swap');
                    setTimeout(() => {
                        topic.textContent = nextP.topic;
                        ask.textContent = nextP.text;
                        ask.classList.remove('is-swap');
                    }, 110);
                });
                actions.append(nextBtn, el('span', 'hint-sep'));
            }

            const sendCue = el('span', 'hint-send');
            sendCue.setAttribute('aria-hidden', 'true');
            sendCue.innerHTML = HINT_SEND_SVG;
            actions.appendChild(sendCue);

            h.append(body, actions);
            h.addEventListener('click', (e) => {
                e.stopPropagation();
                TG.pick();
                toast('По нажатию собеседник сможет сразу начать диалог с этого вопроса', 2600);
            });
            info.appendChild(h);
        }

        card.appendChild(info);
    }

    init();
    return { open, openWaves, openFilters: openFilterSheet, openBoost: openBoostSheet, toast, hideToast, confirm: openConfirmSheet, refreshStatus, onCityChanged, clearActed, setSearchPrefs, getSearchPrefs, unblockLocal, getLocalBlocked, resetSession, incomingCard, openPhotoViewer, openPersonCard, preloadPhotos, replayOnboard, showFeatureSpot, initSheetSwipe, syncSheetScrollable, resetSheetState, renderPreviewCard, syncPremiumUI, syncBoostUI, flushProfileViews: PulseTracker.flush };
})();

// Если лента уже показана при загрузке (вход в приложение с готовым профилем) — запускаем её
if ($('screen-feed').classList.contains('active')) Feed.open();