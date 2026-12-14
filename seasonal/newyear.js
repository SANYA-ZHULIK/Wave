/* =========================================
   WAVE — сезонное новогоднее обновление
   Поставьте WAVE_NEW_YEAR = false, чтобы мгновенно
   отключить оформление у всех пользователей.
========================================= */
window.WAVE_NEW_YEAR = true;

const WaveSeasonal = (() => {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const USER_NY_STORAGE_KEY = 'wave_seasonal_newyear';
    const DEV_ADMIN_ID = 1117178124;

    const GARLAND_TILE_W = 390;
    const GARLAND_VIEW_H = 30;
    const GARLAND_WIRE_SEG = (ox) =>
        `M${ox} 5 C ${ox + 24} 14, ${ox + 54} 14, ${ox + 78} 6 ` +
        `C ${ox + 102} 15, ${ox + 132} 15, ${ox + 156} 6 ` +
        `C ${ox + 180} 14, ${ox + 210} 14, ${ox + 234} 6 ` +
        `C ${ox + 258} 15, ${ox + 288} 15, ${ox + 312} 6 ` +
        `C ${ox + 336} 14, ${ox + 366} 14, ${ox + 390} 5`;

    const GARLAND_LAMPS = [
        { d: 'd1', b: 'b-gold',  x: 18.6,  y: 9.0,  cx: 20,  cy: 14.4, rh: 5.6, rb: 2.7 },
        { d: 'd2', b: 'b-red',   x: 51.6,  y: 9.5,  cx: 53,  cy: 14.9, rh: 5.4, rb: 2.6 },
        { d: 'd3', b: 'b-frost', x: 86.6,  y: 7.8,  cx: 88,  cy: 13.0, rh: 5.2, rb: 2.5 },
        { d: 'd4', b: 'b-pine',  x: 121.6, y: 11.4, cx: 123, cy: 16.8, rh: 5.4, rb: 2.6 },
        { d: 'd1', b: 'b-gold',  x: 158.6, y: 6.0,  cx: 160, cy: 11.4, rh: 5.4, rb: 2.6 },
        { d: 'd3', b: 'b-acc',   x: 193.6, y: 10.8, cx: 195, cy: 16.2, rh: 5.6, rb: 2.7 },
        { d: 'd2', b: 'b-red',   x: 228.6, y: 6.0,  cx: 230, cy: 11.4, rh: 5.4, rb: 2.6 },
        { d: 'd4', b: 'b-frost', x: 269.6, y: 11.5, cx: 271, cy: 16.9, rh: 5.2, rb: 2.5 },
        { d: 'd1', b: 'b-gold',  x: 304.6, y: 6.8,  cx: 306, cy: 12.0, rh: 5.4, rb: 2.6 },
        { d: 'd3', b: 'b-pine',  x: 342.6, y: 10.5, cx: 344, cy: 15.9, rh: 5.4, rb: 2.6 },
        { d: 'd2', b: 'b-red',   x: 373.6, y: 7.8,  cx: 375, cy: 13.0, rh: 5.2, rb: 2.5 }
    ];

    function isCodeEnabled() {
        return typeof window !== 'undefined' && window.WAVE_NEW_YEAR === true;
    }

    function isDevAdmin() {
        try {
            if (typeof TG !== 'undefined' && typeof TG.isDevAdmin === 'function') return TG.isDevAdmin();
            const u = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initDataUnsafe && window.Telegram.WebApp.initDataUnsafe.user;
            return !!(u && Number(u.id) === DEV_ADMIN_ID);
        } catch (e) {
            return false;
        }
    }

    function isDebugEnabled() {
        if (!isDevAdmin()) return false;
        try {
            return localStorage.getItem('wave_debug') === '1';
        } catch (e) {
            return false;
        }
    }

    function resolveNewYearFlag() {
        if (!isCodeEnabled()) return false;
        try {
            if (isDebugEnabled()) {
                const q = new URLSearchParams(window.location.search).get('ny');
                if (q === '1' || q === 'true') return true;
                if (q === '0' || q === 'false') return false;
            }
            const pref = localStorage.getItem(USER_NY_STORAGE_KEY);
            if (pref === '0') return false;
            if (pref === '1') return true;
        } catch (e) {}
        return true;
    }

    let newYearActive = resolveNewYearFlag();
    let mountedOverlay = false;
    let mountedHat = false;
    let mountedSettingsRow = false;

    const Snowfall = (() => {
        let rafId = 0;
        let running = false;
        let canvas = null;
        let ctx = null;
        let flakes = [];
        let width = 0;
        let height = 0;
        let dpr = 1;
        let lastTs = 0;
        let lastDrawTs = 0;
        let interactingCount = 0;
        let interactBoostUntil = 0;
        let bound = false;
        let spriteTheme = '';
        let sprites = null;
        let splashDone = false;
        let paused = false;
        let cachedLight = false;
        let lastThemeCheck = 0;

        const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const isLightTheme = () => document.documentElement.getAttribute('data-theme') === 'light';
        const isAndroidDevice = () => document.documentElement.classList.contains('is-android') || /Android/i.test(navigator.userAgent || '');
        const isIosStandaloneDevice = () => {
            const cl = document.documentElement.classList;
            return (cl.contains('is-standalone') || window.navigator.standalone === true)
                && (cl.contains('is-ios') || /iPhone|iPad|iPod/i.test(navigator.userAgent || ''));
        };

        function buildCrystalSprite(size, strokeColor, lineWidth) {
            const c = document.createElement('canvas');
            const scale = 2;
            c.width = size * scale;
            c.height = size * scale;
            const g = c.getContext('2d');
            if (!g) return c;
            g.scale(scale, scale);
            const cx = size / 2;
            const r = size * 0.42;
            const branchAt = r * 0.58;
            const branchLen = r * 0.34;
            g.translate(cx, cx);
            g.strokeStyle = strokeColor;
            g.lineWidth = lineWidth;
            g.lineCap = 'round';
            g.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = (Math.PI / 3) * i;
                const ca = Math.cos(a);
                const sa = Math.sin(a);
                g.moveTo(0, 0);
                g.lineTo(ca * r, sa * r);
                const bx = ca * branchAt;
                const by = sa * branchAt;
                g.moveTo(bx, by);
                g.lineTo(bx + Math.cos(a + 0.65) * branchLen, by + Math.sin(a + 0.65) * branchLen);
                g.moveTo(bx, by);
                g.lineTo(bx + Math.cos(a - 0.65) * branchLen, by + Math.sin(a - 0.65) * branchLen);
            }
            g.stroke();
            return c;
        }

        function buildDotSprite(color) {
            const c = document.createElement('canvas');
            c.width = 16;
            c.height = 16;
            const g = c.getContext('2d');
            if (!g) return c;
            g.fillStyle = color;
            g.beginPath();
            g.arc(8, 8, 6.5, 0, Math.PI * 2);
            g.fill();
            return c;
        }

        function ensureSprites(isLight) {
            const key = isLight ? 'light' : 'dark';
            if (sprites && spriteTheme === key) return sprites;
            spriteTheme = key;
            sprites = {
                crystalSm: buildCrystalSprite(22, isLight ? 'rgba(74, 108, 162, 0.78)' : 'rgba(236, 246, 255, 0.96)', 1.15),
                crystalLg: buildCrystalSprite(26, isLight ? 'rgba(74, 108, 162, 0.78)' : 'rgba(236, 246, 255, 0.96)', 1.3),
                dotCool: buildDotSprite(isLight ? 'rgba(82, 114, 166, 0.75)' : 'rgba(245, 250, 255, 0.98)'),
                dotWarm: buildDotSprite(isLight ? 'rgba(186, 132, 24, 0.78)' : 'rgba(253, 224, 128, 0.96)')
            };
            return sprites;
        }

        function resetFlake(f, randomY) {
            const roll = Math.random();
            const layer = roll < 0.24 ? 2 : (roll < 0.64 ? 1 : 0);
            f.x = Math.random() * (width || 390);
            f.y = randomY ? Math.random() * (height || 844) : -14 - Math.random() * 48;
            f.r = layer === 2
                ? (4.2 + Math.random() * 3.2)
                : (layer === 1 ? (1.8 + Math.random() * 1.8) : (0.9 + Math.random() * 1.1));
            f.vy = layer === 2
                ? (28 + Math.random() * 20)
                : (layer === 1 ? (22 + Math.random() * 20) : (14 + Math.random() * 14));
            f.vx = (Math.random() - 0.5) * (layer === 2 ? 14 : 10);
            f.phase = Math.random() * Math.PI * 2;
            f.sway = layer === 2 ? (12 + Math.random() * 14) : (6 + Math.random() * 10);
            f.swaySpeed = 0.65 + Math.random() * 0.65;
            f.rot = Math.random() * Math.PI;
            f.vrot = (Math.random() - 0.5) * 0.85;
            f.alpha = layer === 2
                ? (0.58 + Math.random() * 0.3)
                : (layer === 1 ? (0.42 + Math.random() * 0.34) : (0.28 + Math.random() * 0.28));
            f.layer = layer;
            f.warm = layer !== 2 && Math.random() < 0.14;
            return f;
        }

        function createFlake(randomY) {
            return resetFlake({}, randomY);
        }

        function resize() {
            if (!canvas) return;
            const android = isAndroidDevice();
            const iosPwa = isIosStandaloneDevice();
            const maxDpr = android ? 1 : (iosPwa ? 1.25 : 1.5);
            const nextDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
            const nextW = window.innerWidth || canvas.clientWidth || document.documentElement.clientWidth || 390;
            const nextH = Math.max(
                window.innerHeight || 0,
                canvas.clientHeight || 0,
                document.documentElement.clientHeight || 0
            ) || 844;
            const pxW = Math.round(nextW * nextDpr);
            const pxH = Math.round(nextH * nextDpr);
            if (nextDpr === dpr && nextW === width && nextH === height && canvas.width === pxW && canvas.height === pxH && flakes.length) {
                return;
            }
            dpr = nextDpr;
            width = nextW;
            height = nextH;
            canvas.width = pxW;
            canvas.height = pxH;
            if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const target = width < 480 ? (android ? 34 : 52) : (android ? 48 : 72);
            if (!flakes.length) {
                for (let i = 0; i < target; i++) flakes.push(createFlake(true));
            } else if (flakes.length < target) {
                while (flakes.length < target) flakes.push(createFlake(true));
            } else if (flakes.length > target) {
                flakes.length = target;
            }
        }

        function renderFrame(dt, animate, nowTs) {
            if (!ctx) return;
            const android = isAndroidDevice();
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, width, height);
            if (!nowTs || !lastThemeCheck || (nowTs - lastThemeCheck) > 250) {
                cachedLight = isLightTheme();
                lastThemeCheck = nowTs || 0;
            }
            const isLight = cachedLight;
            const bank = ensureSprites(isLight);

            let transformDirty = false;
            for (let i = 0; i < flakes.length; i++) {
                const f = flakes[i];
                if (animate) {
                    f.phase += dt * f.swaySpeed;
                    f.y += f.vy * dt;
                    f.x += (f.vx + Math.sin(f.phase) * f.sway) * dt;
                    if (!android) f.rot += f.vrot * dt;

                    if (f.y > height + 18) {
                        resetFlake(f, false);
                        continue;
                    }
                    if (f.x < -18) f.x = width + 16;
                    else if (f.x > width + 18) f.x = -16;
                }

                const a = isLight ? Math.min(0.82, f.alpha * 0.92) : f.alpha;
                ctx.globalAlpha = a;
                if (f.layer === 2) {
                    const sprite = f.r > 5.5 ? bank.crystalLg : bank.crystalSm;
                    const drawSize = f.r * 2.38;
                    const half = drawSize * 0.5;
                    if (android) {
                        if (transformDirty) {
                            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                            transformDirty = false;
                        }
                        ctx.drawImage(sprite, f.x - half, f.y - half, drawSize, drawSize);
                    } else {
                        const cos = Math.cos(f.rot) * dpr;
                        const sin = Math.sin(f.rot) * dpr;
                        ctx.setTransform(cos, sin, -sin, cos, f.x * dpr, f.y * dpr);
                        ctx.drawImage(sprite, -half, -half, drawSize, drawSize);
                        transformDirty = true;
                    }
                } else {
                    if (transformDirty) {
                        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                        transformDirty = false;
                    }
                    const dot = f.warm ? bank.dotWarm : bank.dotCool;
                    const drawSize = f.r * 2.46;
                    const half = drawSize * 0.5;
                    ctx.drawImage(dot, f.x - half, f.y - half, drawSize, drawSize);
                }
            }
            ctx.globalAlpha = 1;
        }

        function tick(ts) {
            if (!running || !ctx || paused) return;
            if (!splashDone) {
                if (document.documentElement.classList.contains('is-splashing')) {
                    running = false;
                    rafId = 0;
                    return;
                }
                splashDone = true;
            }
            const busyGesture = interactingCount > 0 || (interactBoostUntil > ts);
            if (busyGesture && lastDrawTs && (ts - lastDrawTs) < 31) {
                rafId = requestAnimationFrame(tick);
                return;
            }
            const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
            lastTs = ts;
            lastDrawTs = ts;
            renderFrame(dt, true, ts);
            rafId = requestAnimationFrame(tick);
        }

        function setInteracting(on, holdMs = 260) {
            if (on) {
                interactingCount++;
            } else {
                interactingCount = Math.max(0, interactingCount - 1);
                if (holdMs > 0) {
                    const until = performance.now() + holdMs;
                    if (until > interactBoostUntil) interactBoostUntil = until;
                }
            }
        }

        function pause() {
            if (paused) return;
            paused = true;
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
            running = false;
            lastTs = 0;
            lastDrawTs = 0;
        }

        function resume() {
            if (!paused) return;
            paused = false;
            if (newYearActive && document.visibilityState !== 'hidden') {
                start();
            }
        }

        function stop() {
            running = false;
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
            lastTs = 0;
            lastDrawTs = 0;
            interactingCount = 0;
            interactBoostUntil = 0;
            lastThemeCheck = 0;
            if (canvas) canvas.classList.remove('is-snowing');
            if (ctx && width && height) {
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                ctx.clearRect(0, 0, width, height);
            }
        }

        function start() {
            if (!newYearActive || document.visibilityState === 'hidden') {
                stop();
                return;
            }
            if (!splashDone && document.documentElement.classList.contains('is-splashing')) {
                if (window.__waveSplashDone && typeof window.__waveSplashDone.then === 'function') {
                    window.__waveSplashDone.then(() => {
                        splashDone = true;
                        if (newYearActive && !paused) start();
                    });
                }
                return;
            }
            splashDone = true;
            if (paused) return;
            if (!canvas) {
                canvas = document.getElementById('nySnow');
                if (!canvas) return;
                ctx = canvas.getContext('2d');
                if (!ctx) return;
            }
            if (!bound) {
                bound = true;
                window.addEventListener('resize', () => {
                    resize();
                    if (reducedMotion() && newYearActive) renderFrame(0, false);
                }, { passive: true });
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'hidden') stop();
                    else if (newYearActive && !paused) start();
                });
            }
            resize();
            renderFrame(0, false, performance.now());
            canvas.classList.add('is-snowing');
            if (reducedMotion()) {
                running = false;
                if (rafId) {
                    cancelAnimationFrame(rafId);
                    rafId = 0;
                }
                return;
            }
            if (running) return;
            running = true;
            lastTs = 0;
            rafId = requestAnimationFrame(tick);
        }

        return { start, stop, pause, resume, setInteracting };
    })();

    function svgEl(tag, attrs) {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) {
            el.setAttribute(k, String(v));
        }
        return el;
    }

    let garlandSvgEl = null;
    let garlandTilesBuilt = 0;

    function renderGarlandTiles(force = false) {
        if (!garlandSvgEl) return;
        const vw = Math.max(GARLAND_TILE_W, window.innerWidth || document.documentElement.clientWidth || GARLAND_TILE_W);
        const tiles = Math.max(1, Math.ceil(vw / GARLAND_TILE_W));
        if (!force && tiles === garlandTilesBuilt) return;
        garlandTilesBuilt = tiles;

        const totalW = tiles * GARLAND_TILE_W;
        garlandSvgEl.setAttribute('viewBox', `0 0 ${totalW} ${GARLAND_VIEW_H}`);
        garlandSvgEl.setAttribute('width', String(totalW));
        garlandSvgEl.setAttribute('height', String(GARLAND_VIEW_H));
        garlandSvgEl.setAttribute('preserveAspectRatio', 'xMinYMin meet');
        garlandSvgEl.textContent = '';

        let pathD = '';
        for (let i = 0; i < tiles; i++) {
            const ox = i * GARLAND_TILE_W;
            pathD += (i ? ' ' : '') + GARLAND_WIRE_SEG(ox);
        }
        garlandSvgEl.appendChild(svgEl('path', {
            class: 'ny-garland-wire',
            d: pathD
        }));

        const groups = {
            d1: svgEl('g', { class: 'ny-lamp d1' }),
            d2: svgEl('g', { class: 'ny-lamp d2' }),
            d3: svgEl('g', { class: 'ny-lamp d3' }),
            d4: svgEl('g', { class: 'ny-lamp d4' })
        };
        for (let i = 0; i < tiles; i++) {
            const ox = i * GARLAND_TILE_W;
            GARLAND_LAMPS.forEach((lamp) => {
                const g = groups[lamp.d] || groups.d1;
                g.appendChild(svgEl('rect', { class: 'ny-socket', x: (ox + lamp.x).toFixed(1), y: lamp.y, width: 2.8, height: 3.2, rx: 0.8 }));
                g.appendChild(svgEl('circle', { class: `ny-bulb-halo ${lamp.b}`, cx: (ox + lamp.cx).toFixed(1), cy: lamp.cy, r: lamp.rh }));
                g.appendChild(svgEl('circle', { class: `ny-bulb ${lamp.b}`, cx: (ox + lamp.cx).toFixed(1), cy: lamp.cy, r: lamp.rb }));
            });
        }
        garlandSvgEl.appendChild(groups.d1);
        garlandSvgEl.appendChild(groups.d2);
        garlandSvgEl.appendChild(groups.d3);
        garlandSvgEl.appendChild(groups.d4);
    }

    function mountOverlay() {
        if (mountedOverlay || !document.body) return false;
        mountedOverlay = true;

        const snow = document.createElement('canvas');
        snow.className = 'ny-snow ny-only';
        snow.id = 'nySnow';
        snow.setAttribute('aria-hidden', 'true');

        const garland = document.createElement('div');
        garland.className = 'ny-garland ny-only';
        garland.setAttribute('aria-hidden', 'true');

        garlandSvgEl = svgEl('svg', { fill: 'none' });
        renderGarlandTiles(true);
        garland.appendChild(garlandSvgEl);

        window.addEventListener('resize', () => {
            if (newYearActive) renderGarlandTiles(false);
        }, { passive: true });

        document.body.insertBefore(garland, document.body.firstChild);
        document.body.insertBefore(snow, garland);
        return true;
    }

    function mountSplashHat() {
        mountedHat = true;
        return true;
    }

    function removeSettingsRow() {
        const existing = document.getElementById('setSeasonalRow');
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        mountedSettingsRow = false;
    }

    function syncSettingsRow() {
        if (!isCodeEnabled()) {
            removeSettingsRow();
            return;
        }
        const row = document.getElementById('setSeasonalRow');
        const toggle = document.getElementById('setSeasonalToggle');
        const note = document.getElementById('setSeasonalNote');
        if (!row) return;
        if (toggle) {
            toggle.classList.toggle('on', newYearActive);
            toggle.setAttribute('aria-checked', newYearActive ? 'true' : 'false');
        }
        if (note) {
            note.textContent = newYearActive
                ? 'Новогодний снег и гирлянда включены'
                : 'Новогодний снег и гирлянда отключены';
        }
    }

    function mountSettingsRow() {
        if (!isCodeEnabled()) {
            removeSettingsRow();
            return true;
        }
        if (mountedSettingsRow) {
            syncSettingsRow();
            return true;
        }
        const themeRow = document.getElementById('setThemeRow');
        if (!themeRow || !themeRow.parentNode) return false;
        mountedSettingsRow = true;

        const row = document.createElement('div');
        row.className = 'set-item set-toggle-row';
        row.id = 'setSeasonalRow';

        const textWrap = document.createElement('div');
        textWrap.className = 'set-item-text';

        const title = document.createElement('div');
        title.className = 'set-title';
        title.textContent = 'Сезонное оформление';

        const note = document.createElement('p');
        note.className = 'set-sub';
        note.id = 'setSeasonalNote';
        note.textContent = 'Новогодний снег и гирлянда включены';

        textWrap.appendChild(title);
        textWrap.appendChild(note);

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'w-toggle';
        toggle.id = 'setSeasonalToggle';
        toggle.setAttribute('role', 'switch');
        toggle.setAttribute('aria-checked', 'false');
        toggle.setAttribute('aria-label', 'Сезонное оформление');

        const thumb = document.createElement('span');
        thumb.className = 'w-toggle-thumb';
        toggle.appendChild(thumb);

        row.appendChild(textWrap);
        row.appendChild(toggle);
        themeRow.parentNode.insertBefore(row, themeRow.nextSibling);

        row.addEventListener('click', () => {
            if (!isCodeEnabled()) return;
            if (typeof TG !== 'undefined' && TG.pick) TG.pick();
            setSeasonalEnabled(!newYearActive);
        });
        syncSettingsRow();
        return true;
    }

    function applyNewYear(on) {
        newYearActive = isCodeEnabled() && !!on;
        const root = document.documentElement;
        if (newYearActive) {
            root.setAttribute('data-season', 'newyear');
            mountOverlay();
            mountSplashHat();
            Snowfall.start();
        } else {
            root.removeAttribute('data-season');
            Snowfall.stop();
        }
        syncSettingsRow();
        return newYearActive;
    }

    function setSeasonalEnabled(on) {
        if (!isCodeEnabled()) return applyNewYear(false);
        try {
            if (on === null || on === undefined) localStorage.removeItem(USER_NY_STORAGE_KEY);
            else localStorage.setItem(USER_NY_STORAGE_KEY, on ? '1' : '0');
        } catch (e) {}
        return applyNewYear(on === null || on === undefined ? resolveNewYearFlag() : !!on);
    }

    function syncNewYear() {
        return applyNewYear(resolveNewYearFlag());
    }

    function tryMountAll() {
        if (newYearActive) {
            mountOverlay();
            mountSplashHat();
        }
        mountSettingsRow();
        if (newYearActive) Snowfall.start();
        return (!newYearActive || (mountedOverlay && mountedHat)) && mountedSettingsRow;
    }

    function setPaused(on) {
        if (on) Snowfall.pause();
        else Snowfall.resume();
    }

    function setInteracting(on, holdMs) {
        Snowfall.setInteracting(!!on, holdMs);
    }

    // Ставим data-season сразу в <head> до первого рендера
    if (newYearActive) {
        document.documentElement.setAttribute('data-season', 'newyear');
    } else {
        document.documentElement.removeAttribute('data-season');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', tryMountAll, { once: true });
    } else {
        tryMountAll();
    }

    document.addEventListener('wave:debug-change', () => {
        syncNewYear();
    });

    return {
        isNewYear: () => newYearActive,
        isEnabled: isCodeEnabled,
        setSeasonalEnabled,
        syncSettingsRow,
        syncNewYear,
        setPaused,
        setInteracting
    };
})();
