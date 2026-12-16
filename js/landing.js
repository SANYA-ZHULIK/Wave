/* =========================================
   WAVE — лендинг + регистрация
========================================= */
// Отладка (технический статус облака и тексты ошибок на экране).
// Доступна только владельцу (TG.isDevAdmin).
const canUseDebug = () => typeof TG !== 'undefined' && typeof TG.isDevAdmin === 'function' && TG.isDevAdmin();
let DEBUG = false;
try {
    if (canUseDebug()) {
        DEBUG = localStorage.getItem('wave_debug') === '1';
    } else {
        localStorage.removeItem('wave_debug');
    }
} catch (e) {}

const STORAGE_KEY = 'wave_profile';
const STEPS = ['landing', 'screen-name', 'screen-age', 'screen-gender', 'screen-city',
               'screen-intents', 'screen-photo', 'screen-bio', 'screen-done', 'screen-feed',
               'screen-waves', 'screen-notifs', 'screen-about', 'screen-rules', 'screen-settings', 'screen-premium', 'screen-streak'];
const FORM_STEPS = 7, DONE = 8, FEED = 9, WAVES = 10, NOTIFS = 11, ABOUT = 12, RULES = 13, SETTINGS = 14, PREMIUM = 15, STREAK = 16, MAX_INTENTS = 5;

const INTENTS = {
    relationship: 'Отношения', friendship: 'Дружба', chat: 'Общение',
    gaming: 'Напарник для игр', party: 'Тусовки', drives: 'Ночные покатушки', sport: 'Спорт',
    travel: 'Путешествия', events: 'Мероприятия', hobby: 'Хобби'
};

const profile = { name: '', age: 22, gender: '', looking: '', city: '', intents: [], photo_url: '', photo_path: '', bio: '', tg_username: '', premium_until: null, is_incognito: false };
let step = 0;
let cityReturnStep = null; // Куда вернуть после быстрой смены города (FEED или SETTINGS)

const PREMIUM_STAR_SVG = `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.2l1.65 4.15L14 7l-4.35 1.65L8 12.8l-1.65-4.15L2 7l4.35-1.65L8 1.2z"/></svg>`;

function isPremium() {
    if (!profile.premium_until) return false;
    const t = new Date(profile.premium_until).getTime();
    return Number.isFinite(t) && t > Date.now();
}

function isPremiumPalette(paletteId) {
    const list = (typeof TG !== 'undefined' && typeof TG.palettes === 'function') ? TG.palettes() : [];
    const found = list.find((p) => p.id === paletteId);
    return !!(found && found.premium);
}

function createPremiumBadge(compact = false) {
    const b = document.createElement('span');
    b.className = 'prem-badge' + (compact ? ' is-compact' : '');
    b.setAttribute('aria-label', 'Wave Premium');
    b.title = 'Wave Premium';
    b.innerHTML = PREMIUM_STAR_SVG;
    if (!compact) {
        const lbl = document.createElement('span');
        lbl.textContent = 'Premium';
        b.appendChild(lbl);
    }
    return b;
}

function enforcePaletteAccess() {
    if (typeof TG === 'undefined' || typeof TG.palette !== 'function' || typeof TG.setPalette !== 'function') return;
    if (!isPremium() && isPremiumPalette(TG.palette())) {
        TG.setPalette('wave');
    }
}

function syncPremiumUI() {
    const active = isPremium();
    try { document.documentElement.classList.toggle('is-premium', active); } catch (e) {}
    enforcePaletteAccess();
    const badge = $('donePremiumBadge');
    if (badge) badge.hidden = !active;
    if (typeof Nav !== 'undefined' && typeof Nav.syncPremiumUI === 'function') Nav.syncPremiumUI();
    if (typeof Feed !== 'undefined' && typeof Feed.syncPremiumUI === 'function') Feed.syncPremiumUI();
    if (typeof streakState !== 'undefined' && streakState.data) {
        renderStreakUI(streakState.data);
    }
}

function syncPremiumFromStatus(status) {
    if (!status || typeof status !== 'object') return;
    if ('streak_count' in status && !streakState.data) {
        const sc = Math.max(0, Number(status.streak_count) || 0);
        renderStreakIndicators(sc, sc > 0, false, false);
    }
    if (!('is_premium' in status)) return;
    const nextUntil = status.is_premium && status.premium_until ? status.premium_until : null;
    const nextIncog = !!(status.is_premium && status.is_incognito);
    const changed = profile.premium_until !== nextUntil || !!profile.is_incognito !== nextIncog;
    profile.premium_until = nextUntil;
    profile.is_incognito = nextIncog;
    if (changed) {
        saveProfile();
        lastDoneSig = '';
        syncPremiumUI();
    }
}

const $ = (id) => document.getElementById(id);
const dbOn = () => typeof Supa !== 'undefined' && Supa.enabled();
const isBrowserMode = () => typeof TG !== 'undefined' && typeof TG.isBrowser === 'function' && TG.isBrowser();

const WAVE_LOADER_SVG = `
<svg viewBox="0 0 260 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
        <linearGradient id="wlGradMain" x1="26" y1="60" x2="234" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--sec)" stop-opacity="0" />
            <stop offset="22%" style="stop-color: var(--sec-bright)" />
            <stop offset="60%" style="stop-color: var(--accent-glow)" />
            <stop offset="84%" style="stop-color: var(--accent)" />
            <stop offset="100%" style="stop-color: var(--accent)" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="wlGradSub" x1="30" y1="64" x2="230" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--accent)" stop-opacity="0" />
            <stop offset="28%" style="stop-color: var(--accent)" stop-opacity="0.6" />
            <stop offset="72%" style="stop-color: var(--sec)" stop-opacity="0.7" />
            <stop offset="100%" style="stop-color: var(--sec)" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="wlGradDeep" x1="40" y1="60" x2="220" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style="stop-color: var(--sec)" stop-opacity="0" />
            <stop offset="50%" style="stop-color: var(--sec-soft)" stop-opacity="0.4" />
            <stop offset="100%" style="stop-color: var(--accent)" stop-opacity="0" />
        </linearGradient>
    </defs>
    <path class="wl-path wl-deep" d="M36 63 C 72 83, 106 37, 134 60 C 162 83, 194 41, 224 59"
          stroke="url(#wlGradDeep)" stroke-width="1.6" stroke-linecap="round" />
    <path class="wl-path wl-sub" d="M32 67 C 68 39, 102 83, 132 59 C 162 35, 196 79, 228 53"
          stroke="url(#wlGradSub)" stroke-width="2.2" stroke-linecap="round" />
    <path class="wl-path wl-main-glow" d="M28 59 C 64 31, 96 87, 128 59 C 160 31, 192 85, 228 57"
          stroke="url(#wlGradMain)" stroke-width="10" stroke-opacity="0.22" stroke-linecap="round" />
    <path class="wl-path wl-main" d="M28 59 C 64 31, 96 87, 128 59 C 160 31, 192 85, 228 57"
          stroke="url(#wlGradMain)" stroke-width="3.6" stroke-linecap="round" />
    <circle class="wl-dot wl-dot-1" cx="72" cy="43" r="2.2" style="fill: var(--sec-soft)" />
    <circle class="wl-dot wl-dot-2" cx="130" cy="59" r="2.6" style="fill: var(--accent-glow)" />
    <circle class="wl-dot wl-dot-3" cx="186" cy="45" r="2.2" style="fill: var(--accent)" />
    <circle class="wl-dot wl-dot-4" cx="158" cy="75" r="1.8" style="fill: var(--accent-hi)" />
</svg>`;

let waveLoaderUid = 0;
function waveLoader(text, sub) {
    const uid = ++waveLoaderUid;
    const wrap = document.createElement('div');
    wrap.className = 'wave-loader';
    const art = document.createElement('div');
    art.className = 'wave-loader-art';
    art.innerHTML = WAVE_LOADER_SVG.replace(/\b(wlGradMain|wlGradSub|wlGradDeep)\b/g, (_, id) => `${id}_${uid}`);
    wrap.appendChild(art);
    if (text) {
        const lbl = document.createElement('div');
        lbl.className = 'wave-loader-text';
        lbl.textContent = text;
        wrap.appendChild(lbl);
    }
    if (sub) {
        const s = document.createElement('div');
        s.className = 'wave-loader-sub';
        s.textContent = sub;
        wrap.appendChild(s);
    }
    return wrap;
}

/* ---------- отладочный статус (виден только при DEBUG = true) ---------- */
function setSync(ok, err) {
    const el = $('syncStatus');
    if (!el) return;
    if (!DEBUG) { el.textContent = ''; return; }
    const len = (window.Telegram && Telegram.WebApp && Telegram.WebApp.initData || '').length;
    el.textContent = (ok ? '☁ Профиль сохранён в облаке'
        : err ? 'Ошибка облака: ' + err
        : (typeof Supa === 'undefined' ? 'Файл js/supabase.js не загружен'
        : dbOn() ? 'Связь с облаком…' : 'Нет данных Telegram — открыто не как Mini App')) + ' · v7 · initData ' + len;
}

/* ---------- локальное хранилище ---------- */
function saveProfile() {
    // Временную (подписанную) ссылку локально не храним — она протухает; храним только путь
    const copy = { ...profile };
    if (copy.photo_url && !copy.photo_url.startsWith('data:')) copy.photo_url = '';
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(copy)); } catch (e) {}
}
function loadProfile() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (e) { return null; } }
const isComplete = () => !!(profile.name && profile.gender && profile.looking && profile.city && profile.intents.length && (profile.photo_url || profile.photo_path));

/* ---------- навигация ---------- */
function buildDots() {
    document.querySelectorAll('.auth-screen').forEach((el) => {
        const box = el.querySelector('.auth-progress');
        if (!box) return;
        const i = STEPS.indexOf(el.id);
        box.innerHTML = '';
        for (let k = 1; k <= FORM_STEPS; k++) {
            const d = document.createElement('span');
            d.className = 'auth-dot' + (k === i ? ' active' : k < i ? ' done' : '');
            box.appendChild(d);
        }
    });
}

// Куда ведёт кнопка «Назад» Telegram. Главная — лента анкет (FEED), у неё кнопки «Назад» нет.
function backTarget(n) {
    if (n === 4 && cityReturnStep) return cityReturnStep;
    if (n === 1) return isComplete() ? DONE : 0;
    if (n > 1 && n < DONE) return n - 1;
    if (n === DONE || n === WAVES || n === NOTIFS || n === ABOUT || n === RULES || n === SETTINGS || n === PREMIUM || n === STREAK) return isComplete() ? FEED : 0;
    return null;
}
function syncWebBackBtn(hasBack = (typeof TG !== 'undefined' && TG.hasBack ? TG.hasBack() : false)) {
    const btn = $('webBackBtn');
    if (!btn) return;
    const cropOpen = typeof cropState !== 'undefined' && !!cropState.active;
    const authOpen = $('browserAuthModal') && !$('browserAuthModal').hidden;
    const visible = isBrowserMode() && !!hasBack && step > 0 && step < DONE && !cropOpen && !authOpen;
    btn.hidden = !visible;
}
function applyBack() {
    const t = backTarget(step);
    TG.back(t === null || step === 0 ? null : () => show(t));
    syncWebBackBtn();
}

function syncAuthVisibility() {
    const startBtn = $('startButton');
    const footnote = $('landingFootnote');
    const browserLoggedOut = isBrowserMode() && !dbOn();
    if (startBtn) {
        startBtn.textContent = browserLoggedOut ? 'Войти через Telegram' : 'Создать анкету';
    }
    if (footnote) {
        footnote.textContent = isBrowserMode() ? 'Работает в Telegram и браузере · 18+' : 'Бесплатно в Telegram · 18+';
    }
    try { document.dispatchEvent(new CustomEvent('wave:auth-changed')); } catch (e) {}
}

function resetBrowserViewport(forceMetaNudge = false) {
    if (!isBrowserMode()) return;
    try {
        if (forceMetaNudge && typeof TG !== 'undefined' && typeof TG.syncViewportHeight === 'function') {
            TG.syncViewportHeight(true);
        }
        if (window.scrollY || window.scrollX) {
            window.scrollTo(0, 0);
        }
    } catch (e) {}
}

function show(n) {
    const prev = step;
    if (n !== prev && typeof Feed !== 'undefined' && Feed.hideToast) Feed.hideToast();
    if (n !== prev && document.activeElement && typeof document.activeElement.blur === 'function') {
        if (document.activeElement.matches && document.activeElement.matches('input, textarea, select')) {
            document.activeElement.blur();
        }
    }
    if (n !== 4 && cityReturnStep) {
        cityReturnStep = null;
        const prog = $('screen-city').querySelector('.auth-progress');
        if (prog) prog.hidden = false;
        $('cityNext').textContent = 'Далее';
    }

    const prevStep = step;
    step = n;
    if (prevStep === FEED && n !== FEED && typeof Feed !== 'undefined' && Feed.flushProfileViews) {
        Feed.flushProfileViews();
    }
    const authedApp = n >= DONE && isComplete();
    document.body.classList.toggle('in-app', authedApp);
    document.body.classList.toggle('guest-info', !authedApp && (n === ABOUT || n === RULES));
    if (n === 0) {
        resetProfilePulse();
        resetProfileStreak();
        document.body.classList.remove('has-screen');
        STEPS.slice(1).forEach((id) => {
            const node = $(id);
            if (node) node.classList.remove('active');
        });
        syncAuthVisibility();
    } else {
        document.body.classList.add('has-screen');
        STEPS.slice(1).forEach((id, i) => {
            const node = $(id);
            if (node) node.classList.toggle('active', i + 1 === n);
        });
    }
    applyBack();
    if (isBrowserMode() && (window.scrollY || window.scrollX)) {
        resetBrowserViewport(false);
    }
    if (n === 1) setTimeout(() => $('nameInput').focus(), 450);
    if (n === 4) ensureCitiesLoaded();
    if (n === DONE) { renderDone(); loadProfilePulse(); }
    if (n === STREAK) { renderStreakUI(); loadProfileStreak(true); if ($('streakBody')) $('streakBody').scrollTop = 0; }
    if (n === PREMIUM && typeof Nav !== 'undefined' && typeof Nav.renderPremium === 'function') Nav.renderPremium();
    if (n === FEED && typeof Feed !== 'undefined') { Feed.open(); loadProfileStreak(); }
}

