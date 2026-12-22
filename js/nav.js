/* =========================================
   WAVE — боковое меню и уведомления
   Зависит от landing.js (show, step, FEED/WAVES/DONE/NOTIFS, profile, editProfile, renderDone, applyBack, dbOn)
   и от feed.js (Feed)
========================================= */
const Nav = (() => {
    const SUPPORT_TG_URL = 'https://t.me/zhul1nsky'; // Замените на ваш @username поддержки или бота
    const APP_BOT_USERNAME = 'DatingWave_bot';
    const MENU = [
        { go: 'feed',     label: 'Анкеты' },
        { go: 'waves',    label: 'Волны', badge: 'waves' },
        { go: 'notifs',   label: 'Уведомления', badge: 'notifs' },
        { go: 'profile',  label: 'Мой профиль' },
        { go: 'premium',  label: 'Premium', premium: true },
        { go: 'settings', label: 'Настройки' },
        { sep: true },
        { go: 'invite',   label: 'Пригласить друзей' },
        { go: 'about',    label: 'О нас' },
        { go: 'rules',    label: 'Правила пользования' }
    ];
    const SCREEN_OF = { feed: FEED, waves: WAVES, notifs: NOTIFS, profile: DONE, premium: PREMIUM, about: ABOUT, rules: RULES, settings: SETTINGS };
    const hasPremium = () => typeof isPremium === 'function' && isPremium();
    const MENU_CROWN_SVG = `<svg class="menu-prem-crown" viewBox="0 0 24 24" fill="none" aria-hidden="true"><defs><linearGradient id="menuCrownGrad" x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFF4C8"/><stop offset="48%" stop-color="#EAC56A"/><stop offset="100%" stop-color="#B88224"/></linearGradient></defs><path d="M3.2 8.6L6.9 12.3L12 5.4L17.1 12.3L20.8 8.6L19.1 17.3C18.95 18.18 18.18 18.8 17.3 18.8H6.7C5.82 18.8 5.05 18.18 4.9 17.3L3.2 8.6Z" fill="url(#menuCrownGrad)"/><circle cx="12" cy="4.1" r="1.45" fill="#FFF4C8"/><circle cx="2.9" cy="7.3" r="1.25" fill="#F6DC94"/><circle cx="21.1" cy="7.3" r="1.25" fill="#EAC56A"/><rect x="6" y="19.9" width="12" height="1.7" rx="0.85" fill="url(#menuCrownGrad)" opacity="0.92"/></svg>`;
    const BELL_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="var(--sec-soft)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;
    const EMPTY_NOTIF_BELL_SVG = `
    <svg viewBox="0 0 300 190" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
            <filter id="nbGlow" filterUnits="userSpaceOnUse" x="-120" y="-120" width="540" height="430">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                </feMerge>
            </filter>
            <linearGradient id="nbWaveGrad" x1="16" y1="100" x2="284" y2="100" gradientUnits="userSpaceOnUse">
                <stop offset="0%" style="stop-color: var(--sec)" stop-opacity="0" />
                <stop offset="22%" style="stop-color: var(--sec-bright)" stop-opacity="0.88" />
                <stop offset="52%" style="stop-color: var(--sec-soft)" stop-opacity="0.72" />
                <stop offset="78%" style="stop-color: var(--accent-glow)" stop-opacity="0.88" />
                <stop offset="100%" style="stop-color: var(--accent)" stop-opacity="0" />
            </linearGradient>
            <linearGradient id="nbWaveDim" x1="20" y1="108" x2="280" y2="102" gradientUnits="userSpaceOnUse">
                <stop offset="0%" style="stop-color: var(--sec)" stop-opacity="0" />
                <stop offset="30%" style="stop-color: var(--sec)" stop-opacity="0.34" />
                <stop offset="70%" style="stop-color: var(--accent)" stop-opacity="0.34" />
                <stop offset="100%" style="stop-color: var(--accent)" stop-opacity="0" />
            </linearGradient>
            <linearGradient id="nbBellStroke" x1="92" y1="54" x2="196" y2="152" gradientUnits="userSpaceOnUse">
                <stop offset="0%" style="stop-color: var(--sec-bright)" />
                <stop offset="38%" style="stop-color: var(--sec-soft)" />
                <stop offset="72%" style="stop-color: var(--accent-glow)" />
                <stop offset="100%" style="stop-color: var(--accent)" />
            </linearGradient>
            <linearGradient id="nbBellFill" x1="100" y1="50" x2="195" y2="150" gradientUnits="userSpaceOnUse">
                <stop offset="0%" style="stop-color: var(--sec)" stop-opacity="0.16" />
                <stop offset="100%" style="stop-color: var(--accent)" stop-opacity="0.1" />
            </linearGradient>
        </defs>

        <g transform="translate(0 -4)">
            <!-- Фоновые волны -->
            <path d="M18 112 C 48 134, 72 90, 108 108 C 146 126, 178 86, 214 114 C 244 136, 262 96, 286 106"
                  stroke="url(#nbWaveDim)" stroke-width="1.6" stroke-linecap="round" />
            <path d="M16 104 C 42 128, 60 124, 82 94 C 98 72, 114 82, 128 102"
                  stroke="url(#nbWaveGrad)" stroke-width="2.4" stroke-linecap="round" filter="url(#nbGlow)" />
            <path d="M174 110 C 194 138, 214 142, 232 104 C 248 72, 266 78, 286 96"
                  stroke="url(#nbWaveGrad)" stroke-width="2.4" stroke-linecap="round" filter="url(#nbGlow)" />

            <!-- Наклонённый неоновый колокольчик -->
            <g transform="rotate(14 150 100)">
                <!-- Дуги звонка слева -->
                <path d="M96 68 C 91 79, 91 91, 95 102" style="stroke: var(--sec-soft)" stroke-width="2.2" stroke-linecap="round" opacity="0.82" filter="url(#nbGlow)" />
                <path d="M84 62 C 77 77, 77 95, 83 110" style="stroke: var(--sec-bright)" stroke-width="2" stroke-linecap="round" opacity="0.52" />
                <!-- Дуги звонка справа -->
                <path d="M204 68 C 209 79, 209 91, 205 102" style="stroke: var(--accent-glow)" stroke-width="2.2" stroke-linecap="round" opacity="0.85" filter="url(#nbGlow)" />
                <path d="M216 62 C 223 77, 223 95, 217 110" style="stroke: var(--accent)" stroke-width="2" stroke-linecap="round" opacity="0.52" />

                <!-- Верхнее колечко -->
                <path d="M142 50 A 8 8 0 0 1 158 50" stroke="url(#nbBellStroke)" stroke-width="2.6" stroke-linecap="round" filter="url(#nbGlow)" />
                <!-- Купол колокольчика -->
                <path d="M150 51
                         C 127 51, 112 69, 112 94
                         L 112 110
                         C 112 121, 104 128, 99 133
                         C 97 135, 98 139, 102 139
                         L 198 139
                         C 202 139, 203 135, 201 133
                         C 196 128, 188 121, 188 110
                         L 188 94
                         C 188 69, 173 51, 150 51 Z"
                      fill="url(#nbBellFill)" stroke="url(#nbBellStroke)" stroke-width="3" stroke-linejoin="round" filter="url(#nbGlow)" />
                <!-- Внутренний блик -->
                <path d="M126 84 C 127 72, 134 64, 143 61" style="stroke: var(--sec-pale)" stroke-width="2" stroke-linecap="round" opacity="0.7" />
                <!-- Нижняя кромка -->
                <path d="M107 134 C 132 130, 168 130, 193 134" stroke="url(#nbBellStroke)" stroke-width="1.3" stroke-linecap="round" opacity="0.45" />
                <!-- Язычок -->
                <path d="M139 140 C 139 147, 144 152, 150 152 C 156 152, 161 147, 161 140"
                      stroke="url(#nbBellStroke)" stroke-width="2.8" stroke-linecap="round" filter="url(#nbGlow)" />
            </g>

            <!-- Искры и звёздочки -->
            <path d="M72 130 L74.2 135.8 L80 138 L74.2 140.2 L72 146 L69.8 140.2 L64 138 L69.8 135.8 Z" style="fill: var(--sec-soft)" opacity="0.9" filter="url(#nbGlow)" />
            <path d="M235 66 L236.6 70.4 L241 72 L236.6 73.6 L235 78 L233.4 73.6 L229 72 L233.4 70.4 Z" style="fill: var(--accent-glow)" opacity="0.88" filter="url(#nbGlow)" />
            <circle cx="72"  cy="66"  r="2.2" style="fill: var(--sec-soft)" opacity="0.75" />
            <circle cx="48"  cy="98"  r="1.4" style="fill: var(--sec-pale)" opacity="0.55" />
            <circle cx="212" cy="148" r="2"   style="fill: var(--accent-glow)" opacity="0.8" />
            <circle cx="256" cy="118" r="1.4" style="fill: var(--accent)" opacity="0.5" />
        </g>
    </svg>`;
    let notifAsked = false;

    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }

    /* ---------- меню ---------- */
    function buildMenu() {
        const nav = $('drawerNav'); nav.innerHTML = '';
        MENU.forEach((m) => {
            if (m.sep) return nav.appendChild(el('div', 'drawer-sep'));
            const b = el('button', 'menu-item' + (m.premium ? ' is-premium-item' : '')); b.type = 'button'; b.dataset.go = m.go;
            if (m.premium) {
                const wrap = el('span', 'menu-prem-title');
                wrap.appendChild(el('span', 'menu-label', m.label));
                wrap.insertAdjacentHTML('beforeend', MENU_CROWN_SVG);
                b.appendChild(wrap);
                const pill = el('span', 'menu-prem-pill', 'Активен');
                pill.id = 'drawerPremPill';
                pill.hidden = !hasPremium();
                b.appendChild(pill);
            } else {
                b.appendChild(el('span', 'menu-label', m.label));
            }
            if (m.badge) { const bd = el('span', 'badge static', '0'); bd.hidden = true; bd.dataset.badge = m.badge; b.appendChild(bd); }
            nav.appendChild(b);
        });
    }
    function markActive() {
        $('drawerNav').querySelectorAll('.menu-item').forEach((b) =>
            b.classList.toggle('active', SCREEN_OF[b.dataset.go] === step));
    }
    function renderDrawer() {
        const nameEl = $('drawerName');
        if (nameEl) {
            nameEl.innerHTML = '';
            nameEl.appendChild(document.createTextNode(profile.name || 'Wave'));
            if (hasPremium() && typeof createPremiumBadge === 'function') {
                nameEl.appendChild(createPremiumBadge(true));
            }
        }
        $('drawerCity').textContent = [profile.city, profile.age].filter(Boolean).join(' · ');
        const a = $('drawerAva'); a.innerHTML = ''; a.textContent = (profile.name || '🌊').slice(0, 1).toUpperCase();
        if (profile.photo_url) { const im = new Image(); im.alt = ''; im.src = profile.photo_url; a.textContent = ''; a.appendChild(im); }
        const pill = $('drawerPremPill');
        if (pill) pill.hidden = !hasPremium();
    }
    function updateBadges(s) {
        const incoming = s.incoming || 0;
        const unreadEvents = s.unread_events || 0;
        const notifsTotal = incoming + unreadEvents;
        const newWaves = s.newWaves || 0;
        const hasAny = (notifsTotal + newWaves) > 0;
        document.querySelectorAll('.menu-btn .dot').forEach((d) => { d.hidden = !hasAny; });
        const feedBellBadge = $('feedNotifsBadge');
        if (feedBellBadge) {
            feedBellBadge.hidden = !notifsTotal;
            feedBellBadge.textContent = notifsTotal > 99 ? '99+' : String(notifsTotal);
        }
        $('drawerNav').querySelectorAll('.badge[data-badge]').forEach((b) => {
            const n = b.dataset.badge === 'notifs'
                ? notifsTotal
                : (b.dataset.badge === 'waves' ? newWaves : (s[b.dataset.badge] || 0));
            b.hidden = !n;
            b.textContent = n;
        });
    }
    const isDesktopDocked = () => window.innerWidth >= 960 && document.body.classList.contains('in-app');

    function openDrawer() {
        if (!isComplete()) return;
        if (isDesktopDocked()) {
            markActive(); renderDrawer();
            return;
        }
        const drawer = $('drawer');
        const overlay = $('drawerOverlay');
        if (typeof Feed !== 'undefined' && Feed.hideToast) Feed.hideToast();
        TG.tap(); markActive(); renderDrawer();
        drawer.classList.remove('is-dragging');
        overlay.classList.remove('is-dragging');
        drawer.style.transform = '';
        overlay.style.opacity = '';
        drawer.classList.add('open'); overlay.classList.add('open');
        drawer.setAttribute('aria-hidden', 'false');
        TG.back(closeDrawer);
    }
    function closeDrawer() {
        const drawer = $('drawer');
        const overlay = $('drawerOverlay');
        drawer.classList.remove('is-dragging');
        overlay.classList.remove('is-dragging');
        drawer.style.transform = '';
        overlay.style.opacity = '';
        drawer.classList.remove('open'); overlay.classList.remove('open');
        drawer.setAttribute('aria-hidden', isDesktopDocked() ? 'false' : 'true');
        applyBack();
    }
    let drawerSwipeJustEnded = false;
    function initDrawerSwipe() {
        const drawer = $('drawer');
        const overlay = $('drawerOverlay');
        if (!drawer || !overlay) return;

        let mode = null; // 'close' | 'open'
        let startX = 0, startY = 0, dx = 0, startTime = 0, width = 260;
        let tracking = false, dragging = false, pointerId = null;
        let rafId = 0, needsDraw = false, pendingRawDx = 0;

        function cancelDrawerRaf() {
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
            needsDraw = false;
        }
        function drawDrawerFrame() {
            rafId = 0;
            if (!dragging || !needsDraw) return;
            needsDraw = false;
            if (mode === 'close') {
                dx = Math.min(0, Math.max(-width, pendingRawDx));
                const progress = 1 + dx / width;
                drawer.style.transform = `translate3d(${dx.toFixed(1)}px, 0, 0)`;
                overlay.style.opacity = Math.max(0, Math.min(1, progress)).toFixed(3);
            } else {
                dx = Math.max(0, Math.min(width, pendingRawDx));
                const progress = dx / width;
                drawer.style.transform = `translate3d(${(dx - width).toFixed(1)}px, 0, 0)`;
                overlay.style.opacity = Math.max(0, Math.min(1, progress)).toFixed(3);
            }
        }

        function hasBlockingModal() {
            return !!document.querySelector('.sheet:not([hidden]), .photo-viewer:not([hidden]), .match-overlay:not([hidden])');
        }
        function canEdgeOpen() {
            return isComplete() && (step === WAVES || step === NOTIFS || step === DONE || step === ABOUT || step === RULES || step === SETTINGS || step === PREMIUM) && !hasBlockingModal();
        }

        function bindActive() {
            document.addEventListener('pointermove', onMove, { passive: false });
            document.addEventListener('pointerup', onEnd);
            document.addEventListener('pointercancel', onEnd);
        }
        function unbindActive() {
            document.removeEventListener('pointermove', onMove, { passive: false });
            document.removeEventListener('pointerup', onEnd);
            document.removeEventListener('pointercancel', onEnd);
        }

        function onDown(e) {
            if (isDesktopDocked()) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            const isOpen = drawer.classList.contains('open');
            if (isOpen) {
                if (!drawer.contains(e.target) && e.target !== overlay) return;
                mode = 'close';
            } else {
                if (e.clientX > 24 || !canEdgeOpen()) return;
                mode = 'open';
            }
            cancelDrawerRaf();
            tracking = true;
            dragging = false;
            pointerId = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
            dx = 0;
            pendingRawDx = 0;
            startTime = Date.now();
            width = Math.max(220, drawer.offsetWidth || 260);
            bindActive();
        }

        function onMove(e) {
            if (!tracking || e.pointerId !== pointerId) return;
            const rawDx = e.clientX - startX;
            const rawDy = e.clientY - startY;

            if (!dragging) {
                if (Math.abs(rawDx) < 8 && Math.abs(rawDy) < 8) return;
                if (Math.abs(rawDy) > Math.abs(rawDx) * 1.15) {
                    tracking = false;
                    unbindActive();
                    return;
                }
                if (mode === 'close' && rawDx >= 0) {
                    tracking = false;
                    unbindActive();
                    return;
                }
                if (mode === 'open' && rawDx <= 0) {
                    tracking = false;
                    unbindActive();
                    return;
                }
                dragging = true;
                if (mode === 'open') {
                    if (typeof Feed !== 'undefined' && Feed.hideToast) Feed.hideToast();
                    markActive();
                    renderDrawer();
                }
                drawer.classList.add('is-dragging');
                overlay.classList.add('is-dragging');
            }

            e.preventDefault();
            pendingRawDx = rawDx;
            needsDraw = true;
            if (!rafId) rafId = requestAnimationFrame(drawDrawerFrame);
        }

        function onEnd(e) {
            if (!tracking || e.pointerId !== pointerId) return;
            tracking = false;
            unbindActive();
            if (!dragging) {
                cancelDrawerRaf();
                return;
            }
            if (needsDraw) {
                cancelDrawerRaf();
                needsDraw = true;
                drawDrawerFrame();
            } else {
                cancelDrawerRaf();
            }
            dragging = false;

            const elapsed = Math.max(1, Date.now() - startTime);
            const velocity = Math.abs(dx) / elapsed;
            drawerSwipeJustEnded = true;
            setTimeout(() => { drawerSwipeJustEnded = false; }, 120);

            drawer.classList.remove('is-dragging');
            overlay.classList.remove('is-dragging');
            void drawer.offsetWidth;

            if (mode === 'close') {
                const shouldClose = Math.abs(dx) >= width * 0.28 || (velocity > 0.36 && Math.abs(dx) >= 28);
                if (shouldClose) {
                    TG.pick();
                    closeDrawer();
                } else {
                    drawer.style.transform = '';
                    overlay.style.opacity = '';
                }
            } else {
                const shouldOpen = dx >= width * 0.28 || (velocity > 0.36 && dx >= 28);
                if (shouldOpen) {
                    openDrawer();
                } else {
                    drawer.style.transform = '';
                    overlay.style.opacity = '';
                }
            }
        }

        document.addEventListener('pointerdown', onDown, { passive: true });
    }
    function go(key) {
        if (!isDesktopDocked()) closeDrawer();
        if (key === 'feed') show(FEED);
        else if (key === 'waves') Feed.openWaves();
        else if (key === 'notifs') openNotifs();
        else if (key === 'profile') { renderDone(); show(DONE); }
        else if (key === 'premium') openPremium();
        else if (key === 'edit') editProfile();
        else if (key === 'settings') { TG.tap(); renderSettings(); show(SETTINGS); $('settingsBody').scrollTop = 0; }
        else if (key === 'invite') openInviteSheet();
        else if (key === 'about') { TG.tap(); show(ABOUT); $('aboutBody').scrollTop = 0; }
        else if (key === 'rules') { TG.tap(); show(RULES); $('rulesBody').scrollTop = 0; }
        markActive();
    }

    /* ---------- настройки: 1. параметры поиска ---------- */
    const AGE_LABELS = {
        peer:    'Ровесники (±5 лет)',
        '18-24': '18 – 24 года',
        '25-34': '25 – 34 года',
        any:     'Любой (18+)'
    };

    function renderSettings() {
        const cityEl = $('setCityVal');
        if (cityEl) cityEl.textContent = profile.city || 'Не выбран';

        const lookingGroup = $('setLookingChips');
        if (lookingGroup) {
            lookingGroup.querySelectorAll('.chip').forEach((c) => {
                c.classList.toggle('selected', c.dataset.value === (profile.looking || 'any'));
            });
        }

        const prefs = typeof Feed !== 'undefined' && Feed.getSearchPrefs ? Feed.getSearchPrefs() : { ageMode: 'peer', sameCity: false };

        const geoToggle = $('setGeoToggle');
        if (geoToggle) {
            const on = !!prefs.sameCity;
            geoToggle.classList.toggle('on', on);
            geoToggle.setAttribute('aria-checked', on ? 'true' : 'false');
        }
        const geoNote = $('setGeoNote');
        if (geoNote) {
            geoNote.textContent = prefs.sameCity
                ? 'В ленте показываются анкеты только из вашего города'
                : 'Показываются все города (сначала ближайшие)';
        }

        const ageMode = prefs.ageMode || 'peer';
        const myAge = Number(profile.age);
        const peerSpan = myAge >= 18 ? (Math.max(18, myAge - 5) + '–' + (myAge + 5)) : '';

        const peerSub = $('setAgePeerSub');
        if (peerSub) {
            peerSub.textContent = peerSpan ? ('Ровесники · ' + peerSpan) : 'Ровесники';
        }
        const ageSummary = $('setAgeSummary');
        if (ageSummary) {
            const summaryMap = {
                peer: peerSpan ? (peerSpan + ' лет') : '±5 лет',
                '18-24': '18–24 года',
                '25-34': '25–34 года',
                any: 'Любой (18+)'
            };
            ageSummary.textContent = summaryMap[ageMode] || '±5 лет';
        }

        const ageGroup = $('setAgeChips');
        if (ageGroup) {
            ageGroup.querySelectorAll('.chip').forEach((c) => {
                const isSel = c.dataset.value === ageMode;
                c.classList.toggle('selected', isSel);
                c.setAttribute('aria-pressed', isSel ? 'true' : 'false');
            });
        }

        const visToggle = $('setVisToggle');
        if (visToggle) {
            const visible = !prefs.isHidden;
            visToggle.classList.toggle('on', visible);
            visToggle.setAttribute('aria-checked', visible ? 'true' : 'false');
        }
        const visNote = $('setVisNote');
        if (visNote) {
            visNote.textContent = prefs.isHidden
                ? 'Анкета на паузе и скрыта из поиска. Активные волны и чаты продолжают работать.'
                : 'Ваша анкета видна другим пользователям в ленте подбора.';
        }

        const prem = hasPremium();
        const incogToggle = $('setIncognitoToggle');
        const incogPremBtn = $('setIncognitoPremBtn');
        const incogOn = prem && !!profile.is_incognito;
        if (incogToggle) {
            incogToggle.hidden = !prem;
            incogToggle.classList.toggle('on', incogOn);
            incogToggle.setAttribute('aria-checked', incogOn ? 'true' : 'false');
        }
        if (incogPremBtn) incogPremBtn.hidden = prem;
        const incogNote = $('setIncognitoNote');
        if (incogNote) {
            incogNote.textContent = incogOn
                ? 'Невидимка включена — вас видят только те, кому вы сами отправили волну.'
                : 'Анкету видят только те, кому вы отправили волну, а просмотры скрыты.';
        }

        const resetBtn = $('setResetPassesBtn');
        if (resetBtn) {
            resetBtn.textContent = prem ? 'Вернуть' : 'Premium';
            resetBtn.classList.toggle('is-prem-lock', !prem);
        }

        const bioToggle = $('setBioToggle');
        if (bioToggle) {
            const onlyBio = !!prefs.onlyWithBio;
            bioToggle.classList.toggle('on', onlyBio);
            bioToggle.setAttribute('aria-checked', onlyBio ? 'true' : 'false');
        }
        const bioNote = $('setBioNote');
        if (bioNote) {
            bioNote.textContent = prefs.onlyWithBio
                ? 'В ленте показываются только анкеты с описанием «О себе»'
                : 'Скрывать из ленты анкеты без описания';
        }

        syncThemeUI();
        if (typeof WaveSeasonal !== 'undefined' && typeof WaveSeasonal.syncSettingsRow === 'function') {
            WaveSeasonal.syncSettingsRow();
        }

        const hapticRow = $('setHapticRow');
        if (hapticRow) hapticRow.hidden = typeof TG.isMiniApp === 'function' ? !TG.isMiniApp() : true;
        const hapticToggle = $('setHapticToggle');
        if (hapticToggle) {
            const hOn = typeof TG.hapticsOn === 'function' ? TG.hapticsOn() : true;
            hapticToggle.classList.toggle('on', hOn);
            hapticToggle.setAttribute('aria-checked', hOn ? 'true' : 'false');
        }

        syncBrowserAuthRows();
        renderUsernameSetting();
        if (blacklistOpen) loadBlacklist();
    }

    const FALLBACK_PALETTES = [
        { id: 'wave',    label: 'Wave',     pair: 'Фиолет · Лайм',       darkBg: '#0C061B', lightBg: '#E6E1F2', accent: '#B5C680', sec: '#7C3AED' },
        { id: 'ocean',   label: 'Ocean',    pair: 'Лазурь · Коралл',     darkBg: '#061523', lightBg: '#DCEAF4', accent: '#FF8B6A', sec: '#38BDF8' },
        { id: 'sunset',  label: 'Sunset',   pair: 'Фуксия · Персик',     darkBg: '#18081C', lightBg: '#EEE0EA', accent: '#FFB36B', sec: '#E879F9' },
        { id: 'emerald', label: 'Emerald',  pair: 'Изумруд · Шампань',   darkBg: '#061712', lightBg: '#DCEBE4', accent: '#F0C46C', sec: '#34D399' },
        { id: 'amber',   label: 'Amber',    pair: 'Кобальт · Янтарь',    darkBg: '#081126', lightBg: '#DFE6F4', accent: '#F6BE5C', sec: '#60A5FA' },
        { id: 'mono',    label: 'Graphite', pair: 'Графит · Циан',       darkBg: '#0D1015', lightBg: '#E2E5EB', accent: '#56DCF0', sec: '#94A3B8' },
        { id: 'gold',     label: 'Onyx',      pair: 'OLED · Жидкое золото', darkBg: '#050507', lightBg: '#F3EFE7', accent: '#EAC56A', sec: '#C68E32', premium: true },
        { id: 'aurora',   label: 'Aurora',    pair: 'Северное сияние',      darkBg: '#050915', lightBg: '#E4EFF6', accent: '#5EEAD4', sec: '#E879F9', premium: true },
        { id: 'velvet',   label: 'Velvet',    pair: 'Бархат · Рубин',       darkBg: '#0A0408', lightBg: '#F5EAEF', accent: '#FB7185', sec: '#E11D48', premium: true },
        { id: 'rosegold', label: 'Rose Gold', pair: 'Розовое золото',       darkBg: '#0C0809', lightBg: '#F5ECEA', accent: '#F4BEB4', sec: '#C97B6E', premium: true },
        { id: 'obsidian', label: 'Obsidian',  pair: 'Монохром · Хрусталь',  darkBg: '#040507', lightBg: '#E8ECF2', accent: '#F1F5F9', sec: '#60A5FA', premium: true },
        { id: 'solaris',  label: 'Solaris',   pair: 'Мандарин · Маджента',  darkBg: '#0B050F', lightBg: '#F6EBF0', accent: '#FF9F5A', sec: '#FF3D8B', premium: true }
    ];
    const PALETTE_CHECK_SVG = `<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    function getPalettes() {
        return typeof TG.palettes === 'function' ? TG.palettes() : FALLBACK_PALETTES;
    }

    function getCurrentPalette() {
        if (typeof TG.palette === 'function') return TG.palette();
        return document.documentElement.getAttribute('data-palette') || 'wave';
    }

    function applyPaletteFallback(id) {
        if (typeof TG.setPalette === 'function') return TG.setPalette(id);
        const list = getPalettes();
        const pal = list.find((p) => p.id === id) || list[0];
        const root = document.documentElement;
        if (pal.id === 'wave') root.removeAttribute('data-palette');
        else root.setAttribute('data-palette', pal.id);
        try { localStorage.setItem('wave_palette', pal.id); } catch (e) {}
        return pal.id;
    }

    function buildPaletteGrid(container) {
        if (!container) return;
        if (container.querySelector('.set-palette-opt')) return;
        const list = getPalettes();
        container.innerHTML = '';
        let premDividerAdded = false;
        list.forEach((p) => {
            if (p.premium && !premDividerAdded) {
                premDividerAdded = true;
                const div = el('div', 'set-palette-divider');
                div.setAttribute('aria-hidden', 'true');
                div.innerHTML = '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 1.2l1.65 4.15L14 7l-4.35 1.65L8 12.8l-1.65-4.15L2 7l4.35-1.65L8 1.2z"/></svg><span>Эксклюзивные · Premium</span>';
                container.appendChild(div);
            }
            const btn = el('button', 'set-palette-opt' + (p.premium ? ` is-prem-pal is-pal-${p.id}` : ''));
            btn.type = 'button';
            btn.dataset.palette = p.id;
            if (p.premium) btn.dataset.premium = '1';
            btn.setAttribute('role', 'radio');
            btn.setAttribute('aria-checked', 'false');

            const top = el('span', 'set-palette-top');
            const swatch = el('span', 'set-palette-swatch' + (p.premium ? ` is-luxe-${p.id}` : ''));
            swatch.setAttribute('aria-hidden', 'true');
            swatch.style.setProperty('--sw-bg', p.darkBg);
            swatch.style.setProperty('--sw-l-bg', p.lightBg);
            swatch.style.setProperty('--sw-accent', p.accent);
            swatch.style.setProperty('--sw-sec', p.sec);

            const check = el('span', 'set-palette-check');
            check.setAttribute('aria-hidden', 'true');
            check.innerHTML = PALETTE_CHECK_SVG;

            if (p.premium) {
                const mark = el('span', 'set-palette-prem-mark', 'Premium');
                mark.setAttribute('aria-hidden', 'true');
                top.append(swatch, mark, check);
            } else {
                top.append(swatch, check);
            }
            const meta = el('span', 'set-palette-meta');
            meta.appendChild(el('span', 'set-palette-name', p.label));
            if (p.pair) meta.appendChild(el('span', 'set-palette-pair', p.pair));
            btn.append(top, meta);
            container.appendChild(btn);
        });
    }

    function syncThemeUI() {
        const isLight = (typeof TG.theme === 'function' ? TG.theme() : 'dark') === 'light';
        const curPal = getCurrentPalette();
        const palettes = getPalettes();
        const activePal = palettes.find((p) => p.id === curPal);

        const noteText = isLight
            ? 'Сейчас включено светлое оформление'
            : 'Сейчас включено тёмное оформление';

        ['setThemeToggle', 'sheetThemeToggle'].forEach((id) => {
            const t = $(id);
            if (t) {
                t.classList.toggle('on', isLight);
                t.setAttribute('aria-checked', isLight ? 'true' : 'false');
            }
        });
        ['setThemeNote', 'sheetThemeNote'].forEach((id) => {
            const n = $(id);
            if (n) n.textContent = noteText;
        });

        const summary = $('setPaletteSummary');
        if (summary && activePal) summary.textContent = activePal.label;

        const prem = hasPremium();
        ['setPaletteGrid', 'sheetPaletteGrid'].forEach((id) => {
            const g = $(id);
            if (!g) return;
            g.querySelectorAll('.set-palette-opt').forEach((b) => {
                const palId = b.dataset.palette;
                const palObj = palettes.find((p) => p.id === palId);
                const locked = !!(palObj && palObj.premium && !prem);
                const isSel = palId === curPal;
                b.classList.toggle('selected', isSel);
                b.classList.toggle('is-locked', locked);
                b.setAttribute('aria-checked', isSel ? 'true' : 'false');
            });
        });
    }

    function onSetPalette(e) {
        const btn = e.target.closest('.set-palette-opt');
        if (!btn) return;
        const id = btn.dataset.palette;
        if (!id) return;
        const pal = getPalettes().find((p) => p.id === id);
        if (pal && pal.premium && !hasPremium()) {
            TG.pick();
            if ($('themeSheet') && !$('themeSheet').hidden) closeThemeSheet();
            if (isComplete()) {
                openPremium();
                if (typeof Feed !== 'undefined' && Feed.toast) {
                    Feed.toast(`Палитра «${pal.label}» доступна в Wave Premium`, { type: 'info', ms: 3200 });
                }
            } else if (typeof Feed !== 'undefined' && Feed.toast) {
                Feed.toast(`Палитра «${pal.label}» доступна в Wave Premium`, { type: 'info', ms: 3200 });
            }
            return;
        }
        TG.pick();
        applyPaletteFallback(id);
        syncThemeUI();
    }

    function openThemeSheet() {
        const sh = $('themeSheet');
        if (!sh) return;
        TG.tap();
        syncThemeUI();
        if (typeof Feed !== 'undefined' && Feed.resetSheetState) Feed.resetSheetState(sh);
        sh.hidden = false;
        TG.back(closeThemeSheet);
    }

    function closeThemeSheet() {
        const sh = $('themeSheet');
        if (!sh || sh.hidden) return;
        if (typeof Feed !== 'undefined' && Feed.resetSheetState) Feed.resetSheetState(sh);
        sh.hidden = true;
        applyBack();
    }

    function getInviteUrl() {
        const bot = String(APP_BOT_USERNAME || '').trim().replace(/^@/, '');
        const u = TG.user();
        const refId = (u && u.id) ? String(u.id) : '';
        if (bot) {
            return 'https://t.me/' + encodeURIComponent(bot) + '?start=' + (refId ? ('ref_' + encodeURIComponent(refId)) : 'invite');
        }
        return window.location.origin + window.location.pathname;
    }

    function getInviteText() {
        return 'Заходи в Wave — знакомства и люди на одной волне прямо в Telegram';
    }

    function openInviteSheet() {
        const sh = $('inviteSheet');
        if (!sh) return;
        TG.tap();
        const linkEl = $('inviteLinkText');
        if (linkEl) linkEl.textContent = getInviteUrl();
        if (typeof Feed !== 'undefined' && Feed.resetSheetState) Feed.resetSheetState(sh);
        sh.hidden = false;
        TG.back(closeInviteSheet);
    }

    function closeInviteSheet() {
        const sh = $('inviteSheet');
        if (!sh || sh.hidden) return;
        if (typeof Feed !== 'undefined' && Feed.resetSheetState) Feed.resetSheetState(sh);
        sh.hidden = true;
        applyBack();
    }

    async function shareInviteTelegram() {
        TG.tap();
        const url = getInviteUrl();
        const text = getInviteText();
        const shareUrl = 'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text);
        closeInviteSheet();
        if (typeof TG.isMiniApp === 'function' && TG.isMiniApp() && tg && tg.openTelegramLink) {
            try {
                tg.openTelegramLink(shareUrl);
                return;
            } catch (e) {}
        }
        if (navigator.share) {
            try {
                await navigator.share({ title: 'Wave', text, url });
                return;
            } catch (e) {
                if (e && e.name === 'AbortError') return;
            }
        }
        const a = document.createElement('a');
        a.href = shareUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.click();
    }

    async function copyInviteLink() {
        TG.tap();
        const url = getInviteUrl();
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
        closeInviteSheet();
        if (copied) {
            TG.ok();
            if (typeof Feed !== 'undefined') Feed.toast('Ссылка-приглашение скопирована', { type: 'ok' });
        } else {
            TG.fail();
            if (typeof Feed !== 'undefined') Feed.toast('Не удалось скопировать ссылку', { type: 'error' });
        }
    }

    let blacklistOpen = false;
    let blockedList = [];

    function renderUsernameSetting() {
        const valEl = $('setUsernameVal');
        const subEl = $('setUsernameSub');
        if (!valEl) return;
        const u = TG.user();
        const uname = (u && u.username) || profile.tg_username || '';
        if (uname) {
            valEl.textContent = '@' + uname.replace(/^@/, '');
            valEl.classList.remove('is-empty');
            if (subEl) subEl.textContent = 'Используется для перехода в чат при взаимной волне';
        } else {
            valEl.textContent = 'Не задан в Telegram';
            valEl.classList.add('is-empty');
            if (subEl) subEl.textContent = 'Задайте @username в настройках Telegram и нажмите «Обновить»';
        }
    }

    async function onRefreshUsername() {
        TG.tap();
        const btn = $('setRefreshUsernameBtn');
        if (btn) btn.disabled = true;
        try {
            if (typeof TG.isBrowser === 'function' && TG.isBrowser() && dbOn() && typeof Supa.refreshBrowserSession === 'function') {
                await Supa.refreshBrowserSession().catch(() => {});
            }
            const u = TG.user();
            const uname = (u && u.username) || '';
            if (!uname) {
                if (typeof Feed !== 'undefined') Feed.toast('Username не найден в Telegram — задайте его в настройках профиля Telegram', 4500);
                renderUsernameSetting();
                return;
            }
            profile.tg_username = uname;
            saveProfile();
            if (dbOn()) await Supa.setUsername(uname);
            renderUsernameSetting();
            if (typeof renderDone === 'function') renderDone();
            if (typeof Feed !== 'undefined') Feed.toast('Username обновлён: @' + uname, { type: 'ok' });
        } catch (e) {
            console.error('Refresh username error:', e);
            if (typeof Feed !== 'undefined') Feed.toast('Не удалось обновить username', { type: 'error' });
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    function onSetBio() {
        TG.pick();
        const prefs = typeof Feed !== 'undefined' && Feed.getSearchPrefs ? Feed.getSearchPrefs() : { onlyWithBio: false };
        const onlyWithBio = !prefs.onlyWithBio;
        if (typeof Feed !== 'undefined' && Feed.setSearchPrefs) {
            Feed.setSearchPrefs({ onlyWithBio });
        }
        renderSettings();
    }

    function renderBlacklist() {
        const listEl = $('setBlacklistList');
        if (!listEl) return;
        listEl.innerHTML = '';
        if (!blockedList.length) {
            listEl.appendChild(el('div', 'set-bl-empty', 'Чёрный список пуст'));
            return;
        }
        blockedList.forEach((b) => {
            const row = el('div', 'set-bl-item');
            const info = el('div', 'set-bl-info');
            const nameText = b.name ? (b.age ? `${b.name}, ${b.age}` : b.name) : 'Пользователь';
            info.appendChild(el('div', 'set-bl-name', nameText));
            if (b.city) info.appendChild(el('div', 'set-bl-city', b.city));
            const btn = el('button', 'set-bl-unblock', 'Разблокировать');
            btn.type = 'button';
            btn.addEventListener('click', () => onUnblockUser(b));
            row.append(info, btn);
            listEl.appendChild(row);
        });
    }

    async function loadBlacklist() {
        const listEl = $('setBlacklistList');
        if (listEl) {
            listEl.innerHTML = '';
            listEl.appendChild(el('div', 'set-bl-empty', 'Загрузка списка…'));
        }
        const local = typeof Feed !== 'undefined' && Feed.getLocalBlocked ? Feed.getLocalBlocked() : [];
        if (dbOn() && typeof Supa.getBlockedUsers === 'function') {
            try {
                const rows = await Supa.getBlockedUsers();
                if (Array.isArray(rows)) {
                    const map = new Map();
                    rows.forEach((r) => map.set(String(r.id), r));
                    local.forEach((r) => { if (!map.has(String(r.id))) map.set(String(r.id), r); });
                    blockedList = [...map.values()];
                    renderBlacklist();
                    return;
                }
            } catch (e) {
                console.warn('Blacklist RPC fallback:', e);
            }
        }
        blockedList = local;
        renderBlacklist();
    }

    function onToggleBlacklist() {
        TG.tap();
        blacklistOpen = !blacklistOpen;
        const wrap = $('setBlacklistWrap');
        const btn = $('setBlacklistToggleBtn');
        if (wrap) wrap.hidden = !blacklistOpen;
        if (btn) btn.textContent = blacklistOpen ? 'Скрыть' : 'Показать';
        if (blacklistOpen) loadBlacklist();
    }

    async function onUnblockUser(b) {
        TG.tap();
        if (!(await ask({
            title: 'Разблокировать пользователя?',
            text: `${b.name || 'Пользователь'} снова сможет появляться в вашей ленте.`,
            okText: 'Разблокировать'
        }))) return;
        try {
            if (dbOn() && typeof Supa.unblockUser === 'function') {
                await Supa.unblockUser(b.id).catch((e) => console.error('Unblock error:', e));
            }
            if (typeof Feed !== 'undefined' && Feed.unblockLocal) {
                Feed.unblockLocal(b.id);
                Feed.onCityChanged();
            }
            blockedList = blockedList.filter((item) => String(item.id) !== String(b.id));
            renderBlacklist();
            if (typeof Feed !== 'undefined') Feed.toast('Пользователь разблокирован');
        } catch (e) {
            console.error('Unblock error:', e);
            if (typeof Feed !== 'undefined') Feed.toast('Не удалось разблокировать пользователя');
        }
    }

    function syncBrowserAuthRows() {
        const showLogout = typeof TG.isBrowser === 'function' && TG.isBrowser() && dbOn();
        if ($('setLogoutRow')) $('setLogoutRow').hidden = !showLogout;
        if ($('drawerFooter')) $('drawerFooter').hidden = !showLogout;
    }

    async function onLogout() {
        TG.tap();
        const ok = await ask({
            title: 'Выйти из аккаунта?',
            text: 'Ваша анкета и активные волны останутся в безопасности — в любой момент можно войти снова через Telegram.',
            okText: 'Выйти'
        });
        if (!ok) return;
        closeDrawer();
        try {
            if (typeof Supa !== 'undefined' && typeof Supa.logoutBrowser === 'function') {
                await Supa.logoutBrowser();
            }
        } catch (e) {}
        blacklistOpen = false;
        blockedList = [];
        incomingList = [];
        eventList = [];
        if (typeof Feed !== 'undefined' && Feed.resetSession) Feed.resetSession();
        if (typeof resetLocalAccount === 'function') resetLocalAccount();
        syncBrowserAuthRows();
        if (typeof Feed !== 'undefined' && Feed.toast) Feed.toast('Вы вышли из аккаунта', { type: 'info' });
    }

    function onOpenSupport() {
        TG.tap();
        if (typeof TG.isMiniApp === 'function' && TG.isMiniApp() && tg && tg.openTelegramLink) {
            tg.openTelegramLink(SUPPORT_TG_URL);
        } else {
            const a = document.createElement('a');
            a.href = SUPPORT_TG_URL;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.click();
        }
    }

    async function onDeleteAccount() {
        TG.tap();
        const ok = await ask({
            title: 'Удалить анкету навсегда?',
            text: 'Профиль, фото, активные волны, лайки и уведомления будут удалены без возможности восстановления.',
            okText: 'Удалить навсегда',
            danger: true
        });
        if (!ok) return;
        const btn = $('setDeleteAccountBtn');
        const prevLabel = btn ? btn.textContent : '';
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Удаляем анкету…';
        }
        try {
            if (dbOn() && typeof Supa.deleteAccount === 'function') {
                await Supa.deleteAccount(profile.photo_path);
            }
            blacklistOpen = false;
            blockedList = [];
            incomingList = [];
            if (typeof Feed !== 'undefined' && Feed.resetSession) Feed.resetSession();
            if (typeof resetLocalAccount === 'function') resetLocalAccount();
            TG.ok();
            if (typeof Feed !== 'undefined') Feed.toast('Ваша анкета удалена', { type: 'ok', ms: 4000 });
        } catch (e) {
            console.error('Delete account error:', e);
            TG.fail();
            const raw = (e && e.message) ? String(e.message).replace(/^db\s+\d+:\s*/i, '').trim() : '';
            const detail = raw ? ': ' + raw.slice(0, 120) : '';
            if (typeof Feed !== 'undefined') Feed.toast('Не удалось удалить анкету' + detail, { type: 'error', ms: 5500 });
        } finally {
            if (btn) {
                btn.disabled = false;
                if (prevLabel) btn.textContent = prevLabel;
            }
        }
    }

    function onSetTheme() {
        const cur = typeof TG.theme === 'function' ? TG.theme() : 'dark';
        const next = cur === 'light' ? 'dark' : 'light';
        TG.pick();
        if (typeof TG.setTheme === 'function') TG.setTheme(next);
        syncThemeUI();
    }

    function onSetHaptic() {
        const cur = typeof TG.hapticsOn === 'function' ? TG.hapticsOn() : true;
        const on = !cur;
        if (typeof TG.setHaptics === 'function') TG.setHaptics(on);
        if (on) TG.pick();
        renderSettings();
    }

    async function onSetLooking(e) {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        const val = chip.dataset.value;
        if (!val || val === profile.looking) return;
        TG.pick();
        profile.looking = val;
        saveProfile();
        // Синхронизируем чипы в форме анкеты
        const formGroup = $('lookingChips');
        if (formGroup) {
            formGroup.querySelectorAll('.chip').forEach((c) => c.classList.toggle('selected', c.dataset.value === val));
        }
        renderSettings();
        if (typeof Feed !== 'undefined') Feed.onCityChanged();
        if (dbOn() && isComplete()) {
            try {
                await Supa.saveProfile(profile);
            } catch (err) {
                console.error('Save looking error:', err);
                if (typeof Feed !== 'undefined') Feed.toast('Сохранено локально (нет сети)', { type: 'error' });
            }
        }
    }

    function onSetGeo() {
        TG.pick();
        const prefs = typeof Feed !== 'undefined' && Feed.getSearchPrefs ? Feed.getSearchPrefs() : { sameCity: false };
        const sameCity = !prefs.sameCity;
        if (typeof Feed !== 'undefined' && Feed.setSearchPrefs) {
            Feed.setSearchPrefs({ sameCity });
        }
        renderSettings();
    }

    function onSetAge(e) {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        TG.pick();
        const ageMode = chip.dataset.value || 'peer';
        if (typeof Feed !== 'undefined' && Feed.setSearchPrefs) {
            Feed.setSearchPrefs({ ageMode });
        }
        renderSettings();
    }

    async function onSetVis() {
        const prefs = typeof Feed !== 'undefined' && Feed.getSearchPrefs ? Feed.getSearchPrefs() : { isHidden: false };
        const prevHidden = !!prefs.isHidden;
        const isHidden = !prevHidden;
        if (isHidden && typeof isBoostActive === 'function' && isBoostActive()) {
            TG.fail();
            if (typeof Feed !== 'undefined' && Feed.toast) {
                Feed.toast('Нельзя скрыть анкету во время активного буста', { type: 'info', ms: 3400 });
            }
            return;
        }
        TG.pick();
        if (typeof Feed !== 'undefined' && Feed.setSearchPrefs) {
            Feed.setSearchPrefs({ isHidden });
        }
        renderSettings();
        if (typeof Feed !== 'undefined' && Feed.syncBoostUI) Feed.syncBoostUI();
        if (dbOn() && typeof Supa.setHidden === 'function') {
            const res = await Supa.setHidden(isHidden);
            if (res && res.ok === false) {
                if (typeof Feed !== 'undefined' && Feed.setSearchPrefs) {
                    Feed.setSearchPrefs({ isHidden: prevHidden });
                }
                renderSettings();
                if (typeof Feed !== 'undefined' && Feed.syncBoostUI) Feed.syncBoostUI();
                if (typeof Feed !== 'undefined' && Feed.toast) {
                    const msg = res.error === 'boost_active'
                        ? 'Нельзя скрыть анкету во время активного буста'
                        : 'Не удалось обновить видимость анкеты';
                    Feed.toast(msg, { type: res.error === 'boost_active' ? 'info' : 'error', ms: 3400 });
                }
            }
        }
    }

    let selectedPremPlan = 'month_3';
    const PREM_PLAN_LABELS = {
        month_1: 'Подключить · 150 ★',
        month_3: 'Подключить · 360 ★',
        month_12: 'Подключить · 1 080 ★'
    };

    function formatPremUntil(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
        return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
    }

    function renderPremium() {
        const prem = hasPremium();
        const hero = $('premHero');
        const pill = $('premStatusPill');
        const title = $('premHeroTitle');
        const sub = $('premHeroSub');
        const perksTitle = $('premPerksTitle');
        const perksList = $('premPerksList');
        const ctaCard = $('premCtaCard');
        const plans = $('premPlans');
        const actionBtn = $('premActionBtn');

        if (hero) hero.classList.toggle('is-active', prem);
        if (perksList) perksList.classList.toggle('is-unlocked', prem);
        if (ctaCard) ctaCard.hidden = prem;
        if (pill) pill.hidden = !prem;

        if (prem) {
            const untilMs = new Date(profile.premium_until).getTime();
            const daysLeft = Math.max(1, Math.ceil((untilMs - Date.now()) / 86400000));
            const dateStr = formatPremUntil(profile.premium_until);
            if (title) title.textContent = 'Wave Premium';
            if (sub) sub.textContent = dateStr
                ? `До ${dateStr} · осталось ${daysLeft} дн.`
                : 'Все преимущества подписки открыты';
            if (perksTitle) perksTitle.textContent = 'Ваши возможности';
        } else {
            if (title) title.textContent = 'Wave Premium';
            if (sub) sub.textContent = 'Максимум внимания, приватности и контроля на волнах';
            if (perksTitle) perksTitle.textContent = 'Что открывает подписка';
        }

        if (plans) {
            plans.querySelectorAll('.prem-plan').forEach((btn) => {
                const isSel = btn.dataset.plan === selectedPremPlan;
                btn.classList.toggle('selected', isSel);
                btn.setAttribute('aria-checked', isSel ? 'true' : 'false');
            });
        }
        if (actionBtn) {
            actionBtn.textContent = PREM_PLAN_LABELS[selectedPremPlan] || 'Подключить Wave Premium';
        }
    }

    function showPremiumFeature(kind) {
        if (hasPremium()) return;
        TG.tap();
        const backToPrem = () => openPremium();
        const spot = (el, opts) => {
            if (typeof Feed !== 'undefined' && Feed.showFeatureSpot && (opts.getRect || (el && el.isConnected))) {
                Feed.showFeatureSpot({ el, onBack: backToPrem, ...opts });
            }
        };

        if (kind === 'slots') {
            show(FEED);
            markActive();
            setTimeout(() => spot($('slots'), {
                placement: 'below',
                radius: 15,
                padX: 6,
                padY: 5,
                title: '5 активных слотов',
                desc: 'Полоса слотов расширяется с 3 до 5 — можно вести больше взаимных диалогов одновременно, не закрывая текущие волны.'
            }), 180);
            return;
        }
        if (kind === 'priority') {
            show(FEED);
            markActive();
            setTimeout(() => {
                const target = document.querySelector('#deck .deck-card') || $('deck');
                spot(target, {
                    placement: 'bottom',
                    radius: 26,
                    padX: 0,
                    padY: 0,
                    title: 'Приоритет в ленте',
                    desc: 'Ваша анкета получает приоритет в выдаче города и поднимается выше во входящих симпатиях.'
                });
            }, 220);
            return;
        }
        if (kind === 'boost') {
            show(FEED);
            markActive();
            setTimeout(() => spot($('feedBoostBtn'), {
                placement: 'below',
                radius: 14,
                padX: 6,
                padY: 5,
                title: 'Буст анкеты',
                desc: 'Нажмите на молнию в шапке ленты — анкета выйдет на самые первые позиции в вашем городе на 30 минут. Доступно раз в день.'
            }), 180);
            return;
        }
        if (kind === 'freeze') {
            renderDone();
            show(DONE);
            markActive();
            const pb = document.querySelector('#screen-done .profile-body');
            if (pb) pb.scrollTop = 0;
            setTimeout(() => spot($('profileStreakBtn'), {
                placement: 'below',
                radius: 14,
                padX: 6,
                padY: 5,
                title: 'Заморозка серии «На волне»',
                desc: 'Огонёк показывает вашу серию дней подряд. С Wave Premium каждый месяц начисляются 2 авто-заморозки на случай пропуска.'
            }), 180);
            return;
        }
        if (kind === 'palettes') {
            renderSettings();
            show(SETTINGS);
            markActive();
            setTimeout(() => {
                const grid = $('setPaletteGrid');
                const premEls = grid ? Array.prototype.slice.call(grid.querySelectorAll('.set-palette-opt[data-premium="1"]')) : [];
                const anchor = premEls[premEls.length - 1] || grid;
                if (anchor && anchor.scrollIntoView) anchor.scrollIntoView({ behavior: 'instant', block: 'end' });
                setTimeout(() => spot(anchor, {
                    getRect: () => {
                        if (!premEls.length) return anchor ? anchor.getBoundingClientRect() : null;
                        let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
                        premEls.forEach((n) => {
                            const r = n.getBoundingClientRect();
                            if (r.width <= 0 || r.height <= 0) return;
                            left = Math.min(left, r.left);
                            top = Math.min(top, r.top);
                            right = Math.max(right, r.right);
                            bottom = Math.max(bottom, r.bottom);
                        });
                        if (!Number.isFinite(left)) return null;
                        return { left, top, right, bottom, width: right - left, height: bottom - top };
                    },
                    placement: 'above',
                    radius: 16,
                    padX: 6,
                    padY: 6,
                    title: 'Эксклюзивное оформление',
                    desc: 'Эксклюзивные премиум-палитры доступны прямо здесь, а возле вашего имени появится золотая звезда Wave Premium.'
                }), 90);
            }, 140);
            return;
        }

        const settingMap = {
            incognito: {
                id: 'setIncognitoRow',
                placement: 'below',
                radius: 14,
                title: 'Режим невидимки',
                desc: 'Включается здесь и в фильтрах поиска: вашу анкету видят только те, кому вы сами отправили волну, а ваши просмотры скрыты.'
            },
            passes: {
                id: 'setResetPassesRow',
                placement: 'above',
                radius: 14,
                title: 'Возврат анкет и пропусков',
                desc: 'Сбросьте все пропущенные анкеты здесь или в фильтрах ленты — плюс в ленте открывается кнопка отката последнего свайпа.'
            }
        };
        const cfg = settingMap[kind];
        if (!cfg) return;
        renderSettings();
        show(SETTINGS);
        markActive();
        setTimeout(() => {
            const node = $(cfg.id);
            if (node && node.scrollIntoView) node.scrollIntoView({ behavior: 'instant', block: 'center' });
            setTimeout(() => spot(node, {
                placement: cfg.placement,
                radius: cfg.radius,
                padX: 6,
                padY: 6,
                title: cfg.title,
                desc: cfg.desc
            }), 90);
        }, 120);
    }

    function openPremium() {
        TG.tap();
        renderPremium();
        show(PREMIUM);
        if ($('premiumBody')) $('premiumBody').scrollTop = 0;
        markActive();
    }

    function syncPremiumUI() {
        renderDrawer();
        syncThemeUI();
        if (step === SETTINGS) renderSettings();
        if (step === PREMIUM) renderPremium();
    }

    function onPremPlanClick(e) {
        const btn = e.target.closest('.prem-plan');
        if (!btn || !btn.dataset.plan) return;
        TG.pick();
        selectedPremPlan = btn.dataset.plan;
        renderPremium();
    }

    function onPremAction() {
        TG.tap();
        if (typeof Feed !== 'undefined' && Feed.toast) {
            Feed.toast('Оплата Wave Premium откроется в ближайшем обновлении — вся система уже готова.', { type: 'info', ms: 4200 });
        }
    }

    let incognitoBusy = false;
    async function onSetIncognito() {
        if (incognitoBusy) return;
        if (!hasPremium()) {
            TG.pick();
            openPremium();
            if (typeof Feed !== 'undefined' && Feed.toast) {
                Feed.toast('Режим невидимки доступен в Wave Premium', { type: 'info', ms: 3200 });
            }
            return;
        }
        const prev = !!profile.is_incognito;
        const next = !prev;
        if (next && typeof isBoostActive === 'function' && isBoostActive()) {
            TG.fail();
            if (typeof Feed !== 'undefined' && Feed.toast) {
                Feed.toast('Нельзя включить невидимку во время активного буста', { type: 'info', ms: 3400 });
            }
            return;
        }
        TG.pick();
        profile.is_incognito = next;
        saveProfile();
        renderSettings();
        if (typeof Feed !== 'undefined' && Feed.syncBoostUI) Feed.syncBoostUI();
        if (dbOn() && typeof Supa.setIncognito === 'function') {
            incognitoBusy = true;
            try {
                const res = await Supa.setIncognito(next);
                if (!res || !res.ok) {
                    profile.is_incognito = prev;
                    saveProfile();
                    renderSettings();
                    if (typeof Feed !== 'undefined' && Feed.syncBoostUI) Feed.syncBoostUI();
                    if (res && res.error === 'premium_required') {
                        openPremium();
                    } else if (res && res.error === 'boost_active') {
                        if (typeof Feed !== 'undefined' && Feed.toast) {
                            Feed.toast('Нельзя включить невидимку во время активного буста', { type: 'info', ms: 3400 });
                        }
                    } else if (typeof Feed !== 'undefined' && Feed.toast) {
                        Feed.toast('Не удалось обновить режим невидимки', { type: 'error' });
                    }
                } else {
                    profile.is_incognito = !!res.is_incognito;
                    saveProfile();
                    renderSettings();
                    if (typeof Feed !== 'undefined' && Feed.syncBoostUI) Feed.syncBoostUI();
                }
            } catch (e) {
                console.error('Incognito error:', e);
                profile.is_incognito = prev;
                saveProfile();
                renderSettings();
                if (typeof Feed !== 'undefined' && Feed.syncBoostUI) Feed.syncBoostUI();
                if (typeof Feed !== 'undefined' && Feed.toast) {
                    Feed.toast('Не удалось обновить режим невидимки', { type: 'error' });
                }
            } finally {
                incognitoBusy = false;
            }
        }
    }

    async function onResetPasses() {
        if (!hasPremium()) {
            TG.pick();
            openPremium();
            if (typeof Feed !== 'undefined' && Feed.toast) {
                Feed.toast('Возврат всех пропущенных анкет доступен в Wave Premium', { type: 'info', ms: 3400 });
            }
            return;
        }
        TG.tap();
        const btn = $('setResetPassesBtn');
        if (btn) btn.disabled = true;
        try {
            if (dbOn() && typeof Supa.resetPasses === 'function') {
                await Supa.resetPasses();
            }
            if (typeof Feed !== 'undefined') {
                if (Feed.clearActed) Feed.clearActed();
                Feed.onCityChanged();
                Feed.toast('Пропущенные анкеты возвращены в ленту', { type: 'ok' });
            }
        } catch (e) {
            console.error('Reset passes error:', e);
            const msg = String((e && e.message) || '');
            if (msg.includes('premium_required')) {
                openPremium();
                if (typeof Feed !== 'undefined') Feed.toast('Функция доступна только в Wave Premium', { type: 'info' });
            } else if (typeof Feed !== 'undefined') {
                Feed.toast('Не удалось сбросить пропущенные анкеты', { type: 'error' });
            }
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    /* ---------- уведомления (входящие симпатии) ---------- */
    function permissionBanner() {
        if (typeof TG.isMiniApp !== 'function' || !TG.isMiniApp()) return null;
        const u = TG.user();
        if (notifAsked || !tg || !tg.requestWriteAccess || !u || u.allows_write_to_pm) return null;
        const box = el('div', 'notif-banner');
        const head = el('div', 'notif-banner-head');
        const ico = el('span', 'notif-ico kind-bell');
        ico.innerHTML = BELL_ICON_SVG;
        const txtWrap = el('div', 'notif-banner-body');
        txtWrap.append(
            el('div', 'notif-title', 'Уведомления в Telegram-боте'),
            el('p', 'notif-banner-sub', 'Разрешите боту писать вам, чтобы сразу узнавать о новых лайках и взаимных волнах.')
        );
        head.append(ico, txtWrap);
        const b = el('button', 'w-btn ok', 'Включить уведомления');
        b.type = 'button';
        b.addEventListener('click', () => { notifAsked = true; try { tg.requestWriteAccess(() => {}); } catch (e) {} box.remove(); });
        box.append(head, b);
        return box;
    }

    const EV_WAVE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12c2.4-3 5.2-3 7.6 0s5.2 3 7.6 0 3.2-2 4.8-1"/><path d="M2 16.5c2.4-3 5.2-3 7.6 0s5.2 3 7.6 0 3.2-2 4.8-1" opacity=".5"/></svg>`;
    const EV_END_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/></svg>`;
    const EV_CHEV_SVG = `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7.5 4.5L13 10L7.5 15.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    let incomingList = [];
    let eventList = [];
    let notifLoading = false, notifAgain = false, firstLoaded = false, lastStatus = null, lastNotifsRenderKey = '';

    function formatRelTime(iso) {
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

    function ask(opts) {
        if (typeof Feed !== 'undefined' && typeof Feed.confirm === 'function') {
            return Feed.confirm(opts);
        }
        return Promise.resolve(true);
    }

    async function onClearEvents() {
        TG.tap();
        const prev = eventList.slice();
        eventList = [];
        renderNotifs(lastStatus);
        try {
            if (dbOn()) await Supa.rpc('clear_notifications');
            if (typeof Feed !== 'undefined') Feed.refreshStatus();
        } catch (e) {
            console.error('Clear events error:', e);
            eventList = prev;
            renderNotifs(lastStatus);
            if (typeof Feed !== 'undefined') Feed.toast('Не удалось очистить историю', { type: 'error' });
        }
    }

    function eventRow(n) {
        const isMatch = n.kind === 'match';
        const name = (n.data && n.data.name) ? String(n.data.name) : '';
        const row = el('button', 'notif-ev' + (isMatch ? ' is-match' : ' is-ended') + (!n.is_read ? ' is-unread' : ''));
        row.type = 'button';

        const ico = el('span', 'notif-ev-ico');
        ico.innerHTML = isMatch ? EV_WAVE_SVG : EV_END_SVG;

        const body = el('span', 'notif-ev-body');
        const head = el('span', 'notif-ev-head');
        const titleText = isMatch
            ? ('Взаимная волна' + (name ? ' с ' + name : ''))
            : ('Волна' + (name ? ' с ' + name : '') + ' завершена');
        head.append(
            el('span', 'notif-ev-title', titleText),
            el('span', 'notif-ev-time', formatRelTime(n.created_at))
        );
        const subText = isMatch
            ? 'Перейдите в «Волны», чтобы написать в Telegram'
            : 'Слот освободился и снова доступен для новых волн';
        body.append(head, el('span', 'notif-ev-sub', subText));

        const chev = el('span', 'notif-ev-chev');
        chev.innerHTML = EV_CHEV_SVG;

        row.append(ico, body, chev);
        row.addEventListener('click', () => {
            TG.tap();
            if (typeof Feed !== 'undefined') Feed.openWaves();
        });
        return row;
    }

    function renderNotifs(st, force = false) {
        lastStatus = st || lastStatus;
        const scr = $('screen-notifs');
        const body = $('notifsBody');
        const banner = permissionBanner();
        const hasIncoming = incomingList.length > 0;
        const hasEvents = eventList.length > 0;
        const renderKey = [
            banner ? '1' : '0',
            hasIncoming ? incomingList.map((r) => `${r.wave_id}:${r.photo_path || ''}:${r.message || ''}:${r.name || ''}`).join(',') : '',
            hasEvents ? eventList.map((n) => `${n.id}:${n.is_read ? 1 : 0}`).join(',') : '',
            (hasIncoming && Array.isArray(profile.intents)) ? profile.intents.join(',') : ''
        ].join('|');

        if (!force && !body.querySelector('.wave-loader') && lastNotifsRenderKey === renderKey && body.childElementCount > 0) {
            if (scr) scr.classList.toggle('is-empty', !hasIncoming && !hasEvents);
            return;
        }
        lastNotifsRenderKey = renderKey;
        body.innerHTML = '';
        if (banner) body.appendChild(banner);

        if (hasIncoming || hasEvents) {
            if (scr) scr.classList.remove('is-empty');

            if (hasIncoming) {
                const sec = el('div', 'notif-sec');
                sec.appendChild(el('div', 'info-section-title', `Вас лайкнули · ${incomingList.length}`));
                incomingList.forEach((r) => {
                    if (typeof Feed !== 'undefined' && Feed.incomingCard) {
                        sec.appendChild(Feed.incomingCard(r, () => loadNotifs()));
                    }
                });
                body.appendChild(sec);
            }

            if (hasEvents) {
                const sec = el('div', 'notif-sec');
                const secHead = el('div', 'notif-sec-head');
                secHead.appendChild(el('div', 'info-section-title', 'Недавние события'));
                const clearBtn = el('button', 'notif-clear-link', 'Очистить');
                clearBtn.type = 'button';
                clearBtn.addEventListener('click', onClearEvents);
                secHead.appendChild(clearBtn);
                sec.appendChild(secHead);

                const group = el('div', 'info-group');
                eventList.forEach((n) => group.appendChild(eventRow(n)));
                sec.appendChild(group);
                body.appendChild(sec);
            }
            return;
        }

        if (scr) scr.classList.add('is-empty');
        const wrap = el('div', 'notif-empty-state');
        const art = el('div', 'notif-empty-art');
        art.innerHTML = EMPTY_NOTIF_BELL_SVG;
        const title = el('h3', 'notif-empty-title', 'Пока тихо');
        const desc = el('p', 'notif-empty-desc', 'Здесь появятся входящие лайки и события по вашим волнам.');
        const cta = el('button', 'notif-empty-cta', 'Перейти к анкетам');
        cta.type = 'button';
        cta.addEventListener('click', () => { TG.tap(); show(FEED); });
        wrap.append(art, title, desc, cta);
        body.appendChild(wrap);
    }

    async function loadNotifs() {
        const body = $('notifsBody');
        if (!dbOn()) {
            incomingList = [];
            eventList = [];
            firstLoaded = true;
            renderNotifs(lastStatus);
            return;
        }
        if (notifLoading) { notifAgain = true; return; }
        notifLoading = true;
        try {
            do {
                notifAgain = false;
                const [st, inc, rawNotifs] = await Promise.all([
                    Supa.rpc('wave_status'),
                    Supa.rpc('my_incoming').catch(() => []),
                    Supa.rpc('my_notifications', { p_limit: 30 }).catch(() => [])
                ]);
                incomingList = Array.isArray(inc) ? inc : [];
                const allNotifs = Array.isArray(rawNotifs) ? rawNotifs : [];
                eventList = allNotifs.filter((n) => n && (n.kind === 'match' || n.kind === 'ended'));

                if (incomingList.length && typeof Feed !== 'undefined' && Feed.preloadPhotos) {
                    await Feed.preloadPhotos(incomingList, 0, true);
                }
                firstLoaded = true;
                renderNotifs(st);

                const unreadIds = allNotifs.filter((n) => n && !n.is_read && n.id).map((n) => n.id);
                if (unreadIds.length) {
                    await Supa.rpc('mark_notifications_read', { p_ids: unreadIds }).catch(() => {});
                }
                Feed.refreshStatus();
            } while (notifAgain);
        } catch (e) {
            console.error('Notifications error:', e);
            const scr = $('screen-notifs');
            if (scr) scr.classList.remove('is-empty');
            lastNotifsRenderKey = '';
            body.innerHTML = '';
            body.appendChild(el('p', 'feed-empty', 'Не удалось загрузить уведомления' + (DEBUG ? ' (' + e.message + ')' : '')));
        } finally { notifLoading = false; }
    }

    function openNotifs() {
        TG.tap();
        const scr = $('screen-notifs');
        const body = $('notifsBody');
        if (!firstLoaded) {
            if (scr) scr.classList.add('is-empty');
            lastNotifsRenderKey = '';
            body.innerHTML = '';
            body.appendChild(waveLoader('Загружаем уведомления…'));
        } else {
            renderNotifs(lastStatus);
        }
        show(NOTIFS);
        return loadNotifs();
    }

    function init() {
        buildMenu(); renderDrawer(); initDrawerSwipe(); syncBrowserAuthRows();
        document.querySelectorAll('[data-menu]').forEach((b) => b.addEventListener('click', openDrawer));
        document.querySelectorAll('[data-web-back]').forEach((b) => b.addEventListener('click', () => { TG.tap(); TG.triggerBack(); }));
        document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
        $('drawerOverlay').addEventListener('click', () => { if (!drawerSwipeJustEnded) closeDrawer(); });
        if ($('drawerUserBtn')) $('drawerUserBtn').addEventListener('click', () => {
            if (drawerSwipeJustEnded) return;
            TG.tap();
            go('profile');
        });
        if ($('drawerLogoutBtn')) $('drawerLogoutBtn').addEventListener('click', onLogout);
        if ($('setLogoutBtn')) $('setLogoutBtn').addEventListener('click', onLogout);
        $('drawerNav').addEventListener('click', (e) => { if (drawerSwipeJustEnded) return; const b = e.target.closest('.menu-item'); if (b) go(b.dataset.go); });
        if ($('setLookingChips')) $('setLookingChips').addEventListener('click', onSetLooking);
        if ($('setGeoRow')) $('setGeoRow').addEventListener('click', onSetGeo);
        if ($('setAgeChips')) $('setAgeChips').addEventListener('click', onSetAge);
        if ($('setVisRow')) $('setVisRow').addEventListener('click', onSetVis);
        if ($('setIncognitoRow')) $('setIncognitoRow').addEventListener('click', onSetIncognito);
        if ($('setBioRow')) $('setBioRow').addEventListener('click', onSetBio);
        if ($('setResetPassesBtn')) $('setResetPassesBtn').addEventListener('click', onResetPasses);
        if ($('premPlans')) $('premPlans').addEventListener('click', onPremPlanClick);
        if ($('premActionBtn')) $('premActionBtn').addEventListener('click', onPremAction);
        if ($('premPerksList')) $('premPerksList').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-prem-jump]');
            if (!btn) return;
            showPremiumFeature(btn.dataset.premJump);
        });
        buildPaletteGrid($('setPaletteGrid'));
        buildPaletteGrid($('sheetPaletteGrid'));
        syncThemeUI();
        if ($('setThemeRow')) $('setThemeRow').addEventListener('click', onSetTheme);
        if ($('sheetThemeRow')) $('sheetThemeRow').addEventListener('click', onSetTheme);
        if ($('setPaletteGrid')) $('setPaletteGrid').addEventListener('click', onSetPalette);
        if ($('sheetPaletteGrid')) $('sheetPaletteGrid').addEventListener('click', onSetPalette);
        if ($('landingThemeBtn')) $('landingThemeBtn').addEventListener('click', openThemeSheet);
        if ($('themeSheetClose')) $('themeSheetClose').addEventListener('click', () => { TG.tap(); closeThemeSheet(); });
        if ($('themeSheet')) {
            $('themeSheet').addEventListener('click', (e) => {
                if (e.target === $('themeSheet') && !$('themeSheet').classList.contains('is-closing')) closeThemeSheet();
            });
            if (typeof Feed !== 'undefined' && Feed.initSheetSwipe) {
                Feed.initSheetSwipe($('themeSheet'), closeThemeSheet);
            }
        }
        if ($('setInviteBtn')) $('setInviteBtn').addEventListener('click', openInviteSheet);
        if ($('inviteTelegramBtn')) $('inviteTelegramBtn').addEventListener('click', shareInviteTelegram);
        if ($('inviteCopyBtn')) $('inviteCopyBtn').addEventListener('click', copyInviteLink);
        if ($('inviteCancelBtn')) $('inviteCancelBtn').addEventListener('click', () => { TG.tap(); closeInviteSheet(); });
        if ($('inviteSheet')) {
            $('inviteSheet').addEventListener('click', (e) => {
                if (e.target === $('inviteSheet') && !$('inviteSheet').classList.contains('is-closing')) closeInviteSheet();
            });
            if (typeof Feed !== 'undefined' && Feed.initSheetSwipe) {
                Feed.initSheetSwipe($('inviteSheet'), closeInviteSheet);
            }
        }
        initPwaInstall();
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if ($('themeSheet') && !$('themeSheet').hidden) closeThemeSheet();
                if ($('inviteSheet') && !$('inviteSheet').hidden) closeInviteSheet();
                if ($('pwaInstallSheet') && !$('pwaInstallSheet').hidden) closePwaSheet();
            }
        });
        if ($('setHapticRow')) $('setHapticRow').addEventListener('click', onSetHaptic);
        if ($('setReplayOnboardBtn')) $('setReplayOnboardBtn').addEventListener('click', () => {
            TG.tap();
            if (typeof Feed !== 'undefined' && Feed.replayOnboard) Feed.replayOnboard();
        });
        if ($('setRefreshUsernameBtn')) $('setRefreshUsernameBtn').addEventListener('click', onRefreshUsername);
        if ($('setBlacklistToggleBtn')) $('setBlacklistToggleBtn').addEventListener('click', onToggleBlacklist);
        if ($('setSupportBtn')) $('setSupportBtn').addEventListener('click', onOpenSupport);
        if ($('setDeleteAccountBtn')) $('setDeleteAccountBtn').addEventListener('click', onDeleteAccount);
        if ($('setChangeCityBtn')) $('setChangeCityBtn').addEventListener('click', () => {
            TG.tap();
            if (typeof changeCityFromFeed === 'function') changeCityFromFeed(SETTINGS);
            else show(4);
        });
        document.addEventListener('wave:auth-changed', syncBrowserAuthRows);
        document.addEventListener('wave:status', (e) => updateBadges(e.detail));
        // пришло новое уведомление, пока открыт экран уведомлений — список обновляется сам
        document.addEventListener('wave:notification', () => { if (step === NOTIFS) loadNotifs(); });
    }

    let deferredPwaPrompt = null;
    function isStandaloneApp() {
        return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
            || window.navigator.standalone === true;
    }
    function syncPwaRow() {
        const row = $('setInstallRow');
        if (!row) return;
        const inMiniApp = typeof TG !== 'undefined' && typeof TG.isMiniApp === 'function' && TG.isMiniApp();
        row.hidden = inMiniApp || isStandaloneApp();
    }
    function openPwaSheet() {
        const sh = $('pwaInstallSheet');
        if (!sh) return;
        sh.classList.remove('is-closing');
        sh.hidden = false;
    }
    function closePwaSheet() {
        const sh = $('pwaInstallSheet');
        if (!sh || sh.hidden) return;
        sh.classList.add('is-closing');
        setTimeout(() => { sh.hidden = true; sh.classList.remove('is-closing'); }, 220);
    }
    function initPwaInstall() {
        if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('sw.js').catch(() => {});
            }, { once: true });
        }
        syncPwaRow();
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPwaPrompt = e;
            syncPwaRow();
        });
        window.addEventListener('appinstalled', () => {
            deferredPwaPrompt = null;
            syncPwaRow();
            closePwaSheet();
            if (typeof Feed !== 'undefined' && Feed.toast) Feed.toast('Wave добавлен на экран «Домой»');
        });
        if ($('setInstallBtn')) {
            $('setInstallBtn').addEventListener('click', async () => {
                TG.tap();
                if (deferredPwaPrompt) {
                    try {
                        deferredPwaPrompt.prompt();
                        await deferredPwaPrompt.userChoice;
                    } catch (e) {}
                    deferredPwaPrompt = null;
                    syncPwaRow();
                } else {
                    openPwaSheet();
                }
            });
        }
        if ($('pwaInstallCloseBtn')) $('pwaInstallCloseBtn').addEventListener('click', () => { TG.tap(); closePwaSheet(); });
        if ($('pwaInstallSheet')) {
            $('pwaInstallSheet').addEventListener('click', (e) => {
                if (e.target === $('pwaInstallSheet') && !$('pwaInstallSheet').classList.contains('is-closing')) closePwaSheet();
            });
            if (typeof Feed !== 'undefined' && Feed.initSheetSwipe) {
                Feed.initSheetSwipe($('pwaInstallSheet'), closePwaSheet);
            }
        }
    }
    init();
    return { renderDrawer, markActive, openNotifs, reloadNotifs: loadNotifs, go, renderSettings, openThemeSheet, openInvite: openInviteSheet, openPremium, renderPremium, syncPremiumUI };
})();