/* Telegram WebApp bridge. Безопасно работает и в обычном браузере. */
const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;

const THEME_STORAGE_KEY = 'wave_theme';
const PALETTE_STORAGE_KEY = 'wave_palette';
const PALETTES = [
    { id: 'wave',    label: 'Волна',   pair: 'Фиолет · Лайм',     darkBg: '#0C061B', lightBg: '#E6E1F2', accent: '#B5C680', sec: '#7C3AED' },
    { id: 'ocean',   label: 'Океан',   pair: 'Лазурь · Коралл',   darkBg: '#061523', lightBg: '#DCEAF4', accent: '#FF8B6A', sec: '#38BDF8' },
    { id: 'sunset',  label: 'Закат',   pair: 'Фуксия · Персик',   darkBg: '#18081C', lightBg: '#EEE0EA', accent: '#FFB36B', sec: '#E879F9' },
    { id: 'emerald', label: 'Изумруд', pair: 'Изумруд · Шампань', darkBg: '#061712', lightBg: '#DCEBE4', accent: '#F0C46C', sec: '#34D399' },
    { id: 'amber',   label: 'Янтарь',  pair: 'Кобальт · Янтарь',  darkBg: '#081126', lightBg: '#DFE6F4', accent: '#F6BE5C', sec: '#60A5FA' },
    { id: 'mono',    label: 'Графит',  pair: 'Графит · Циан',     darkBg: '#0D1015', lightBg: '#E2E5EB', accent: '#56DCF0', sec: '#94A3B8' }
];
const PALETTE_MAP = PALETTES.reduce((acc, p) => { acc[p.id] = p; return acc; }, {});

let currentTheme = 'dark';
let currentPalette = 'wave';
try {
    if (localStorage.getItem(THEME_STORAGE_KEY) === 'light') currentTheme = 'light';
    const savedPal = localStorage.getItem(PALETTE_STORAGE_KEY);
    if (savedPal && PALETTE_MAP[savedPal]) currentPalette = savedPal;
} catch (e) {}

function syncTelegramColors(mode, paletteId) {
    const pal = PALETTE_MAP[paletteId] || PALETTE_MAP.wave;
    const bg = mode === 'light' ? pal.lightBg : pal.darkBg;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', bg);
    const metaScheme = document.querySelector('meta[name="color-scheme"]');
    if (metaScheme) metaScheme.setAttribute('content', mode === 'light' ? 'light' : 'dark');
    if (!tg) return;
    if (tg.setBackgroundColor) {
        try { tg.setBackgroundColor(bg); } catch (e) {}
    }
    if (tg.setBottomBarColor) {
        try { tg.setBottomBarColor(bg); } catch (e) {}
    }
    if (tg.setHeaderColor) {
        try { tg.setHeaderColor(bg); } catch (e) { try { tg.setHeaderColor('bg_color'); } catch (err) {} }
    }
}

function applyTheme(mode) {
    currentTheme = mode === 'light' ? 'light' : 'dark';
    const root = document.documentElement;
    if (currentTheme === 'light') root.setAttribute('data-theme', 'light');
    else root.removeAttribute('data-theme');
    syncTelegramColors(currentTheme, currentPalette);
    return currentTheme;
}

function applyPalette(paletteId) {
    currentPalette = PALETTE_MAP[paletteId] ? paletteId : 'wave';
    const root = document.documentElement;
    if (currentPalette === 'wave') root.removeAttribute('data-palette');
    else root.setAttribute('data-palette', currentPalette);
    syncTelegramColors(currentTheme, currentPalette);
    return currentPalette;
}

if (tg) {
    try { tg.ready(); } catch (e) {}
    try { tg.expand(); } catch (e) {}

    // Открываем в полноэкранном режиме на мобильных (iOS/Android), в том числе
    // при запуске с кнопки «ОТКРЫТЬ» в списке чатов, inline-кнопки и кнопки меню.
    const platform = String(tg.platform || '').toLowerCase();
    const isMobileTg = platform === 'ios' || platform === 'android' || platform === 'android_x';
    if (isMobileTg && typeof tg.requestFullscreen === 'function' && !tg.isFullscreen) {
        try {
            if (!tg.isVersionAtLeast || tg.isVersionAtLeast('8.0')) {
                tg.requestFullscreen();
            }
        } catch (e) {}
    }

    if (tg.disableVerticalSwipes) {
        try { tg.disableVerticalSwipes(); } catch (e) {} // чтобы свайп не закрывал приложение
    }
}

// Применяем выбранную тему и палитру, синхронизируем цвета шапки и панелей Telegram
applyPalette(currentPalette);
applyTheme(currentTheme);

let safeTopPx = 0;
let safeBottomPx = 0;