// Быстрый переход к смене города из ленты или настроек
function changeCityFromFeed(returnTo = FEED) {
    cityReturnStep = returnTo;
    const prog = $('screen-city').querySelector('.auth-progress');
    if (prog) prog.hidden = true;
    $('cityNext').textContent = 'Сохранить';
    $('cityInput').value = profile.city || '';
    clearErr('cityError');
    ensureCitiesLoaded();
    renderCities();
    show(4);
    setTimeout(() => $('cityInput').focus(), 350);
}

// Куда вести человека с уже сохранённым профилем
function route() {
    if (isComplete()) { renderDone(); show(FEED); }
    else show(!profile.city ? 4 : !profile.intents.length ? 5 : 6);
}

function fail(input, errEl, msg) {
    if (input) {
        input.classList.add('error');
        input.addEventListener('input', () => input.classList.remove('error'), { once: true });
    }
    errEl.textContent = msg;
    TG.fail();
}
const clearErr = (id) => { $(id).textContent = ''; };

/* ---------- 1. имя ---------- */
function submitName() {
    const input = $('nameInput');
    const name = input.value.trim().replace(/\s+/g, ' ');
    clearErr('nameError');
    if (name.length < 2)  return fail(input, $('nameError'), 'Введите имя — минимум 2 символа');
    if (name.length > 20) return fail(input, $('nameError'), 'Имя слишком длинное — максимум 20 символов');
    profile.name = name; TG.tap(); show(2);
}

/* ---------- 2. возраст (колесо как в iPhone) ---------- */
const AGE_MIN = 18, AGE_MAX = 99, ITEM_H = 44;
let lastWheelIdx = -1;

function paintWheel(age) {
    const items = $('ageList').children;
    const nextIdx = age - AGE_MIN;
    if (lastWheelIdx >= 0 && lastWheelIdx !== nextIdx && items[lastWheelIdx]) {
        items[lastWheelIdx].classList.remove('selected');
    }
    if (items[nextIdx]) items[nextIdx].classList.add('selected');
    lastWheelIdx = nextIdx;
}
function setWheel(age) {
    profile.age = age;
    $('ageList').scrollTop = (age - AGE_MIN) * ITEM_H;
    paintWheel(age);
}
function buildAgeWheel() {
    const list = $('ageList');
    let html = '';
    for (let a = AGE_MIN; a <= AGE_MAX; a++) html += `<div class="wheel-item">${a}</div>`;
    list.innerHTML = html;
    list.addEventListener('scroll', () => {
        const idx = Math.min(AGE_MAX - AGE_MIN, Math.max(0, Math.round(list.scrollTop / ITEM_H)));
        const age = AGE_MIN + idx;
        if (age !== profile.age) { profile.age = age; paintWheel(age); TG.pick(); }
    }, { passive: true });
    list.addEventListener('click', (e) => {
        const i = Array.prototype.indexOf.call(list.children, e.target.closest('.wheel-item'));
        if (i >= 0) list.scrollTo({ top: i * ITEM_H, behavior: 'smooth' });
    });
    setWheel(profile.age);
}

/* ---------- 3. пол ---------- */
function bindChips(groupId, key) {
    $(groupId).addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        profile[key] = chip.dataset.value;
        $(groupId).querySelectorAll('.chip').forEach((c) => c.classList.toggle('selected', c === chip));
        TG.pick();
    });
}
function submitGender() {
    if (!profile.gender || !profile.looking) return fail(null, $('genderError'), 'Выберите оба варианта, чтобы продолжить');
    clearErr('genderError'); TG.tap(); show(4);
}

/* ---------- 4. город (единый справочник из базы, таблица cities) ---------- */
let citiesFailed = false;
let cityList = [];                                                     // [{ name, region, population, _k }]
let citiesLoadPromise = null;
const cityKey = (s) => (s || '').trim().toLowerCase().replace(/ё/g, 'е');   // так же, как _city_key в базе
const findCity = (s) => {
    const k = cityKey(s);
    return cityList.find((c) => (c._k || cityKey(c.name)) === k);
};
function prepareCityList(list) {
    if (!Array.isArray(list)) return [];
    for (let i = 0; i < list.length; i++) {
        if (list[i] && !list[i]._k) list[i]._k = cityKey(list[i].name);
    }
    return list;
}

const CITIES_CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
async function loadCities() {
    let cacheFresh = false;
    try {
        const cached = JSON.parse(localStorage.getItem('wave_cities'));
        const cachedTs = Number(localStorage.getItem('wave_cities_ts') || 0);
        if (cached && cached.length) {
            cityList = prepareCityList(cached);
            cacheFresh = cachedTs > 0 && (Date.now() - cachedTs) < CITIES_CACHE_TTL;
        }
    } catch (e) {}
    if (step === 4) renderCities();
    if (cacheFresh) {
        validateCity();
        return;
    }
    try {
        const fresh = await Supa.cities();
        if (fresh.length) {
            cityList = prepareCityList(fresh);
            try {
                localStorage.setItem('wave_cities', JSON.stringify(fresh));
                localStorage.setItem('wave_cities_ts', String(Date.now()));
            } catch (e) {}
        }
    } catch (e) { citiesFailed = true; console.error('Cities error:', e); }
    if (step === 4) renderCities();
    validateCity();
}
function ensureCitiesLoaded() {
    if (typeof Supa === 'undefined') return Promise.resolve();
    if (!citiesLoadPromise) citiesLoadPromise = loadCities();
    return citiesLoadPromise;
}
function renderCities() {
    const box = $('cityList');
    box.innerHTML = '';
    if (!cityList.length) {
        if (!citiesFailed) box.appendChild(waveLoader('Загружаем города…'));
        return;
    }
    const q = cityKey($('cityInput').value);
    const hits = cityList.filter((c) => !q || (c._k || cityKey(c.name)).includes(q))
        .sort((a, b) => ((b._k || cityKey(b.name)).startsWith(q) - (a._k || cityKey(a.name)).startsWith(q)) || (b.population || 0) - (a.population || 0))
        .slice(0, 8);
    hits.forEach((c) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'city-item'; b.dataset.city = c.name;
        const n = document.createElement('span'); n.textContent = c.name;
        const r = document.createElement('span'); r.className = 'city-region'; r.textContent = c.region || '';
        b.append(n, r); box.appendChild(b);
    });
    if (q && !hits.length) {
        const p = document.createElement('p'); p.className = 'sec-note';
        p.textContent = 'Такого города нет в списке. Выберите ближайший крупный город';
        box.appendChild(p);
    }
}
async function submitCity() {
    const input = $('cityInput');
    clearErr('cityError');
    if (!cityList.length) return fail(input, $('cityError'), citiesFailed
        ? 'Не удалось загрузить список городов. Проверьте интернет и откройте приложение заново'
        : 'Список городов ещё загружается — повторите через секунду');
    const c = findCity(input.value);
    if (!c) return fail(input, $('cityError'), 'Выберите город из списка');
    profile.city = c.name; input.value = c.name; TG.tap();

    if (cityReturnStep && isComplete()) {
        const ret = cityReturnStep;
        const btn = $('cityNext');
        btn.disabled = true;
        try {
            if (dbOn()) await Supa.saveProfile(profile);
            saveProfile();
            renderDone();
            if (typeof Feed !== 'undefined') Feed.onCityChanged();
            if (ret === SETTINGS && typeof Nav !== 'undefined') Nav.renderSettings();
            show(ret);
            if (typeof Feed !== 'undefined') Feed.toast('Город обновлён: ' + profile.city);
        } catch (e) {
            console.error('City update error:', e);
            fail(input, $('cityError'), 'Не удалось сохранить город. Проверьте интернет');
        } finally {
            btn.disabled = false;
        }
        return;
    }

    show(5);
}
// Проверяем город уже сохранённого профиля: приводим написание к справочнику, а неизвестный просим выбрать заново
function validateCity() {
    if (!cityList.length || !profile.city || !isComplete()) return;
    const c = findCity(profile.city);
    if (c) { if (c.name !== profile.city) { profile.city = c.name; saveProfile(); } return; }
    $('cityInput').value = profile.city; renderCities(); show(4);
    fail($('cityInput'), $('cityError'), 'Вашего города нет в списке — выберите его заново');
}

/* ---------- 5. что ищете ---------- */
function paintIntents() {
    $('intentChips').querySelectorAll('.chip').forEach((c) =>
        c.classList.toggle('selected', profile.intents.includes(c.dataset.value)));
}
function toggleIntent(key) {
    const i = profile.intents.indexOf(key);
    clearErr('intentError');
    if (i >= 0) profile.intents.splice(i, 1);
    else if (profile.intents.length >= MAX_INTENTS) return fail(null, $('intentError'), 'Можно выбрать не больше ' + MAX_INTENTS);
    else profile.intents.push(key);
    paintIntents(); TG.pick();
}
function submitIntents() {
    if (!profile.intents.length) return fail(null, $('intentError'), 'Выберите хотя бы один вариант');
    TG.tap(); show(6);
}

/* ---------- 6. фото и ручное кадрирование 4:5 ---------- */
// Фото обрезается под вертикальную карточку 4:5 — именно так оно показывается в ленте.
// Маленькие фото не увеличиваем, большие уменьшаем до 820 px по ширине и сжимаем до ~100–170 КБ (баланс чёткости и трафика).
const PHOTO_W = 820, PHOTO_MIN_W = 400, PHOTO_RATIO = 4 / 5, PHOTO_MAX_BYTES = 1.7e5;

const cropState = {
    active: false,
    natW: 0,
    natH: 0,
    frameW: 260,
    frameH: 325,
    baseScale: 1,
    zoom: 1,
    panX: 0,
    panY: 0,
    previewUrl: '',
    resolve: null,
    pointers: new Map(),
    pinchDist: 0,
    pinchZoom: 1,
    pinchMidX: 0,
    pinchMidY: 0,
    lastX: 0,
    lastY: 0
};

function measureCropFrame() {
    const frame = $('cropFrame');
    const img = $('cropImg');
    if (!frame || !img || !cropState.natW || !cropState.natH) return;
    const rect = frame.getBoundingClientRect();
    cropState.frameW = Math.max(160, rect.width || 260);
    cropState.frameH = Math.max(200, rect.height || cropState.frameW / PHOTO_RATIO);
    cropState.baseScale = Math.max(cropState.frameW / cropState.natW, cropState.frameH / cropState.natH);
    img.style.width = (cropState.natW * cropState.baseScale).toFixed(2) + 'px';
    img.style.height = (cropState.natH * cropState.baseScale).toFixed(2) + 'px';
}

function clampCropState() {
    const scaledW = cropState.natW * cropState.baseScale * cropState.zoom;
    const scaledH = cropState.natH * cropState.baseScale * cropState.zoom;
    const maxX = Math.max(0, (scaledW - cropState.frameW) / 2);
    const maxY = Math.max(0, (scaledH - cropState.frameH) / 2);
    cropState.panX = Math.min(maxX, Math.max(-maxX, cropState.panX));
    cropState.panY = Math.min(maxY, Math.max(-maxY, cropState.panY));
}

function renderCropState() {
    const img = $('cropImg');
    if (!img) return;
    clampCropState();
    img.style.transform = `translate3d(calc(-50% + ${cropState.panX.toFixed(2)}px), calc(-50% + ${cropState.panY.toFixed(2)}px), 0) scale(${cropState.zoom.toFixed(4)})`;
    const range = $('cropZoomRange');
    if (range) range.value = String(cropState.zoom);
}

function resetCropView() {
    cropState.zoom = 1;
    cropState.panX = 0;
    const scaledH = cropState.natH * cropState.baseScale;
    const maxY = Math.max(0, (scaledH - cropState.frameH) / 2);
    // Слегка приподнимаем кадр на вертикальных снимках, чтобы лицо сразу попадало выше центра
    cropState.panY = cropState.natW / cropState.natH < PHOTO_RATIO ? maxY * 0.3 : 0;
    renderCropState();
}

function setCropZoom(nextZoom, anchorX = 0, anchorY = 0) {
    const clamped = Math.min(3, Math.max(1, nextZoom));
    const ratio = clamped / (cropState.zoom || 1);
    cropState.panX = anchorX - (anchorX - cropState.panX) * ratio;
    cropState.panY = anchorY - (anchorY - cropState.panY) * ratio;
    cropState.zoom = clamped;
    renderCropState();
}

function closeCropModal(resultUrl = null) {
    const modal = $('photoCropModal');
    const frame = $('cropFrame');
    const img = $('cropImg');
    cropState.active = false;
    cropState.pointers.clear();
    if (frame) frame.classList.remove('is-interacting');
    if (modal) modal.hidden = true;
    if (img) img.removeAttribute('src');
    if (cropState.previewUrl) {
        URL.revokeObjectURL(cropState.previewUrl);
        cropState.previewUrl = '';
    }
    applyBack();
    const done = cropState.resolve;
    cropState.resolve = null;
    if (done) done(resultUrl);
}

function confirmCropModal() {
    if (!cropState.active) return;
    const img = $('cropImg');
    if (!img || !cropState.natW || !cropState.natH) {
        closeCropModal(null);
        return;
    }
    TG.tap();
    const totalScale = cropState.baseScale * cropState.zoom;
    const sw = Math.min(cropState.natW, cropState.frameW / totalScale);
    const sh = Math.min(cropState.natH, cropState.frameH / totalScale);
    const cx = cropState.natW / 2 - cropState.panX / totalScale;
    const cy = cropState.natH / 2 - cropState.panY / totalScale;
    const sx = Math.max(0, Math.min(cropState.natW - sw, cx - sw / 2));
    const sy = Math.max(0, Math.min(cropState.natH - sh, cy - sh / 2));

    const outW = Math.round(Math.min(PHOTO_W, Math.max(540, sw)));
    const outH = Math.round(outW / PHOTO_RATIO);
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

    let q = 0.82, url;
    do {
        url = c.toDataURL('image/jpeg', q);
        q -= 0.05;
    } while (url.length * 0.75 > PHOTO_MAX_BYTES && q >= 0.68);
    closeCropModal(url);
}

