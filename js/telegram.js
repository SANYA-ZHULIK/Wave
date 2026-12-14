/* Telegram WebApp bridge. Безопасно работает как в Mini App, так и в обычном браузере. */
const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
const isMiniApp = !!(tg && tg.initData);
const isAndroid = /Android/i.test(navigator.userAgent || '');
const isIOS = /iPad|iPhone|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = !!(
    window.navigator.standalone === true
    || (window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches))
);
try {
    document.documentElement.classList.toggle('is-miniapp', isMiniApp);
    document.documentElement.classList.toggle('is-browser', !isMiniApp);
    document.documentElement.classList.toggle('is-android', isAndroid);
    document.documentElement.classList.toggle('is-ios', isIOS);
    document.documentElement.classList.toggle('is-standalone', isStandalone);
} catch (e) {}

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

if (tg && isMiniApp) {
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

const DEV_ADMIN_ID = 1117178124;
let webUser = null;
const backListeners = new Set();

function notifyBackState(fn) {
    try {
        document.documentElement.classList.toggle('has-web-back', !isMiniApp && !!fn);
    } catch (e) {}
    backListeners.forEach((cb) => {
        try { cb(!!fn); } catch (e) {}
    });
}

let iosViewportCycleTimer = 0;
let iosColdViewportCycled = false;
let lastViewportCycleAt = 0;
const viewportReadyWaiters = [];

function getIosStandaloneBottomGap() {
    if (!isIOS || !isStandalone || !window.screen) return 0;
    const sw = window.screen.width || 0;
    const sh = window.screen.height || 0;
    if (!sw || !sh) return 0;
    const isLandscape = window.innerWidth > window.innerHeight;
    const expectedW = isLandscape ? Math.max(sw, sh) : Math.min(sw, sh);
    const expectedH = isLandscape ? Math.min(sw, sh) : Math.max(sw, sh);
    const isFullScreenWidth = Math.abs(window.innerWidth - expectedW) <= 20;
    const ih = window.innerHeight || 0;
    const ch = (document.documentElement && document.documentElement.clientHeight) || 0;
    const measuredH = (ih > 0 && ch > 0) ? Math.min(ih, ch) : (ih || ch);
    if (!isFullScreenWidth || measuredH <= 0) return 0;
    const gap = expectedH - measuredH;
    return (gap > 4 && gap <= 180) ? gap : 0;
}

function hasIosStandaloneBottomGap() {
    return getIosStandaloneBottomGap() > 0;
}

function flushViewportWaiters() {
    while (viewportReadyWaiters.length) {
        const cb = viewportReadyWaiters.shift();
        try { cb(); } catch (e) {}
    }
}

function cycleIosViewportFit(onDone) {
    if (typeof onDone === 'function') viewportReadyWaiters.push(onDone);
    if (!isIOS || !isStandalone) {
        flushViewportWaiters();
        return;
    }
    const mv = document.querySelector('meta[name="viewport"]');
    if (!mv) {
        flushViewportWaiters();
        return;
    }
    if (iosViewportCycleTimer) return;

    lastViewportCycleAt = Date.now();
    const coverContent = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
    const containContent = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=contain';

    mv.setAttribute('content', containContent);
    try { void document.documentElement.offsetHeight; } catch (e) {}

    iosViewportCycleTimer = setTimeout(() => {
        mv.setAttribute('content', coverContent);
        try {
            if (window.scrollY || window.scrollX || document.documentElement.scrollTop) {
                window.scrollTo(0, 0);
            }
            void document.documentElement.offsetHeight;
        } catch (e) {}

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                iosViewportCycleTimer = 0;
                try { window.dispatchEvent(new Event('resize')); } catch (e) {}
                flushViewportWaiters();
            });
        });
    }, 85);
}

function syncViewportHeight(forceResetMeta = false) {
    if (!isIOS || !isStandalone) return;
    try {
        if (iosViewportCycleTimer) return;
        const hasGap = hasIosStandaloneBottomGap();
        const cooledDown = (Date.now() - lastViewportCycleAt) > 900;
        if (hasGap && cooledDown) {
            iosColdViewportCycled = true;
            cycleIosViewportFit();
        } else if (forceResetMeta && !iosColdViewportCycled && cooledDown) {
            iosColdViewportCycled = true;
            if (hasGap) cycleIosViewportFit();
        }
    } catch (e) {}
}

