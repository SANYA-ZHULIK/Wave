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
        let container = null;
        let builtCount = 0;
        let bound = false;
        let splashDone = false;
        let paused = false;

        const isAndroidDevice = () => document.documentElement.classList.contains('is-android') || /Android/i.test(navigator.userAgent || '');
        const DOT_TRACKS = ['t-a', 't-b', 't-c', 't-d'];
        const CRYSTAL_TRACKS = ['t-cw', 't-ccw'];

        function getTargetCount() {
            const vw = window.innerWidth || document.documentElement.clientWidth || 390;
            const android = isAndroidDevice();
            if (vw < 480) return android ? 24 : 34;
            return android ? 34 : 50;
        }

        function createFlakeEl(index, total) {
            const el = document.createElement('span');
            const roll = Math.random();
            const layer = roll < 0.24 ? 2 : (roll < 0.64 ? 1 : 0);

            const slot = ((index + Math.random() * 0.85) / total) * 96 + 2;
            const isCrystal = layer === 2;
            const isWarm = !isCrystal && Math.random() < 0.14;

            let size;
            let duration;
            let alpha;
            let track;

            if (isCrystal) {
                size = 10.5 + Math.random() * 6.5;
                duration = 11.5 + Math.random() * 6.5;
                alpha = 0.58 + Math.random() * 0.30;
                track = CRYSTAL_TRACKS[index % CRYSTAL_TRACKS.length];
                el.className = `ny-flake ny-flake-crystal ${track}`;
            } else if (layer === 1) {
                size = 4.2 + Math.random() * 3.8;
                duration = 14.5 + Math.random() * 7.5;
                alpha = 0.42 + Math.random() * 0.34;
                track = DOT_TRACKS[index % DOT_TRACKS.length];
                el.className = `ny-flake ny-flake-dot${isWarm ? ' is-warm' : ''} ${track}`;
            } else {
                size = 2.4 + Math.random() * 2.1;
                duration = 19.5 + Math.random() * 9.5;
                alpha = 0.28 + Math.random() * 0.28;
                track = DOT_TRACKS[index % DOT_TRACKS.length];
                el.className = `ny-flake ny-flake-dot${isWarm ? ' is-warm' : ''} ${track}`;
            }

            const delay = -(Math.random() * duration);
            el.style.left = `${slot.toFixed(2)}%`;
            el.style.width = `${size.toFixed(1)}px`;
            el.style.height = `${size.toFixed(1)}px`;
            el.style.opacity = alpha.toFixed(2);
            el.style.animationDuration = `${duration.toFixed(2)}s`;
            el.style.animationDelay = `${delay.toFixed(2)}s`;
            return el;
        }

        function ensureFlakes() {
            if (!container) return;
            const target = getTargetCount();
            if (builtCount === target && container.childElementCount === target) return;
            const frag = document.createDocumentFragment();
            for (let i = 0; i < target; i++) {
                frag.appendChild(createFlakeEl(i, target));
            }
            container.textContent = '';
            container.appendChild(frag);
            builtCount = target;
        }

        function syncPlayState() {
            if (!container) return;
            const shouldPause = paused || !newYearActive || document.visibilityState === 'hidden';
            container.classList.toggle('is-paused', shouldPause);
        }

        function pause() {
            if (paused) return;
            paused = true;
            syncPlayState();
        }

        function resume() {
            if (!paused) return;
            paused = false;
            if (newYearActive && document.visibilityState !== 'hidden') {
                start();
            } else {
                syncPlayState();
            }
        }

        function stop() {
            if (container) {
                container.classList.remove('is-snowing');
                container.classList.add('is-paused');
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
            if (!container) {
                container = document.getElementById('nySnow');
                if (!container) return;
            }
            if (!bound) {
                bound = true;
                window.addEventListener('resize', () => {
                    if (newYearActive) ensureFlakes();
                }, { passive: true });
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'hidden') syncPlayState();
                    else if (newYearActive && !paused) start();
                });
            }
            ensureFlakes();
            container.classList.remove('is-paused');
            container.classList.add('is-snowing');
        }

        function setInteracting() {}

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

        const snow = document.createElement('div');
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