async function cropPhotoInteractive(file) {
    const modal = $('photoCropModal');
    const img = $('cropImg');
    if (!modal || !img) throw new Error('crop-unavailable');
    if (cropState.active) closeCropModal(null);

    const previewUrl = URL.createObjectURL(file);
    try {
        await new Promise((res, rej) => {
            img.onload = () => res();
            img.onerror = () => rej(new Error('decode'));
            img.src = previewUrl;
        });
    } catch (err) {
        URL.revokeObjectURL(previewUrl);
        throw err;
    }

    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (Math.min(natW, natH * PHOTO_RATIO) < PHOTO_MIN_W) {
        img.removeAttribute('src');
        URL.revokeObjectURL(previewUrl);
        throw new Error('small');
    }

    cropState.active = true;
    cropState.natW = natW;
    cropState.natH = natH;
    cropState.previewUrl = previewUrl;
    cropState.pointers.clear();

    modal.hidden = false;
    syncWebBackBtn(false);
    await new Promise((r) => requestAnimationFrame(r));
    measureCropFrame();
    resetCropView();
    TG.back(() => { TG.pick(); closeCropModal(null); });

    return new Promise((res) => {
        cropState.resolve = res;
    });
}

function initPhotoCropper() {
    const frame = $('cropFrame');
    const range = $('cropZoomRange');
    if (!frame) return;

    const getTwoPoints = () => {
        const pts = [...cropState.pointers.values()];
        const rect = frame.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const midX = (pts[0].x + pts[1].x) / 2 - cx;
        const midY = (pts[0].y + pts[1].y) / 2 - cy;
        return { dist, midX, midY };
    };

    frame.addEventListener('pointerdown', (e) => {
        if (!cropState.active) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        try { frame.setPointerCapture(e.pointerId); } catch (err) {}
        cropState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        frame.classList.add('is-interacting');
        if (cropState.pointers.size === 1) {
            cropState.lastX = e.clientX;
            cropState.lastY = e.clientY;
        } else if (cropState.pointers.size === 2) {
            const p = getTwoPoints();
            cropState.pinchDist = p.dist;
            cropState.pinchZoom = cropState.zoom;
            cropState.pinchMidX = p.midX;
            cropState.pinchMidY = p.midY;
        }
    });

    frame.addEventListener('pointermove', (e) => {
        if (!cropState.active || !cropState.pointers.has(e.pointerId)) return;
        e.preventDefault();
        cropState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (cropState.pointers.size === 1) {
            cropState.panX += e.clientX - cropState.lastX;
            cropState.panY += e.clientY - cropState.lastY;
            cropState.lastX = e.clientX;
            cropState.lastY = e.clientY;
            renderCropState();
        } else if (cropState.pointers.size >= 2) {
            const p = getTwoPoints();
            const nextZoom = Math.min(3, Math.max(1, cropState.pinchZoom * (p.dist / cropState.pinchDist)));
            const ratio = nextZoom / (cropState.zoom || 1);
            cropState.panX = p.midX - (cropState.pinchMidX - cropState.panX) * ratio;
            cropState.panY = p.midY - (cropState.pinchMidY - cropState.panY) * ratio;
            cropState.zoom = nextZoom;
            cropState.pinchMidX = p.midX;
            cropState.pinchMidY = p.midY;
            renderCropState();
        }
    });

    const onPointerEnd = (e) => {
        if (!cropState.pointers.has(e.pointerId)) return;
        cropState.pointers.delete(e.pointerId);
        try { frame.releasePointerCapture(e.pointerId); } catch (err) {}
        if (cropState.pointers.size === 1) {
            const rem = [...cropState.pointers.values()][0];
            cropState.lastX = rem.x;
            cropState.lastY = rem.y;
        } else if (cropState.pointers.size === 0) {
            frame.classList.remove('is-interacting');
        }
    };
    frame.addEventListener('pointerup', onPointerEnd);
    frame.addEventListener('pointercancel', onPointerEnd);

    frame.addEventListener('wheel', (e) => {
        if (!cropState.active) return;
        e.preventDefault();
        const rect = frame.getBoundingClientRect();
        const ax = e.clientX - (rect.left + rect.width / 2);
        const ay = e.clientY - (rect.top + rect.height / 2);
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        setCropZoom(cropState.zoom * factor, ax, ay);
    }, { passive: false });

    if (range) {
        range.addEventListener('input', () => {
            if (!cropState.active) return;
            setCropZoom(parseFloat(range.value) || 1, 0, 0);
        });
    }
    if ($('cropZoomOut')) $('cropZoomOut').addEventListener('click', () => {
        if (!cropState.active) return;
        TG.pick();
        setCropZoom(cropState.zoom - 0.25, 0, 0);
    });
    if ($('cropZoomIn')) $('cropZoomIn').addEventListener('click', () => {
        if (!cropState.active) return;
        TG.pick();
        setCropZoom(cropState.zoom + 0.25, 0, 0);
    });
    if ($('cropResetBtn')) $('cropResetBtn').addEventListener('click', () => {
        if (!cropState.active) return;
        TG.pick();
        resetCropView();
    });
    if ($('cropCancelBtn')) $('cropCancelBtn').addEventListener('click', () => {
        TG.pick();
        closeCropModal(null);
    });
    if ($('cropConfirmBtn')) $('cropConfirmBtn').addEventListener('click', confirmCropModal);

    window.addEventListener('resize', () => {
        if (!cropState.active) return;
        measureCropFrame();
        renderCropState();
    });
    document.addEventListener('keydown', (e) => {
        if (cropState.active && e.key === 'Escape') {
            e.preventDefault();
            closeCropModal(null);
        }
    });
}

function paintPhoto() {
    const has = !!profile.photo_url;
    $('avatarImg').hidden = !has;
    $('avatarPlus').hidden = has;
    if ($('photoPickHint')) $('photoPickHint').hidden = !has;
    if (has) $('avatarImg').src = profile.photo_url;
}
async function onPhotoChosen(e) {
    const input = e.target;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    clearErr('photoError');
    try {
        const cropped = await cropPhotoInteractive(file);
        if (!cropped) return;
        profile.photo_url = cropped;
        paintPhoto();
        TG.ok();
    } catch (err) {
        fail(null, $('photoError'), err.message === 'small' ? 'Фото слишком маленькое — выберите фото получше' : 'Не удалось открыть фото. Попробуйте другое');
    }
}

// Фото обязательно: без него дальше не пускаем
const hasPhoto = () => !!(profile.photo_url || profile.photo_path);
function submitPhoto() {
    if (!hasPhoto()) return fail(null, $('photoError'), 'Добавьте фото, чтобы продолжить');
    clearErr('photoError'); TG.tap(); show(7);
}

let photoUpdating = false;
async function onProfilePhotoChosen(e) {
    const input = e.target;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file || photoUpdating) return;

    const wrap = $('profileAvatarWrap');
    const btn = $('profilePhotoBtn');
    const notify = (msg) => {
        if (typeof Feed !== 'undefined' && Feed.toast) Feed.toast(msg);
    };

    let dataUrl;
    try {
        dataUrl = await cropPhotoInteractive(file);
    } catch (err) {
        TG.fail();
        notify(err.message === 'small'
            ? 'Фото слишком маленькое — выберите фото получше'
            : 'Не удалось открыть фото. Попробуйте другое');
        return;
    }
    if (!dataUrl) return;

    const prevUrl = profile.photo_url;
    const prevPath = profile.photo_path;

    photoUpdating = true;
    if (wrap) wrap.classList.add('is-uploading');
    if (btn) btn.disabled = true;

    profile.photo_url = dataUrl;
    paintPhoto();
    renderDone();

    let uploadedPath = '';
    try {
        if (dbOn()) {
            const blob = await (await fetch(dataUrl)).blob();
            uploadedPath = await Supa.uploadAvatar(blob);
            profile.photo_path = uploadedPath;
            const tu = TG.user();
            if (tu && tu.username) profile.tg_username = tu.username;
            await Supa.saveProfile(profile);
            if (prevPath && prevPath !== uploadedPath && typeof Supa.deleteAvatar === 'function') {
                Supa.deleteAvatar(prevPath).catch(() => {});
            }
            try {
                const freshUrl = await Supa.signedUrl(profile.photo_path);
                if (freshUrl) {
                    await new Promise((res) => {
                        const im = new Image();
                        const done = () => res();
                        im.onload = done;
                        im.onerror = done;
                        im.src = freshUrl;
                        setTimeout(done, 1500);
                    });
                    profile.photo_url = freshUrl;
                }
            } catch (signErr) {
                console.error('Signed url refresh error:', signErr);
            }
            setSync(true);
        }
        saveProfile();
        paintPhoto();
        renderDone();
        TG.ok();
        notify('Фото профиля обновлено');
    } catch (err) {
        console.error('Profile photo update error:', err);
        if (uploadedPath && uploadedPath !== prevPath && typeof Supa.deleteAvatar === 'function') {
            Supa.deleteAvatar(uploadedPath).catch(() => {});
        }
        profile.photo_url = prevUrl;
        profile.photo_path = prevPath;
        paintPhoto();
        renderDone();
        TG.fail();
        notify('Не удалось обновить фото. Проверьте интернет');
    } finally {
        photoUpdating = false;
        if (wrap) wrap.classList.remove('is-uploading');
        if (btn) btn.disabled = false;
    }
}

/* ---------- 7. описание ---------- */
function onBioInput() {
    const v = $('bioInput').value;
    $('bioCount').textContent = v.length;
    $('bioNext').textContent = v.trim() ? 'Создать профиль' : 'Пропустить';
}

/* ---------- сохранение ---------- */
async function pushRemote() {
    const prevPath = profile.photo_path;
    let uploadedPath = '';
    if (profile.photo_url.startsWith('data:')) {
        const blob = await (await fetch(profile.photo_url)).blob();
        uploadedPath = await Supa.uploadAvatar(blob);
        profile.photo_path = uploadedPath;
        profile.photo_url = '';
    }
    const tu = TG.user();
    profile.tg_username = (tu && tu.username) || null;   // виден другим только после мэтча
    try {
        await Supa.saveProfile(profile);
    } catch (err) {
        if (uploadedPath && uploadedPath !== prevPath && typeof Supa.deleteAvatar === 'function') {
            Supa.deleteAvatar(uploadedPath).catch(() => {});
        }
        profile.photo_path = prevPath;
        throw err;
    }
    if (uploadedPath && prevPath && prevPath !== uploadedPath && typeof Supa.deleteAvatar === 'function') {
        Supa.deleteAvatar(prevPath).catch(() => {});
    }
    await refreshPhoto();
}

// Фото лежит в приватном bucket: получаем временную ссылку по сохранённому пути
async function refreshPhoto() {
    if (!profile.photo_path || profile.photo_url || !dbOn()) return;
    try {
        profile.photo_url = await Supa.signedUrl(profile.photo_path);
        paintPhoto(); renderDone();
    } catch (e) { console.error('Photo error:', e); }
}

async function finish() {
    if (!hasPhoto()) { show(6); return fail(null, $('photoError'), 'Добавьте фото, чтобы продолжить'); }
    profile.bio = $('bioInput').value.trim();
    const btn = $('bioNext');
    clearErr('bioError');
    btn.disabled = true;
    try {
        if (dbOn()) await pushRemote();
        saveProfile();
        renderDone();
        setSync(dbOn());
        TG.ok();
        show(FEED);
        if (typeof Feed !== 'undefined') Feed.toast('Профиль создан! Вот анкеты для вас 🎉', 4000);
    } catch (e) {
        console.error('Save error:', e);
        fail(null, $('bioError'), 'Не удалось сохранить профиль. Проверьте интернет и попробуйте ещё раз' + (DEBUG ? ' (' + e.message + ')' : ''));
    } finally { btn.disabled = false; }
}

/* ---------- финальный экран (Профиль) ---------- */
const GENDER_LABELS = { male: 'Парень', female: 'Девушка' };
const LOOKING_LABELS = { female: 'девушек', male: 'парней', any: 'всех' };

function formatAgeYears(n) {
    const num = Number(n) || 0;
    const mod100 = num % 100;
    const mod10 = num % 10;
    if (mod100 >= 11 && mod100 <= 14) return num + ' лет';
    if (mod10 === 1) return num + ' год';
    if (mod10 >= 2 && mod10 <= 4) return num + ' года';
    return num + ' лет';
}

function renderProfileUsernameWarn() {
    const box = $('profileUsernameWarn');
    if (!box) return;
    const u = TG.user();
    const uname = (u && u.username) || (profile.tg_username && String(profile.tg_username).trim()) || '';
    box.hidden = !!uname;
}

async function checkProfileUsername() {
    TG.tap();
    const btn = $('profileCheckUsernameBtn');
    const prev = btn ? btn.textContent : '';
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Проверяем…';
    }
    try {
        if (isBrowserMode() && dbOn() && typeof Supa.refreshBrowserSession === 'function') {
            await Supa.refreshBrowserSession().catch(() => {});
        }
        const u = TG.user();
        const uname = (u && u.username) ? String(u.username).replace(/^@/, '').trim() : '';
        if (!uname) {
            TG.fail();
            renderProfileUsernameWarn();
            if (typeof Feed !== 'undefined' && Feed.toast) {
                Feed.toast('Пока @username не найден — укажите его в настройках Telegram и проверьте снова', 4500);
            }
            return;
        }
        profile.tg_username = uname;
        saveProfile();
        if (dbOn() && typeof Supa.setUsername === 'function') {
            await Supa.setUsername(uname);
        }
        renderProfileUsernameWarn();
        if (typeof Nav !== 'undefined' && Nav.renderSettings) Nav.renderSettings();
        TG.ok();
        if (typeof Feed !== 'undefined' && Feed.toast) {
            Feed.toast('Готово! @' + uname + ' сохранён', { type: 'ok' });
        }
    } catch (err) {
        console.error('Check username error:', err);
        TG.fail();
        if (typeof Feed !== 'undefined' && Feed.toast) {
            Feed.toast('Не удалось сохранить @username. Проверьте интернет', { type: 'error' });
        }
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = prev || 'Проверить';
        }
    }
}