function ensureViewportReady(onReady) {
    const done = typeof onReady === 'function' ? onReady : () => {};
    if (!isIOS || !isStandalone) {
        done();
        return;
    }
    try {
        if (iosViewportCycleTimer) {
            let settled = false;
            const finish = () => {
                if (settled) return;
                settled = true;
                done();
            };
            viewportReadyWaiters.push(finish);
            setTimeout(finish, 420);
            return;
        }
        if (hasIosStandaloneBottomGap()) {
            iosColdViewportCycled = true;
            let settled = false;
            const finish = () => {
                if (settled) return;
                settled = true;
                done();
            };
            cycleIosViewportFit(finish);
            setTimeout(finish, 420);
            return;
        }
    } catch (e) {}
    done();
}

if (isIOS && isStandalone) {
    // Запускаем проверку после анимации открытия из Springboard, пока сплеш-экран ещё полностью непрозрачен
    setTimeout(() => {
        if (!iosColdViewportCycled) {
            iosColdViewportCycled = true;
            if (hasIosStandaloneBottomGap()) {
                cycleIosViewportFit(() => {
                    setTimeout(() => {
                        if (hasIosStandaloneBottomGap() && !iosViewportCycleTimer) {
                            cycleIosViewportFit();
                        }
                    }, 120);
                });
            }
        }
    }, 300);

    const checkOnResume = () => {
        if (document.visibilityState === 'hidden') return;
        setTimeout(() => {
            if (hasIosStandaloneBottomGap()) syncViewportHeight(true);
        }, 120);
    };
    window.addEventListener('pageshow', checkOnResume);
    document.addEventListener('visibilitychange', checkOnResume);
    window.addEventListener('orientationchange', () => {
        setTimeout(() => {
            if (hasIosStandaloneBottomGap()) syncViewportHeight(true);
        }, 220);
    }, { passive: true });
}

const TG = {
    isMiniApp: () => isMiniApp,
    isBrowser: () => !isMiniApp,
    isIOS: () => isIOS,
    isAndroid: () => isAndroid,
    isStandalone: () => isStandalone,
    syncViewportHeight,
    ensureViewportReady,
    setWebUser: (u) => {
        if (u && typeof u.id === 'number' && Number.isSafeInteger(u.id)) {
            webUser = {
                id: u.id,
                username: u.username ? String(u.username).replace(/^@/, '').trim() : '',
                first_name: u.first_name ? String(u.first_name).trim() : ''
            };
        } else {
            webUser = null;
        }
        return webUser;
    },
    user: () => (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) || webUser || null,
    isDevAdmin: () => {
        const u = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) || webUser || null;
        return !!(u && Number(u.id) === DEV_ADMIN_ID);
    },
    isFullscreen: () => !!(isMiniApp && tg && tg.isFullscreen),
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
    hapticsOn: () => haptics,
    setHaptics: (on) => {
        haptics = !!on;
        try { localStorage.setItem('wave_haptics', haptics ? '1' : '0'); } catch (e) {}
    },
    tap:  () => isMiniApp && haptics && tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('light'),
    pick: () => isMiniApp && haptics && tg && tg.HapticFeedback && tg.HapticFeedback.selectionChanged(),
    ok:   () => isMiniApp && haptics && tg && tg.HapticFeedback && tg.HapticFeedback.notificationOccurred('success'),
    fail: () => isMiniApp && haptics && tg && tg.HapticFeedback && tg.HapticFeedback.notificationOccurred('error'),
    onBackChange: (cb) => {
        if (typeof cb === 'function') backListeners.add(cb);
    },
    hasBack: () => !!TG._fn,
    triggerBack: () => {
        if (typeof TG._fn === 'function') TG._fn();
    },
    back: (fn) => {
        const nextFn = typeof fn === 'function' ? fn : null;
        if (isMiniApp && tg && tg.BackButton) {
            tg.BackButton.offClick(TG._fn);
            TG._fn = nextFn;
            if (nextFn) { tg.BackButton.onClick(nextFn); tg.BackButton.show(); }
            else tg.BackButton.hide();
        } else {
            TG._fn = nextFn;
        }
        notifyBackState(nextFn);
    },
    _fn: null
};