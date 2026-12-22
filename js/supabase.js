/* Лёгкий клиент Supabase без SDK (fetch). Anon-ключ публичный — безопасность даёт RLS. */
const SUPA_URL = 'https://jutfmqseclffgyfchiqv.supabase.co';
const SUPA_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1dGZtcXNlY2xmZmd5ZmNoaXF2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE4Mjg0ODksImV4cCI6MjEwNzQwNDQ4OX0.yggbeiIyIHDgQ0zHXLNmk-8KcyKah0kFO4sy1bs8V5M';

const Supa = (() => {
    const BROWSER_SESSION_KEY = 'wave_browser_session';
    let session = null;   // { token, tg_id, exp } — только в памяти
    let pending = null;   // идущий запрос входа (чтобы не слать несколько одновременно)
    let rt = null;        // подписка realtime
    let rtStatus = 'CLOSED';
    let rtSubscribing = null;
    let lastSeenSentAt = 0;
    let lastSeenDisabled = false;
    let tzSynced = false;
    let tzDisabled = false;
    const signedUrlCache = new Map(); // path -> { url, exp }
    const SUPA_REALTIME_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
    let sdkLoadPromise = null;

    function loadRealtimeSdk() {
        if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve(false);
        if (window.supabase && window.supabase.createClient) return Promise.resolve(true);
        if (sdkLoadPromise) return sdkLoadPromise;
        sdkLoadPromise = new Promise((resolve) => {
            const s = document.createElement('script');
            s.src = SUPA_REALTIME_CDN;
            s.async = true;
            s.onload = () => resolve(!!(window.supabase && window.supabase.createClient));
            s.onerror = () => { sdkLoadPromise = null; resolve(false); };
            document.head.appendChild(s);
        });
        return sdkLoadPromise;
    }

    function getSignedCache(path) {
        if (!path) return '';
        const item = signedUrlCache.get(path);
        if (!item) return '';
        if (item.exp <= Date.now()) {
            signedUrlCache.delete(path);
            return '';
        }
        return item.url;
    }
    function setSignedCache(path, url, expiresIn = 3600) {
        if (!path || !url) return;
        const ttlMs = Math.max(60, expiresIn - 300) * 1000;
        signedUrlCache.set(path, { url, exp: Date.now() + ttlMs });
    }

    function getBrowserToken() {
        try { return localStorage.getItem(BROWSER_SESSION_KEY) || ''; } catch (e) { return ''; }
    }
    function setBrowserToken(tok) {
        try {
            if (tok) localStorage.setItem(BROWSER_SESSION_KEY, tok);
            else localStorage.removeItem(BROWSER_SESSION_KEY);
        } catch (e) {}
    }

    const initData = () => (window.Telegram && Telegram.WebApp && Telegram.WebApp.initData) || '';
    const isMiniApp = () => !!initData();
    const isBrowserSession = () => !isMiniApp() && (!!getBrowserToken() || !!(session && session.token));
    const enabled = () => isMiniApp() || isBrowserSession();

    // Достаёт текст ошибки из ответа сервера
    async function errText(res) {
        try {
            const raw = await res.text();
            if (!raw) return '';
            try {
                const j = JSON.parse(raw);
                return j.error || j.message || j.msg || j.details || '';
            } catch (e) {
                return raw.trim().slice(0, 160);
            }
        } catch (e) { return ''; }
    }

    async function parseJsonSafe(res) {
        if (!res || res.status === 204) return null;
        const text = await res.text();
        if (!text || !text.trim()) return null;
        return JSON.parse(text);
    }

    // Срок действия токена (мс). Токен живёт час — без обновления через час все запросы перестали бы проходить.
    const jwtExp = (t) => {
        try {
            const b64 = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
            const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
            return JSON.parse(atob(pad)).exp * 1000;
        } catch (e) { return 0; }
    };

    function syncWebUserFromPayload(j) {
        if (!isMiniApp() && j && j.user && typeof TG !== 'undefined' && typeof TG.setWebUser === 'function') {
            TG.setWebUser(j.user);
        }
    }

    async function callBrowserAuth(payload) {
        const url = `${SUPA_URL}/functions/v1/browser-auth`;
        let res;
        try {
            res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', apikey: SUPA_ANON, Authorization: `Bearer ${SUPA_ANON}` },
                body: JSON.stringify(payload)
            });
        } catch (e) {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                const off = new Error('нет подключения к интернету');
                off.code = 'OFFLINE';
                throw off;
            }
            // Пробуем простой GET без custom-заголовков (не вызывает CORS preflight),
            // чтобы отличить неразвёрнутую функцию (404) от блокировки CORS/ALLOWED_ORIGINS.
            try {
                const probe = await fetch(url, { method: 'GET', cache: 'no-store' });
                if (probe.status === 404) {
                    const notDeployed = new Error('функция browser-auth не развёрнута в Supabase (404)');
                    notDeployed.status = 404;
                    notDeployed.code = 'NOT_DEPLOYED';
                    throw notDeployed;
                }
            } catch (probeErr) {
                if (probeErr && probeErr.code === 'NOT_DEPLOYED') throw probeErr;
            }
            const corsOrNet = new Error('сервер входа недоступен или origin не добавлен в ALLOWED_ORIGINS');
            corsOrNet.code = 'CORS_OR_NETWORK';
            throw corsOrNet;
        }
        if (!res.ok) {
            const t = await errText(res);
            const err = new Error('browser-auth ' + res.status + (t ? ': ' + t : ''));
            err.status = res.status;
            if (res.status === 404) err.code = 'NOT_DEPLOYED';
            else if (res.status === 403) err.code = 'CORS_OR_NETWORK';
            throw err;
        }
        return res.json();
    }

    async function login() {
        const rawInit = initData();
        if (rawInit) {
            let res;
            try {
                res = await fetch(`${SUPA_URL}/functions/v1/telegram-auth`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', apikey: SUPA_ANON, Authorization: `Bearer ${SUPA_ANON}` },
                    body: JSON.stringify({ initData: rawInit })
                });
            } catch (e) {
                throw new Error('функция входа недоступна (' + e.message + ')');
            }
            if (!res.ok) {
                const t = await errText(res);
                throw new Error('auth ' + res.status + (t ? ': ' + t : ''));
            }
            const j = await res.json();
            session = { ...j, exp: jwtExp(j.token) };
            if (rt) rt.client.realtime.setAuth(session.token);   // realtime тоже получает свежий токен
            return session;
        }

        const browserToken = getBrowserToken();
        if (!browserToken) {
            throw new Error('Требуется вход через Telegram');
        }
        try {
            const j = await callBrowserAuth({ action: 'refresh', browser_token: browserToken });
            session = { token: j.token, tg_id: j.tg_id, exp: jwtExp(j.token) };
            syncWebUserFromPayload(j);
            if (rt) rt.client.realtime.setAuth(session.token);
            return session;
        } catch (err) {
            if (err && err.status === 401) {
                setBrowserToken('');
                session = null;
                if (typeof TG !== 'undefined' && typeof TG.setWebUser === 'function') TG.setWebUser(null);
                try { document.dispatchEvent(new CustomEvent('wave:auth-expired')); } catch (e) {}
            }
            throw err;
        }
    }
    async function auth() {
        if (session && session.exp - Date.now() > 120000) return session;   // обновляем за 2 минуты до конца
        if (!pending) pending = login().finally(() => { pending = null; });
        return pending;
    }

    async function rest(path, opts = {}) {
        const s = await auth();
        let res;
        try {
            res = await fetch(`${SUPA_URL}/rest/v1/${path}`, {
                ...opts,
                headers: { apikey: SUPA_ANON, Authorization: `Bearer ${s.token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) }
            });
        } catch (e) {
            throw new Error('база недоступна (' + e.message + ')');
        }
        if (!res.ok) {
            const t = await errText(res);
            throw new Error('db ' + res.status + (t ? ': ' + t : ''));
        }
        return res;
    }

    return {
        enabled,
        isMiniApp,
        isBrowserSession,
        async startBrowserAuth() {
            return await callBrowserAuth({ action: 'start' });
        },
        async pollBrowserAuth(code) {
            const j = await callBrowserAuth({ action: 'poll', code });
            if (j && j.status === 'authenticated' && j.token) {
                if (j.browser_token) setBrowserToken(j.browser_token);
                session = { token: j.token, tg_id: j.tg_id, exp: jwtExp(j.token) };
                syncWebUserFromPayload(j);
                if (rt) rt.client.realtime.setAuth(session.token);
            }
            return j;
        },
        async refreshBrowserSession() {
            session = null;
            return await auth();
        },
        async logoutBrowser() {
            const tok = getBrowserToken();
            setBrowserToken('');
            this.unsubscribeNotifications();
            lastSeenSentAt = 0;
            lastSeenDisabled = false;
            tzSynced = false;
            tzDisabled = false;
            signedUrlCache.clear();
            session = null;
            if (typeof TG !== 'undefined' && typeof TG.setWebUser === 'function') TG.setWebUser(null);
            if (tok) {
                await callBrowserAuth({ action: 'logout', browser_token: tok }).catch(() => {});
            }
        },
        async loadProfile() {
            const s = await auth();
            try {
                const res = await rest(`profiles?tg_id=eq.${s.tg_id}&select=name,age,gender,looking,city,intents,bio,photo_path,is_hidden,tg_username,premium_until,is_incognito`);
                const rows = (await parseJsonSafe(res)) || [];
                return rows[0] || null;
            } catch (err) {
                const msg = (err && err.message) ? String(err.message) : '';
                if (!/^db\s+400\b/i.test(msg)) throw err;
                const res = await rest(`profiles?tg_id=eq.${s.tg_id}&select=name,age,gender,looking,city,intents,bio,photo_path,is_hidden,tg_username`);
                const rows = (await parseJsonSafe(res)) || [];
                return rows[0] || null;
            }
        },
        // Загружает JPEG-аватарку в приватный bucket avatars/{tg_id}/{id}.jpg, возвращает путь
        async uploadAvatar(blob) {
            const s = await auth();
            const randId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
                ? crypto.randomUUID()
                : (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
            const path = `${s.tg_id}/${randId}.jpg`;
            let res;
            try {
                res = await fetch(`${SUPA_URL}/storage/v1/object/avatars/${path}`, {
                    method: 'POST',
                    headers: {
                        apikey: SUPA_ANON,
                        Authorization: `Bearer ${s.token}`,
                        'Content-Type': 'image/jpeg',
                        'x-upsert': 'true',
                        'cache-control': '3600'
                    },
                    body: blob
                });
            } catch (e) { throw new Error('хранилище недоступно (' + e.message + ')'); }
            if (!res.ok) { const t = await errText(res); throw new Error('storage ' + res.status + (t ? ': ' + t : '')); }
            signedUrlCache.delete(path);
            return path;
        },
        // Удаляет файл аватарки из своей папки {tg_id}/ в приватном bucket
        async deleteAvatar(path, tokenOverride, tgIdOverride) {
            if (!path) return;
            const s = tokenOverride ? { token: tokenOverride, tg_id: tgIdOverride } : await auth();
            const prefix = `${s.tg_id}/`;
            if (!String(path).startsWith(prefix)) return;
            signedUrlCache.delete(path);
            try {
                await fetch(`${SUPA_URL}/storage/v1/object/avatars/${path}`, {
                    method: 'DELETE',
                    headers: { apikey: SUPA_ANON, Authorization: `Bearer ${s.token}` }
                });
            } catch (e) {}
        },
        // Временная ссылка на фото из приватного bucket (по умолчанию на 1 час, кэшируется в сессии)
        async signedUrl(path, expiresIn = 3600) {
            const cached = getSignedCache(path);
            if (cached) return cached;
            const s = await auth();
            let res;
            try {
                res = await fetch(`${SUPA_URL}/storage/v1/object/sign/avatars/${path}`, {
                    method: 'POST',
                    headers: { apikey: SUPA_ANON, Authorization: `Bearer ${s.token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ expiresIn })
                });
            } catch (e) { throw new Error('хранилище недоступно (' + e.message + ')'); }
            if (!res.ok) { const t = await errText(res); throw new Error('storage ' + res.status + (t ? ': ' + t : '')); }
            const j = await res.json();
            const url = `${SUPA_URL}/storage/v1${j.signedURL}`;
            setSignedCache(path, url, expiresIn);
            return url;
        },
        // Пакетная генерация подписанных ссылок (1 запрос вместо N) с переиспользованием кэша
        async signedUrls(paths, expiresIn = 3600) {
            const unique = [...new Set((paths || []).filter(Boolean))];
            if (!unique.length) return {};
            const map = {};
            const toFetch = [];
            unique.forEach((p) => {
                const cached = getSignedCache(p);
                if (cached) map[p] = cached;
                else toFetch.push(p);
            });
            if (!toFetch.length) return map;
            const s = await auth();
            const norm = (u) => (u.startsWith('http') ? u : `${SUPA_URL}/storage/v1${u}`);
            try {
                const res = await fetch(`${SUPA_URL}/storage/v1/object/sign/avatars`, {
                    method: 'POST',
                    headers: { apikey: SUPA_ANON, Authorization: `Bearer ${s.token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ expiresIn, paths: toFetch })
                });
                if (res.ok) {
                    const arr = await res.json();
                    if (Array.isArray(arr)) {
                        arr.forEach((item) => {
                            if (item && item.path && item.signedURL) {
                                const url = norm(item.signedURL);
                                map[item.path] = url;
                                setSignedCache(item.path, url, expiresIn);
                            }
                        });
                    }
                }
            } catch (e) {
                console.warn('Batch sign fallback:', e);
            }
            const restPaths = toFetch.filter((p) => !map[p]);
            if (restPaths.length) {
                await Promise.all(restPaths.map((p) =>
                    this.signedUrl(p, expiresIn).then((u) => { map[p] = u; }).catch(() => {})
                ));
            }
            return map;
        },
        // Вызов SQL-функции (RPC): подбор анкет, волны, слоты, мэтчи (учитывает 204 No Content для void-функций в iOS WebKit)
        async rpc(fn, args = {}) {
            const res = await rest('rpc/' + fn, { method: 'POST', body: JSON.stringify(args) });
            return parseJsonSafe(res);
        },
        async setUsername(username) {
            const s = await auth();
            await rest(`profiles?tg_id=eq.${s.tg_id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ tg_username: username }) });
        },
        // Отправляет IANA-таймзону браузера для расчёта серии «На волне» (раз в сессию)
        async syncTimezone() {
            if (!enabled() || tzSynced || tzDisabled) return;
            let tz = '';
            try {
                tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
            } catch (e) {}
            if (!tz) return;
            tzSynced = true;
            try {
                await this.rpc('sync_timezone', { p_tz: tz });
            } catch (e) {
                const msg = String((e && e.message) || '');
                if (/^db\s+404\b/i.test(msg) || msg.includes('PGRST202')) {
                    tzDisabled = true;
                } else {
                    tzSynced = false;
                }
            }
        },
        async myStreak() {
            return await this.rpc('my_streak');
        },
        // Отмечает активность пользователя (не чаще раза в 5 минут) для сортировки ленты
        async touchLastSeen(force = false) {
            if (!enabled() || lastSeenDisabled) return;
            const now = Date.now();
            if (!force && now - lastSeenSentAt < 300000) return;
            lastSeenSentAt = now;
            try {
                await this.rpc('touch_last_seen');
            } catch (e) {
                if (String((e && e.message) || '').includes('db 404')) {
                    lastSeenDisabled = true;
                } else {
                    lastSeenSentAt = 0;
                }
            }
        },
        // Уведомления в реальном времени (Supabase Realtime). Библиотека грузится лениво только при входе в ленту;
        // если не загрузилась — приложение продолжает работать с периодическим опросом.
        isRealtimeConnected() {
            return !!(rt && rtStatus === 'SUBSCRIBED');
        },
        unsubscribeNotifications() {
            rtStatus = 'CLOSED';
            rtSubscribing = null;
            if (!rt) return;
            const cur = rt;
            rt = null;
            try { if (cur.client && cur.channel) cur.client.removeChannel(cur.channel); } catch (e) {}
            try { if (cur.client && cur.client.realtime) cur.client.realtime.disconnect(); } catch (e) {}
        },
        async subscribeNotifications(onInsert) {
            if (rt) return true;
            if (rtSubscribing) return rtSubscribing;
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
            rtSubscribing = (async () => {
                const sdkPromise = (window.supabase && window.supabase.createClient)
                    ? Promise.resolve(true)
                    : loadRealtimeSdk();
                const [sdkReady, s] = await Promise.all([sdkPromise, auth()]);
                if (!sdkReady || !window.supabase || !window.supabase.createClient) return false;
                if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
                const client = window.supabase.createClient(SUPA_URL, SUPA_ANON, {
                    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
                });
                client.realtime.setAuth(s.token);
                rtStatus = 'CONNECTING';
                const channel = client.channel('wave-notifications-' + s.tg_id)
                    .on('postgres_changes',
                        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${s.tg_id}` },
                        (payload) => { try { onInsert(payload.new); } catch (e) { console.error('Realtime handler:', e); } })
                    .subscribe((status, err) => {
                        if (status === 'SUBSCRIBED') {
                            rtStatus = 'SUBSCRIBED';
                        } else {
                            if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                                rtStatus = 'CLOSED';
                            }
                            console.warn('Realtime:', status, err || '');
                        }
                    });
                rt = { client, channel };
                return true;
            })().finally(() => { rtSubscribing = null; });
            return rtSubscribing;
        },
        // Справочник городов (публичный, читается по anon-ключу — вход не нужен)
        async cities() {
            const res = await fetch(`${SUPA_URL}/rest/v1/cities?select=name,region,population&order=population.desc.nullslast&limit=2000`,
                { headers: { apikey: SUPA_ANON, Authorization: `Bearer ${SUPA_ANON}` } });
            if (!res.ok) throw new Error('cities ' + res.status);
            return res.json();
        },
        async saveProfile(p) {
            const s = await auth();
            await rest('profiles?on_conflict=tg_id', {
                method: 'POST',
                headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
                body: JSON.stringify({
                    tg_id: s.tg_id, name: p.name, age: p.age, gender: p.gender, looking: p.looking,
                    city: p.city, intents: p.intents, bio: p.bio || null, photo_path: p.photo_path || null, tg_username: p.tg_username || null,
                    updated_at: new Date().toISOString()
                })
            });
            this.touchLastSeen(true).catch(() => {});
        },
        async resetPasses() {
            await this.rpc('reset_my_passes');
        },
        async unpassProfile(targetId) {
            if (targetId === undefined || targetId === null) return false;
            try {
                const res = await this.rpc('unpass_profile', { p_target: targetId });
                return !!res;
            } catch (e) {
                return false;
            }
        },
        async setIncognito(isIncognito) {
            return await this.rpc('set_incognito', { p_on: !!isIncognito });
        },
        async activateBoost() {
            return await this.rpc('activate_boost');
        },
        async setHidden(isHidden) {
            const s = await auth();
            try {
                await rest(`profiles?tg_id=eq.${s.tg_id}`, {
                    method: 'PATCH',
                    headers: { Prefer: 'return=minimal' },
                    body: JSON.stringify({ is_hidden: !!isHidden, updated_at: new Date().toISOString() })
                });
                return { ok: true };
            } catch (e) {
                const msg = String((e && e.message) || '');
                if (msg.includes('boost_active')) return { ok: false, error: 'boost_active' };
                return { ok: false, error: msg || 'error' };
            }
        },
        async blockUser(targetId) {
            await this.rpc('block_user', { p_target: targetId });
        },
        async unblockUser(targetId) {
            await this.rpc('unblock_user', { p_target: targetId });
        },
        async getBlockedUsers() {
            return await this.rpc('my_blocked_users');
        },
        async reportUser(targetId, reason, details) {
            await this.rpc('report_user', {
                p_target: targetId,
                p_reason: reason || 'other',
                p_details: details || null
            });
        },
        async deleteAccount(photoPath) {
            const s = await auth();
            const token = s.token;
            const tgId = s.tg_id;
            // Сначала удаляем профиль и связанные записи в БД, чтобы при сбое не оставить живой профиль без фото
            try {
                await this.rpc('delete_my_account');
            } catch (rpcErr) {
                const msg = (rpcErr && rpcErr.message) ? String(rpcErr.message) : '';
                const isMissingRpc = /^db\s+404\b/i.test(msg) || msg.includes('PGRST202');
                if (!isMissingRpc) throw rpcErr;
                // Фолбэк только если RPC delete_my_account вообще отсутствует в БД
                const delRes = await rest(`profiles?tg_id=eq.${tgId}`, {
                    method: 'DELETE',
                    headers: { Prefer: 'return=representation' }
                });
                const deletedRows = (await parseJsonSafe(delRes).catch(() => [])) || [];
                if (!Array.isArray(deletedRows) || deletedRows.length === 0) {
                    const stillExists = await this.loadProfile().catch(() => null);
                    if (stillExists) {
                        throw new Error('в БД не настроена функция delete_my_account');
                    }
                }
            }
            // После успешного удаления в БД подчищаем аватар (и legacy avatar.jpg) в приватном хранилище
            const toRemove = new Set();
            if (photoPath && String(photoPath).startsWith(`${tgId}/`)) toRemove.add(photoPath);
            toRemove.add(`${tgId}/avatar.jpg`);
            await Promise.all([...toRemove].map((p) => this.deleteAvatar(p, token, tgId)));
            this.unsubscribeNotifications();
            lastSeenSentAt = 0;
            lastSeenDisabled = false;
            tzSynced = false;
            tzDisabled = false;
            signedUrlCache.clear();
            session = null;
            if (!isMiniApp()) {
                await this.logoutBrowser();
            }
        }
    };
})();