let lastDoneSig = '';
function renderDone() {
    const u = TG.user();
    const uname = (u && u.username) || (profile.tg_username && String(profile.tg_username).trim()) || '';
    const sig = [
        profile.name, profile.age, profile.city, profile.gender, profile.looking,
        profile.photo_path, profile.photo_url, (profile.bio || '').trim(),
        (profile.intents || []).join(','), uname, isPremium() ? '1' : '0'
    ].join('|');
    if (sig === lastDoneSig) return;
    lastDoneSig = sig;

    $('doneTitle').textContent = profile.name;
    const donePrem = $('donePremiumBadge');
    if (donePrem) donePrem.hidden = !isPremium();
    $('doneMeta').textContent = [profile.city, profile.age].filter(Boolean).join(' · ');
    const has = !!profile.photo_url;
    $('doneAvatar').hidden = !has;
    $('doneEmoji').hidden = has;
    if (has) $('doneAvatar').src = profile.photo_url;

    const intentsBox = $('doneIntents');
    intentsBox.innerHTML = '';
    profile.intents.forEach((k) => {
        const t = document.createElement('span');
        t.className = 'tag'; t.textContent = INTENTS[k] || k;
        intentsBox.appendChild(t);
    });
    if ($('profValIntentsCount')) {
        $('profValIntentsCount').textContent = (profile.intents.length || 0) + ' из ' + MAX_INTENTS;
    }

    const bioEl = $('doneBio');
    const bioText = (profile.bio || '').trim();
    if (bioText) {
        bioEl.textContent = bioText;
        bioEl.classList.remove('is-empty');
    } else {
        bioEl.textContent = 'Не заполнено — нажмите, чтобы рассказать о себе';
        bioEl.classList.add('is-empty');
    }

    const photoVal = $('profValPhoto');
    if (photoVal) {
        const hasAnyPhoto = !!(profile.photo_url || profile.photo_path);
        photoVal.textContent = hasAnyPhoto ? 'Загружено' : 'Добавить фото';
        photoVal.classList.toggle('is-empty', !hasAnyPhoto);
    }
    if ($('profValName')) $('profValName').textContent = profile.name || '—';
    if ($('profValAge')) $('profValAge').textContent = profile.age ? formatAgeYears(profile.age) : '—';
    if ($('profValGender')) {
        const gLabel = GENDER_LABELS[profile.gender] || '—';
        const lLabel = LOOKING_LABELS[profile.looking] || 'всех';
        $('profValGender').textContent = gLabel + ' · ищу ' + lLabel;
    }
    if ($('profValCity')) $('profValCity').textContent = profile.city || 'Не выбран';

    renderProfileUsernameWarn();
    if (pulseState.data) renderProfilePulse(pulseState.data);
    if (typeof Nav !== 'undefined') Nav.renderDrawer();
}

const pulseState = { data: null, fetchedAt: 0, loading: false, disabled: false };

function resetProfilePulse() {
    pulseState.data = null;
    pulseState.fetchedAt = 0;
    pulseState.loading = false;
    pulseState.disabled = false;
    const sec = $('profPulseSection');
    if (sec) sec.hidden = true;
}