function syncSafeAreas() {
    if (!tg) return;
    const root = document.documentElement;
    const sa = tg.safeAreaInset || {};
    const csa = tg.contentSafeAreaInset || {};
    const isFs = !!tg.isFullscreen;

    const saTop = Math.max(0, Number(sa.top) || 0);
    const saBottom = Math.max(0, Number(sa.bottom) || 0);
    const saLeft = Math.max(0, Number(sa.left) || 0);
    const saRight = Math.max(0, Number(sa.right) || 0);

    let csaTop = Math.max(0, Number(csa.top) || 0);
    const csaBottom = Math.max(0, Number(csa.bottom) || 0);
    const csaLeft = Math.max(0, Number(csa.left) || 0);
    const csaRight = Math.max(0, Number(csa.right) || 0);

    // Если Telegram уже в полноэкранном режиме, но contentSafeAreaInset ещё не пришёл — даём запас под системные кнопки
    if (isFs && csaTop === 0) csaTop = 46;

    const prevTop = safeTopPx;
    const prevBottom = safeBottomPx;
    safeTopPx = saTop + csaTop;
    safeBottomPx = saBottom + csaBottom;

    root.classList.toggle('is-fullscreen', isFs);
    root.style.setProperty('--safe-top', `calc(max(env(safe-area-inset-top, 0px), ${saTop}px) + ${csaTop}px)`);
    root.style.setProperty('--safe-bottom', `calc(max(env(safe-area-inset-bottom, 0px), ${saBottom}px) + ${csaBottom}px)`);
    root.style.setProperty('--safe-left', `calc(max(env(safe-area-inset-left, 0px), ${saLeft}px) + ${csaLeft}px)`);
    root.style.setProperty('--safe-right', `calc(max(env(safe-area-inset-right, 0px), ${saRight}px) + ${csaRight}px)`);

    if (prevTop !== safeTopPx || prevBottom !== safeBottomPx) {
        try { window.dispatchEvent(new Event('resize')); } catch (e) {}
    }
}

if (tg) {
    syncSafeAreas();
    setTimeout(syncSafeAreas, 150);
    setTimeout(syncSafeAreas, 450);
    if (typeof tg.onEvent === 'function') {
        const onFsChanged = () => {
            syncSafeAreas();
            setTimeout(syncSafeAreas, 120);
        };
        tg.onEvent('safeAreaChanged', syncSafeAreas);
        tg.onEvent('contentSafeAreaChanged', syncSafeAreas);
        tg.onEvent('fullscreenChanged', onFsChanged);
        tg.onEvent('viewportChanged', syncSafeAreas);
    }
}

let haptics = true;
try { haptics = localStorage.getItem('wave_haptics') !== '0'; } catch (e) {}

const DEV_NY_STORAGE_KEY = 'wave_dev_newyear';
function resolveNewYearFlag() {
    let on = typeof window !== 'undefined' && window.WAVE_NEW_YEAR !== false && !!window.WAVE_NEW_YEAR;
    try {
        const q = new URLSearchParams(window.location.search).get('ny');
        if (q === '1' || q === 'true') return true;
        if (q === '0' || q === 'false') return false;
        if (localStorage.getItem('wave_debug') === '1') {
            const ov = localStorage.getItem(DEV_NY_STORAGE_KEY);
            if (ov === '1') return true;
            if (ov === '0') return false;
        }
    } catch (e) {}
    return on;
}

let newYearActive = resolveNewYearFlag();

