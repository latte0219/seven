/* app.js — 세븐 메신저 화면 (채팅 · 편지 · 설정)
   데이터 읽기·쓰기는 전부 core.js 의 Core 로만 한다. 콘솔에 대화·토큰·열쇠를 찍지 않는다. */
(function () {
    'use strict';

    // ------------------------------------------------------------------ 기본값
    var START = { ai_name: '세븐', user_name: '자기', timezone: 'Asia/Seoul', max_bubbles: 4, one_sentence: false };
    var CHAT = 'data/chat.json', CONFIG = 'data/config.json';
    var EMPTY = function () { return { chat: [], letters: {}, memory: { summary: '', upto: '' } }; };
    var OOC_RE = /\*\s*OOC\s*[:：][\s\S]*?\*/gi;
    var PHOTO_RE = /^\(\s*사진\s*[:：]\s*([^()]+?)\s*\)$/;
    var STICKER_RE = /^\(\s*이모티콘\s*[:：]\s*([^()]+?)\s*\)$/;
    var EMOJIS = '😘 🥰 😍 🥺 😭 😢 😳 😊 😆 🤣 😂 🙂 😉 😏 😤 😠 😡 🤭 🫢 🤔 😴 🥱 😮‍💨 🤗 🫶 💕 💗 💓 💖 💘 ❤️ 🩷 🤍 🖤 💋 👍 👏 🙏 ✨ 🌙 ⭐ 🔥 💦 🎀 🌸 🍓 🍰 ☕ 🍜 🏍️ 🎧 📸'.split(' ');
    var D = {   // ai.py 와 같은 기본값
        temperature: 0.95, max_bubbles: 4, max_chat_replies_per_day: 60, max_letter_replies: 5,
        memory_every: 40, memory_chars: 600, history: 30, history_days: 3
    };
    var PH = {
        character: '캐릭터 프롬프트를 통째로 붙여 넣어요 (성격·관계·말투·배경 등)',
        user: '{user}에 대해 {ai}이(가) 알아야 할 것 (선택)',
        examples: '말투 예시 (선택)',
        rules: '절대 하면 안 되는 것 (선택)',
        chat: '짧은 말풍선 1~3개. 메신저처럼 자연스럽게.',
        letter: '손편지. 500~900자. 오늘 나눈 이야기를 떠올리며.',
        reply: '짧은 추신. 2~5문장.',
        photo: '- 아주 가끔(대화 여러 번에 한 번 정도), 상황에 어울릴 때만 사진을 보낼 수 있어. 그때는 말풍선 하나를 통째로 (사진: 무엇을 찍은 사진인지 짧은 설명) 형식으로 써. 괄호는 사진에만 써.'
    };

    // ------------------------------------------------------------------ 작은 도구
    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function linkify(s) {
        return esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,!?)\]'"])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
    }
    function stamp(d = new Date()) {   // 2026-11-28T20:00:05+09:00
        const p = n => String(Math.abs(n)).padStart(2, '0'), o = -d.getTimezoneOffset();
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
             + `${o >= 0 ? '+' : '-'}${p(Math.trunc(o / 60))}:${p(o % 60)}`;
    }
    const uid = pre => pre + Date.now().toString(16) + Math.random().toString(16).slice(2, 6);
    var WEEK = '일월화수목금토';
    function dayLabel(at) {
        var d = new Date(at);
        return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WEEK[d.getDay()] + '요일';
    }
    function dayLabelStr(day) {   // 'YYYY-MM-DD'
        var p = day.split('-').map(Number), d = new Date(p[0], p[1] - 1, p[2]);
        return p[0] + '년 ' + p[1] + '월 ' + p[2] + '일 ' + WEEK[d.getDay()] + '요일';
    }
    function timeLabel(at) {
        var d = new Date(at), h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0');
        return (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + ':' + m;
    }
    function letterDay() {         // 새벽 5시 전은 어제 (ai.py letter_day 와 같음)
        var d = new Date(Date.now() - 5 * 3600 * 1000);
        return stamp(d).slice(0, 10);
    }
    function stripOOC(t) { return String(t || '').replace(OOC_RE, ' ').replace(/[ \t]{2,}/g, ' ').trim(); }
    function hasOOC(t) { OOC_RE.lastIndex = 0; var r = OOC_RE.test(String(t || '')); OOC_RE.lastIndex = 0; return r; }
    function bigEmoji(t) {
        t = String(t || '').trim();
        if (!t || t.length > 24) return false;
        try { if (!/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Emoji_Component}|\u200d|\ufe0f|\s)+$/u.test(t) || /^[\d#*\s]+$/.test(t)) return false; } catch (e) { return false; }
        var n = 0;
        try { n = Array.from(new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(t.replace(/\s+/g, ''))).length; } catch (e) { n = Array.from(t.replace(/\s+/g, '')).length; }
        return n > 0 && n <= 3;
    }
    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    function isTouch() { return window.matchMedia('(pointer: coarse)').matches; }
    function num(v, d) { var n = Number(v); return v === '' || v == null || isNaN(n) ? d : n; }
    function C(k) { var v = cfg[k]; return v === undefined || v === null || v === '' ? D[k] : v; }
    function aiName() { return cfg.ai_name || START.ai_name; }

    // ------------------------------------------------------------------ 토스트 · 모달 · 시트
    var toastTimer;
    function toast(msg, ms) {
        var t = $('#toast');
        t.textContent = msg; t.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { t.hidden = true; }, ms || 2000);
    }
    function modal(html, onOpen) {
        var m = $('#modal'), box = $('#modalBox');
        box.innerHTML = html; m.hidden = false;
        m.onclick = function (e) { if (e.target === m) closeModal(); };
        if (onOpen) onOpen(box);
        return box;
    }
    function closeModal() { $('#modal').hidden = true; $('#modalBox').innerHTML = ''; }
    function ask(text, okLabel, danger) {
        return new Promise(function (res) {
            modal('<p>' + esc(text) + '</p><div class="acts"><button class="ghost" data-a="no">취소</button>' +
                '<button class="' + (danger ? 'danger' : 'primary') + '" data-a="yes">' + esc(okLabel || '확인') + '</button></div>', function (box) {
                box.onclick = function (e) {
                    var a = e.target.getAttribute('data-a');
                    if (!a) return;
                    closeModal(); res(a === 'yes');
                };
            });
            $('#modal').onclick = function (e) { if (e.target === $('#modal')) { closeModal(); res(false); } };
        });
    }
    function editText(title, value) {
        return new Promise(function (res) {
            modal('<p><b>' + esc(title) + '</b></p><textarea id="mEdit"></textarea>' +
                '<div class="acts"><button class="ghost" data-a="no">취소</button><button class="primary" data-a="yes">저장</button></div>', function (box) {
                var ta = $('#mEdit', box); ta.value = value || ''; setTimeout(function () { ta.focus(); }, 50);
                box.onclick = function (e) {
                    var a = e.target.getAttribute('data-a');
                    if (!a) return;
                    var v = ta.value; closeModal(); res(a === 'yes' ? v : null);
                };
            });
            $('#modal').onclick = function (e) { if (e.target === $('#modal')) { closeModal(); res(null); } };
        });
    }
    function menu(items) {   // [{label, fn}]
        modal('<div class="menu">' + items.map(function (it, i) { return '<button data-i="' + i + '">' + esc(it.label) + '</button>'; }).join('') + '</div>', function (box) {
            box.onclick = function (e) {
                var i = e.target.getAttribute('data-i');
                if (i == null) return;
                closeModal(); items[+i].fn();
            };
        });
    }
    var sheetClose = null;
    function sheet(title, html, opts) {
        opts = opts || {};
        $('#sheetTitle').textContent = title;
        var body = $('#sheetBody'); body.innerHTML = html; body.scrollTop = 0;
        $('#sheet').classList.toggle('dark', !!opts.dark);
        $('#sheet').hidden = false;
        sheetClose = opts.onClose || null;
        return body;
    }
    function closeSheet() {
        $('#sheet').hidden = true; $('#sheetBody').innerHTML = '';
        var f = sheetClose; sheetClose = null; if (f) f();
    }
    function copy(text) {
        var done = function () { toast('복사했어요'); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
        } else { fallbackCopy(text); done(); }
    }
    function fallbackCopy(text) {
        var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove();
    }
    function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, ta.classList.contains('big') ? 600 : 400) + 'px'; }

    // 꾹 누르기 (500ms) · PC 는 오른쪽 클릭
    function longPress(el, fn) {
        var t = null, sx = 0, sy = 0;
        el.addEventListener('touchstart', function (e) {
            var p = e.touches[0]; sx = p.clientX; sy = p.clientY;
            t = setTimeout(function () { t = null; if (navigator.vibrate) navigator.vibrate(15); fn(e); }, 500);
        }, { passive: true });
        el.addEventListener('touchmove', function (e) {
            var p = e.touches[0];
            if (t && (Math.abs(p.clientX - sx) > 10 || Math.abs(p.clientY - sy) > 10)) { clearTimeout(t); t = null; }
        }, { passive: true });
        el.addEventListener('touchend', function () { if (t) { clearTimeout(t); t = null; } });
        el.addEventListener('contextmenu', function (e) { e.preventDefault(); if (!isTouch()) fn(e); });
    }

    // 에러 안내
    function fail(e, where) {
        var code = e && e.code, st = e && e.status;
        if (code === 'notoken') { toast('GitHub 토큰을 먼저 넣어 주세요', 3000); return showWizard(); }
        if (code === 'nokey') { toast('이 기기에 열쇠가 없어요. 열쇠를 넣어 주세요', 3000); return showWizard(); }
        if (code === 'badkey') { toast('열쇠가 맞지 않아요. 설정 → 이 기기에서 열쇠를 확인해 주세요', 3500); return; }
        if (st === 401 || st === 403 || st === 404) { toast('토큰 권한(Contents·Actions 읽기/쓰기)을 확인해 주세요', 3500); return; }
        toast((where ? where + ' 실패: ' : '') + (e && e.message ? e.message : '알 수 없는 오류'), 3000);
    }

    // ------------------------------------------------------------------ 상태
    var cfg = {}, store = EMPTY(), aiPhoto = '';
    var local = {};          // 아직 저장 안 끝난 내 메시지 (id → 메시지)
    var saves = [];          // 저장 중인 작업들
    var timer = null, running = false, again = false, failed = false;
    var shown = 200, tab = 'chat';
    var lettersBusy = false;

    function mergeStore(data) {
        store = data || EMPTY();
        store.chat = store.chat || []; store.letters = store.letters || {}; store.memory = store.memory || { summary: '', upto: '' };
        var have = {}; store.chat.forEach(function (m) { have[m.id] = 1; });
        Object.keys(local).forEach(function (id) { if (!have[id]) store.chat.push(local[id]); });
        store.chat.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
    }
    function track(p) {
        saves.push(p);
        var done = function () { saves = saves.filter(function (x) { return x !== p; }); };
        p.then(done, done);
        return p;
    }
    async function loadAll(quiet) {
        try {
            var r = await Promise.all([Core.readJSON(CONFIG, {}), Core.readJSON(CHAT, EMPTY())]);
            cfg = r[0].data || {};
            mergeStore(r[1].data);
            await loadPhoto();
            renderWho();
            renderChat(true);
            if (tab === 'letters') renderLetters();
        } catch (e) { if (!quiet) fail(e, '불러오기'); }
    }
    async function loadPhoto() {
        aiPhoto = '';
        if (cfg.ai_photo) { try { aiPhoto = await Core.imageURL(cfg.ai_photo); } catch (e) {} }
    }
    function avatar(cls) {
        var n = aiName();
        return aiPhoto ? '<span class="ava ' + (cls || '') + '" style="background-image:url(' + aiPhoto + ')"></span>'
            : '<span class="ava ' + (cls || '') + '">' + esc(n.charAt(0)) + '</span>';
    }
    function renderWho() {
        $('#chatWho').innerHTML = avatar() + '<span>' + esc(aiName()) + '</span>';
        document.title = aiName();
    }

    // ------------------------------------------------------------------ 설치 마법사
    function showWizard() {
        $('#main').hidden = true;
        var w = $('#wizard'); w.hidden = false;
        var hasToken = !!Core.token();
        w.innerHTML =
            '<h1>시작하기</h1><p class="note">처음 한 번만 하면 돼요. 저장소: <b>' + esc(Core.repo()) + '</b></p>' +
            '<h2>1. GitHub 토큰</h2>' +
            '<ol class="steps"><li>GitHub 프사 → Settings → Developer settings → Personal access tokens → <b>Fine-grained tokens</b> → Generate new token</li>' +
            '<li>Repository access: <b>Only select repositories → ' + esc(Core.repo().split('/')[1]) + '</b></li>' +
            '<li>Permissions: <b>Contents</b>, <b>Actions</b> 둘 다 Read and write → Generate → 복사</li></ol>' +
            '<div class="field"><input type="password" id="wzToken" placeholder="github_pat_…" autocomplete="off"></div>' +
            '<button class="primary wide" id="wzTokenBtn">' + (hasToken ? '토큰 다시 확인' : '토큰 저장') + '</button>' +
            '<div id="wzKey"></div>';
        $('#wzToken').value = Core.token();
        $('#wzTokenBtn').onclick = async function () {
            var v = $('#wzToken').value.trim();
            if (!v) return toast('토큰을 붙여 넣어 주세요');
            this.disabled = true;
            Core.token(v);
            try {
                await Core.api('');
                toast('저장소에 연결됐어요');
                await wizardKey();
            } catch (e) {
                Core.token('');
                toast(e.status === 404 || e.status === 401 ? '토큰이 틀렸거나 이 저장소 권한이 없어요' : '확인 실패: ' + e.message, 3500);
            }
            this.disabled = false;
        };
        if (hasToken) Core.api('').then(wizardKey).catch(function () { toast('저장된 토큰으로 저장소에 못 들어가요. 다시 넣어 주세요', 3500); });
    }
    async function wizardKey() {
        var box = $('#wzKey');
        var res = await Core.api('/contents/' + CONFIG + '?t=' + Date.now(), { raw: true });
        if (res.status !== 200 && res.status !== 404) throw Object.assign(new Error('GitHub ' + res.status), { status: res.status });
        var exists = res.status === 200;
        if (!exists) {
            box.innerHTML = '<h2>2. 열쇠 만들기</h2><p class="note">대화를 잠그는 열쇠예요. 딱 한 번 만들어요.</p>' +
                '<button class="primary wide" id="wzNew">새 열쇠 만들기</button><div id="wzNewOut"></div>';
            $('#wzNew').onclick = function () {
                var k = Core.newKey();
                $('#wzNew').hidden = true;
                $('#wzNewOut').innerHTML = '<div class="keybox">' + esc(k) + '</div>' +
                    '<button class="ghost wide" id="wzCopy">열쇠 복사</button>' +
                    '<div class="warn">이 열쇠를 저장소 <b>Settings → Secrets and variables → Actions → New repository secret</b>에 이름 <b>VAULT_KEY</b>로 넣고, 메모장 등에 따로 보관하세요.<br><b>잃어버리면 대화를 못 엽니다.</b></div>' +
                    '<button class="primary wide" id="wzDone">Secret에 넣고 따로 적어 뒀어요</button>';
                $('#wzCopy').onclick = function () { copy(k); };
                $('#wzDone').onclick = async function () {
                    this.disabled = true;
                    Core.keyText(k);
                    try {
                        await Core.modifyJSON(CONFIG, {}, function (d) {
                            Object.keys(START).forEach(function (x) { if (d[x] === undefined) d[x] = START[x]; });
                        }, '설정 처음 저장');
                        toast('준비 끝! 이제 프롬프트와 모델을 넣어요', 3000);
                        enterApp('settings');
                    } catch (e) { Core.keyText(''); this.disabled = false; fail(e, '저장'); }
                };
            };
        } else {
            box.innerHTML = '<h2>2. 열쇠 넣기</h2><p class="note">처음 만들 때 따로 적어 둔 열쇠를 붙여 넣어요.</p>' +
                '<div class="field"><input type="password" id="wzPaste" placeholder="열쇠" autocomplete="off"></div>' +
                '<button class="primary wide" id="wzPasteBtn">확인</button>';
            $('#wzPasteBtn').onclick = async function () {
                var k = $('#wzPaste').value.replace(/\s+/g, '');
                if (!k) return toast('열쇠를 붙여 넣어 주세요');
                Core.keyText(k);
                try { await Core.readJSON(CONFIG, {}); toast('열쇠가 맞아요'); enterApp('chat'); }
                catch (e) { Core.keyText(''); toast(e.code === 'badkey' ? '열쇠가 맞지 않아요. 다시 확인해 주세요' : '확인 실패: ' + e.message, 3000); }
            };
        }
    }

    function enterApp(to) {
        $('#wizard').hidden = true; $('#main').hidden = false;
        loadAll().then(function () { switchTab(to || 'chat'); });
    }

    // ------------------------------------------------------------------ 탭
    function switchTab(t) {
        tab = t;
        ['chat', 'letters', 'settings'].forEach(function (x) { $('#tab-' + x).hidden = x !== t; });
        $$('.tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); });
        if (t === 'chat') { renderChat(true); }
        if (t === 'letters') renderLetters();
        if (t === 'settings') renderSettings();
    }

    // ------------------------------------------------------------------ 채팅 그리기
    function sameMin(a, b) { return a.at.slice(0, 16) === b.at.slice(0, 16); }
    function renderChat(toBottom) {
        var box = $('#msgs');
        if (!box) return;
        var keep = !toBottom && box.scrollHeight - box.scrollTop - box.clientHeight > 80;
        var list = store.chat;
        var start = Math.max(0, list.length - shown);
        var rows = list.slice(start);
        var html = '';
        if (start > 0) html += '<div class="more">위로 올리면 더 보여요</div>';
        if (!list.length) html += '<div class="empty">' + esc(aiName()) + '에게 첫 메시지를 보내 보세요</div>';
        var upto = store.answered_upto || '';
        var lastMine = null;
        for (var j = rows.length - 1; j >= 0; j--) if (rows[j].from === 'me') { lastMine = rows[j]; break; }
        for (var i = 0; i < rows.length; i++) {
            var m = rows[i], prev = rows[i - 1], next = rows[i + 1];
            if (!prev || prev.at.slice(0, 10) !== m.at.slice(0, 10)) html += '<div class="day"><span>' + dayLabel(m.at) + '</span></div>';
            var first = !prev || prev.from !== m.from || prev.at.slice(0, 10) !== m.at.slice(0, 10) || (m.from === 'me' && !sameMin(prev, m));
            var showTime = !next || next.from !== m.from || !sameMin(m, next);
            html += bubble(m, first, showTime, failed && !running && m === lastMine && m.at > upto);
        }
        if (running) html += '<div class="row ai first typing"><span class="ava sm">' + (aiPhoto ? '' : esc(aiName().charAt(0))) + '</span><div class="col"><div class="bub"><i></i><i></i><i></i></div></div></div>';
        var oldH = box.scrollHeight, oldTop = box.scrollTop;
        box.innerHTML = html;
        if (running && aiPhoto) { var a = $('.typing .ava', box); if (a) a.style.backgroundImage = 'url(' + aiPhoto + ')'; }
        hydrate(box);
        if (toBottom || !keep) box.scrollTop = box.scrollHeight;
        else box.scrollTop = oldTop + (box.scrollHeight - oldH > 0 && oldTop < 60 ? box.scrollHeight - oldH : 0);
    }
    function bubble(m, first, showTime, retry) {
        var me = m.from === 'me';
        var raw = String(m.text || '');
        var text = me ? stripOOC(raw) : raw;
        var body = '';
        if (m.img) {
            body = '<div class="photo' + (m.land ? ' land' : '') + '" data-img="' + esc(m.img) + '"></div>';
            if (text) body += '<div class="bub" style="margin-top:4px">' + linkify(text) + '</div>';
        } else if (m.sticker || STICKER_RE.test(text.trim())) {
            var st = m.sticker ? stickerById(m.sticker) : null;
            var nm = (STICKER_RE.exec(text.trim()) || [])[1] || '';
            if (!st) st = matchSticker(nm);
            body = st ? '<div class="stk" data-stk="' + esc(st.path) + '"></div>'
                : '<span class="chip stkmiss">🎀 ' + esc(nm || '이모티콘') + '</span>';
        } else if (bigEmoji(text) && !hasOOC(raw)) {
            body = '<div class="bigemo">' + esc(text) + '</div>';
        } else if (!me && PHOTO_RE.test(text.trim())) {
            var desc = PHOTO_RE.exec(text.trim())[1];
            body = '<div class="photo pcard"><b>📷</b><span>' + esc(desc) + '</span></div>';
        } else if (me && !text && hasOOC(raw)) {
            body = '<span class="chip" data-ooc="1">OOC</span>';
        } else {
            body = '<div class="bub">' + linkify(text) + '</div>';
        }
        if (m.fav) body = body.replace(/(<div class="(?:bub|photo)[^"]*"[^>]*>)/, '$1<span class="fav">❤️</span>');
        var meta = '<div class="meta">' + (retry ? '<button class="retry" data-retry="1" aria-label="다시 요청">↻</button>' : '') +
            (showTime ? '<span>' + timeLabel(m.at) + '</span>' : '') + '</div>';
        var cls = 'row ' + (me ? 'me' : 'ai') + (first ? ' first' : '');
        if (me) return '<div class="' + cls + '" data-id="' + esc(m.id) + '">' + meta + '<div class="col">' + body + '</div></div>';
        return '<div class="' + cls + '" data-id="' + esc(m.id) + '">' + (first ? avatar('sm') : '') +
            '<div class="col">' + (first ? '<div class="name">' + esc(aiName()) + '</div>' : '') + body + '</div>' + meta + '</div>';
    }
    function hydrate(box) {
        $$('.photo[data-img]', box).forEach(function (el) {
            var p = el.getAttribute('data-img');
            Core.imageURL(p).then(function (u) {
                if (!u) return;
                var img = document.createElement('img'); img.src = u; img.alt = '사진'; img.draggable = false;
                el.insertBefore(img, el.firstChild);
            }).catch(function () {});
        });
        $$('.stk[data-stk]', box).forEach(loadSticker);
        $$('.row[data-id]', box).forEach(function (row) {
            var id = row.getAttribute('data-id');
            var target = $('.bub, .photo, .chip, .stk, .bigemo', row);
            if (!target) return;
            $$('.bub, .photo, .chip, .stk, .bigemo', row).forEach(function (el) { longPress(el, function () { msgMenu(id); }); });
            var ph = $('.photo[data-img]', row);
            if (ph) ph.addEventListener('click', function () { var img = $('img', ph); if (img) sheet('사진', '<div class="viewer"><img src="' + img.src + '" alt="사진"></div>', { dark: true }); });
            var chip = $('.chip', row);
            if (chip) {
                var last = 0;
                chip.addEventListener('click', function () {
                    var n = Date.now(); if (n - last < 350) editMsg(id); last = n;
                });
            }
        });
        var r = $('[data-retry]', box);
        if (r) r.onclick = function () { failed = false; kick(); };
    }
    $('#msgs').addEventListener('scroll', function () {
        var box = this;
        if (box.scrollTop < 40 && shown < store.chat.length) {
            var h = box.scrollHeight;
            shown += 150;
            renderChat(false);
            box.scrollTop = box.scrollHeight - h + box.scrollTop;
        }
    });
    function findMsg(id) { return store.chat.filter(function (m) { return m.id === id; })[0]; }

    // ------------------------------------------------------------------ 말풍선 메뉴
    function msgMenu(id) {
        var m = findMsg(id); if (!m) return;
        if (local[id]) return toast('아직 저장 중이에요');
        menu([
            { label: m.fav ? '♡ 하트 빼기' : '❤️ 하트', fn: function () { patchMsg(id, function (x) { if (x.fav) delete x.fav; else x.fav = true; }); } },
            { label: '✏️ 수정', fn: function () { editMsg(id); } },
            { label: '📋 복사', fn: function () { copy(m.from === 'me' ? (stripOOC(m.text) || m.text || '') : (m.text || '')); } },
            { label: '🗑 삭제', fn: async function () {
                if (!(await ask('이 말풍선을 지울까요?', '삭제', true))) return;
                store.chat = store.chat.filter(function (x) { return x.id !== id; }); renderChat(false);
                try { mergeStore(await track(Core.modifyJSON(CHAT, EMPTY(), function (d) { d.chat = d.chat.filter(function (x) { return x.id !== id; }); }, '삭제'))); renderChat(false); }
                catch (e) { fail(e, '삭제'); loadAll(true); }
            } }
        ]);
    }
    async function editMsg(id) {
        var m = findMsg(id); if (!m) return;
        var v = await editText('말풍선 수정', m.text || '');
        if (v === null) return;
        patchMsg(id, function (x) { x.text = v; });
    }
    async function patchMsg(id, fn) {
        var m = findMsg(id); if (m) { fn(m); renderChat(false); }
        try {
            mergeStore(await track(Core.modifyJSON(CHAT, EMPTY(), function (d) {
                var x = (d.chat || []).filter(function (r) { return r.id === id; })[0]; if (x) fn(x);
            }, '수정')));
            renderChat(false);
        } catch (e) { fail(e, '저장'); loadAll(true); }
    }

    // ------------------------------------------------------------------ 보내기
    var input = $('#input');
    input.addEventListener('input', function () { autoGrow(input); });
    input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !isTouch()) { e.preventDefault(); send(); }
    });
    $('#composer').addEventListener('submit', function (e) { e.preventDefault(); send(); input.focus(); });

    function send() {
        var text = input.value.replace(/\s+$/, '');
        if (!text.trim()) return;
        input.value = ''; autoGrow(input);
        var m = { id: uid('m'), from: 'me', text: text, at: stamp() };
        push(m, function () { input.value = text + (input.value ? '\n' + input.value : ''); autoGrow(input); });
    }
    function push(m, undo) {
        local[m.id] = m;
        store.chat.push(m);
        failed = false;
        renderChat(true);
        var oocOnly = !m.img && !stripOOC(m.text) && hasOOC(m.text);
        var job = track(Core.modifyJSON(CHAT, EMPTY(), function (d) { d.chat = d.chat || []; if (!d.chat.some(function (x) { return x.id === m.id; })) d.chat.push(m); }, '메시지'));
        job.then(function (d) {
            delete local[m.id]; mergeStore(d); renderChat(false);
            if (oocOnly) toast('다음 답부터 반영돼요');
        }, function (e) {
            delete local[m.id];
            store.chat = store.chat.filter(function (x) { return x.id !== m.id; });
            renderChat(false);
            if (undo) undo();
            fail(e, '보내기');
        });
        if (!oocOnly) schedule();
    }
    function schedule() {
        clearTimeout(timer);
        timer = setTimeout(function () { timer = null; kick(); }, 2000);
    }
    async function kick() {
        if (running) { again = true; return; }
        running = true; failed = false; again = false;
        renderChat(true);
        try {
            do {
                again = false;
                await Promise.allSettled(saves.slice());
                var old = store.updated_at;
                var r = await Core.runAI('chat');
                if (r !== 'success') {
                    failed = true;
                    toast('답장을 못 받았어요. 구글 AI가 바쁠 때가 많아요. 내 말풍선 옆 ↻를 눌러 다시 보내 보세요', 5000);
                    break;
                }
                mergeStore(await Core.reloadUntilChanged(CHAT, EMPTY(), old));
                renderChat(true);
                while (timer) await sleep(500);   // 이어서 입력 중이면 그 타이머가 끝날 때까지
            } while (again);
        } catch (e) { failed = true; fail(e, '답장'); }
        running = false;
        renderChat(true);
    }

    // 사진 보내기
    $('#photoInput').addEventListener('change', async function () {
        var f = this.files && this.files[0]; this.value = '';
        if (!f) return;
        toast('사진 올리는 중…', 8000);
        try {
            var up = await Core.uploadImage(f, 'chat');
            toast('사진을 보냈어요');
            push({ id: uid('m'), from: 'me', text: '', img: up.path, land: up.land, at: stamp() });
        } catch (e) { fail(e, '사진 올리기'); }
    });

    // ------------------------------------------------------------------ 이모티콘 · 이모지
    function allStickers() {
        var l = (cfg.stickers || []).filter(function (x) { return x && x.id && x.path; });
        return l.filter(function (x) { return !x.hidden; }).concat(l.filter(function (x) { return x.hidden; }));
    }
    function stickers() { return allStickers().filter(function (x) { return !x.hidden; }); }
    function stickerById(id) { return allStickers().filter(function (x) { return x.id === id; })[0]; }
    function stickerByName(n, onlyShown) { n = String(n || '').trim(); return n ? (onlyShown ? stickers() : allStickers()).filter(function (x) { return x.name === n; })[0] : null; }
    function matchSticker(n) {               // 세븐이 이름을 살짝 다르게 써도 찾아 주기
        var key = function (v) { return String(v || '').replace(/[\s~!.?…♡♥]/g, '').toLowerCase(); };
        var k = key(n); if (!k) return null;
        var l = stickers().concat(allStickers().filter(function (x) { return x.hidden; }));
        return l.filter(function (x) { return key(x.name) === k; })[0]
            || l.filter(function (x) { var a = key(x.name); return a && (a.indexOf(k) === 0 || k.indexOf(a) === 0); })[0]
            || l.filter(function (x) { var a = key(x.name); return a && (a.indexOf(k) >= 0 || k.indexOf(a) >= 0); })[0] || null;
    }
    var stkCache = {};
    async function stickerURL(p) {
        if (stkCache[p]) return stkCache[p];
        var res = await Core.api('/contents/' + p.split('/').map(encodeURIComponent).join('/') + '?ref=main', { raw: true, headers: { Accept: 'application/vnd.github.raw' } });
        if (!res.ok) return '';
        var bytes = await Core.unseal(await res.text());
        stkCache[p] = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
        return stkCache[p];
    }
    function loadSticker(el) {
        var p = el.getAttribute('data-stk');
        stickerURL(p).then(function (u) { if (u) el.innerHTML = '<img src="' + u + '" alt="이모티콘" draggable="false">'; }).catch(function () {});
    }
    async function uploadSticker(file) {          // 투명 배경 그대로(PNG) · 긴 변 360
        var bmp = await createImageBitmap(file);
        var sc = Math.min(1, 360 / Math.max(bmp.width, bmp.height));
        var c = document.createElement('canvas');
        c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        var blob = await new Promise(function (r) { c.toBlob(r, 'image/png'); });
        var bytes = new Uint8Array(await blob.arrayBuffer());
        var p = 'data/images/sticker/' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) + '.enc';
        var sealed = await Core.seal(bytes);
        await Core.api('/contents/' + p, { method: 'PUT', body: { message: '이모티콘', content: btoa(sealed), branch: 'main' } });
        stkCache[p] = URL.createObjectURL(blob);
        return p;
    }
    var emoTab = 'stk';
    function cleanName(n) { return String(n || '').replace(/[()（）\n]/g, '').trim().slice(0, 20); }
    function renderEmo() {
        var pn = $('#emoPanel');
        var list = stickers();
        var html = '<div class="emotabs"><button data-et="stk" class="' + (emoTab === 'stk' ? 'on' : '') + '">이모티콘</button>' +
            '<button data-et="emo" class="' + (emoTab === 'emo' ? 'on' : '') + '">이모지</button></div><div class="emogrid g-' + emoTab + '">';
        if (emoTab === 'stk') {
            html += list.map(function (x) {
                return '<button class="stkcell" data-sid="' + esc(x.id) + '"><span class="stk" data-stk="' + esc(x.path) + '"></span><small>' + esc(x.name) + '</small></button>';
            }).join('') + '<label class="stkcell add">＋<small>추가</small><input type="file" id="stkFile" accept="image/*" hidden></label>';
        } else {
            html += EMOJIS.map(function (e) { return '<button class="emocell" data-emo="' + e + '">' + e + '</button>'; }).join('');
        }
        html += '</div>';
        if (emoTab === 'stk' && !list.length) html += '<p class="note" style="padding:0 14px 10px">갖고 있는 그림을 ＋로 올리고 이름을 붙여 주세요. 세븐도 이 이름을 보고 골라서 보내요.</p>';
        pn.innerHTML = html;
        $$('.stk[data-stk]', pn).forEach(loadSticker);
        $$('[data-et]', pn).forEach(function (b) { b.onclick = function () { emoTab = b.getAttribute('data-et'); renderEmo(); }; });
        $$('[data-emo]', pn).forEach(function (b) {
            b.onclick = function () {
                var e = b.getAttribute('data-emo');
                var st = input.selectionStart == null ? input.value.length : input.selectionStart;
                input.value = input.value.slice(0, st) + e + input.value.slice(input.selectionEnd == null ? st : input.selectionEnd);
                autoGrow(input);
            };
        });
        $$('[data-sid]', pn).forEach(function (b) {
            var id = b.getAttribute('data-sid');
            b.onclick = function () { sendSticker(id); };
            longPress(b, function () { stickerMenu(id); });
        });
        var f = $('#stkFile', pn);
        if (f) f.onchange = async function () {
            var file = this.files && this.files[0]; this.value = '';
            if (!file) return;
            var name = cleanName(await editText('이모티콘 이름 (세븐이 이 이름으로 골라요. 예: 하트, 울먹, 졸려)', ''));
            if (!name) return toast('이름이 있어야 해요');
            if (stickerByName(name, true)) return toast('같은 이름이 이미 있어요');
            toast('올리는 중…', 8000);
            try {
                var p = await uploadSticker(file);
                var item = { id: uid('s'), name: name, path: p };
                cfg = await Core.modifyJSON(CONFIG, {}, function (d) { d.stickers = (d.stickers || []).concat([item]); }, '이모티콘 추가');
                toast('추가했어요'); renderEmo();
            } catch (e) { fail(e, '이모티콘 올리기'); }
        };
    }
    function stickerMenu(id) {
        var x = stickerById(id); if (!x) return;
        menu([
            { label: '✏️ 이름 바꾸기', fn: async function () {
                var n = cleanName(await editText('새 이름', x.name));
                if (!n || n === x.name) return;
                if (stickerByName(n, true)) return toast('같은 이름이 이미 있어요');
                try { cfg = await Core.modifyJSON(CONFIG, {}, function (d) { (d.stickers || []).forEach(function (s) { if (s.id === id) s.name = n; }); }, '이모티콘 이름'); renderEmo(); }
                catch (e) { fail(e, '저장'); }
            } },
            { label: '🗑 목록에서 빼기', fn: async function () {
                if (!(await ask("'" + x.name + "' 이모티콘을 목록에서 뺄까요? 이미 보낸 건 그대로 보여요.", '빼기', true))) return;
                try { cfg = await Core.modifyJSON(CONFIG, {}, function (d) { d.stickers = (d.stickers || []).map(function (s) { return s.id === id ? Object.assign({}, s, { hidden: true }) : s; }); }, '이모티콘 빼기'); renderEmo(); }
                catch (e) { fail(e, '저장'); }
            } }
        ]);
    }
    function sendSticker(id) {
        var x = stickerById(id); if (!x) return;
        push({ id: uid('m'), from: 'me', text: '(이모티콘: ' + x.name + ')', sticker: x.id, at: stamp() });
    }
    $('#emoBtn').onclick = function () {
        var pn = $('#emoPanel');
        $('#emoBtn').classList.toggle('on', pn.hidden);
        if (pn.hidden) { pn.hidden = false; input.blur(); renderEmo(); setTimeout(function () { var m = $('#msgs'); m.scrollTop = m.scrollHeight; }, 50); }
        else pn.hidden = true;
    };
    function closeEmo() { $('#emoPanel').hidden = true; $('#emoBtn').classList.remove('on'); }
    $('#msgs').addEventListener('click', closeEmo);
    input.addEventListener('focus', closeEmo);

    // ------------------------------------------------------------------ 위 막대: 검색 · 하트 · 새로 고침
    $('#btnReload').onclick = function () { toast('새로 고치는 중…'); loadAll(); };
    $('#btnFav').onclick = function () {
        var favs = store.chat.filter(function (m) { return m.fav; }).reverse();
        var body = sheet('하트 모아 보기', favs.length ? '<div class="list">' + favs.map(function (m) {
            return '<div class="item" data-go="' + esc(m.id) + '"><div class="grow"><div>' + esc(preview(m)) + '</div><div class="sub">' +
                esc((m.from === 'me' ? (cfg.user_name || START.user_name) : aiName()) + ' · ' + dayLabel(m.at) + ' ' + timeLabel(m.at)) + '</div></div></div>';
        }).join('') + '</div>' : '<div class="empty">말풍선을 꾹 눌러 ❤️를 달면 여기 모여요</div>');
        bindGo(body);
    };
    $('#btnSearch').onclick = function () {
        var body = sheet('검색', '<div class="field"><input type="text" id="q" placeholder="찾을 말" enterkeyhint="search"></div><div id="qOut" class="list"></div>');
        var q = $('#q', body), out = $('#qOut', body);
        setTimeout(function () { q.focus(); }, 60);
        q.oninput = function () {
            var s = q.value.trim().toLowerCase();
            if (!s) { out.innerHTML = ''; return; }
            var hits = store.chat.filter(function (m) { return preview(m).toLowerCase().indexOf(s) >= 0; }).reverse().slice(0, 200);
            out.innerHTML = hits.length ? hits.map(function (m) {
                var t = esc(preview(m)), i = t.toLowerCase().indexOf(esc(s));
                if (i >= 0) t = t.slice(0, i) + '<mark class="hit">' + t.slice(i, i + esc(s).length) + '</mark>' + t.slice(i + esc(s).length);
                return '<div class="item" data-go="' + esc(m.id) + '"><div class="grow"><div>' + t + '</div><div class="sub">' + esc(dayLabel(m.at) + ' ' + timeLabel(m.at)) + '</div></div></div>';
            }).join('') : '<div class="empty">없어요</div>';
        };
        bindGo(body);
    };
    function preview(m) {
        if (m.img) return '(사진) ' + (stripOOC(m.text) || '');
        if (m.sticker) return '(이모티콘)';
        return m.from === 'me' ? (stripOOC(m.text) || 'OOC') : (m.text || '');
    }
    function bindGo(body) {
        body.addEventListener('click', function (e) {
            var it = e.target.closest('[data-go]'); if (!it) return;
            var id = it.getAttribute('data-go');
            closeSheet(); switchTab('chat');
            var idx = store.chat.findIndex(function (m) { return m.id === id; });
            if (idx >= 0 && store.chat.length - idx > shown) { shown = store.chat.length - idx + 20; renderChat(false); }
            var row = $('#msgs .row[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
            if (row) {
                row.scrollIntoView({ block: 'center' });
                row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash');
            }
        });
    }

    // ------------------------------------------------------------------ 편지
    function renderLetters() {
        var box = $('#letters');
        var days = Object.keys(store.letters || {}).sort().reverse();
        var today = letterDay();
        var html = '';
        if (lettersBusy) html += '<button class="primary wide letter-btn" disabled>편지 쓰는 중… (1~2분)</button>';
        else if (!store.letters[today]) html += '<button class="primary wide letter-btn" id="getLetter">✉️ 오늘 편지 받기</button>';
        html += days.length ? '<div class="list">' + days.map(function (d) {
            var l = store.letters[d], n = (l.replies || []).length;
            return '<div class="item" data-day="' + esc(d) + '"><span style="font-size:22px">✉️</span><div class="grow"><div><b>' + esc(dayLabelStr(d)) + '</b></div><div class="sub">' +
                esc(String(l.body || '').replace(/\s+/g, ' ').slice(0, 60)) + '</div></div>' + (n ? '<span class="note">💬 ' + n + '</span>' : '') + '</div>';
        }).join('') + '</div>' : '<div class="empty">아직 편지가 없어요.<br>하루를 마무리할 때 버튼을 눌러 보세요.</div>';
        box.innerHTML = html;
        var g = $('#getLetter', box); if (g) g.onclick = function () { makeLetter(today, false); };
        $$('.item[data-day]', box).forEach(function (it) {
            var d = it.getAttribute('data-day');
            it.onclick = function () { openLetter(d); };
            longPress(it, function () { letterMenu(d); });
        });
    }
    async function makeLetter(day, force) {
        if (lettersBusy) return;
        lettersBusy = true; renderLetters();
        try {
            var old = store.updated_at;
            var r = await Core.runAI('letter', force ? { date: day, force: 'true' } : { date: day });
            if (r !== 'success') toast('편지를 못 받았어요. GitHub → Actions → ai 기록을 확인해 주세요', 4000);
            else { mergeStore(await Core.reloadUntilChanged(CHAT, EMPTY(), old)); toast('편지가 왔어요 ✉️'); }
        } catch (e) { fail(e, '편지'); }
        lettersBusy = false;
        if (tab === 'letters') renderLetters();
    }
    function letterMenu(d) {
        var l = store.letters[d]; if (!l) return;
        menu([
            { label: '✍️ 다시 쓰기', fn: async function () { if (await ask(dayLabelStr(d) + ' 편지를 새로 쓸까요? 지금 편지는 바뀌어요.', '다시 쓰기')) makeLetter(d, true); } },
            { label: '📋 복사', fn: function () { copy(l.body || ''); } },
            { label: '🗑 삭제', fn: async function () {
                if (!(await ask('이 편지를 지울까요?', '삭제', true))) return;
                try { mergeStore(await track(Core.modifyJSON(CHAT, EMPTY(), function (x) { if (x.letters) delete x.letters[d]; }, '편지 삭제'))); renderLetters(); }
                catch (e) { fail(e, '삭제'); }
            } }
        ]);
    }
    var replyBusy = {};
    function openLetter(d) {
        var l = store.letters[d]; if (!l) return;
        var reps = l.replies || [];
        var aiCount = reps.filter(function (r) { return r.from === 'ai'; }).length;
        var max = C('max_letter_replies');
        var me = cfg.user_name || START.user_name;
        var html = '<div class="paper"><div class="date">' + esc(dayLabelStr(d)) + '</div>' + esc(l.body || '') + '</div><div class="thread">' +
            reps.map(function (r) {
                return '<div class="r ' + (r.from === 'me' ? 'me' : 'ai') + '"><small>' + esc(r.from === 'me' ? me : aiName()) + ' · ' + esc(timeLabel(r.at)) + '</small>' + linkify(r.text) + '</div>';
            }).join('') + (replyBusy[d] ? '<div class="r ai"><small>' + esc(aiName()) + '</small>답글 쓰는 중…</div>' : '') + '</div>';
        if (aiCount >= max) html += '<p class="note">이 편지에는 답글이 더 달리지 않아요.</p>';
        else if (!replyBusy[d]) html += '<div class="replyform"><textarea id="lr" rows="1" placeholder="답장 쓰기"></textarea><button class="send" id="lrSend">보내기</button></div>';
        var body = sheet('편지', html);
        var ta = $('#lr', body);
        if (ta) {
            ta.oninput = function () { autoGrow(ta); };
            $('#lrSend', body).onclick = function () { if (this.disabled || !ta.value.trim()) return; this.disabled = true; ta.disabled = true; sendLetterReply(d, ta.value); };
        }
        longPress($('.paper', body), function () { letterMenu(d); });
    }
    async function sendLetterReply(d, text) {
        text = String(text || '').trim();
        if (!text) return;
        var item = { id: uid('r'), from: 'me', text: text, at: stamp() };
        replyBusy[d] = true;
        try {
            mergeStore(await track(Core.modifyJSON(CHAT, EMPTY(), function (x) {
                var l = x.letters && x.letters[d]; if (!l) return;
                l.replies = l.replies || [];
                if (!l.replies.some(function (r) { return r.id === item.id; })) l.replies.push(item);
            }, '편지 답장')));
            if (!$('#sheet').hidden) openLetter(d);
            var old = store.updated_at;
            var r = await Core.runAI('reply', { date: d });
            if (r !== 'success') toast('답글을 못 받았어요. GitHub → Actions → ai 기록을 확인해 주세요', 4000);
            else mergeStore(await Core.reloadUntilChanged(CHAT, EMPTY(), old));
        } catch (e) { fail(e, '답장'); }
        replyBusy[d] = false;
        if (!$('#sheet').hidden && $('#sheetTitle').textContent === '편지') openLetter(d);
        if (tab === 'letters') renderLetters();
    }

    // ------------------------------------------------------------------ 설정
    var FIELDS = {
        profile: [
            ['ai_name', 'text', 'AI 이름'],
            ['user_name', 'text', 'AI가 나를 부를 이름'],
            ['timezone', 'text', '시간대', '예: Asia/Seoul. 폰 시간대와 같아야 해요.']
        ],
        prompt: [
            ['prompt.character', 'big', '캐릭터 프롬프트', '성격·관계·말투·배경 등 전부'],
            ['prompt.user', 'area', '나에 대해', '{ai}이(가) 알아야 할 내 정보'],
            ['prompt.examples', 'area', '말투 예시', ''],
            ['prompt.rules', 'area', '절대 규칙', '절대 하면 안 되는 것'],
            ['prompt.chat', 'area', '메시지 쓰는 법', '비우면 기본 문장을 써요'],
            ['prompt.letter', 'area', '편지 쓰는 법', '비우면 기본 문장을 써요'],
            ['prompt.reply', 'area', '답글 쓰는 법', '비우면 기본 문장을 써요'],
            ['prompt.photo', 'area', '사진 규칙', "사진을 아예 안 보내게 하려면 '사진은 보내지 마.'"]
        ],
        ai: [
            ['models.main', 'lines', '편지용 모델', '한 줄에 하나, 위에서부터 시도. Google AI Studio의 모델 목록에서 이름을 복사해 넣으세요.'],
            ['models.light', 'lines', '메시지용 모델', '메시지·답글·기억 정리에 써요. 한 줄에 하나.'],
            ['think.chat', 'think', '생각 단계 · 메시지', '높을수록 깊지만 느리고 무료 한도를 빨리 써요'],
            ['think.letter', 'think', '생각 단계 · 편지', ''],
            ['temperature', 'num', '창의성 (0~2)', '기본 0.95', 0, 2, 0.05],
            ['max_bubbles', 'num', '말풍선 최대 개수 (1~8)', '', 1, 8, 1],
            ['one_sentence', 'bool', '말풍선 하나에 한 문장씩 끊기'],
            ['max_chat_replies_per_day', 'num', '하루 답장 한도', '', 1, 999, 1],
            ['max_letter_replies', 'num', '편지 하나에 답글 한도', '', 0, 50, 1],
            ['memory_every', 'num', '기억 정리 주기 (메시지 N개마다)', '', 5, 500, 1],
            ['memory_chars', 'num', '기억 길이 (자)', '', 100, 5000, 50],
            ['history', 'num', '읽을 대화 · 최근 N개', '', 5, 200, 1],
            ['history_days', 'num', '읽을 대화 · 최근 N일', '', 0.5, 60, 0.5]
        ]
    };
    var orig = {}, dirty = {};
    function getPath(o, p) { return p.split('.').reduce(function (a, k) { return a == null ? undefined : a[k]; }, o); }
    function setPath(o, p, v) {
        var ks = p.split('.'), last = ks.pop();
        ks.forEach(function (k) { if (!o[k] || typeof o[k] !== 'object' || Array.isArray(o[k])) o[k] = {}; o = o[k]; });
        o[last] = v;
    }
    function fieldValue(f) {
        var v = getPath(cfg, f[0]);
        if (f[1] === 'lines') return (v || []).join('\n');
        if (f[1] === 'bool') return !!v;
        if (f[1] === 'think') return v || 'high';
        if (v == null && START[f[0]] !== undefined) return String(START[f[0]]);
        if (f[1] === 'num') return v === undefined || v === null || v === '' ? String(D[f[0]]) : String(v);
        return v == null ? '' : String(v);
    }
    function fieldHTML(f) {
        var id = 'f_' + f[0].replace('.', '_'), v = fieldValue(f), hint = f[3] ? '<p class="hint">' + esc(f[3]) + '</p>' : '';
        orig[f[0]] = v;
        if (f[1] === 'bool') return '<div class="field toggle"><label for="' + id + '">' + esc(f[2]) + '</label><input type="checkbox" id="' + id + '" data-k="' + f[0] + '"' + (v ? ' checked' : '') + '></div>';
        if (f[1] === 'think') return '<div class="field"><label for="' + id + '">' + esc(f[2]) + '</label>' + hint + '<select id="' + id + '" data-k="' + f[0] + '">' +
            [['off', '끄기'], ['low', '낮음'], ['medium', '보통'], ['high', '높음']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>';
        if (f[1] === 'num') return '<div class="field"><label for="' + id + '">' + esc(f[2]) + '</label>' + hint + '<input type="number" inputmode="decimal" id="' + id + '" data-k="' + f[0] + '" min="' + f[4] + '" max="' + f[5] + '" step="' + f[6] + '" value="' + esc(v) + '"></div>';
        if (f[1] === 'text') return '<div class="field"><label for="' + id + '">' + esc(f[2]) + '</label>' + hint + '<input type="text" id="' + id + '" data-k="' + f[0] + '" value="' + esc(v) + '"></div>';
        var ph = f[0].indexOf('prompt.') === 0 ? PH[f[0].slice(7)] : (f[1] === 'lines' ? '모델 이름 (한 줄에 하나)' : '');
        return '<div class="field"><label for="' + id + '">' + esc(f[2]) + '</label>' + hint + '<textarea id="' + id + '" data-k="' + f[0] + '" class="' + (f[1] === 'big' ? 'big' : '') + '" placeholder="' + esc(ph) + '">' + esc(v) + '</textarea>' +
            (f[0].indexOf('prompt.') === 0 ? '<div class="count">' + v.length + '자</div>' : '') + '</div>';
    }
    async function renderSettings() {
        var box = $('#settings');
        box.innerHTML = '<div class="empty">불러오는 중…</div>';
        try {
            var r = await Promise.all([Core.readJSON(CONFIG, {}), Core.readJSON(CHAT, EMPTY())]);
            cfg = r[0].data || {}; mergeStore(r[1].data); await loadPhoto(); renderWho();
        } catch (e) { fail(e, '설정 불러오기'); }
        orig = {}; dirty = {}; $('#saveBar').hidden = true;
        var mem = store.memory || {};
        var upto = mem.upto || '';
        var cnt = store.chat.filter(function (m) { return m.at > upto && !(m.from === 'me' && !m.img && !stripOOC(m.text)); }).length;
        var left = Math.max(0, C('memory_every') - cnt);
        var log = (store.memory_log || []).slice().reverse();
        box.innerHTML =
            '<div class="sec"><h3>프로필</h3><div class="prof">' + avatar('lg') +
            '<label class="ghost btn" style="cursor:pointer">프사 바꾸기<input type="file" id="pfPhoto" accept="image/*" hidden></label></div>' +
            FIELDS.profile.map(fieldHTML).join('') + '</div>' +
            '<div class="sec"><h3>프롬프트</h3><p class="note" style="margin-top:-4px">{ai} {user}는 이름으로 바뀌어요. {user}이(가)처럼 쓰면 조사도 맞춰 줘요.</p>' + FIELDS.prompt.map(fieldHTML).join('') + '</div>' +
            '<div class="sec"><h3>AI</h3>' + FIELDS.ai.map(fieldHTML).join('') + '</div>' +
            '<div class="sec"><h3>기억</h3><p class="note">' + (mem.at ? '마지막 정리: ' + esc(dayLabel(mem.at) + ' ' + timeLabel(mem.at)) + (mem.edited ? ' · 직접 고침' : '') + '<br>' : '') +
            '다음 정리까지 메시지 ' + left + '개</p>' +
            '<div class="field"><textarea id="memText" class="big" placeholder="아직 기억이 없어요">' + esc(mem.summary || '') + '</textarea></div>' +
            '<div class="inline"><button class="ghost" id="memSave">기억 저장</button><button class="ghost" id="memRedo">지금 다시 정리</button></div>' +
            (log.length ? '<details><summary>지난 기억 ' + log.length + '개</summary>' + log.map(function (x) {
                return '<details><summary>' + esc(x.at ? dayLabel(x.at) + ' ' + timeLabel(x.at) : '이전') + '</summary><pre>' + esc(x.summary || '') + '</pre></details>';
            }).join('') + '</details>' : '') + '</div>' +
            '<div class="sec"><h3>보관함</h3><p class="note">지난달까지의 대화가 달마다 따로 보관돼요.</p><div id="arch" class="list"><button class="ghost wide" id="archLoad">보관함 열기</button></div></div>' +
            '<div class="sec"><h3>이 기기</h3><div class="card"><div class="note">저장소</div><div><b>' + esc(Core.repo()) + '</b></div></div>' +
            '<div class="field"><div class="lab">GitHub 토큰</div><div class="inline"><button class="ghost" id="tkChange">바꾸기</button><button class="danger" id="tkClear">지우기</button></div></div>' +
            '<div class="field"><div class="lab">열쇠</div><div class="keybox" id="keyShow" style="user-select:none">●●●●●● (누르면 보여요)</div>' +
            '<div class="inline"><button class="ghost" id="keyCopy">복사</button><button class="ghost" id="keyChange">바꾸기</button></div></div>' +
            '<a class="ghost btn wide" style="text-align:center;text-decoration:none;color:inherit" target="_blank" rel="noopener" href="https://github.com/' + esc(Core.repo()) + '/actions">Actions 기록 열기 ↗</a></div>';
        $$('[data-k]', box).forEach(function (el) {
            var ev = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
            el.addEventListener(ev, function () {
                var k = el.getAttribute('data-k'), v = el.type === 'checkbox' ? el.checked : el.value;
                if (String(v) === String(orig[k])) delete dirty[k]; else dirty[k] = v;
                if (el.tagName === 'TEXTAREA') { autoGrow(el); var c = el.parentNode.querySelector('.count'); if (c) c.textContent = el.value.length + '자'; }
                $('#saveBar').hidden = !Object.keys(dirty).length;
            });
            if (el.tagName === 'TEXTAREA') setTimeout(function () { autoGrow(el); }, 0);
        });
        setTimeout(function () { autoGrow($('#memText')); }, 0);
        $('#pfPhoto').onchange = async function () {
            var f = this.files && this.files[0]; this.value = '';
            if (!f) return;
            toast('사진 올리는 중…', 8000);
            try {
                var up = await Core.uploadImage(f, 'profile');
                dirty.ai_photo = up.path;
                $('.prof .ava', box).outerHTML = '<span class="ava lg" style="background-image:url(' + up.url + ')"></span>';
                $('#saveBar').hidden = false;
                toast('저장을 누르면 바뀌어요');
            } catch (e) { fail(e, '사진 올리기'); }
        };
        $('#memSave').onclick = async function () {
            var v = $('#memText').value;
            try {
                mergeStore(await track(Core.modifyJSON(CHAT, EMPTY(), function (d) {
                    d.memory = Object.assign({}, d.memory || {}, { summary: v, edited: true, at: stamp() });
                    if (!d.memory.upto) d.memory.upto = '';
                }, '기억 수정')));
                toast('기억을 저장했어요');
            } catch (e) { fail(e, '저장'); }
        };
        $('#memRedo').onclick = async function () {
            var b = this; b.disabled = true; b.textContent = '정리하는 중… (1분쯤)';
            try {
                var old = store.updated_at;
                var r = await Core.runAI('memory');
                if (r !== 'success') toast('정리를 못 했어요. Actions 기록을 확인해 주세요', 3500);
                else { mergeStore(await Core.reloadUntilChanged(CHAT, EMPTY(), old)); toast('기억을 다시 정리했어요'); }
            } catch (e) { fail(e, '기억 정리'); }
            if (tab === 'settings') renderSettings();
        };
        $('#archLoad').onclick = loadArchive;
        $('#tkChange').onclick = async function () {
            var v = await editText('새 GitHub 토큰', '');
            if (!v || !v.trim()) return;
            var oldT = Core.token(); Core.token(v.trim());
            try { await Core.api(''); toast('토큰을 바꿨어요'); } catch (e) { Core.token(oldT); toast('이 토큰으로는 저장소에 못 들어가요', 3000); }
        };
        $('#tkClear').onclick = async function () {
            if (!(await ask('이 기기에서 토큰을 지울까요? 다시 넣기 전까지 앱을 못 써요.', '지우기', true))) return;
            Core.token(''); showWizard();
        };
        $('#keyShow').onclick = function () { this.textContent = Core.keyText() || '(없음)'; this.style.userSelect = 'all'; };
        $('#keyCopy').onclick = function () { copy(Core.keyText()); };
        $('#keyChange').onclick = async function () {
            var v = await editText('열쇠 바꾸기 (처음 만든 열쇠를 넣어요)', '');
            if (!v || !v.trim()) return;
            var oldK = Core.keyText(); Core.keyText(v.replace(/\s+/g, ''));
            try { await Core.readJSON(CONFIG, {}); toast('열쇠를 바꿨어요'); loadAll(true); }
            catch (e) { Core.keyText(oldK); toast('이 열쇠로는 대화를 못 열어요', 3000); }
        };
    }
    $('#btnRevert').onclick = function () { renderSettings(); };
    $('#btnSave').onclick = async function () {
        var b = this; b.disabled = true;
        var changes = Object.assign({}, dirty);
        try {
            cfg = await Core.modifyJSON(CONFIG, {}, function (d) {
                Object.keys(changes).forEach(function (k) {
                    var f = FIELDS.profile.concat(FIELDS.prompt, FIELDS.ai).filter(function (x) { return x[0] === k; })[0];
                    var v = changes[k], type = f ? f[1] : 'text';
                    if (type === 'lines') v = String(v).split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
                    else if (type === 'num') v = num(v, D[k]);
                    else if (type === 'text' && typeof v === 'string') v = v.trim();
                    setPath(d, k, v);
                });
            }, '설정');
            toast('저장했어요');
            await loadPhoto(); renderWho();
            renderSettings();
        } catch (e) { fail(e, '저장'); }
        b.disabled = false;
    };
    async function loadArchive() {
        var box = $('#arch');
        box.innerHTML = '<div class="note">불러오는 중…</div>';
        try {
            var res = await Core.api('/contents/data/archive?t=' + Date.now(), { raw: true });
            var list = res.status === 200 ? await res.json() : [];
            var files = (list || []).map(function (f) { return f.name; }).filter(function (n) { return /^chat-\d{4}-\d{2}\.json$/.test(n); }).sort().reverse();
            box.innerHTML = files.length ? files.map(function (n) {
                var m = n.slice(5, 12).split('-');
                return '<div class="item" data-arc="' + esc(n) + '"><span>🗂</span><div class="grow">' + m[0] + '년 ' + Number(m[1]) + '월</div><span class="note">›</span></div>';
            }).join('') : '<div class="note">아직 보관된 달이 없어요.</div>';
            $$('[data-arc]', box).forEach(function (it) { it.onclick = function () { openArchive(it.getAttribute('data-arc')); }; });
        } catch (e) { fail(e, '보관함'); box.innerHTML = ''; }
    }
    async function openArchive(name) {
        var body = sheet('보관함', '<div class="empty">불러오는 중…</div>');
        try {
            var d = (await Core.readJSON('data/archive/' + name, { chat: [] })).data || { chat: [] };
            var rows = (d.chat || []).slice().sort(function (a, b) { return a.at < b.at ? -1 : 1; });
            var html = '';
            rows.forEach(function (m, i) {
                var prev = rows[i - 1], next = rows[i + 1];
                if (!prev || prev.at.slice(0, 10) !== m.at.slice(0, 10)) html += '<div class="day"><span>' + dayLabel(m.at) + '</span></div>';
                var first = !prev || prev.from !== m.from || prev.at.slice(0, 10) !== m.at.slice(0, 10);
                var showTime = !next || next.from !== m.from || !sameMin(m, next);
                html += bubble(m, first, showTime, false);
            });
            body.innerHTML = '<div class="msgs" style="background:var(--bg);border-radius:14px;min-height:60vh">' + (html || '<div class="empty">비어 있어요</div>') + '</div>';
            $$('.stk[data-stk]', body).forEach(loadSticker);
            $$('.photo[data-img]', body).forEach(function (el) {
                Core.imageURL(el.getAttribute('data-img')).then(function (u) { if (u) el.innerHTML = '<img src="' + u + '" alt="사진">'; }).catch(function () {});
            });
        } catch (e) { fail(e, '보관함'); }
    }

    // ------------------------------------------------------------------ 시작
    $$('.tabs button').forEach(function (b) { b.onclick = function () { switchTab(b.getAttribute('data-tab')); }; });
    $('#sheetClose').onclick = closeSheet;
    input.addEventListener('focus', function () { setTimeout(function () { var m = $('#msgs'); m.scrollTop = m.scrollHeight; }, 300); });
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible' && !$('#main').hidden && !running && !saves.length) loadAll(true);
    });

    if (!Core.token() || !Core.keyText()) showWizard();
    else enterApp('chat');
})();