function pluralViews(n) {
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return `${n} просмотр`;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} просмотра`;
    return `${n} просмотров`;
}

const PULSE_DOW = ['', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function calcNiceChartMax(peakVal) {
    if (peakVal <= 2) return 2;
    if (peakVal <= 4) return 4;
    if (peakVal <= 6) return 6;
    if (peakVal <= 10) return 10;
    const exp = Math.pow(10, Math.floor(Math.log10(peakVal)));
    const norm = peakVal / exp;
    let nice;
    if (norm <= 1.2) nice = 1.2;
    else if (norm <= 1.5) nice = 1.5;
    else if (norm <= 2) nice = 2;
    else if (norm <= 3) nice = 3;
    else if (norm <= 4) nice = 4;
    else if (norm <= 5) nice = 5;
    else if (norm <= 6) nice = 6;
    else if (norm <= 8) nice = 8;
    else nice = 10;
    let res = Math.round(nice * exp);
    if (res % 2 !== 0) res += 1;
    return res;
}

function formatAxisNum(n) {
    const num = Math.round(Number(n) || 0);
    if (num >= 10000) return `${Math.round(num / 1000)}k`;
    if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    return String(num);
}

function formatPulseCount(n) {
    const num = Math.round(Number(n) || 0);
    if (num >= 100000) return formatAxisNum(num);
    return num.toLocaleString('ru-RU');
}

function renderProfilePulse(d) {
    const sec = $('profPulseSection');
    const card = $('profPulseCard');
    if (!sec || !card) return;
    if (!d || pulseState.disabled) {
        sec.hidden = true;
        return;
    }
    sec.hidden = false;
    card.classList.remove('is-loading');

    const viewsToday = Number(d.views_today) || 0;
    const views = Number(d.views_7d) || 0;
    const viewsPrev = Number(d.views_prev_7d) || 0;
    const lingered = Number(d.lingered_7d) || 0;
    const photoOpens = Number(d.photo_opens_7d) || 0;
    const likes = Number(d.likes_7d) || 0;
    const matches = Number(d.matches_7d) || 0;
    const viewerAgeMin = d.viewer_age_min != null ? Number(d.viewer_age_min) : null;
    const viewerAgeMax = d.viewer_age_max != null ? Number(d.viewer_age_max) : null;
    const pct = d.city_percentile != null ? Number(d.city_percentile) : null;
    const topIntentKey = d.top_intent ? String(d.top_intent) : '';
    const daily = Array.isArray(d.daily_views) ? d.daily_views : [];

    const todayEl = $('profPulseToday');
    if (todayEl) {
        if (viewsToday > 0) {
            todayEl.textContent = `+${viewsToday} сегодня`;
            todayEl.hidden = false;
        } else {
            todayEl.hidden = true;
        }
    }

    const rankEl = $('profPulseRank');
    if (rankEl) {
        if (pct && pct <= 50) {
            rankEl.textContent = `Топ-${pct}% в городе`;
            rankEl.hidden = false;
        } else {
            rankEl.hidden = true;
        }
    }

    // 7-дневный волновой SVG-график просмотров
    const chartWrap = $('profPulseChartWrap');
    const waveSvg = $('pulseWaveSvg');
    const barsEl = $('pulseBars');
    const dowsEl = $('pulseDows');
    const captionEl = $('pulseChartCaption');
    const peakEl = $('pulseChartPeak');
    if (chartWrap && waveSvg && barsEl && dowsEl) {
        if (daily.length === 7) {
            chartWrap.hidden = false;
            const vals = daily.map((x) => Number(x.views) || 0);
            const peakVal = Math.max(0, ...vals);
            const scaleMax = calcNiceChartMax(peakVal);
            if ($('pulseYTop')) $('pulseYTop').textContent = formatAxisNum(scaleMax);
            if ($('pulseYMid')) $('pulseYMid').textContent = formatAxisNum(scaleMax / 2);

            let peakIdx = -1;
            if (peakVal > 0) {
                for (let i = vals.length - 1; i >= 0; i--) {
                    if (vals[i] === peakVal) { peakIdx = i; break; }
                }
            }
            const W = 320, H = 96, yTop = 22, yBase = 86;
            const pts = vals.map((v, i) => ({
                x: ((i + 0.5) / 7) * W,
                y: peakVal > 0 ? (yBase - (v / scaleMax) * (yBase - yTop)) : yBase
            }));
            let lineD = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
            for (let i = 0; i < pts.length - 1; i++) {
                const p0 = pts[i], p1 = pts[i + 1];
                const dx = (p1.x - p0.x) * 0.44;
                lineD += ` C ${(p0.x + dx).toFixed(1)} ${p0.y.toFixed(1)}, ${(p1.x - dx).toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
            }
            const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${yBase} L ${pts[0].x.toFixed(1)} ${yBase} Z`;
            const isLight = document.documentElement.getAttribute('data-theme') === 'light';
            const cStart = isLight ? 'var(--l-brand)' : 'var(--sec-bright)';
            const cEnd = isLight ? 'var(--l-accent-mid)' : 'var(--accent)';
            waveSvg.innerHTML =
                `<defs>` +
                `<linearGradient id="pulseWaveStroke" x1="0%" y1="0%" x2="100%" y2="0%">` +
                `<stop offset="0%" style="stop-color:${cStart}" />` +
                `<stop offset="100%" style="stop-color:${cEnd}" />` +
                `</linearGradient>` +
                `<linearGradient id="pulseWaveArea" x1="0%" y1="0%" x2="0%" y2="100%">` +
                `<stop offset="0%" style="stop-color:${cEnd}" stop-opacity="${isLight ? '0.24' : '0.32'}" />` +
                `<stop offset="65%" style="stop-color:${cStart}" stop-opacity="${isLight ? '0.07' : '0.1'}" />` +
                `<stop offset="100%" style="stop-color:${cStart}" stop-opacity="0" />` +
                `</linearGradient>` +
                `</defs>` +
                `<line class="prof-pulse-gridline" x1="0" y1="22" x2="${W}" y2="22" />` +
                `<line class="prof-pulse-gridline" x1="0" y1="54" x2="${W}" y2="54" />` +
                `<line class="prof-pulse-baseline" x1="0" y1="${yBase}" x2="${W}" y2="${yBase}" />` +
                `<path d="${areaD}" fill="url(#pulseWaveArea)" />` +
                `<path class="prof-pulse-line-glow" d="${lineD}" />` +
                `<path class="prof-pulse-line" d="${lineD}" stroke="url(#pulseWaveStroke)" />`;

            const resetMeta = () => {
                if (captionEl) captionEl.textContent = 'Активность за 7 дней';
                if (peakEl) peakEl.textContent = peakVal > 0 ? `пик ${peakVal}/д` : 'пока тихо';
            };
            resetMeta();
            barsEl.innerHTML = '';
            dowsEl.innerHTML = '';

            const dowEls = [];
            daily.forEach((item, idx) => {
                const v = vals[idx];
                const lg = Number(item.lingered) || 0;
                const dow = PULSE_DOW[Number(item.dow)] || '';
                const isToday = idx === daily.length - 1;
                const isPeak = idx === peakIdx;
                const bottomPct = ((H - pts[idx].y) / H) * 100;

                const col = document.createElement('button');
                col.type = 'button';
                col.className = 'prof-pulse-pt-col'
                    + (isToday ? ' is-today' : '')
                    + (isPeak ? ' is-peak' : '')
                    + (v === 0 ? ' is-empty' : '');
                col.setAttribute('role', 'listitem');
                col.setAttribute('aria-label', `${isToday ? 'Сегодня' : dow}: ${pluralViews(v)}`);

                const guide = document.createElement('span');
                guide.className = 'prof-pulse-pt-guide';
                const dot = document.createElement('span');
                dot.className = 'prof-pulse-pt-dot';
                dot.style.bottom = `${bottomPct.toFixed(2)}%`;

                const valLbl = document.createElement('span');
                valLbl.className = 'prof-pulse-pt-val';
                valLbl.textContent = v > 0 ? formatAxisNum(v) : '';
                valLbl.style.bottom = `calc(${bottomPct.toFixed(2)}% + 10px)`;

                col.append(guide, dot, valLbl);

                const dowEl = document.createElement('span');
                dowEl.className = 'prof-pulse-dow' + (isToday ? ' is-today' : '');
                dowEl.textContent = dow;
                if (isToday) dowEl.title = 'Сегодня';
                dowEls.push(dowEl);
                dowsEl.appendChild(dowEl);

                col.addEventListener('click', () => {
                    TG.pick();
                    const wasSel = col.classList.contains('is-selected');
                    barsEl.querySelectorAll('.prof-pulse-pt-col.is-selected').forEach((b) => b.classList.remove('is-selected'));
                    dowEls.forEach((el) => el.classList.remove('is-selected'));
                    if (wasSel) {
                        resetMeta();
                        return;
                    }
                    col.classList.add('is-selected');
                    dowEl.classList.add('is-selected');
                    const dayName = isToday ? 'Сегодня' : (idx === daily.length - 2 ? 'Вчера' : dow);
                    if (captionEl) captionEl.textContent = `${dayName}: ${pluralViews(v)}`;
                    if (peakEl) peakEl.textContent = lg > 0 ? `задержались: ${lg}` : '';
                });
                barsEl.appendChild(col);
            });
        } else {
            chartWrap.hidden = true;
        }
    }

    if ($('pulseViewsVal')) $('pulseViewsVal').textContent = formatPulseCount(views);
    if ($('pulseLingerVal')) $('pulseLingerVal').textContent = formatPulseCount(lingered);
    if ($('pulsePhotoVal')) $('pulsePhotoVal').textContent = formatPulseCount(photoOpens);
    if ($('pulseLikesVal')) $('pulseLikesVal').textContent = formatPulseCount(likes);

    const deltaEl = $('pulseViewsDelta');
    if (deltaEl) {
        if (viewsPrev > 0 && views !== viewsPrev) {
            const rawPct = Math.round(((views - viewsPrev) / viewsPrev) * 100);
            const clamped = Math.max(-99, Math.min(999, rawPct));
            deltaEl.textContent = clamped > 0 ? `+${clamped}%` : `${clamped}%`;
            deltaEl.classList.toggle('is-down', clamped < 0);
            deltaEl.hidden = false;
        } else {
            deltaEl.classList.remove('is-down');
            deltaEl.hidden = true;
        }
    }
    const viewsSub = $('pulseViewsSub');
    if (viewsSub) {
        viewsSub.textContent = viewsPrev > 0 ? `прошлая неделя: ${viewsPrev}` : 'за 7 дней';
    }

    const lingerRateEl = $('pulseLingerRate');
    if (lingerRateEl) {
        if (views > 0 && lingered > 0) {
            const rate = Math.min(100, Math.round((lingered / views) * 100));
            lingerRateEl.textContent = `${rate}%`;
            lingerRateEl.hidden = false;
        } else {
            lingerRateEl.hidden = true;
        }
    }

    const matchesBadge = $('pulseMatchesBadge');
    if (matchesBadge) {
        if (matches > 0) {
            matchesBadge.textContent = `взаимных: ${matches}`;
            matchesBadge.hidden = false;
        } else {
            matchesBadge.hidden = true;
        }
    }

    // Полноширинные строки инсайтов («Цепляет» и «Возраст зрителей»)
    const chipsBox = $('profPulseChips');
    if (chipsBox) {
        chipsBox.innerHTML = '';
        const makeFact = (label, value) => {
            const row = document.createElement('div');
            row.className = 'prof-pulse-fact';
            const k = document.createElement('span');
            k.className = 'prof-pulse-fact-k';
            k.textContent = label;
            const v = document.createElement('span');
            v.className = 'prof-pulse-fact-v';
            v.textContent = value;
            row.append(k, v);
            return row;
        };
        const ageWord = (n) => {
            const m100 = n % 100;
            const m10 = n % 10;
            if (m100 >= 11 && m100 <= 14) return 'лет';
            if (m10 === 1) return 'год';
            if (m10 >= 2 && m10 <= 4) return 'года';
            return 'лет';
        };
        if (topIntentKey && INTENTS[topIntentKey]) {
            chipsBox.appendChild(makeFact('Чаще всего цепляет', INTENTS[topIntentKey]));
        }
        if (viewerAgeMin && viewerAgeMax) {
            const ageText = viewerAgeMin === viewerAgeMax
                ? `${viewerAgeMin} ${ageWord(viewerAgeMin)}`
                : `${viewerAgeMin}–${viewerAgeMax} ${ageWord(viewerAgeMax)}`;
            chipsBox.appendChild(makeFact('Возраст зрителей', ageText));
        }
        chipsBox.hidden = chipsBox.childElementCount === 0;
    }

    const insEl = $('profPulseInsight');
    if (insEl) {
        insEl.innerHTML = '';
        if (views === 0 && likes === 0) {
            insEl.textContent = 'Как только вашу анкету начнут смотреть в ленте, здесь оживёт график и статистика';
            insEl.hidden = false;
        } else if (!(profile.bio || '').trim() && views >= 3) {
            insEl.textContent = 'Совет: добавьте пару строк «О себе» — такие анкеты чаще задерживают взгляд и собирают волны';
            insEl.hidden = false;
        } else {
            insEl.hidden = true;
        }
    }
}

async function loadProfilePulse(force = false) {
    const sec = $('profPulseSection');
    const card = $('profPulseCard');
    if (!sec || !dbOn() || !isComplete() || pulseState.disabled) {
        if (sec) sec.hidden = true;
        return;
    }
    const now = Date.now();
    if (pulseState.data) {
        renderProfilePulse(pulseState.data);
        if (!force && now - pulseState.fetchedAt < 5000) return;
    }
    if (pulseState.loading) return;
    pulseState.loading = true;
    if (!pulseState.data && card) {
        card.classList.add('is-loading');
    }
    try {
        const res = await Supa.rpc('my_profile_pulse');
        if (res && typeof res === 'object') {
            pulseState.data = res;
            pulseState.fetchedAt = Date.now();
            renderProfilePulse(res);
        } else {
            sec.hidden = true;
        }
    } catch (e) {
        const msg = String((e && e.message) || '');
        if (/^db\s+404\b/i.test(msg) || msg.includes('PGRST202')) {
            pulseState.disabled = true;
        }
        if (!pulseState.data) sec.hidden = true;
    } finally {
        pulseState.loading = false;
        if (card) card.classList.remove('is-loading');
    }
}

const streakState = { data: null, fetchedAt: 0, loading: false, disabled: false };
const FLAME_TIER_CLASSES = ['is-cold', 'is-lit', 'is-hot', 'is-blazing', 'is-legend', 'is-risk', 'is-frozen'];

function applyFlameTier(el, count, doneToday, freezePending) {
    if (!el) return;
    el.classList.remove(...FLAME_TIER_CLASSES);
    if (freezePending) {
        el.classList.add('is-frozen');
        return;
    }
    if (count <= 0) {
        el.classList.add('is-cold');
        return;
    }
    if (count >= 30) el.classList.add('is-legend');
    else if (count >= 14) el.classList.add('is-blazing');
    else if (count >= 7) el.classList.add('is-hot');
    else el.classList.add('is-lit');
    if (!doneToday) el.classList.add('is-risk');
}

function renderStreakIndicators(count, doneToday, freezePending, pop = false) {
    const c = Math.max(0, Number(count) || 0);
    const btn = $('feedStreakBtn');
    const num = $('feedStreakNum');
    const dot = $('feedStreakDot');
    if (btn) {
        applyFlameTier(btn, c, doneToday, freezePending);
        btn.setAttribute('aria-label', c > 0 ? `Серия «На волне»: ${c} ${pluralDays(c)}` : 'Серия «На волне»');
        if (pop) {
            btn.classList.remove('is-pop');
            void btn.offsetWidth;
            btn.classList.add('is-pop');
        }
    }
    if (num) num.textContent = String(c);
    if (dot) dot.hidden = !(freezePending || (c >= 1 && !doneToday));

    const dPill = $('drawerStreakPill');
    const dNum = $('drawerStreakNum');
    if (dPill) {
        applyFlameTier(dPill, c, doneToday, freezePending);
        if (dNum) dNum.textContent = String(c);
    }
}

function syncDrawerStreakPill() {
    const d = streakState.data;
    if (!d) {
        renderStreakIndicators(0, false, false, false);
        return;
    }
    renderStreakIndicators(d.streak_count, !!d.done_today, !!d.freeze_pending, false);
}

function resetProfileStreak() {
    streakState.data = null;
    streakState.fetchedAt = 0;
    streakState.loading = false;
    streakState.disabled = false;
    renderStreakIndicators(0, false, false, false);
}

function pluralDays(n) {
    const abs = Math.abs(Math.round(Number(n) || 0));
    const m10 = abs % 10;
    const m100 = abs % 100;
    if (m10 === 1 && m100 !== 11) return 'день';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'дня';
    return 'дней';
}

function formatRemainingShort(iso) {
    if (!iso) return '';
    const diffMs = new Date(iso).getTime() - Date.now();
    if (!Number.isFinite(diffMs) || diffMs <= 0) return '';
    const hrs = Math.ceil(diffMs / 3600000);
    if (hrs < 24) return `${hrs}ч`;
    const days = Math.ceil(hrs / 24);
    return `${days}д`;
}

function renderStreakUI(d = streakState.data, opts = {}) {
    const data = d || {
        streak_count: 0,
        streak_best: 0,
        done_today: false,
        daily_actions: 0,
        daily_goal: 3,
        freezes_left: 0,
        freeze_pending: false,
        can_restore: false,
        lost_streak_count: 0
    };

    const count = Math.max(0, Number(data.streak_count) || 0);
    const best = Math.max(0, Number(data.streak_best) || 0);
    const doneToday = !!data.done_today;
    const dailyActions = Math.max(0, Number(data.daily_actions) || 0);
    const dailyGoal = Math.max(1, Number(data.daily_goal) || 3);
    const freezes = Math.max(0, Number(data.freezes_left) || 0);
    const freezePending = !!data.freeze_pending;
    const canRestore = !!data.can_restore;
    const lostCount = Math.max(0, Number(data.lost_streak_count) || 0);

    renderStreakIndicators(count, doneToday, freezePending, !!opts.pop);

    const screen = $('screen-streak');
    if (!screen) return;
    applyFlameTier(screen, count, doneToday, freezePending);

    if ($('streakCountVal')) $('streakCountVal').textContent = String(count);
    if ($('streakUnitVal')) $('streakUnitVal').textContent = `${pluralDays(count)} на волне`;

    const statusEl = $('streakHeroStatus');
    if (statusEl) {
        statusEl.classList.remove('is-done', 'is-warn', 'is-frozen');
        if (doneToday) {
            statusEl.textContent = 'Огонёк продлён сегодня';
            statusEl.classList.add('is-done');
        } else if (freezePending) {
            statusEl.textContent = 'Заморозка готова спасти серию';
            statusEl.classList.add('is-frozen');
        } else if (count >= 1) {
            statusEl.textContent = dailyActions > 0
                ? `${dailyActions} из ${dailyGoal} действий · не дайте остыть`
                : 'Нужно продлить до полуночи';
            statusEl.classList.add('is-warn');
        } else {
            statusEl.textContent = `${dailyActions} из ${dailyGoal} действий сегодня`;
        }
    }

    const bestEl = $('streakBestVal');
    if (bestEl) {
        if (best > count && best >= 2) {
            bestEl.textContent = `Лучшая серия: ${best} ${pluralDays(best)}`;
            bestEl.hidden = false;
        } else {
            bestEl.hidden = true;
        }
    }

    const boostLeft = formatRemainingShort(data.boost_until);
    const slotLeft = formatRemainingShort(data.extra_slot_until);

    const activeBox = $('streakActiveTags');
    if (activeBox) {
        activeBox.innerHTML = '';
        const pills = [];
        if (data.priority_active || count >= 3) pills.push('Приоритет в ленте');
        if (boostLeft) pills.push(`Мини-буст · ${boostLeft}`);
        if (slotLeft) pills.push(`+1 слот · ${slotLeft}`);
        pills.forEach((txt) => {
            const sp = document.createElement('span');
            sp.className = 'streak-active-pill';
            sp.textContent = txt;
            activeBox.appendChild(sp);
        });
        activeBox.hidden = pills.length === 0;
    }

    // Блок «Сегодня»
    const todayCard = $('streakTodayCard');
    const cappedToday = doneToday ? dailyGoal : Math.min(dailyActions, dailyGoal);
    const todayPct = Math.round((cappedToday / dailyGoal) * 100);
    if (todayCard) todayCard.classList.toggle('is-done', doneToday);
    if ($('streakTodayTitle')) {
        $('streakTodayTitle').textContent = doneToday
            ? 'Сегодняшний день в зачёте'
            : (freezePending ? 'Спасите серию заморозкой' : (count > 0 ? 'Поддержите огонёк сегодня' : 'Разожгите огонёк сегодня'));
    }
    if ($('streakTodayFrac')) $('streakTodayFrac').textContent = `${cappedToday} / ${dailyGoal}`;
    if ($('streakTodayFill')) $('streakTodayFill').style.width = `${todayPct}%`;
    if ($('streakTodaySub')) {
        $('streakTodaySub').textContent = doneToday
            ? 'Отлично! Возвращайтесь завтра, чтобы продолжить серию и открыть следующую награду.'
            : (freezePending
                ? 'Вчера был пропуск — сработает авто-заморозка. Посмотрите 3 анкеты или отправьте 1 волну сегодня.'
                : 'Посмотрите 3 анкеты в ленте или отправьте 1 волну — день засчитается автоматически.');
    }
    if ($('streakGoFeedBtn')) $('streakGoFeedBtn').hidden = doneToday;

    // Прогресс наград
    const milestones = [3, 7, 14, 30];
    const nextTarget = milestones.find((m) => count < m) || null;
    const roadPct = nextTarget
        ? Math.min(100, Math.round((count / nextTarget) * 100))
        : Math.min(100, Math.round((((count % 30) || 30) / 30) * 100));

    if ($('streakRoadFill')) $('streakRoadFill').style.width = `${roadPct}%`;
    if ($('streakNextMeta')) {
        $('streakNextMeta').textContent = nextTarget
            ? `${count} / ${nextTarget} ${pluralDays(nextTarget)}`
            : `${count} ${pluralDays(count)}`;
    }

    const stepsBox = $('streakSteps');
    if (stepsBox) {
        stepsBox.querySelectorAll('.streak-ms').forEach((el) => {
            const target = Number(el.dataset.days) || 0;
            const reached = count >= target;
            const isNext = nextTarget === target;
            el.classList.toggle('is-reached', reached);
            el.classList.toggle('is-next', isNext);
            const stateEl = el.querySelector('.streak-ms-state');
            if (!stateEl) return;
            if (target === 3) {
                stateEl.textContent = reached ? 'Активно' : `${count} / 3`;
            } else if (target === 7) {
                stateEl.textContent = boostLeft ? `Активен · ${boostLeft}` : (reached ? 'Получено' : (isNext ? `${count} / 7` : '7 дней'));
            } else if (target === 14) {
                stateEl.textContent = slotLeft ? `Активен · ${slotLeft}` : (reached ? 'Получено' : (isNext ? `${count} / 14` : '14 дней'));
            } else if (target === 30) {
                stateEl.textContent = reached ? 'Получено' : (isNext ? `${count} / 30` : '30 дней');
            }
        });
    }

    const hintEl = $('streakHint');
    if (hintEl) {
        if (count === 0) {
            hintEl.textContent = 'Начните серию сегодня — первые 3 дня откроют приоритет анкеты в ленте города';
        } else if (count < 3) {
            const left = 3 - count;
            hintEl.textContent = `Ещё ${left} ${pluralDays(left)} до приоритета анкеты в ленте города`;
        } else if (count < 7) {
            const left = 7 - count;
            hintEl.textContent = `Ещё ${left} ${pluralDays(left)} до бесплатного мини-буста анкеты на 24 часа`;
        } else if (count < 14) {
            const left = 14 - count;
            hintEl.textContent = `Ещё ${left} ${pluralDays(left)} до +1 временного слота для волн на 3 дня`;
        } else if (count < 30) {
            const left = 30 - count;
            hintEl.textContent = `Ещё ${left} ${pluralDays(left)} до бесплатной заморозки серии`;
        } else {
            const left = 30 - (count % 30);
            hintEl.textContent = `Максимальный уровень — через ${left} ${pluralDays(left)} начислится +1 заморозка`;
        }
    }

    // Заморозка
    const prem = isPremium();
    if ($('streakFreezeTitle')) {
        $('streakFreezeTitle').textContent = freezes > 0
            ? `Заморозка серии · ${freezes} шт.`
            : 'Заморозка серии';
    }
    if ($('streakFreezeSub')) {
        $('streakFreezeSub').textContent = freezes > 0
            ? 'Сработает автоматически, если пропустите один день — серия не сгорит'
            : (prem
                ? 'Заморозки обновляются каждые 30 дней по подписке Premium (+1 за каждые 30 дней серии)'
                : 'Автоматически спасает серию при пропуске. В Wave Premium — 2 заморозки каждый месяц');
    }
    const freezeBtn = $('streakFreezeBtn');
    if (freezeBtn) {
        if (freezes > 0) {
            freezeBtn.textContent = `${freezes} шт.`;
            freezeBtn.classList.remove('is-prem-cta');
        } else if (!prem) {
            freezeBtn.textContent = 'Premium';
            freezeBtn.classList.add('is-prem-cta');
        } else {
            freezeBtn.textContent = '0 шт.';
            freezeBtn.classList.remove('is-prem-cta');
        }
    }

    // Баннер восстановления
    const restoreBox = $('streakRestoreBox');
    if (restoreBox) {
        restoreBox.hidden = !canRestore;
        if (canRestore) {
            const leftStr = formatRemainingShort(data.restore_until);
            if ($('streakRestoreTitle')) $('streakRestoreTitle').textContent = `Вернуть серию ${lostCount} ${pluralDays(lostCount)}`;
            if ($('streakRestoreSub')) {
                $('streakRestoreSub').textContent = leftStr
                    ? `Серия прервалась · осталось ${leftStr} для восстановления`
                    : 'Серия прервалась · можно вернуть в течение 24 часов';
            }
        }
    }
}

const renderProfileStreak = renderStreakUI;

function announceStreakToast(info) {
    if (!info || typeof Feed === 'undefined' || !Feed.toast) return;
    const days = Number(info.streak_count) || 0;
    if (!days) return;
    if (info.milestone === '7d') {
        Feed.toast('7 дней на волне! Мини-буст анкеты на 24 часа активирован', { type: 'ok', icon: 'wave', ms: 4400 });
    } else if (info.milestone === '14d') {
        Feed.toast('14 дней подряд! Открыт +1 временный слот волн на 3 дня', { type: 'ok', icon: 'wave', ms: 4600 });
    } else if (info.milestone === '30d') {
        Feed.toast(`${days} дней на волне! Начислена +1 бесплатная заморозка`, { type: 'ok', icon: 'wave', ms: 4400 });
    } else if (info.frozen_used) {
        Feed.toast(`Заморозка спасла серию · ${days} ${pluralDays(days)} на волне`, { type: 'info', icon: 'wave', ms: 3800 });
    } else {
        Feed.toast(`${days} ${pluralDays(days)} на волне`, { type: 'ok', icon: 'wave', ms: 2800 });
    }
}

function onStreakEvent(info) {
    if (!info || !info.credited) return;
    streakState.fetchedAt = 0;
    streakState.data = {
        ...(streakState.data || {}),
        streak_count: info.streak_count,
        streak_best: Math.max(Number(streakState.data && streakState.data.streak_best) || 0, Number(info.streak_count) || 0),
        done_today: true,
        daily_actions: 3,
        daily_goal: 3,
        freeze_pending: false,
        freezes_left: info.freezes_left != null ? info.freezes_left : (streakState.data ? streakState.data.freezes_left : 0),
        boost_until: info.boost_until || (streakState.data ? streakState.data.boost_until : null),
        extra_slot_until: info.extra_slot_until || (streakState.data ? streakState.data.extra_slot_until : null),
        priority_active: (Number(info.streak_count) || 0) >= 3
    };
    renderStreakUI(streakState.data, { pop: true });
    announceStreakToast(info);
    if (info.milestone === '14d' && typeof Feed !== 'undefined' && Feed.refreshStatus) {
        Feed.refreshStatus(false);
    }
}

async function loadProfileStreak(force = false, announceIfCredited = false) {
    if (!dbOn() || !isComplete() || streakState.disabled) {
        return null;
    }
    const now = Date.now();
    const prevDone = !!(streakState.data && streakState.data.done_today);
    if (streakState.data && !announceIfCredited) {
        renderStreakUI(streakState.data);
        if (!force && now - streakState.fetchedAt < 5000) return streakState.data;
    }
    if (streakState.loading) return streakState.data;
    streakState.loading = true;
    try {
        const res = await Supa.myStreak();
        if (res && typeof res === 'object') {
            streakState.data = res;
            streakState.fetchedAt = Date.now();
            const justCredited = announceIfCredited && !prevDone && res.done_today && (Number(res.streak_count) || 0) > 0;
            renderStreakUI(res, { pop: justCredited });
            if (justCredited) {
                const c = Number(res.streak_count) || 0;
                const milestone = c === 7 ? '7d' : (c === 14 ? '14d' : (c >= 30 && c % 30 === 0 ? '30d' : null));
                announceStreakToast({ streak_count: c, milestone });
                if (milestone === '14d' && typeof Feed !== 'undefined' && Feed.refreshStatus) {
                    Feed.refreshStatus(false);
                }
            }
            return res;
        }
    } catch (e) {
        const msg = String((e && e.message) || '');
        if (/^db\s+404\b/i.test(msg) || msg.includes('PGRST202')) {
            streakState.disabled = true;
        }
    } finally {
        streakState.loading = false;
    }
    return null;
}

if ($('streakFreezeBtn')) {
    $('streakFreezeBtn').addEventListener('click', () => {
        if (!isPremium() && (!streakState.data || !(Number(streakState.data.freezes_left) > 0))) {
            TG.pick();
            if (typeof Nav !== 'undefined' && Nav.openPremium) Nav.openPremium();
        }
    });
}
if ($('streakRestoreBtn')) {
    $('streakRestoreBtn').addEventListener('click', () => {
        TG.tap();
        if (typeof Feed !== 'undefined' && Feed.toast) {
            Feed.toast('Восстановление серии за 35 ★ откроется вместе с оплатой в Telegram Stars.', { type: 'info', ms: 4000 });
        }
    });
}
if ($('streakGoFeedBtn')) {
    $('streakGoFeedBtn').addEventListener('click', () => {
        TG.tap();
        show(FEED);
    });
}

document.addEventListener('wave:notification', () => {
    pulseState.fetchedAt = 0;
    streakState.fetchedAt = 0;
    if (step === DONE) loadProfilePulse(true);
    if (step === STREAK || step === FEED) loadProfileStreak(true);
});

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
        if (step === DONE && Date.now() - pulseState.fetchedAt >= 10000) loadProfilePulse(true);
        if ((step === STREAK || step === FEED) && Date.now() - streakState.fetchedAt >= 10000) loadProfileStreak(true);
    }
});

function syncFormFromProfile() {
    $('nameInput').value = profile.name;
    setWheel(profile.age);
    [['genderChips', 'gender'], ['lookingChips', 'looking']].forEach(([id, key]) =>
        $(id).querySelectorAll('.chip').forEach((c) => c.classList.toggle('selected', c.dataset.value === profile[key])));
    $('cityInput').value = profile.city;
    $('bioInput').value = profile.bio;
    onBioInput(); paintIntents(); paintPhoto();
}

/* ---------- точечное редактирование профиля и предпросмотр ---------- */
const EDIT_TITLES = {
    name: 'Имя в анкете',
    age: 'Возраст',
    gender: 'Пол и кого ищу',
    intents: 'Цели и интересы',
    bio: 'О себе'
};

const editSheetState = {
    section: null,
    age: 22,
    gender: '',
    looking: '',
    intents: [],
    saving: false,
    wheelBuilt: false,
    lastWheelIdx: -1
};

function paintEditWheel(age) {
    const list = $('editAgeList');
    if (!list) return;
    const items = list.children;
    const nextIdx = age - AGE_MIN;
    if (editSheetState.lastWheelIdx >= 0 && editSheetState.lastWheelIdx !== nextIdx && items[editSheetState.lastWheelIdx]) {
        items[editSheetState.lastWheelIdx].classList.remove('selected');
    }
    if (items[nextIdx]) items[nextIdx].classList.add('selected');
    editSheetState.lastWheelIdx = nextIdx;
}

function setEditWheel(age) {
    const clamped = Math.min(AGE_MAX, Math.max(AGE_MIN, Number(age) || 22));
    editSheetState.age = clamped;
    const list = $('editAgeList');
    if (list) list.scrollTop = (clamped - AGE_MIN) * ITEM_H;
    paintEditWheel(clamped);
}

function buildEditAgeWheel() {
    if (editSheetState.wheelBuilt) return;
    const list = $('editAgeList');
    if (!list) return;
    editSheetState.wheelBuilt = true;
    const frag = document.createDocumentFragment();
    for (let a = AGE_MIN; a <= AGE_MAX; a++) {
        const item = document.createElement('div');
        item.className = 'wheel-item';
        item.textContent = String(a);
        frag.appendChild(item);
    }
    list.innerHTML = '';
    list.appendChild(frag);
    list.addEventListener('scroll', () => {
        const idx = Math.min(AGE_MAX - AGE_MIN, Math.max(0, Math.round(list.scrollTop / ITEM_H)));
        const age = AGE_MIN + idx;
        if (age !== editSheetState.age) {
            editSheetState.age = age;
            paintEditWheel(age);
            TG.pick();
        }
    }, { passive: true });
    list.addEventListener('click', (e) => {
        const item = e.target.closest('.wheel-item');
        if (!item) return;
        const idx = Array.prototype.indexOf.call(list.children, item);
        if (idx >= 0) list.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' });
    });
}

function syncEditChips(groupId, value) {
    const box = $(groupId);
    if (!box) return;
    box.querySelectorAll('.chip').forEach((c) => c.classList.toggle('selected', c.dataset.value === value));
}

function syncEditIntents() {
    const box = $('editIntentChips');
    if (box) {
        box.querySelectorAll('.chip').forEach((c) => c.classList.toggle('selected', editSheetState.intents.includes(c.dataset.value)));
    }
    if ($('editIntentCount')) {
        $('editIntentCount').textContent = editSheetState.intents.length + ' / ' + MAX_INTENTS;
    }
}

function buildEditIntents() {
    const box = $('editIntentChips');
    if (!box || box.children.length) return;
    Object.entries(INTENTS).forEach(([k, v]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip sm';
        btn.dataset.value = k;
        btn.textContent = v;
        box.appendChild(btn);
    });
    box.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        const key = chip.dataset.value;
        clearErr('profileEditError');
        const idx = editSheetState.intents.indexOf(key);
        if (idx >= 0) {
            editSheetState.intents.splice(idx, 1);
            TG.pick();
        } else if (editSheetState.intents.length >= MAX_INTENTS) {
            fail(null, $('profileEditError'), 'Можно выбрать не больше ' + MAX_INTENTS);
            return;
        } else {
            editSheetState.intents.push(key);
            TG.pick();
        }
        syncEditIntents();
    });
}

function closeProfileEdit(force = false) {
    const sh = $('profileEditSheet');
    if (!sh || sh.hidden || (editSheetState.saving && !force)) return;
    if (typeof Feed !== 'undefined' && Feed.resetSheetState) Feed.resetSheetState(sh);
    sh.hidden = true;
    editSheetState.section = null;
    clearErr('profileEditError');
    applyBack();
}

function openProfileEdit(section) {
    if (section === 'photo') {
        if (photoUpdating) return;
        TG.tap();
        if ($('profilePhotoFile')) $('profilePhotoFile').click();
        return;
    }
    if (section === 'city') {
        TG.tap();
        changeCityFromFeed(DONE);
        return;
    }
    const sh = $('profileEditSheet');
    if (!sh) return;
    TG.tap();
    if (typeof Feed !== 'undefined' && Feed.resetSheetState) Feed.resetSheetState(sh);

    editSheetState.section = section;
    clearErr('profileEditError');
    if ($('profileEditTitle')) $('profileEditTitle').textContent = EDIT_TITLES[section] || 'Редактирование';

    sh.querySelectorAll('.prof-edit-pane').forEach((p) => {
        p.hidden = p.dataset.editPane !== section;
    });

    if (section === 'name' && $('editNameInput')) {
        $('editNameInput').classList.remove('error');
        $('editNameInput').value = profile.name || '';
    } else if (section === 'age') {
        buildEditAgeWheel();
        editSheetState.age = Number(profile.age) || 22;
    } else if (section === 'gender') {
        editSheetState.gender = profile.gender || '';
        editSheetState.looking = profile.looking || '';
        syncEditChips('editGenderChips', editSheetState.gender);
        syncEditChips('editLookingChips', editSheetState.looking);
    } else if (section === 'intents') {
        buildEditIntents();
        editSheetState.intents = Array.isArray(profile.intents) ? profile.intents.slice() : [];
        syncEditIntents();
    } else if (section === 'bio' && $('editBioInput')) {
        $('editBioInput').value = profile.bio || '';
        if ($('editBioCount')) $('editBioCount').textContent = String($('editBioInput').value.length);
    }

    if ($('profileEditBody')) $('profileEditBody').scrollTop = 0;
    sh.hidden = false;
    TG.back(closeProfileEdit);
    requestAnimationFrame(() => {
        if (typeof Feed !== 'undefined' && Feed.syncSheetScrollable && $('profileEditBody')) {
            Feed.syncSheetScrollable($('profileEditBody'));
        }
    });

    if (section === 'age') {
        requestAnimationFrame(() => setEditWheel(editSheetState.age));
    } else if (section === 'name' && $('editNameInput')) {
        setTimeout(() => $('editNameInput').focus(), 220);
    } else if (section === 'bio' && $('editBioInput')) {
        setTimeout(() => $('editBioInput').focus(), 220);
    }
}

async function saveProfileEdit() {
    const sec = editSheetState.section;
    if (!sec || editSheetState.saving) return;
    const errEl = $('profileEditError');
    clearErr('profileEditError');

    const snapshot = {
        name: profile.name,
        age: profile.age,
        gender: profile.gender,
        looking: profile.looking,
        intents: Array.isArray(profile.intents) ? profile.intents.slice() : [],
        bio: profile.bio
    };

    let feedNeedsReload = false;

    if (sec === 'name') {
        const input = $('editNameInput');
        const nextName = input.value.trim().replace(/\s+/g, ' ');
        if (nextName.length < 2) return fail(input, errEl, 'Введите имя — минимум 2 символа');
        if (nextName.length > 20) return fail(input, errEl, 'Имя слишком длинное — максимум 20 символов');
        profile.name = nextName;
    } else if (sec === 'age') {
        if (editSheetState.age !== profile.age) feedNeedsReload = true;
        profile.age = editSheetState.age;
    } else if (sec === 'gender') {
        if (!editSheetState.gender || !editSheetState.looking) {
            return fail(null, errEl, 'Выберите оба варианта, чтобы продолжить');
        }
        if (editSheetState.looking !== profile.looking || editSheetState.gender !== profile.gender) {
            feedNeedsReload = true;
        }
        profile.gender = editSheetState.gender;
        profile.looking = editSheetState.looking;
    } else if (sec === 'intents') {
        if (!editSheetState.intents.length) {
            return fail(null, errEl, 'Выберите хотя бы один вариант');
        }
        const prevSet = snapshot.intents.join(',');
        const nextSet = editSheetState.intents.join(',');
        if (prevSet !== nextSet) feedNeedsReload = true;
        profile.intents = editSheetState.intents.slice();
    } else if (sec === 'bio') {
        profile.bio = $('editBioInput').value.trim().slice(0, 300);
    }

    const saveBtn = $('profileEditSaveBtn');
    const prevBtnText = saveBtn ? saveBtn.textContent : 'Сохранить';
    editSheetState.saving = true;
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Сохраняем…';
    }

    try {
        if (dbOn()) {
            const tu = TG.user();
            if (tu && tu.username) profile.tg_username = tu.username;
            await Supa.saveProfile(profile);
            setSync(true);
        }
        saveProfile();
        syncFormFromProfile();
        renderDone();
        if (typeof Nav !== 'undefined' && Nav.renderSettings) Nav.renderSettings();
        if (feedNeedsReload && typeof Feed !== 'undefined' && Feed.onCityChanged) {
            Feed.onCityChanged();
        }
        editSheetState.saving = false;
        closeProfileEdit(true);
        TG.ok();
        if (typeof Feed !== 'undefined' && Feed.toast) Feed.toast('Профиль обновлён', { type: 'ok' });
    } catch (err) {
        console.error('Profile section save error:', err);
        Object.assign(profile, snapshot);
        fail(null, errEl, 'Не удалось сохранить изменения. Проверьте интернет');
    } finally {
        editSheetState.saving = false;
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = prevBtnText;
        }
    }
}

function closeProfilePreview() {
    const modal = $('profilePreviewModal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if ($('profilePreviewCard')) $('profilePreviewCard').innerHTML = '';
    applyBack();
}

function openProfilePreview() {
    const modal = $('profilePreviewModal');
    const card = $('profilePreviewCard');
    if (!modal || !card) return;
    TG.tap();
    if (typeof Feed !== 'undefined' && Feed.renderPreviewCard) {
        Feed.renderPreviewCard(card, { ...profile, is_premium: isPremium() });
    }
    modal.hidden = false;
    TG.back(closeProfilePreview);
}

/* ---------- профиль <-> форма ---------- */
function applyProfile(p) {
    const keepUrl = (p.photo_path && p.photo_path === profile.photo_path && profile.photo_url) ? profile.photo_url : '';
    Object.assign(profile, {
        name: p.name || '', age: p.age || 22, gender: p.gender || '', looking: p.looking || '',
        city: p.city || '', intents: Array.isArray(p.intents) ? p.intents : [],
        photo_path: p.photo_path || '',
        photo_url: (p.photo_url || '').startsWith('data:') ? p.photo_url : keepUrl, bio: p.bio || '',
        tg_username: p.tg_username || '',
        premium_until: p.premium_until || null,
        is_incognito: !!(p.is_incognito && p.premium_until && new Date(p.premium_until).getTime() > Date.now())
    });
    $('nameInput').value = profile.name;
    setWheel(profile.age);
    [['genderChips', 'gender'], ['lookingChips', 'looking']].forEach(([id, key]) =>
        $(id).querySelectorAll('.chip').forEach((c) => c.classList.toggle('selected', c.dataset.value === profile[key])));
    $('cityInput').value = profile.city;
    $('bioInput').value = profile.bio;
    onBioInput(); paintIntents(); paintPhoto();
    syncPremiumUI();

    // 💡 ЕСЛИ ЕСТЬ ПУТЬ К ФОТО, НО НЕТ ССЫЛКИ — СРАЗУ ЗАПРАШИВАЕМ ИЗ SUPABASE
    if (profile.photo_path && !profile.photo_url && dbOn()) {
        refreshPhoto();
    }
}
function resetLocalAccount() {
    try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem('wave_search_prefs');
        localStorage.removeItem('wave_blocked_local');
        localStorage.removeItem('wave_seen_waves');
        localStorage.removeItem('wave_city_auto_expanded');
        localStorage.removeItem('wave_wa');
    } catch (e) {}
    applyProfile({});
    const u = TG.user();
    if (u && u.first_name) $('nameInput').value = u.first_name.slice(0, 20);
    if (typeof Nav !== 'undefined') Nav.renderDrawer();
    show(0);
}
function editProfile() { 
    applyProfile(profile); 
    show(1); 
    // Если картинка была, но ссылка протухла/очистилась — обновляем
    if (profile.photo_path && !profile.photo_url) {
        refreshPhoto();
    }
}

/* ---------- init ---------- */
let debugToggleBound = false;
function bindDebugToggle() {
    const logo = document.querySelector('.logo-area h1');
    const paint = () => { if (logo) logo.textContent = DEBUG ? 'WAVE·dev' : 'WAVE'; };
    if (!canUseDebug()) {
        DEBUG = false;
        try { localStorage.removeItem('wave_debug'); } catch (e) {}
        paint();
        return;
    }
    DEBUG = localStorage.getItem('wave_debug') === '1';
    paint();
    if (debugToggleBound) return;
    debugToggleBound = true;
    let taps = 0, timer;
    const onTap = () => {
        if (!canUseDebug()) return;
        taps++; clearTimeout(timer); timer = setTimeout(() => { taps = 0; }, 1500);
        if (taps < 5) return;
        taps = 0; DEBUG = !DEBUG;
        try {
            localStorage.setItem('wave_debug', DEBUG ? '1' : '0');
        } catch (e) {}
        document.dispatchEvent(new CustomEvent('wave:debug-change', { detail: { debug: DEBUG } }));
        if (typeof Nav !== 'undefined' && Nav.renderSettings) Nav.renderSettings();
        paint(); setSync(false); TG.ok();
    };
    [logo, $('doneTitle')].forEach((el) => el && el.addEventListener('click', onTap));
}

/* ---------- вход из браузера через бота @DatingWave_bot ---------- */
const browserAuthState = {
    active: false,
    code: '',
    botUrl: '',
    expiresAt: 0,
    timer: null
};

function stopBrowserAuthPolling() {
    browserAuthState.active = false;
    browserAuthState.code = '';
    if (browserAuthState.timer) {
        clearTimeout(browserAuthState.timer);
        browserAuthState.timer = null;
    }
}

function showBrowserAuthError(msg, allowRetry = true) {
    const status = $('browserAuthStatus');
    const openLink = $('browserAuthOpenLink');
    const copyBtn = $('browserAuthCopyBtn');
    const errEl = $('browserAuthError');
    const retryBtn = $('browserAuthRetryBtn');
    if (status) status.hidden = true;
    if (openLink) openLink.hidden = true;
    if (copyBtn) copyBtn.hidden = true;
    if (errEl) errEl.textContent = msg || '';
    if (retryBtn) retryBtn.hidden = !allowRetry;
}

function closeBrowserAuth() {
    const modal = $('browserAuthModal');
    stopBrowserAuthPolling();
    if (!modal || modal.hidden) return;
    if (typeof Feed !== 'undefined' && Feed.resetSheetState) Feed.resetSheetState(modal);
    modal.hidden = true;
    applyBack();
}

async function copyBrowserAuthLink() {
    if (!browserAuthState.botUrl) return;
    TG.tap();
    const url = browserAuthState.botUrl;
    let copied = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
            await navigator.clipboard.writeText(url);
            copied = true;
        } catch (e) {}
    }
    if (!copied) {
        try {
            const ta = document.createElement('textarea');
            ta.value = url;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
            document.body.appendChild(ta);
            ta.select();
            ta.setSelectionRange(0, url.length);
            copied = document.execCommand('copy');
            ta.remove();
        } catch (e) {}
    }
    const btn = $('browserAuthCopyBtn');
    const span = btn ? btn.querySelector('span') : null;
    if (copied && span) {
        const prev = span.textContent;
        span.textContent = 'Ссылка скопирована';
        setTimeout(() => {
            if (span.isConnected) span.textContent = prev;
        }, 2000);
    }
    if (typeof Feed !== 'undefined' && Feed.toast) {
        Feed.toast(copied ? 'Ссылка для входа скопирована' : 'Не удалось скопировать ссылку', { type: copied ? 'ok' : 'error' });
    }
}

async function pollBrowserAuthTick(expectedCode) {
    if (!browserAuthState.active || browserAuthState.code !== expectedCode) return;
    if (Date.now() > browserAuthState.expiresAt) {
        stopBrowserAuthPolling();
        showBrowserAuthError('Время ожидания истекло. Сформируйте новую ссылку.', true);
        return;
    }
    try {
        const res = await Supa.pollBrowserAuth(expectedCode);
        if (!browserAuthState.active || browserAuthState.code !== expectedCode) return;
        if (res && res.status === 'authenticated') {
            stopBrowserAuthPolling();
            const modal = $('browserAuthModal');
            if (modal) {
                if (typeof Feed !== 'undefined' && Feed.resetSheetState) Feed.resetSheetState(modal);
                modal.hidden = true;
            }
            resetBrowserViewport();
            TG.ok();
            bindDebugToggle();
            syncAuthVisibility();

            try {
                const remote = await Supa.loadProfile();
                if (remote) {
                    applyProfile(remote);
                    saveProfile();
                    if (typeof remote.is_hidden === 'boolean' && typeof Feed !== 'undefined' && Feed.setSearchPrefs) {
                        Feed.setSearchPrefs({ isHidden: remote.is_hidden });
                    }
                    renderDone();
                    route();
                    setSync(true);
                    refreshPhoto();
                    Supa.syncTimezone().catch(() => {});
                    loadProfileStreak(true).catch(() => {});
                } else {
                    const u = TG.user();
                    if (u && u.first_name && !$('nameInput').value.trim()) {
                        $('nameInput').value = u.first_name.slice(0, 20);
                    }
                    show(1);
                }
                if (typeof Nav !== 'undefined' && Nav.renderSettings) Nav.renderSettings();
                if (typeof Feed !== 'undefined' && Feed.toast) {
                    Feed.toast('Вход выполнен', { type: 'ok', ms: 2800 });
                }
            } catch (syncErr) {
                console.error('Post-login profile load error:', syncErr);
                show(1);
                if (typeof Feed !== 'undefined' && Feed.toast) {
                    Feed.toast('Вход выполнен, но не удалось загрузить анкету', { type: 'error' });
                }
            }
            return;
        }
        if (res && res.status === 'cancelled') {
            stopBrowserAuthPolling();
            showBrowserAuthError('Вход отменён в боте. Нажмите ниже, чтобы попробовать снова.', true);
            return;
        }
        if (res && res.status === 'expired') {
            stopBrowserAuthPolling();
            showBrowserAuthError('Ссылка устарела. Получите новую и подтвердите вход в боте.', true);
            return;
        }
    } catch (err) {
        console.warn('Browser auth poll error:', err);
    }
    if (browserAuthState.active && browserAuthState.code === expectedCode) {
        browserAuthState.timer = setTimeout(() => pollBrowserAuthTick(expectedCode), 2000);
    }
}

async function startBrowserAuthFlow() {
    const status = $('browserAuthStatus');
    const statusText = $('browserAuthStatusText');
    const openLink = $('browserAuthOpenLink');
    const copyBtn = $('browserAuthCopyBtn');
    const errEl = $('browserAuthError');
    const retryBtn = $('browserAuthRetryBtn');

    stopBrowserAuthPolling();
    browserAuthState.active = true;
    browserAuthState.botUrl = '';

    if (errEl) errEl.textContent = '';
    if (retryBtn) retryBtn.hidden = true;
    if (openLink) openLink.hidden = true;
    if (copyBtn) copyBtn.hidden = true;
    if (status) status.hidden = false;
    if (statusText) statusText.textContent = 'Подготавливаем ссылку для входа…';

    try {
        const res = await Supa.startBrowserAuth();
        if (!browserAuthState.active) return;
        const code = res && res.code;
        const botUrl = res && (res.botUrl || res.bot_url);
        const expiresIn = Math.max(60, Number((res && (res.expiresIn || res.expires_in)) || 300));
        if (!code || !botUrl) throw new Error('Некорректный ответ сервера входа');

        browserAuthState.code = code;
        browserAuthState.botUrl = botUrl;
        browserAuthState.expiresAt = Date.now() + expiresIn * 1000;

        if (openLink) {
            openLink.href = botUrl;
            openLink.hidden = false;
        }
        if (copyBtn) copyBtn.hidden = false;
        if (statusText) statusText.textContent = 'Ждём подтверждения в @DatingWave_bot…';

        browserAuthState.timer = setTimeout(() => pollBrowserAuthTick(code), 2000);
    } catch (err) {
        if (!browserAuthState.active) return;
        const code = err && err.code;
        const msg = String((err && err.message) || '');
        console.warn('Browser auth start unavailable:', msg);
        let friendly = 'Не удалось создать ссылку для входа. Проверьте интернет и попробуйте снова.';
        if (code === 'OFFLINE') {
            friendly = 'Нет подключения к интернету. Проверьте сеть и попробуйте снова.';
        } else if (code === 'NOT_DEPLOYED' || (err && err.status === 404)) {
            friendly = 'Сервис входа (browser-auth) ещё не развёрнут в Supabase. Выполните шаги из supabase/BROWSER_AUTH_SETUP.md и нажмите «Попробовать ещё раз».';
        } else if (code === 'CORS_OR_NETWORK' || (err && err.status === 403)) {
            friendly = 'Браузерный домен пока не разрешён на сервере входа — проверьте деплой browser-auth и добавьте адрес сайта в ALLOWED_ORIGINS в Supabase.';
        } else if ((err && (err.status === 500 || err.status === 503)) || /SCHEMA_MISSING|PERMISSION_DENIED|Permission denied|Failed to start auth|Server misconfigured/i.test(msg)) {
            friendly = /PERMISSION_DENIED|Permission denied/i.test(msg)
                ? 'Нет прав доступа (GRANT) для таблиц браузерного входа — выполните SQL из supabase/sql/browser_auth.sql в Supabase SQL Editor.'
                : 'В Supabase не применены таблицы или права для браузерного входа — выполните SQL из supabase/sql/browser_auth.sql и проверьте секреты функции browser-auth.';
        }
        showBrowserAuthError(friendly, true);
    }
}

function openBrowserAuth() {
    const modal = $('browserAuthModal');
    if (!modal || typeof Supa === 'undefined' || typeof Supa.startBrowserAuth !== 'function') return;
    TG.tap();
    if (typeof Feed !== 'undefined' && Feed.resetSheetState) Feed.resetSheetState(modal);
    modal.hidden = false;
    syncWebBackBtn(false);
    TG.back(closeBrowserAuth);
    startBrowserAuthFlow();
}

function bindLandingDeck() {
    const deck = $('landingDeck');
    if (!deck) return;
    const flip = () => {
        const cards = deck.querySelectorAll('.landing-card');
        if (cards.length < 2) return;
        TG.pick();
        cards.forEach((c) => {
            const wasFront = c.classList.contains('is-front');
            c.classList.toggle('is-front', !wasFront);
            c.classList.toggle('is-back', wasFront);
        });
    };
    let sx = 0, sy = 0, swiped = false;
    deck.addEventListener('pointerdown', (e) => {
        sx = e.clientX;
        sy = e.clientY;
        swiped = false;
    });
    deck.addEventListener('pointermove', (e) => {
        if (!sx || swiped) return;
        const dx = e.clientX - sx;
        const dy = e.clientY - sy;
        if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy)) {
            swiped = true;
            flip();
        }
    });
    deck.addEventListener('pointerup', () => { sx = 0; sy = 0; });
    deck.addEventListener('pointercancel', () => { sx = 0; sy = 0; });
    deck.addEventListener('click', () => {
        if (!swiped) flip();
        swiped = false;
    });
    deck.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            flip();
        }
    });
}

function init() {
    buildDots();
    bindDebugToggle();
    bindLandingDeck();
    initPhotoCropper();
    buildAgeWheel();
    $('intentChips').innerHTML = Object.entries(INTENTS)
        .map(([k, v]) => `<button type="button" class="chip sm" data-value="${k}">${v}</button>`).join('');
    syncAuthVisibility();

    if (typeof TG.onBackChange === 'function') {
        TG.onBackChange((hasBack) => syncWebBackBtn(hasBack));
    }
    if ($('webBackBtn')) {
        $('webBackBtn').addEventListener('click', () => {
            TG.tap();
            TG.triggerBack();
        });
    }
    if (isBrowserMode()) {
        const snapViewport = (nudge = false) => {
            const active = document.activeElement;
            if (active && active.matches && active.matches('input, textarea, select')) return;
            resetBrowserViewport(!!nudge);
        };
        document.addEventListener('focusout', () => setTimeout(() => snapViewport(false), 90), true);
        window.addEventListener('pageshow', () => snapViewport(true));
        window.addEventListener('resize', () => snapViewport(false), { passive: true });
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') setTimeout(() => snapViewport(true), 60);
        });
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', () => snapViewport(false), { passive: true });
        }
        setTimeout(() => snapViewport(false), 260);
    }

    if ($('browserAuthCloseBtn')) $('browserAuthCloseBtn').addEventListener('click', () => { TG.pick(); closeBrowserAuth(); });
    if ($('browserAuthCancelBtn')) $('browserAuthCancelBtn').addEventListener('click', () => { TG.pick(); closeBrowserAuth(); });
    if ($('browserAuthCopyBtn')) $('browserAuthCopyBtn').addEventListener('click', copyBrowserAuthLink);
    if ($('browserAuthRetryBtn')) $('browserAuthRetryBtn').addEventListener('click', () => { TG.tap(); startBrowserAuthFlow(); });
    if ($('browserAuthModal')) {
        $('browserAuthModal').addEventListener('click', (e) => {
            if (e.target === $('browserAuthModal') && !$('browserAuthModal').classList.contains('is-closing')) {
                closeBrowserAuth();
            }
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && $('browserAuthModal') && !$('browserAuthModal').hidden) {
            closeBrowserAuth();
        }
    });
    document.addEventListener('wave:open-browser-auth', openBrowserAuth);
    document.addEventListener('wave:auth-expired', () => {
        if (typeof Feed !== 'undefined' && Feed.resetSession) Feed.resetSession();
        resetLocalAccount();
        syncAuthVisibility();
        if (typeof Feed !== 'undefined' && Feed.toast) {
            Feed.toast('Сессия в браузере завершилась — войдите снова', { type: 'info', ms: 4200 });
        }
    });

    const u = TG.user();
    if (u && u.first_name) $('nameInput').value = u.first_name.slice(0, 20);

    // Кнопки подключаем первыми — работают, даже если что-то дальше не загрузится
    $('startButton').addEventListener('click', () => {
        TG.tap();
        if (isBrowserMode() && !dbOn()) {
            openBrowserAuth();
            return;
        }
        show(1);
    });
    $('nameNext').addEventListener('click', submitName);
    $('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitName(); });
    $('ageNext').addEventListener('click', () => { TG.tap(); show(3); });
    bindChips('genderChips', 'gender');
    bindChips('lookingChips', 'looking');
    $('genderNext').addEventListener('click', submitGender);

    $('cityInput').addEventListener('input', renderCities);
    $('cityInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitCity(); });
    $('cityList').addEventListener('click', (e) => {
        const b = e.target.closest('.city-item');
        if (!b) return;
        $('cityInput').value = b.dataset.city; clearErr('cityError'); TG.pick(); renderCities();
    });
    $('cityNext').addEventListener('click', submitCity);
    if (typeof Supa !== 'undefined') {
        const afterSplash = window.__waveSplashDone || Promise.resolve();
        afterSplash.then(() => {
            const scheduleCities = () => ensureCitiesLoaded();
            if (typeof requestIdleCallback === 'function') requestIdleCallback(scheduleCities, { timeout: 1500 });
            else setTimeout(scheduleCities, 400);
        });
    }

    $('intentChips').addEventListener('click', (e) => {
        const c = e.target.closest('.chip');
        if (c) toggleIntent(c.dataset.value);
    });
    $('intentsNext').addEventListener('click', submitIntents);

    $('avatarPick').addEventListener('click', () => $('photoFile').click());
    $('photoFile').addEventListener('change', onPhotoChosen);
    $('photoNext').addEventListener('click', submitPhoto);

    $('bioInput').addEventListener('input', onBioInput);
    $('bioNext').addEventListener('click', finish);
    $('resetBtn').addEventListener('click', editProfile);
    if ($('profilePhotoBtn')) $('profilePhotoBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        if (photoUpdating) return;
        TG.tap();
        if ($('profilePhotoFile')) $('profilePhotoFile').click();
    });
    if ($('profilePhotoFile')) $('profilePhotoFile').addEventListener('change', onProfilePhotoChosen);

    if ($('profilePreviewBtn')) $('profilePreviewBtn').addEventListener('click', openProfilePreview);
    if ($('profilePreviewCloseBtn')) $('profilePreviewCloseBtn').addEventListener('click', () => { TG.tap(); closeProfilePreview(); });
    if ($('profilePreviewStage')) $('profilePreviewStage').addEventListener('click', (e) => {
        if (e.target === $('profilePreviewStage')) closeProfilePreview();
    });
    if ($('profileCheckUsernameBtn')) $('profileCheckUsernameBtn').addEventListener('click', checkProfileUsername);

    if ($('profileSections')) $('profileSections').addEventListener('click', (e) => {
        const row = e.target.closest('[data-edit-section]');
        if (!row) return;
        openProfileEdit(row.dataset.editSection);
    });
    if ($('profileEditCloseBtn')) $('profileEditCloseBtn').addEventListener('click', () => { TG.tap(); closeProfileEdit(); });
    if ($('profileEditSaveBtn')) $('profileEditSaveBtn').addEventListener('click', saveProfileEdit);
    if ($('editNameInput')) $('editNameInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') saveProfileEdit();
    });
    if ($('editGenderChips')) $('editGenderChips').addEventListener('click', (e) => {
        const c = e.target.closest('.chip');
        if (!c) return;
        TG.pick();
        editSheetState.gender = c.dataset.value || '';
        syncEditChips('editGenderChips', editSheetState.gender);
        clearErr('profileEditError');
    });
    if ($('editLookingChips')) $('editLookingChips').addEventListener('click', (e) => {
        const c = e.target.closest('.chip');
        if (!c) return;
        TG.pick();
        editSheetState.looking = c.dataset.value || '';
        syncEditChips('editLookingChips', editSheetState.looking);
        clearErr('profileEditError');
    });
    if ($('editBioInput')) $('editBioInput').addEventListener('input', () => {
        if ($('editBioCount')) $('editBioCount').textContent = String($('editBioInput').value.length);
    });
    if ($('profileEditSheet')) $('profileEditSheet').addEventListener('click', (e) => {
        if (e.target === $('profileEditSheet') && !$('profileEditSheet').classList.contains('is-closing')) {
            closeProfileEdit();
        }
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if ($('photoViewer') && !$('photoViewer').hidden) return;
        if ($('profileEditSheet') && !$('profileEditSheet').hidden) {
            closeProfileEdit();
            return;
        }
        if ($('profilePreviewModal') && !$('profilePreviewModal').hidden) {
            closeProfilePreview();
        }
    });
    setTimeout(() => {
        if (typeof Feed !== 'undefined' && Feed.initSheetSwipe && $('profileEditSheet')) {
            Feed.initSheetSwipe($('profileEditSheet'), closeProfileEdit);
        }
        if (typeof Feed !== 'undefined' && Feed.initSheetSwipe && $('browserAuthModal')) {
            Feed.initSheetSwipe($('browserAuthModal'), closeBrowserAuth);
        }
    }, 0);

    const bootDone = () => {
        if (window.__waveBoot && typeof window.__waveBoot.done === 'function') {
            window.__waveBoot.done();
        }
    };
    const setBootStatus = (msg) => {
        if (window.__waveBoot && typeof window.__waveBoot.setStatus === 'function') {
            window.__waveBoot.setStatus(msg);
        }
    };

    // Сохранённый локально профиль (в браузере без активной сессии остаёмся на экране входа)
    const saved = loadProfile();
    const hasLocalRoute = !!(saved && saved.name && (!isBrowserMode() || dbOn()));
    if (hasLocalRoute) {
        applyProfile(saved); route(); setSync(false); refreshPhoto();
        if (step !== FEED) bootDone();
        else setBootStatus('Готовим ленту…');
    } else if (!dbOn()) {
        const heroImgs = Array.from(document.querySelectorAll('.landing-card img'));
        const decodeHero = Promise.all(heroImgs.map((im) => {
            if (im.complete && im.naturalWidth > 0) {
                return typeof im.decode === 'function' ? im.decode().catch(() => {}) : Promise.resolve();
            }
            return new Promise((res) => {
                im.addEventListener('load', () => {
                    if (typeof im.decode === 'function') im.decode().then(res, res);
                    else res();
                }, { once: true });
                im.addEventListener('error', res, { once: true });
            });
        }));
        Promise.race([decodeHero, new Promise((r) => setTimeout(r, 650))]).then(bootDone);
    } else {
        setBootStatus('Загружаем профиль…');
    }

    // Источник правды — БД
    if (dbOn()) {
        Supa.loadProfile().then(async (remote) => {
            bindDebugToggle();
            syncAuthVisibility();
            if (remote) {
                applyProfile(remote); saveProfile();
                if (typeof remote.is_hidden === 'boolean' && typeof Feed !== 'undefined' && Feed.setSearchPrefs) {
                    Feed.setSearchPrefs({ isHidden: remote.is_hidden });
                }
                if (step === 0) {
                    route();
                    if (step !== FEED) bootDone();
                    else setBootStatus('Готовим ленту…');
                } else if (step !== FEED) {
                    bootDone();
                }
                setSync(true);
                refreshPhoto();
                Supa.syncTimezone().catch(() => {});
                loadProfileStreak(true).catch(() => {});
            } else if (saved && isComplete()) {
                if (saved.photo_url && saved.photo_url.startsWith('data:')) {
                    await pushRemote(); saveProfile(); setSync(true);
                    bootDone();
                } else {
                    if (typeof Feed !== 'undefined' && Feed.resetSession) Feed.resetSession();
                    resetLocalAccount();
                    bootDone();
                }
            } else {
                bootDone();
            }
        }).catch((e) => {
            if (e && (e.code === 'NOT_DEPLOYED' || e.code === 'CORS_OR_NETWORK' || e.code === 'OFFLINE')) {
                console.warn('Sync paused:', e.message);
            } else {
                console.error('Sync error:', e);
            }
            setSync(false, e.message);
            bootDone();
        });
    }
}

init();