const Snowfall = (() => {
    let rafId = 0;
    let running = false;
    let canvas = null;
    let ctx = null;
    let flakes = [];
    let width = 0;
    let height = 0;
    let lastTs = 0;
    let bound = false;

    const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function createFlake(randomY) {
        const isStar = Math.random() < 0.24;
        return {
            x: Math.random() * (width || 390),
            y: randomY ? Math.random() * (height || 844) : -12 - Math.random() * 40,
            r: isStar ? (2.6 + Math.random() * 2.1) : (1.0 + Math.random() * 1.9),
            vy: isStar ? (16 + Math.random() * 16) : (20 + Math.random() * 26),
            vx: (Math.random() - 0.5) * 10,
            phase: Math.random() * Math.PI * 2,
            sway: 6 + Math.random() * 10,
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 0.65,
            alpha: isStar ? (0.34 + Math.random() * 0.34) : (0.22 + Math.random() * 0.42),
            star: isStar,
            warm: Math.random() < 0.16
        };
    }

    function resize() {
        if (!canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth || 390;
        height = window.innerHeight || 844;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const target = width < 480 ? 34 : 48;
        if (!flakes.length) {
            for (let i = 0; i < target; i++) flakes.push(createFlake(true));
        } else if (flakes.length < target) {
            while (flakes.length < target) flakes.push(createFlake(true));
        } else if (flakes.length > target) {
            flakes.length = target;
        }
    }

    function drawCrystal(x, y, r, rot, color) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
            const a = (Math.PI / 3) * i;
            const dx = Math.cos(a) * r;
            const dy = Math.sin(a) * r;
            ctx.moveTo(-dx, -dy);
            ctx.lineTo(dx, dy);
        }
        ctx.stroke();
        ctx.restore();
    }

    function tick(ts) {
        if (!running || !ctx) return;
        const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
        lastTs = ts;
        ctx.clearRect(0, 0, width, height);

        const isLight = currentTheme === 'light';
        for (let i = 0; i < flakes.length; i++) {
            const f = flakes[i];
            f.phase += dt * 0.9;
            f.y += f.vy * dt;
            f.x += (f.vx + Math.sin(f.phase) * f.sway) * dt;
            f.rot += f.vrot * dt;

            if (f.y > height + 16) {
                flakes[i] = createFlake(false);
                continue;
            }
            if (f.x < -16) f.x = width + 14;
            else if (f.x > width + 16) f.x = -14;

            const a = isLight ? Math.min(0.65, f.alpha * 0.85) : f.alpha;
            const color = isLight
                ? (f.warm ? `rgba(176, 128, 36, ${(a * 0.65).toFixed(2)})` : `rgba(88, 114, 154, ${(a * 0.72).toFixed(2)})`)
                : (f.warm ? `rgba(253, 230, 138, ${(a * 0.82).toFixed(2)})` : `rgba(244, 248, 255, ${a.toFixed(2)})`);

            if (f.star) {
                drawCrystal(f.x, f.y, f.r, f.rot, color);
            } else {
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        rafId = requestAnimationFrame(tick);
    }

    function stop() {
        running = false;
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
        lastTs = 0;
        if (ctx && width && height) ctx.clearRect(0, 0, width, height);
    }

    function start() {
        if (!newYearActive || reducedMotion() || document.visibilityState === 'hidden') {
            stop();
            return;
        }
        if (!canvas) {
            canvas = document.getElementById('nySnow');
            if (!canvas) return;
            ctx = canvas.getContext('2d');
            if (!ctx) return;
        }
        if (!bound) {
            bound = true;
            window.addEventListener('resize', resize, { passive: true });
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'hidden') stop();
                else if (newYearActive) start();
            });
        }
        resize();
        if (running) return;
        running = true;
        lastTs = 0;
        rafId = requestAnimationFrame(tick);
    }

    return { start, stop };
})();

function applyNewYear(on) {
    newYearActive = !!on;
    const root = document.documentElement;
    if (newYearActive) {
        root.setAttribute('data-season', 'newyear');
        Snowfall.start();
    } else {
        root.removeAttribute('data-season');
        Snowfall.stop();
    }
    return newYearActive;
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => applyNewYear(newYearActive), { once: true });
} else {
    applyNewYear(newYearActive);
}

const TG = {
    user: () => (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) || null,
    isFullscreen: () => !!(tg && tg.isFullscreen),
    safeTop: () => safeTopPx,
    safeBottom: () => safeBottomPx,
    syncSafeAreas,
    theme: () => currentTheme,
    setTheme: (mode) => {
        const next = applyTheme(mode);
        try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch (e) {}
        return next;
    },
    palettes: () => PALETTES,
    palette: () => currentPalette,
    setPalette: (paletteId) => {
        const next = applyPalette(paletteId);
        try { localStorage.setItem(PALETTE_STORAGE_KEY, next); } catch (e) {}
        return next;
    },
    isNewYear: () => newYearActive,
    setNewYearDev: (on) => {
        try {
            if (on === null || on === undefined) localStorage.removeItem(DEV_NY_STORAGE_KEY);
            else localStorage.setItem(DEV_NY_STORAGE_KEY, on ? '1' : '0');
        } catch (e) {}
        return applyNewYear(on === null || on === undefined ? resolveNewYearFlag() : !!on);
    },
    syncNewYear: () => applyNewYear(resolveNewYearFlag()),
    hapticsOn: () => haptics,
    setHaptics: (on) => {
        haptics = !!on;
        try { localStorage.setItem('wave_haptics', haptics ? '1' : '0'); } catch (e) {}
    },
    tap:  () => haptics && tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('light'),
    pick: () => haptics && tg && tg.HapticFeedback && tg.HapticFeedback.selectionChanged(),
    ok:   () => haptics && tg && tg.HapticFeedback && tg.HapticFeedback.notificationOccurred('success'),
    fail: () => haptics && tg && tg.HapticFeedback && tg.HapticFeedback.notificationOccurred('error'),
    back: (fn) => {
        if (!tg || !tg.BackButton) return;
        tg.BackButton.offClick(TG._fn);
        TG._fn = fn;
        if (fn) { tg.BackButton.onClick(fn); tg.BackButton.show(); }
        else tg.BackButton.hide();
    },
    _fn: null
};