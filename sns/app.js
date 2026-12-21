/* sns/app.js — 세븐의 공계 · 비계 타임라인. 데이터는 ../core.js 의 Core 로만 (data/sns.json · data/config.json) */
(function () {
    'use strict';
    var SNS = 'data/sns.json', CONFIG = 'data/config.json';
    var EMPTY = function () { return { posts: [] }; };
    var STYLE = {
        pub: '공식 계정. 팬과 대중이 보는 곳이라 정돈되고 프로다운 말투. 일정·근황·감사 인사 위주. 사적인 감정이나 연애는 드러내지 않음.',
        priv: '비공개 계정. 맞팔인 가까운 사람만 봄. 솔직하고 날것의 혼잣말, 투덜거림, 속마음, {user} 생각. 짧고 즉흥적.'
    };
    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function linkify(s) {
        return esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,!?)\]'"])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
            .replace(/(^|[\s(])(#[^\s#.,!?()]+)/g, '$1<a>$2</a>').replace(/(^|[\s(])(@[A-Za-z0-9_]+)/g, '$1<a>$2</a>');
    }
    function stamp(d = new Date()) {
        const p = n => String(Math.abs(n)).padStart(2, '0'), o = -d.getTimezoneOffset();
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
             + `${o >= 0 ? '+' : '-'}${p(Math.trunc(o / 60))}:${p(o % 60)}`;
    }
    const uid = pre => pre + Date.now().toString(16) + Math.random().toString(16).slice(2, 6);
    function ago(at) {
        var d = new Date(at), s = (Date.now() - d.getTime()) / 1000;
        if (s < 60) return '방금';
        if (s < 3600) return Math.floor(s / 60) + '분';
        if (s < 86400) return Math.floor(s / 3600) + '시간';
        var n = new Date();
        return (d.getFullYear() !== n.getFullYear() ? d.getFullYear() + '년 ' : '') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    }
    function fullTime(at) {
        var d = new Date(at), h = d.getHours();
        return (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + ' · ' + d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    }
    function fmt(n) { n = Number(n) || 0; return n >= 10000 ? (n / 10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + '만' : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + '천' : String(n); }
    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    function isTouch() { return window.matchMedia('(pointer: coarse)').matches; }
    var I = {
        lock: '<svg class="lock" viewBox="0 0 24 24"><path fill="currentColor" d="M17.5 7H17v-.25A5 5 0 0 0 12 1.75a5 5 0 0 0-5 5V7h-.5A2.5 2.5 0 0 0 4 9.5v10A2.5 2.5 0 0 0 6.5 22h11a2.5 2.5 0 0 0 2.5-2.5v-10A2.5 2.5 0 0 0 17.5 7ZM13 14.7V17h-2v-2.3a2 2 0 1 1 2 0ZM15 7H9v-.25a3 3 0 0 1 6 0Z"/></svg>',
        reply: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4.5 11a7.5 7.5 0 0 1 7.5-7.5h.5a7 7 0 0 1 7 7c0 4-3.3 7-7.4 7.4L7 21v-3.6A7.3 7.3 0 0 1 4.5 11Z"/></svg>',
        heart: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 20.3s-7.6-4.6-9-9.4C2 7.4 4.3 4.6 7.3 4.6c2 0 3.6 1.1 4.7 2.8 1.1-1.7 2.7-2.8 4.7-2.8 3 0 5.3 2.8 4.3 6.3-1.4 4.8-9 9.4-9 9.4z"/></svg>'
    };

    // ------------------------------------------------------------ 토스트 · 모달 · 시트
    var tt;
    function toast(m, ms) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(function () { t.hidden = true; }, ms || 2200); }
    function modal(html, fn) { var m = $('#modal'), b = $('#modalBox'); b.innerHTML = html; m.hidden = false; m.onclick = function (e) { if (e.target === m) closeModal(); }; if (fn) fn(b); }
    function closeModal() { $('#modal').hidden = true; $('#modalBox').innerHTML = ''; }
    function ask(text, ok, danger) {
        return new Promise(function (res) {
            modal('<p>' + esc(text) + '</p><div class="acts2"><button class="ghost" data-a="no">취소</button><button class="ghost ' + (danger ? 'danger' : '') + '" data-a="yes">' + esc(ok || '확인') + '</button></div>', function (b) {
                b.onclick = function (e) { var a = e.target.getAttribute('data-a'); if (!a) return; closeModal(); res(a === 'yes'); };
            });
            $('#modal').onclick = function (e) { if (e.target === $('#modal')) { closeModal(); res(false); } };
        });
    }
    function menu(items) {
        modal('<div class="menu">' + items.map(function (it, i) { return '<button data-i="' + i + '" class="' + (it.danger ? 'danger' : '') + '">' + esc(it.label) + '</button>'; }).join('') + '</div>', function (b) {
            b.onclick = function (e) { var i = e.target.getAttribute('data-i'); if (i == null) return; closeModal(); items[+i].fn(); };
        });
    }
    var sheetStack = [];
    function sheet(title, render) {          // render(body, foot) — 다시 그릴 수 있게 함수로
        sheetStack.push({ title: title, render: render });
        drawSheet();
    }
    function drawSheet() {
        var top = sheetStack[sheetStack.length - 1];
        if (!top) { $('#sheet').hidden = true; return; }
        $('#sheetTitle').textContent = top.title;
        var body = $('#sheetBody'), foot = $('#sheetFoot');
        var y = body.getAttribute('data-k') === top.title ? body.scrollTop : 0;
        foot.innerHTML = ''; top.render(body, foot); body.setAttribute('data-k', top.title); body.scrollTop = y;
        $('#sheet').hidden = false;
    }
    function back() { sheetStack.pop(); $('#sheetBody').removeAttribute('data-k'); drawSheet(); if (!sheetStack.length) renderFeed(); }
    $('#sheetBack').onclick = back;
    function copy(t) {
        var ok = function () { toast('복사했어요'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, ok); else ok();
    }
    function longPress(el, fn) {
        var t = null, sx = 0, sy = 0, fired = false;
        el.addEventListener('touchstart', function (e) { fired = false; var p = e.touches[0]; sx = p.clientX; sy = p.clientY; t = setTimeout(function () { t = null; fired = true; fn(); }, 500); }, { passive: true });
        el.addEventListener('touchmove', function (e) { var p = e.touches[0]; if (t && (Math.abs(p.clientX - sx) > 10 || Math.abs(p.clientY - sy) > 10)) { clearTimeout(t); t = null; } }, { passive: true });
        el.addEventListener('touchend', function (e) { if (t) { clearTimeout(t); t = null; } if (fired) e.preventDefault(); });
        el.addEventListener('click', function (e) { if (fired) { e.stopPropagation(); e.preventDefault(); fired = false; } }, true);
        el.addEventListener('contextmenu', function (e) { e.preventDefault(); if (!isTouch()) fn(); });
    }
    function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 300) + 'px'; }
    function fail(e, where) {
        if (e && e.code === 'notoken') { toast('GitHub 토큰을 넣어 주세요'); return showWizard(); }
        if (e && e.code === 'nokey') { toast('열쇠를 넣어 주세요'); return showWizard(); }
        if (e && e.code === 'badkey') return toast('열쇠가 맞지 않아요', 3000);
        toast((where ? where + ' 실패: ' : '') + (e && e.message ? e.message : '오류'), 3000);
    }

    // ------------------------------------------------------------ 상태
    var cfg = {}, sns = EMPTY(), filter = 'all', photos = {};
    var genBusy = false, replyBusy = false, replyTimer = null;
    function S() { return cfg.sns || {}; }
    function prof(acct) {
        var s = S()[acct] || {}, a = cfg.ai_name || '세븐', u = cfg.user_name || '나';
        var d = { pub: [a, '@official'], priv: [a, '@private'], me: [u, '@me'] }[acct];
        return { name: s.name || d[0], handle: s.handle || d[1], bio: s.bio || '', photo: s.photo || (acct !== 'me' ? cfg.ai_photo : '') || '' };
    }
    function ava(acct, cls) {
        var p = prof(acct), u = photos[acct];
        return '<span class="ava ' + acct + ' ' + (cls || '') + '"' + (u ? ' style="background-image:url(' + u + ')"' : '') + '>' + (u ? '' : esc(p.name.charAt(0))) + '</span>';
    }
    async function loadPhotos() {
        for (var a of ['pub', 'priv', 'me']) {
            var p = prof(a).photo;
            try { photos[a] = p ? await Core.imageURL(p) : ''; } catch (e) { photos[a] = ''; }
        }
    }
    async function loadAll(quiet) {
        try {
            var r = await Promise.all([Core.readJSON(CONFIG, {}), Core.readJSON(SNS, EMPTY())]);
            cfg = r[0].data || {}; sns = r[1].data || EMPTY(); sns.posts = sns.posts || [];
            await loadPhotos();
            $('#meBtn').innerHTML = ava('me');
            if (sheetStack.length) drawSheet(); else renderFeed();
        } catch (e) { if (!quiet) fail(e, '불러오기'); }
    }
    function post(id) { return sns.posts.filter(function (p) { return p.id === id; })[0]; }
    async function save(mutate, msg) {
        var next = await Core.modifyJSON(SNS, EMPTY(), function (d) { d.posts = d.posts || []; mutate(d); d.updated_at = stamp(); }, msg);
        sns = next; return next;
    }

    // ------------------------------------------------------------ 설치
    function showWizard() {
        $('#main').hidden = true;
        var w = $('#wizard'); w.hidden = false;
        w.innerHTML = '<h1>타임라인 시작하기</h1><p class="note">세븐 앱과 같은 <b>GitHub 토큰</b>과 <b>열쇠</b>를 넣어 주세요. 저장소: <b>' + esc(Core.repo()) + '</b></p>' +
            '<h2>1. GitHub 토큰</h2><div class="field"><input type="password" id="wT" placeholder="github_pat_…" autocomplete="off"></div>' +
            '<h2>2. 열쇠</h2><div class="field"><input type="password" id="wK" placeholder="세븐 앱에서 쓰는 열쇠" autocomplete="off"></div>' +
            '<button class="pill wide" id="wGo" style="padding:12px">시작</button>';
        $('#wT').value = Core.token(); $('#wK').value = Core.keyText();
        $('#wGo').onclick = async function () {
            var t = $('#wT').value.trim(), k = $('#wK').value.replace(/\s+/g, '');
            if (!t || !k) return toast('둘 다 넣어 주세요');
            this.disabled = true;
            Core.token(t); Core.keyText(k);
            try {
                var c = await Core.readJSON(CONFIG, null);
                if (!c.data) { toast('세븐 앱에서 먼저 시작해 주세요', 3500); this.disabled = false; return; }
                $('#wizard').hidden = true; $('#main').hidden = false; loadAll();
            } catch (e) {
                this.disabled = false;
                if (e.code === 'badkey') { Core.keyText(''); toast('열쇠가 맞지 않아요', 3000); }
                else if (e.status === 401 || e.status === 404) { Core.token(''); toast('토큰이 틀렸거나 권한이 없어요', 3000); }
                else fail(e, '확인');
            }
        };
    }

    // ------------------------------------------------------------ 타임라인
    function postHTML(p, opts) {
        opts = opts || {};
        var pr = prof(p.acct), reps = p.replies || [];
        var likes = (Number(p.likes) || 0) + (p.liked ? 1 : 0);
        var html = '<article class="post" data-id="' + esc(p.id) + '">' +
            '<button class="avbtn" data-prof="' + p.acct + '">' + ava(p.acct) + '</button><div class="bd">' +
            '<div class="hd"><b>' + esc(pr.name) + '</b>' + (p.acct === 'priv' ? I.lock : '') + '<span class="h">' + esc(pr.handle) + '</span><span class="t">· ' + ago(p.at) + '</span><button class="more" data-more="' + esc(p.id) + '" aria-label="더보기">···</button></div>' +
            '<div class="txt">' + linkify(p.text) + '</div>';
        if (opts.isReply) return html + '</div></article>';
        html += '<div class="acts"><button data-open="' + esc(p.id) + '">' + I.reply + '<span>' + (reps.length || '') + '</span></button>' +
            '<button data-like="' + esc(p.id) + '" class="' + (p.liked ? 'liked' : '') + '">' + I.heart + '<span>' + (likes ? fmt(likes) : '') + '</span></button></div>';
        if (p.acct === 'me' && p.ai_liked) html += '<div class="liked-by">' + I.heart + '<span>' + esc(prof('priv').name) + '님이 좋아합니다</span></div>';
        return html + '</div></article>';
    }
    function renderFeed() {
        var box = $('#feed');
        var list = sns.posts.filter(function (p) { return filter === 'all' || p.acct === filter; }).slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; });
        var html = '<div class="newbar"><button class="newbtn" id="newBtn"' + (genBusy ? ' disabled' : '') + '>' + (genBusy ? '✨ 새 글 쓰는 중… (1분쯤)' : '✨ 새 글 불러오기') + '</button></div>';
        html += list.length ? list.map(function (p) { return postHTML(p); }).join('') :
            '<div class="empty">' + (filter === 'me' ? '아직 내가 쓴 글이 없어요.<br>오른쪽 아래 ＋로 써 보세요.' : '아직 글이 없어요.<br>위의 <b>새 글 불러오기</b>를 눌러 보세요.') + '</div>';
        var y = box.scrollTop;
        box.innerHTML = html; box.scrollTop = y;
        $('#newBtn').onclick = generate;
        bindPosts(box);
    }
    function bindPosts(box) {
        $$('.post[data-id]', box).forEach(function (el) {
            var id = el.getAttribute('data-id');
            el.addEventListener('click', function (e) {
                if (e.target.closest('[data-like],[data-prof],[data-more],a')) return;
                if (el.classList.contains('noopen')) return;
                openPost(id);
            });
            longPress(el, function () { postMenu(id, el.getAttribute('data-parent')); });
        });
        $$('[data-more]', box).forEach(function (b) {
            b.onclick = function (e) { e.stopPropagation(); var art = b.closest('.post'); postMenu(b.getAttribute('data-more'), art && art.getAttribute('data-parent')); };
        });
        $$('[data-like]', box).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); toggleLike(b.getAttribute('data-like')); }; });
        $$('[data-prof]', box).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); openProfile(b.getAttribute('data-prof')); }; });
    }
    $$('#filters button').forEach(function (b) {
        b.onclick = function () { filter = b.getAttribute('data-f'); $$('#filters button').forEach(function (x) { x.classList.toggle('on', x === b); }); $('#feed').scrollTop = 0; renderFeed(); };
    });

    async function toggleLike(id) {
        var p = post(id); if (!p) return;
        p.liked = !p.liked; redraw();
        try { await save(function (d) { var x = d.posts.filter(function (q) { return q.id === id; })[0]; if (x) x.liked = p.liked; }, '좋아요'); }
        catch (e) { p.liked = !p.liked; redraw(); fail(e, '좋아요'); }
    }
    function redraw() { if (sheetStack.length) drawSheet(); else renderFeed(); }

    function postMenu(id, parentId) {
        if (parentId) {
            var par = post(parentId), r = par && (par.replies || []).filter(function (x) { return x.id === id; })[0]; if (!r) return;
            return menu([
                { label: '📋 복사', fn: function () { copy(r.text); } },
                { label: '🗑 댓글 삭제', danger: true, fn: async function () {
                    if (!(await ask('이 댓글을 지울까요?', '삭제', true))) return;
                    try { await save(function (d) { var x = d.posts.filter(function (q) { return q.id === parentId; })[0]; if (x) x.replies = (x.replies || []).filter(function (y) { return y.id !== id; }); }, '댓글 삭제'); redraw(); }
                    catch (e) { fail(e, '삭제'); }
                } }
            ]);
        }
        var p = post(id); if (!p) return;
        menu([
            { label: '📋 복사', fn: function () { copy(p.text); } },
            { label: '🗑 게시물 삭제', danger: true, fn: async function () {
                if (!(await ask('이 게시물을 지울까요?', '삭제', true))) return;
                try { await save(function (d) { d.posts = d.posts.filter(function (q) { return q.id !== id; }); }, '게시물 삭제'); if (sheetStack.length) back(); else renderFeed(); }
                catch (e) { fail(e, '삭제'); }
            } }
        ]);
    }

    // ------------------------------------------------------------ 새 글 (AI)
    async function generate() {
        if (genBusy) return;
        genBusy = true; renderFeed();
        try {
            var old = sns.updated_at;
            var r = await Core.runAI('sns');
            if (r !== 'success') toast('새 글을 못 받았어요. 구글 AI가 바쁠 때가 많아요. 잠시 뒤 다시 눌러 주세요', 4500);
            else { sns = await Core.reloadUntilChanged(SNS, EMPTY(), old, 10); sns.posts = sns.posts || []; toast('새 글이 올라왔어요'); }
        } catch (e) { fail(e, '새 글'); }
        genBusy = false; redraw();
    }

    // ------------------------------------------------------------ 게시물 · 댓글
    function openPost(id) {
        sheet('게시물', function (body, foot) {
            var p = post(id);
            if (!p) { body.innerHTML = '<div class="empty">지워진 게시물이에요</div>'; return; }
            var pr = prof(p.acct), likes = (Number(p.likes) || 0) + (p.liked ? 1 : 0);
            var html = '<div class="detail post noopen" data-id="' + esc(p.id) + '" style="display:block"><div class="who"><button data-prof="' + p.acct + '">' + ava(p.acct) + '</button><div class="nm"><b>' + esc(pr.name) +
                (p.acct === 'priv' ? ' ' + I.lock : '') + '</b><span>' + esc(pr.handle) + '</span></div></div>' +
                '<div class="txt">' + linkify(p.text) + '</div><div class="when">' + fullTime(p.at) + '</div>' +
                '<div class="acts"><button>' + I.reply + '<span>' + ((p.replies || []).length || '') + '</span></button>' +
                '<button data-like="' + esc(p.id) + '" class="' + (p.liked ? 'liked' : '') + '">' + I.heart + '<span>' + (likes ? fmt(likes) : '') + '</span></button></div>' +
                (p.acct === 'me' && p.ai_liked ? '<div class="liked-by">' + I.heart + '<span>' + esc(prof('priv').name) + '님이 좋아합니다</span></div>' : '') + '</div>';
            html += (p.replies || []).map(function (r) {
                return postHTML({ id: r.id, acct: r.acct, text: r.text, at: r.at }, { isReply: true }).replace('<article class="post"', '<article class="post noopen" data-parent="' + esc(p.id) + '"');
            }).join('');
            if (replyBusy && pendingFor(p)) html += '<div class="typing">' + esc(p.acct === 'me' ? prof('priv').name : pr.name) + '님이 답글을 쓰는 중…</div>';
            body.innerHTML = html;
            bindPosts(body);
            foot.innerHTML = '<div class="replybar"><textarea id="rt" rows="1" placeholder="답글 게시하기"></textarea><button class="pill" id="rs" disabled>답글</button></div>';
            var ta = $('#rt', foot), bt = $('#rs', foot);
            ta.oninput = function () { autoGrow(ta); bt.disabled = !ta.value.trim(); };
            bt.onclick = function () {
                var v = ta.value; if (!v.trim() || bt.disabled) return;
                bt.disabled = true; ta.value = ''; autoGrow(ta);
                addReply(p.id, v).then(function (ok) { if (!ok) { ta.value = v; bt.disabled = false; } });
            };
        });
    }
    function pendingFor(p) {
        var reps = p.replies || [], lastAi = '';
        reps.forEach(function (r) { if (r.acct !== 'me' && r.at > lastAi) lastAi = r.at; });
        return reps.some(function (r) { return r.acct === 'me' && r.at > lastAi; }) || (p.acct === 'me' && !lastAi);
    }
    var replying = false;
    async function addReply(id, text) {
        text = String(text || '').trim(); if (!text || replying) return false;
        replying = true;
        var item = { id: uid('r'), acct: 'me', text: text, at: stamp() };
        try {
            await save(function (d) { var x = d.posts.filter(function (q) { return q.id === id; })[0]; if (x) { x.replies = x.replies || []; x.replies.push(item); } }, '댓글');
            drawSheet(); scheduleReply();
            var b = $('#sheetBody'); b.scrollTop = b.scrollHeight;
            replying = false; return true;
        } catch (e) { replying = false; fail(e, '댓글'); return false; }
    }
    function scheduleReply() { clearTimeout(replyTimer); replyTimer = setTimeout(runReply, 2500); }
    async function runReply() {
        if (replyBusy) { scheduleReply(); return; }
        replyBusy = true; redraw();
        try {
            var old = sns.updated_at;
            var r = await Core.runAI('sns_reply');
            if (r !== 'success') toast('답글을 못 받았어요. 잠시 뒤 다시 댓글을 달아 보세요', 4000);
            else { sns = await Core.reloadUntilChanged(SNS, EMPTY(), old, 10); sns.posts = sns.posts || []; }
        } catch (e) { fail(e, '답글'); }
        replyBusy = false; redraw();
    }

    // ------------------------------------------------------------ 글쓰기 (내 계정)
    $('#fab').onclick = function () {
        sheet('게시하기', function (body, foot) {
            body.innerHTML = '<div class="compose">' + ava('me') + '<textarea id="ct" placeholder="무슨 일이 일어나고 있나요?" maxlength="280"></textarea></div><div class="count" id="cc">0 / 280</div>';
            foot.innerHTML = '<div class="savebar"><button class="pill wide" id="cs" style="padding:12px" disabled>게시하기</button></div>';
            var ta = $('#ct', body), bt = $('#cs', foot);
            setTimeout(function () { ta.focus(); }, 80);
            ta.oninput = function () { $('#cc', body).textContent = ta.value.length + ' / 280'; bt.disabled = !ta.value.trim(); };
            bt.onclick = async function () {
                var text = ta.value.trim(); if (!text) return;
                bt.disabled = true;
                var p = { id: uid('p'), acct: 'me', text: text, at: stamp(), likes: 0, replies: [] };
                try { await save(function (d) { d.posts.push(p); }, '내 글'); sheetStack = []; drawSheet(); filter = 'all'; $$('#filters button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-f') === 'all'); }); renderFeed(); $('#feed').scrollTop = 0; toast('게시했어요'); scheduleReply(); }
                catch (e) { bt.disabled = false; fail(e, '게시'); }
            };
        });
    };

    // ------------------------------------------------------------ 프로필
    function openProfile(acct) {
        var pr = prof(acct);
        sheet(pr.name, function (body) {
            var list = sns.posts.filter(function (p) { return p.acct === acct; }).slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; });
            body.innerHTML = '<div class="prof"><div class="banner ' + acct + '"></div><div class="pa">' + ava(acct, 'lg') +
                '<h2>' + esc(pr.name) + (acct === 'priv' ? I.lock : '') + '</h2><div class="h">' + esc(pr.handle) + '</div>' +
                (pr.bio ? '<div class="bio">' + linkify(pr.bio) + '</div>' : '') +
                '<div class="meta"><span><b>' + list.length + '</b> 게시물</span>' + (acct !== 'me' ? '<span class="mutual">맞팔로우</span>' : '') + '</div></div></div>' +
                (list.length ? list.map(function (p) { return postHTML(p); }).join('') : '<div class="empty">아직 글이 없어요</div>');
            bindPosts(body);
        });
    }
    $('#meBtn').onclick = function () { openProfile('me'); };

    // ------------------------------------------------------------ 설정
    $('#setBtn').onclick = function () {
        var draft = JSON.parse(JSON.stringify(S()));
        ['pub', 'priv', 'me'].forEach(function (a) { draft[a] = draft[a] || {}; });
        var shown = {};
        sheet('설정', function (body, foot) {
            var card = function (a, title) {
                var p = prof(a), d = draft[a];
                return '<div class="card" data-acct="' + a + '"><div class="row"><span data-av="' + a + '">' + (shown[a] ? '<span class="ava" style="background-image:url(' + shown[a] + ')"></span>' : ava(a)) + '</span><b>' + title + '</b>' +
                    '<label class="ghost" style="font-size:13px;padding:7px 12px">사진<input type="file" accept="image/*" data-ph="' + a + '" hidden></label></div>' +
                    '<div class="field"><label>이름</label><input type="text" data-k="' + a + '.name" value="' + esc(d.name || '') + '" placeholder="' + esc(p.name) + '"></div>' +
                    '<div class="field"><label>아이디</label><input type="text" data-k="' + a + '.handle" value="' + esc(d.handle || '') + '" placeholder="' + esc(p.handle) + '" autocapitalize="off"></div>' +
                    '<div class="field"><label>소개</label><textarea data-k="' + a + '.bio" placeholder="프로필 소개 (선택)">' + esc(d.bio || '') + '</textarea></div></div>';
            };
            body.innerHTML = '<div class="form"><h3>계정</h3>' + card('pub', '공계') + card('priv', '비계 🔒') + card('me', '내 계정') +
                '<h3>글 분위기</h3><div class="field"><label>공계는 이런 느낌으로</label><textarea data-k="style_pub" placeholder="' + esc(STYLE.pub) + '">' + esc(draft.style_pub || '') + '</textarea></div>' +
                '<div class="field"><label>비계는 이런 느낌으로</label><textarea data-k="style_priv" placeholder="' + esc(STYLE.priv) + '">' + esc(draft.style_priv || '') + '</textarea></div>' +
                '<p class="note">비워 두면 회색 글씨(기본)대로 써요. 캐릭터 성격·말투는 세븐 앱 설정의 캐릭터 프롬프트를 같이 써요.</p>' +
                '<h3>이 기기</h3><div class="card"><div class="note">저장소 <b>' + esc(Core.repo()) + '</b></div>' +
                '<div class="keybox" id="kb">●●●●●● (누르면 보여요)</div><div style="display:flex;gap:8px"><button class="ghost" id="kc" style="flex:1">열쇠 복사</button><button class="ghost danger" id="tc" style="flex:1">토큰 지우기</button></div></div></div>';
            foot.innerHTML = '<div class="savebar"><button class="pill wide" id="sv" style="padding:12px">저장</button></div>';
            $$('[data-k]', body).forEach(function (el) {
                el.oninput = function () {
                    var k = el.getAttribute('data-k').split('.'), v = el.value;
                    if (el.getAttribute('data-k').indexOf('.handle') > 0 && v && v.charAt(0) !== '@') v = '@' + v.replace(/^@+/, '');
                    if (k.length === 2) draft[k[0]][k[1]] = v; else draft[k[0]] = v;
                };
            });
            $$('[data-ph]', body).forEach(function (inp) {
                inp.onchange = async function () {
                    var f = this.files && this.files[0], a = this.getAttribute('data-ph'); this.value = '';
                    if (!f) return;
                    toast('사진 올리는 중…', 8000);
                    try { var up = await Core.uploadImage(f, 'profile'); draft[a].photo = up.path; shown[a] = up.url; $('[data-av="' + a + '"]', body).innerHTML = '<span class="ava" style="background-image:url(' + up.url + ')"></span>'; toast('저장을 누르면 바뀌어요'); }
                    catch (e) { fail(e, '사진'); }
                };
            });
            $('#kb', body).onclick = function () { this.textContent = Core.keyText(); };
            $('#kc', body).onclick = function () { copy(Core.keyText()); };
            $('#tc', body).onclick = async function () { if (await ask('이 기기에서 토큰을 지울까요?', '지우기', true)) { Core.token(''); sheetStack = []; drawSheet(); showWizard(); } };
            $('#sv', foot).onclick = async function () {
                var b = this; b.disabled = true;
                try {
                    var clean = {};
                    Object.keys(draft).forEach(function (k) {
                        var v = draft[k];
                        if (v && typeof v === 'object') { clean[k] = {}; Object.keys(v).forEach(function (x) { if (String(v[x] || '').trim()) clean[k][x] = String(v[x]).trim(); }); }
                        else if (String(v || '').trim()) clean[k] = String(v).trim();
                    });
                    cfg = await Core.modifyJSON(CONFIG, {}, function (d) { d.sns = clean; }, 'SNS 설정');
                    await loadPhotos(); $('#meBtn').innerHTML = ava('me');
                    toast('저장했어요'); back();
                } catch (e) { b.disabled = false; fail(e, '저장'); }
            };
        });
    };

    // ------------------------------------------------------------ 시작
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible' && !$('#main').hidden && !genBusy && !replyBusy) loadAll(true);
    });
    if (!Core.token() || !Core.keyText()) showWizard();
    else { $('#main').hidden = false; loadAll(); }
})();
