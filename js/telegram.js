/* Telegram WebApp bridge. Безопасно работает и в обычном браузере. */
const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;

const THEME_STORAGE_KEY = 'wave_theme';
const THEME_COLORS = {
    dark: '#0C061B',
    light: '#F6F4FA'
};

let currentTheme = 'dark';
try {
    if (localStorage.getItem(THEME_STORAGE_KEY) === 'light') currentTheme = 'light';
} catch (e) {}

function syncTelegramColors(mode) {
    const bg = THEME_COLORS[mode] || THEME_COLORS.dark;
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
    syncTelegramColors(currentTheme);
    return currentTheme;
}

if (tg) {
    tg.ready();
    tg.expand();

    // Открываем в полноэкранном режиме на мобильных (iOS/Android), в том числе
    // при запуске с inline-кнопки «Открыть Wave» и кнопки меню «Open» в чате бота.
    const platform = String(tg.platform || '').toLowerCase();
    const isMobileTg = platform === 'ios' || platform === 'android' || platform === 'android_x';
    if (isMobileTg && typeof tg.requestFullscreen === 'function' && !tg.isFullscreen) {
        try {
            if (!tg.isVersionAtLeast || tg.isVersionAtLeast('8.0')) {
                tg.requestFullscreen();
            }
        } catch (e) {}
    }

    if (tg.disableVerticalSwipes) tg.disableVerticalSwipes(); // чтобы свайп не закрывал приложение
}

// Применяем выбранную тему и синхронизируем цвета шапки и панелей Telegram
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