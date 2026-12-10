/* =========================================
   WAVE — сезонное новогоднее обновление
   Поставьте WAVE_NEW_YEAR = false, чтобы мгновенно
   отключить оформление у всех пользователей.
========================================= */
window.WAVE_NEW_YEAR = true;

const WaveSeasonal = (() => {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const DEV_NY_STORAGE_KEY = 'wave_dev_newyear';

    const GARLAND_LAMPS = [
        { d: 'd1', b: 'b-gold',  x: 18.6,  y: 7,    cx: 20,  cy: 12.2, rh: 5.6, rb: 2.7 },
        { d: 'd2', b: 'b-red',   x: 51.6,  y: 9.5,  cx: 53,  cy: 14.7, rh: 5.4, rb: 2.6 },
        { d: 'd3', b: 'b-frost', x: 86.6,  y: 5.5,  cx: 88,  cy: 10.7, rh: 5.2, rb: 2.5 },
        { d: 'd4', b: 'b-pine',  x: 121.6, y: 6.2,  cx: 123, cy: 11.4, rh: 5.4, rb: 2.6 },
        { d: 'd1', b: 'b-gold',  x: 157.6, y: 8,    cx: 159, cy: 13.2, rh: 5.6, rb: 2.7 },
        { d: 'd3', b: 'b-acc',   x: 194.6, y: 10.4, cx: 196, cy: 15.6, rh: 5.4, rb: 2.6 },
        { d: 'd2', b: 'b-red',   x: 232.6, y: 7.8,  cx: 234, cy: 13,   rh: 5.4, rb: 2.6 },
        { d: 'd4', b: 'b-frost', x: 269.6, y: 5.8,  cx: 271, cy: 11,   rh: 5.2, rb: 2.5 },
        { d: 'd1', b: 'b-gold',  x: 306.6, y: 7,    cx: 308, cy: 12.2, rh: 5.6, rb: 2.7 },
        { d: 'd3', b: 'b-pine',  x: 342.6, y: 9.2,  cx: 344, cy: 14.4, rh: 5.4, rb: 2.6 },
        { d: 'd2', b: 'b-red',   x: 373.6, y: 5.4,  cx: 375, cy: 10.6, rh: 5.2, rb: 2.5 }
    ];

    const DEV_ADMIN_ID = 1117178124;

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
        const on = typeof window !== 'undefined' && window.WAVE_NEW_YEAR !== false && !!window.WAVE_NEW_YEAR;
        try {
            if (isDebugEnabled()) {
                const q = new URLSearchParams(window.location.search).get('ny');
                if (q === '1' || q === 'true') return true;
                if (q === '0' || q === 'false') return false;
                const ov = localStorage.getItem(DEV_NY_STORAGE_KEY);
                if (ov === '1') return true;
                if (ov === '0') return false;
            }
        } catch (e) {}
        return on;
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
        let lastTs = 0;
        let bound = false;

        const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const isLightTheme = () => document.documentElement.getAttribute('data-theme') === 'light';

        function createFlake(randomY) {
            const roll = Math.random();
            const layer = roll < 0.24 ? 2 : (roll < 0.64 ? 1 : 0);
            const r = layer === 2
                ? (4.2 + Math.random() * 3.2)
                : (layer === 1 ? (1.8 + Math.random() * 1.8) : (0.9 + Math.random() * 1.1));
            const vy = layer === 2
                ? (28 + Math.random() * 20)
                : (layer === 1 ? (22 + Math.random() * 20) : (14 + Math.random() * 14));
            const alpha = layer === 2
                ? (0.58 + Math.random() * 0.3)
                : (layer === 1 ? (0.42 + Math.random() * 0.34) : (0.28 + Math.random() * 0.28));

            return {
                x: Math.random() * (width || 390),
                y: randomY ? Math.random() * (height || 844) : -14 - Math.random() * 48,
                r,
                vy,
                vx: (Math.random() - 0.5) * (layer === 2 ? 14 : 10),
                phase: Math.random() * Math.PI * 2,
                sway: layer === 2 ? (12 + Math.random() * 14) : (6 + Math.random() * 10),
                swaySpeed: 0.65 + Math.random() * 0.65,
                rot: Math.random() * Math.PI,
                vrot: (Math.random() - 0.5) * 0.85,
                alpha,
                layer,
                warm: layer !== 2 && Math.random() < 0.14
            };
        }

        function resize() {
            if (!canvas) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            width = window.innerWidth || document.documentElement.clientWidth || 390;
            height = window.innerHeight || document.documentElement.clientHeight || 844;
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const target = width < 480 ? 58 : 78;
            if (!flakes.length) {
                for (let i = 0; i < target; i++) flakes.push(createFlake(true));
            } else if (flakes.length < target) {
                while (flakes.length < target) flakes.push(createFlake(true));
            } else if (flakes.length > target) {
                flakes.length = target;
            }
        }

        function drawSnowflake(x, y, r, rot, color) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rot);
            ctx.strokeStyle = color;
            ctx.lineWidth = r > 5.5 ? 1.25 : 1.05;
            ctx.lineCap = 'round';
            ctx.beginPath();
            const branchAt = r * 0.58;
            const branchLen = r * 0.34;
            for (let i = 0; i < 6; i++) {
                const a = (Math.PI / 3) * i;
                const ca = Math.cos(a);
                const sa = Math.sin(a);
                ctx.moveTo(0, 0);
                ctx.lineTo(ca * r, sa * r);
                const bx = ca * branchAt;
                const by = sa * branchAt;
                ctx.moveTo(bx, by);
                ctx.lineTo(bx + Math.cos(a + 0.65) * branchLen, by + Math.sin(a + 0.65) * branchLen);
                ctx.moveTo(bx, by);
                ctx.lineTo(bx + Math.cos(a - 0.65) * branchLen, by + Math.sin(a - 0.65) * branchLen);
            }
            ctx.stroke();
            ctx.restore();
        }

        function renderFrame(dt, animate) {
            if (!ctx) return;
            ctx.clearRect(0, 0, width, height);
            const isLight = isLightTheme();

            for (let i = 0; i < flakes.length; i++) {
                const f = flakes[i];
                if (animate) {
                    f.phase += dt * f.swaySpeed;
                    f.y += f.vy * dt;
                    f.x += (f.vx + Math.sin(f.phase) * f.sway) * dt;
                    f.rot += f.vrot * dt;

                    if (f.y > height + 18) {
                        flakes[i] = createFlake(false);
                        continue;
                    }
                    if (f.x < -18) f.x = width + 16;
                    else if (f.x > width + 18) f.x = -16;
                }

                const a = isLight ? Math.min(0.82, f.alpha * 0.92) : f.alpha;
                if (f.layer === 2) {
                    const strokeColor = isLight
                        ? `rgba(74, 108, 162, ${(a * 0.72).toFixed(2)})`
                        : `rgba(236, 246, 255, ${a.toFixed(2)})`;
                    drawSnowflake(f.x, f.y, f.r, f.rot, strokeColor);
                } else {
                    const fillColor = isLight
                        ? (f.warm ? `rgba(186, 132, 24, ${(a * 0.72).toFixed(2)})` : `rgba(82, 114, 166, ${(a * 0.68).toFixed(2)})`)
                        : (f.warm ? `rgba(253, 224, 128, ${(a * 0.9).toFixed(2)})` : `rgba(245, 250, 255, ${a.toFixed(2)})`);
                    ctx.fillStyle = fillColor;
                    ctx.beginPath();
                    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        function tick(ts) {
            if (!running || !ctx) return;
            const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
            lastTs = ts;
            renderFrame(dt, true);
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
            if (!newYearActive || document.visibilityState === 'hidden') {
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
                window.addEventListener('resize', () => {
                    resize();
                    if (reducedMotion() && newYearActive) renderFrame(0, false);
                }, { passive: true });
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'hidden') stop();
                    else if (newYearActive) start();
                });
            }
            resize();
            if (reducedMotion()) {
                stop();
                renderFrame(0, false);
                return;
            }
            if (running) return;
            running = true;
            lastTs = 0;
            rafId = requestAnimationFrame(tick);
        }

        return { start, stop };
    })();

    function svgEl(tag, attrs) {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) {
            el.setAttribute(k, String(v));
        }
        return el;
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

        const svg = svgEl('svg', {
            viewBox: '0 0 390 30',
            preserveAspectRatio: 'none',
            fill: 'none'
        });
        svg.appendChild(svgEl('path', {
            class: 'ny-garland-wire',
            d: 'M-4 3 Q 34 19, 76 7 T 156 8 T 236 8 T 316 7 T 394 4'
        }));
        GARLAND_LAMPS.forEach((lamp) => {
            const g = svgEl('g', { class: `ny-lamp ${lamp.d}` });
            g.appendChild(svgEl('rect', { class: 'ny-socket', x: lamp.x, y: lamp.y, width: 2.8, height: 3.2, rx: 0.8 }));
            g.appendChild(svgEl('circle', { class: `ny-bulb-halo ${lamp.b}`, cx: lamp.cx, cy: lamp.cy, r: lamp.rh }));
            g.appendChild(svgEl('circle', { class: `ny-bulb ${lamp.b}`, cx: lamp.cx, cy: lamp.cy, r: lamp.rb }));
            svg.appendChild(g);
        });
        garland.appendChild(svg);

        document.body.insertBefore(garland, document.body.firstChild);
        document.body.insertBefore(snow, garland);
        return true;
    }

    function mountSplashHat() {
        if (mountedHat) return true;
        const splashBody = document.querySelector('#appSplash .app-splash-body');
        if (!splashBody) return false;
        mountedHat = true;

        const hat = svgEl('g', { class: 'ny-splash-hat ny-only', transform: 'rotate(10 564 26)' });
        hat.appendChild(svgEl('path', {
            class: 'ny-hat-shade',
            d: 'M 596 -54 C 632 -48, 654 -22, 652 6 C 634 -8, 614 -16, 592 -18 Z'
        }));
        hat.appendChild(svgEl('path', {
            class: 'ny-hat-main',
            d: 'M 498 20 C 516 -44, 568 -72, 622 -54 C 606 -34, 610 -6, 628 18 Z'
        }));
        hat.appendChild(svgEl('path', {
            class: 'ny-hat-cuff',
            d: 'M 488 12 C 528 0, 588 2, 634 18 C 643 21, 642 36, 631 38 C 584 24, 526 22, 486 32 C 475 34, 477 16, 488 12 Z'
        }));
        hat.appendChild(svgEl('circle', {
            class: 'ny-hat-pom',
            cx: 653,
            cy: 10,
            r: 17
        }));
        splashBody.appendChild(hat);
        return true;
    }

    function syncDevRow() {
        const row = document.getElementById('setNewYearDevRow');
        const toggle = document.getElementById('setNewYearDevToggle');
        const note = document.getElementById('setNewYearDevNote');
        if (!row) return;
        const showDev = isDebugEnabled();
        row.hidden = !showDev;
        if (showDev && toggle) {
            toggle.classList.toggle('on', newYearActive);
            toggle.setAttribute('aria-checked', newYearActive ? 'true' : 'false');
            if (note) {
                note.textContent = newYearActive
                    ? 'Включено · флаг в seasonal/newyear.js: WAVE_NEW_YEAR'
                    : 'Отключено · флаг в seasonal/newyear.js: WAVE_NEW_YEAR';
            }
        }
    }

    function mountSettingsDevRow() {
        if (mountedSettingsRow) return true;
        const btn = document.getElementById('setReplayOnboardBtn');
        const anchorItem = btn && btn.closest('.set-item');
        if (!anchorItem || !anchorItem.parentNode) return false;
        mountedSettingsRow = true;

        const row = document.createElement('div');
        row.className = 'set-item set-toggle-row';
        row.id = 'setNewYearDevRow';
        row.hidden = !isDebugEnabled();

        const textWrap = document.createElement('div');
        textWrap.className = 'set-item-text';

        const title = document.createElement('div');
        title.className = 'set-title';
        title.textContent = 'Новогоднее оформление (dev)';

        const note = document.createElement('p');
        note.className = 'set-sub';
        note.id = 'setNewYearDevNote';
        note.textContent = 'Локальный предпросмотр для разработчика';

        textWrap.appendChild(title);
        textWrap.appendChild(note);

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'w-toggle';
        toggle.id = 'setNewYearDevToggle';
        toggle.setAttribute('role', 'switch');
        toggle.setAttribute('aria-checked', 'false');
        toggle.setAttribute('aria-label', 'Новогоднее оформление');

        const thumb = document.createElement('span');
        thumb.className = 'w-toggle-thumb';
        toggle.appendChild(thumb);

        row.appendChild(textWrap);
        row.appendChild(toggle);
        anchorItem.parentNode.insertBefore(row, anchorItem.nextSibling);

        row.addEventListener('click', () => {
            if (!isDebugEnabled()) return;
            if (typeof TG !== 'undefined' && TG.pick) TG.pick();
            setNewYearDev(!newYearActive);
            syncDevRow();
        });
        syncDevRow();
        return true;
    }

    function applyNewYear(on) {
        newYearActive = !!on;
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
        syncDevRow();
        return newYearActive;
    }

    function setNewYearDev(on) {
        try {
            if (on === null || on === undefined) localStorage.removeItem(DEV_NY_STORAGE_KEY);
            else localStorage.setItem(DEV_NY_STORAGE_KEY, on ? '1' : '0');
        } catch (e) {}
        return applyNewYear(on === null || on === undefined ? resolveNewYearFlag() : !!on);
    }

    function syncNewYear() {
        return applyNewYear(resolveNewYearFlag());
    }

    function tryMountAll() {
        mountOverlay();
        mountSplashHat();
        mountSettingsDevRow();
        if (newYearActive) Snowfall.start();
        return mountedOverlay && mountedHat && mountedSettingsRow;
    }

    // Ставим data-season сразу в <head> до первого рендера
    if (newYearActive) {
        document.documentElement.setAttribute('data-season', 'newyear');
    } else {
        document.documentElement.removeAttribute('data-season');
    }

    if (typeof MutationObserver !== 'undefined') {
        const obs = new MutationObserver(() => {
            if (tryMountAll()) obs.disconnect();
        });
        obs.observe(document.documentElement, { childList: true, subtree: true });
        document.addEventListener('DOMContentLoaded', () => {
            tryMountAll();
            obs.disconnect();
        }, { once: true });
    } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', tryMountAll, { once: true });
    } else {
        tryMountAll();
    }

    document.addEventListener('wave:debug-change', (e) => {
        const debug = !!(e && e.detail && e.detail.debug);
        if (!debug) {
            try { localStorage.removeItem(DEV_NY_STORAGE_KEY); } catch (err) {}
        }
        syncNewYear();
    });

    return {
        isNewYear: () => newYearActive,
        setNewYearDev,
        syncNewYear
    };
})();
