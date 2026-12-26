// labnote.js - Lab 노트 (로그인 전용, 원포인트 업무 허브)
// 교수님 초안(test.html)의 트리 메뉴 + 텍스트창 양식 준용. 저장소는 Firebase RTDB `labnote` 노드.
// 구조: 메뉴(group) > 서브탭(item) > 세부(sub). 각 단계 모두 본문(자유 텍스트) 보유.
// 설정값은 config.js 참조 (firebaseConfig, ADMIN_UID, ROOT_UID)

// ==================== 상수 ====================
const LN_ALLOWED = [ADMIN_UID, ROOT_UID];
const LN_PATH = 'labnote';
const LN_BUILD = '15';   // 임베드 iframe 캐시 무력화용 버전 (배포 시 올림)
// 폴더 구조 이전: 예전에 저장된 짧은 링크(members.html 등)를 새 경로로 매핑
const LN_PAGE_MOVES = {
    'member-performance.html': '/member-performance/member-performance.html', 'members.html': '/members/members.html',
    'performance.html': '/performance/performance.html'
};
// 우리 사이트 전체 주소(https://silab.ai.kr/...)는 경로만 남겨 내부 페이지로 다룬다 (같은 창 이동·본문 임베드)
function resolveLink(url) {
    if (url && LN_PAGE_MOVES[url]) return LN_PAGE_MOVES[url];
    const m = /^https?:\/\/(?:www\.)?silab\.ai\.kr(\/[^\s]*)?$/i.exec(url || '');
    return m ? (m[1] || '/') : url;
}
const LN_COLORS = ['#4f46e5', '#0891b2', '#7c3aed', '#dc2626', '#d97706', '#059669', '#db2777', '#65a30d'];
// Lab 주소록 구글시트 — 기본 메뉴와, 링크가 비어 있는 기존 '주소록' 항목에 소급 적용
const LN_ADDRBOOK_URL = 'https://docs.google.com/spreadsheets/d/1jTL5TSCeSygYeF_cfwTjHCUplHhkRg7zOlKIqnmV5bk/edit?usp=sharing';
// 이름에 '주소록'이 들어가고 링크가 비어 있으면 주소록 시트를 연결 (서브탭·세부 모두)
function addrRetro(name, link) { return (!link && /주소록/.test(name || '')) ? LN_ADDRBOOK_URL : link; }
// Lab 인원 기본 정보 (로그인 전용 페이지 — 개인정보라 Firebase 에만 저장)
const LN_ROSTER_TEXT = 'Lab 인원 기본 정보';
const LN_ROSTER_LINK = '/roster/roster.html';
// 2026-12 교수님 지시: '논문/특허 관리' 메뉴에 논문파일 폴더와 과제별 ACK 정리본 서브탭 추가
// 논문 메뉴의 시트·폴더 링크는 누르면 바로 새 창으로 연다 (2026-12 교수님 지시)
const LN_PAPER_LINKS = [
    { text: '논문파일 관리', link: 'https://drive.google.com/drive/folders/1igYgolkZm4n_WVIX7RJaDW9Mcz8btRZO', openNew: true },
    { text: '과제별 ACK 정리본', link: 'https://docs.google.com/spreadsheets/d/1DShqrHWQF95VLEgqPVJ0ZEWFjcSM7QibS6yTHLX3sCQ/edit?usp=sharing', openNew: true }
];

// 첫 사용 시 자동 생성되는 기본 메뉴 (이후 추가/이름변경/삭제/순서변경 자유)
// link: 바깥/내부 페이지 주소 (기본은 클릭 시 오른쪽 본문에 iframe 임베드, openNew:true 면 새 창)
// 상위 계정(ROOT)만 편집 가능한 기본 잠금 메뉴 (이름 기준 최초 1회 마이그레이션)
const LN_OWNER_DEFAULT = ['Lab 연구논의', '실적평가'];
// num: 메뉴 번호 직접 지정(비우면 순서대로 1,2,3…). 2026-10 교수님 지시: 1~3번 = 운영 중심, 90/91/99 = 참고관리용
const LN_DEFAULT_GROUPS = [
    { name: 'Lab 주간보고', color: '#0891b2', items: [] },
    { name: 'Lab 연구논의', color: '#7c3aed', ownerOnly: true, items: [] },
    { name: '논문/특허 관리', color: '#d97706', items: [
        { text: '논문 제출처', link: 'https://docs.google.com/spreadsheets/d/1CERDZ18IWs0fec5M8vcrxFjKkGYHyFBSewjK4MKTU2M/edit?gid=155235501#gid=155235501', openNew: true }
    ].concat(LN_PAPER_LINKS) },
    { name: 'Projects', color: '#059669', num: '90', items: [] },
    { name: '실적평가', color: '#db2777', num: '91', ownerOnly: true, items: [
        { text: '개인별 실적 전반', link: '/member-performance/member-performance.html', openNew: true },
        { text: '과제 실적 전반', link: '/performance/performance.html', openNew: true }
    ] },
    { name: '기타관리', color: '#65a30d', num: '99', items: [
        { text: 'Lab 운영정책' },
        { text: 'Lab 구성원', link: '/members/members.html' },
        { text: 'Lab 주소록', link: LN_ADDRBOOK_URL },
        { text: LN_ROSTER_TEXT, link: LN_ROSTER_LINK }
    ] }
];

// 캘린더 일정 유형과 색 (bg=칸 색, fg=글자 색)
const LN_EV_TYPES = {
    '휴가':   { bg: '#facc15', fg: '#3f3000' },   // 노랑
    '출장':   { bg: '#a3e635', fg: '#1a2e05' },   // 연두
    '세미나': { bg: '#2563eb', fg: '#ffffff' },   // 파랑
    '기타':   { bg: '#1f2328', fg: '#ffffff' }    // 검정
};

// ==================== 전역 상태 ====================
let auth, database;
let currentUser = null;
let data = null;            // { groups:[], calendar:[] }
let dirty = false;
let saveTimer = null;
let saving = false;
let refOpen = (function () { try { return localStorage.getItem('ln-ref-open') === '1'; } catch (e) { return false; } })();   // '참고 관리' 묶음 펼침 여부
let cur = null;             // {type:'group'|'item'|'sub'|'calendar', id?}
let renameId = null;        // 인라인 이름변경 중인 노드 id
const openN = {};           // 트리 펼침 상태 (화면 상태 — 저장 안 함)
let dragSrc = null;         // 드래그 중인 노드 {type,id}
let calY, calM;             // 캘린더 표시 연/월
let evPopCtx = null;        // 일정 팝오버 컨텍스트 {mode:'new'|'edit', id?}

let lnApp, authGate, treeEl, bodyEl;

// ==================== 유틸 ====================
function esc(s) {
    return (typeof escHtml === 'function') ? escHtml(s)
        : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

let uidSeq = 0;
function newId(p) { return (p || 'n') + Date.now().toString(36) + (uidSeq++).toString(36); }

function lnAlert(message, type) {
    const el = document.createElement('div');
    el.className = 'wl-alert ' + (type || 'info');
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
}

function toArr(v) {
    if (Array.isArray(v)) return v.filter(x => x != null);
    if (v && typeof v === 'object') return Object.values(v).filter(x => x != null);   // Firebase가 배열을 객체로 줄 때
    return [];
}

function todayStr() {
    const n = new Date();
    return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
}
const LN_DAYS = ['일', '월', '화', '수', '목', '금', '토'];

function stripHtml(h) {
    const d = document.createElement('div');
    d.innerHTML = h || '';
    return (d.innerText || d.textContent || '').trim();
}

// ==================== 정규화 ====================
function normalize() {
    if (!data || typeof data !== 'object') data = {};
    data.groups = toArr(data.groups);
    if (!data.groups.length) data.groups = JSON.parse(JSON.stringify(LN_DEFAULT_GROUPS));
    data.groups.forEach((g, i) => {
        if (!g.id) g.id = newId('g');
        if (!g.name) g.name = '(이름없음)';
        if (!g.color) g.color = LN_COLORS[i % LN_COLORS.length];
        if (typeof g.body !== 'string') g.body = '';
        // 메뉴 번호 직접 지정 (예: '90'). 비어 있으면 화면 순서대로 자동 번호
        g.num = (typeof g.num === 'string' || typeof g.num === 'number') ? String(g.num).trim() : '';
        // 상위 계정 전용 잠금: 값이 없으면 기본 잠금 메뉴 이름으로 최초 1회 판정
        if (typeof g.ownerOnly !== 'boolean') g.ownerOnly = LN_OWNER_DEFAULT.includes(g.name);
        g.items = toArr(g.items).map(it => {
            const o = (typeof it === 'string') ? { text: it } : it;
            if (!o.id) o.id = newId('i');
            o.text = String(o.text || '제목 없음');
            if (typeof o.body !== 'string') o.body = '';
            if (typeof o.link !== 'string') o.link = '';
            // 기존 데이터의 '주소록' 항목에 링크가 비어 있으면 주소록 시트를 채움 (다음 구조 저장 시 DB에도 반영)
            o.link = addrRetro(o.text, o.link);
            // 링크는 기본적으로 본문(iframe)에 표시. openNew=true 인 것만 새 창으로 이동.
            // (구버전 embed 플래그: embed=false 였던 것도 이제 본문 표시가 기본이라 무시)
            o.openNew = !!o.openNew;
            delete o.embed;
            o.subs = toArr(o.subs).map(s => {
                const x = (typeof s === 'string') ? { text: s } : s;
                const sLink = addrRetro(x.name || stripHtml(x.text).split('\n')[0], (typeof x.link === 'string') ? x.link : '');
                return { id: x.id || newId('s'), text: String(x.text || ''), name: x.name ? String(x.name) : '', link: sLink, openNew: !!x.openNew };
            });
            return o;
        });
    });
    const dre = /^\d{4}-\d{2}-\d{2}$/;
    data.calendar = toArr(data.calendar)
        .map(e => {
            const date = (typeof e.date === 'string' && dre.test(e.date)) ? e.date : '';
            let end = (typeof e.end === 'string' && dre.test(e.end)) ? e.end : date;
            if (date && end < date) end = date;   // 종료일이 시작보다 앞이면 보정
            return { id: e.id || newId('e'), date, end, title: String(e.title || ''), type: LN_EV_TYPES[e.type] ? e.type : '기타' };
        })
        .filter(e => e.date && e.title);
}

// ==================== 조회 ====================
function findGroup(id) { return data.groups.find(g => g.id === id); }
function findItem(id) { for (const g of data.groups) { const it = g.items.find(x => x.id === id); if (it) return { g, it }; } return null; }
function findSub(id) { for (const g of data.groups) for (const it of g.items) { const s = it.subs.find(x => x.id === id); if (s) return { g, it, s }; } return null; }

// ==================== 권한(상위 계정 전용 잠금) ====================
// '나'(편집자) = ROOT_UID. 잠긴 메뉴(ownerOnly)는 그 외 계정에게 보기 전용(UI 레벨).
function isOwner() { return !!(currentUser && currentUser.uid === ROOT_UID); }
function groupOfNode(type, id) {
    if (type === 'group') return findGroup(id);
    if (type === 'item') { const r = findItem(id); return r && r.g; }
    const r = findSub(id); return r && r.g;
}
// 이 노드를 지금 사용자가 편집할 수 없으면 true (잠긴 메뉴인데 상위 계정이 아님)
function isLocked(type, id) {
    if (isOwner()) return false;
    const g = groupOfNode(type, id);
    return !!(g && g.ownerOnly);
}

// ==================== 글 보관 / 복구 ====================
// 계정을 여럿이 같이 쓰므로 계정이 아니라 브라우저로 구분한다: 주소 끝에 #keep-on 을 붙여 한 번 열면
// 그 브라우저에만 ⋯ 메뉴가 생기고, #keep-off 로 열면 사라진다. (localStorage 'ln-keep')
function readKeepHash() {
    if (location.hash !== '#keep-on' && location.hash !== '#keep-off') return;
    try { if (location.hash === '#keep-on') localStorage.setItem('ln-keep', '1'); else localStorage.removeItem('ln-keep'); } catch (e) {}
    history.replaceState(null, '', location.pathname + location.search);   // 주소창에 흔적을 남기지 않음
    if (data) render();
}
readKeepHash();
window.addEventListener('hashchange', readKeepHash);   // 이미 열린 페이지에서 주소만 바꾼 경우
function canKeep() { try { return localStorage.getItem('ln-keep') === '1'; } catch (e) { return false; } }
// 메뉴 단위로 본문을 잠시 비워 보이게 한다. 원본(labnote/bodies)은 건드리지 않는다.
//  - hidden/{노드id} = 보관한 메뉴 id : 이 노드는 원본 대신 bodiesTmp/{노드id} 를 읽고 쓴다 (새로 쓴 글이 원본을 덮지 않음)
//  - hiddenTree/{메뉴id} : 보관 시점의 메뉴 뼈대(JSON). 그 사이 지워진 항목을 복구 때 되살리는 데 쓴다
let hiddenIds = {};
function bodyPath(id) { return (hiddenIds[id] ? 'bodiesTmp/' : 'bodies/') + id; }
function groupStored(gid) { return Object.values(hiddenIds).includes(gid); }
function hasContent(h) { return !!stripHtml(h) || /<(img|table|hr)\b/i.test(h || ''); }
// 보관 중에 새로 쓴 글은 원본 위에 붙인다 (최근 글이 위로)
function joinBodies(fresh, old) { return !hasContent(fresh) ? (old || '') : !hasContent(old) ? fresh : fresh + '<div><br></div>' + old; }
async function settleSaves() {
    clearTimeout(saveTimer);
    while (saving) await new Promise(r => setTimeout(r, 50));
    await flushSave();
    if (dirty) throw new Error('저장되지 않은 내용이 있습니다. 잠시 후 다시 시도해 주세요.');
}
async function storeGroup(gid) {
    const g = findGroup(gid);
    if (!g || !canKeep()) return;
    if (!confirm("'" + g.name + "' 메뉴와 하위 항목의 글을 보관할까요?\n모두에게 빈 페이지로 보이며, 이 브라우저의 ⋯ 메뉴에서 복구할 수 있습니다.")) return;
    try {
        await settleSaves();
        const upd = {};
        subtreeIds('group', gid).forEach(id => { if (!hiddenIds[id]) upd['hidden/' + id] = gid; });
        upd['hiddenTree/' + gid] = JSON.stringify(skeleton().find(x => x.id === gid));
        await database.ref(LN_PATH).update(upd);
        await loadData();
        lnAlert('보관했습니다.', 'success');
    } catch (err) { lnAlert('보관 실패: ' + err.message, 'error'); }
}
async function restoreGroup(gid) {
    if (!canKeep()) return;
    try {
        await settleSaves();
        await loadData();   // 그 사이 다른 사람이 바꾼 메뉴 구조·글까지 최신으로 받은 뒤 합친다
        const [bSnap, tSnap, kSnap] = await Promise.all(['/bodies', '/bodiesTmp', '/hiddenTree/' + gid].map(p => database.ref(LN_PATH + p).once('value')));
        const bodies = bSnap.val() || {}, tmp = tSnap.val() || {};
        const upd = {};
        Object.keys(hiddenIds).filter(id => hiddenIds[id] === gid).forEach(id => {
            upd['hidden/' + id] = null;
            upd['bodiesTmp/' + id] = null;
            if (hasContent(tmp[id])) upd['bodies/' + id] = joinBodies(tmp[id], bodies[id]);
        });
        if (kSnap.val() && readdMissing(JSON.parse(kSnap.val()))) upd.groups = skeleton();
        upd['hiddenTree/' + gid] = null;
        await database.ref(LN_PATH).update(upd);
        await loadData();
        lnAlert('복구했습니다.', 'success');
    } catch (err) { lnAlert('복구 실패: ' + err.message, 'error'); }
}
// 보관 시점 뼈대에는 있었는데 지금 없는 메뉴·서브탭·세부를 다시 넣는다
function readdMissing(old) {
    let changed = false;
    let g = findGroup(old.id);
    if (!g) { g = Object.assign({}, old, { body: '', items: [] }); data.groups.push(g); changed = true; }
    toArr(old.items).forEach(oi => {
        let r = findItem(oi.id);
        if (!r) { const it = Object.assign({}, oi, { body: '', subs: [] }); g.items.push(it); r = { it }; changed = true; }
        toArr(oi.subs).forEach(os => { if (!findSub(os.id)) { r.it.subs.push(Object.assign({}, os, { text: '' })); changed = true; } });
    });
    return changed;
}
// 로드 직후: 보관된 노드는 원본 대신 임시 글로 바꿔 놓는다.
// 복구 뒤에 예전 화면에서 뒤늦게 저장된 임시 글이 있으면 원본에 합쳐 잃지 않게 한다.
async function applyStored(bodies, tmp) {
    bodies = bodies || {}; tmp = tmp || {};
    const setBody = (id, t) => {
        const g = findGroup(id); if (g) { g.body = t; return; }
        const i = findItem(id); if (i) { i.it.body = t; return; }
        const s = findSub(id); if (s) s.s.text = t;
    };
    Object.keys(hiddenIds).forEach(id => setBody(id, tmp[id] || ''));
    const upd = {};
    Object.keys(tmp).filter(id => !hiddenIds[id]).forEach(id => {
        upd['bodiesTmp/' + id] = null;
        if (hasContent(tmp[id])) { const t = joinBodies(tmp[id], bodies[id]); upd['bodies/' + id] = t; setBody(id, t); }
    });
    if (Object.keys(upd).length) {
        try { await database.ref(LN_PATH).update(upd); } catch (e) { console.error('임시 글 합치기 실패', e); }
    }
}
function subName(s) { return s.name || stripHtml(s.text).split('\n')[0].trim() || '세부'; }

// ==================== 저장 / 불러오기 ====================
// [동시편집 충돌 방지] 본문 내용은 노드 id별 경로(labnote/bodies/{id})에 개별 저장한다.
// 여러 명이 서로 다른 서브탭을 편집해도 서로 다른 경로에 기록되므로 덮어쓰기가 없다.
//  - 본문(그룹/서브탭 body, 세부 text)  → touchBody(id) → labnote/bodies/{id}
//  - 트리 뼈대(이름·순서·색·링크·잠금)   → touchStruct() → labnote/groups (본문 텍스트 제외)
//  - 캘린더                              → touchCal()   → labnote/calendar
const pendingBodies = new Set();   // 저장 대기 중인 본문 노드 id
let structDirty = false;           // 트리 뼈대 변경 대기
let calDirty = false;              // 캘린더 변경 대기

function setSaveStat(state, text) {
    const dot = document.getElementById('saveDot');
    const t = document.getElementById('saveText');
    if (dot) dot.className = 'wl-dot' + (state ? ' ' + state : '');
    if (t) t.textContent = text;
}
function hhmm(n) { return String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0'); }

// 본문 텍스트를 뺀 트리 뼈대 (구조 저장용) — 본문은 bodies 경로에 따로 있으므로 여기서 제외
function skeleton() {
    return data.groups.map(g => ({
        id: g.id, name: g.name, color: g.color, ownerOnly: !!g.ownerOnly, num: g.num || '',
        items: g.items.map(it => ({
            id: it.id, text: it.text, link: it.link || '', openNew: !!it.openNew,
            subs: it.subs.map(s => ({ id: s.id, name: s.name || '', link: s.link || '', openNew: !!s.openNew }))
        }))
    }));
}
// 노드 id → 현재 본문 텍스트 (그룹/서브탭은 body, 세부는 text)
function bodyText(id) {
    for (const g of data.groups) {
        if (g.id === id) return g.body || '';
        for (const it of g.items) {
            if (it.id === id) return it.body || '';
            for (const s of it.subs) if (s.id === id) return s.text || '';
        }
    }
    return null;
}
// 전체 본문 맵 (마이그레이션·불러오기 교체용)
function bodiesMap() {
    const m = {};
    data.groups.forEach(g => {
        m[g.id] = g.body || '';
        g.items.forEach(it => { m[it.id] = it.body || ''; it.subs.forEach(s => m[s.id] = s.text || ''); });
    });
    return m;
}
// 삭제될 노드와 그 하위의 모든 id (bodies 정리용) — 삭제 전에 호출
function subtreeIds(type, id) {
    const ids = [];
    if (type === 'group') { const g = findGroup(id); if (g) { ids.push(g.id); g.items.forEach(it => { ids.push(it.id); it.subs.forEach(s => ids.push(s.id)); }); } }
    else if (type === 'item') { const r = findItem(id); if (r) { ids.push(r.it.id); r.it.subs.forEach(s => ids.push(s.id)); } }
    else { const r = findSub(id); if (r) ids.push(r.s.id); }
    return ids;
}

function scheduleSave() {
    dirty = pendingBodies.size > 0 || structDirty || calDirty;
    if (dirty) setSaveStat('dirty', '저장 중...');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 800);
}
function touchBody(id) { if (id) pendingBodies.add(id); scheduleSave(); }   // 본문 내용 편집
function touchStruct() { structDirty = true; scheduleSave(); }               // 트리 구조 변경
function touchCal() { calDirty = true; scheduleSave(); }                     // 캘린더 변경
function touch() { touchStruct(); }   // 구조 변경 호출부 호환용 별칭

// 예약된 변경분을 경로별로 한 번의 update로 기록 (본문은 id별 경로라 서로 안 덮어씀)
async function flushSave() {
    if (!currentUser || !data || saving) return;
    if (!pendingBodies.size && !structDirty && !calDirty) return;
    saving = true;
    const bodyIds = [...pendingBodies]; pendingBodies.clear();
    const doStruct = structDirty; structDirty = false;
    const doCal = calDirty; calDirty = false;
    const upd = {};
    bodyIds.forEach(id => { const t = bodyText(id); if (t !== null) upd[bodyPath(id)] = t; });
    if (doStruct) upd['groups'] = skeleton();
    if (doCal) upd['calendar'] = data.calendar || [];
    try {
        await database.ref(LN_PATH).update(upd);
        dirty = pendingBodies.size > 0 || structDirty || calDirty;   // 저장 중 새로 생긴 변경분
        if (!dirty) setSaveStat('linked', '저장됨 ' + hhmm(new Date()));
    } catch (err) {
        bodyIds.forEach(id => pendingBodies.add(id));   // 실패분 되돌려 재시도
        if (doStruct) structDirty = true;
        if (doCal) calDirty = true;
        dirty = true;
        setSaveStat('dirty', '저장 실패');
        lnAlert('저장 실패: ' + err.message, 'error');
    } finally {
        saving = false;
        if (dirty) { clearTimeout(saveTimer); saveTimer = setTimeout(flushSave, 800); }
    }
}

// 불러오기로 전체 교체 시: 뼈대·본문·캘린더를 통째로 기록 (구버전 데이터 정리 포함)
async function saveEverything() {
    if (!currentUser || !data) return;
    try {
        const upd = { groups: skeleton(), calendar: data.calendar || [], bodiesMigrated: true };
        const map = bodiesMap();
        // 보관 중인 원본이 있으면 bodies 를 통째로 갈지 않고 노드별로 기록한다 (원본 보호)
        if (Object.keys(hiddenIds).length) Object.keys(map).forEach(id => { upd[bodyPath(id)] = map[id]; });
        else upd.bodies = map;
        await database.ref(LN_PATH).update(upd);
        pendingBodies.clear(); structDirty = false; calDirty = false; dirty = false;
        setSaveStat('linked', '저장됨 ' + hhmm(new Date()));
    } catch (err) {
        setSaveStat('dirty', '저장 실패');
        lnAlert('저장 실패: ' + err.message, 'error');
    }
}

// 최초 1회: 트리 안에 들어있던 본문을 id별 bodies 경로로 안전 복사 (데이터 손실 없음)
async function migrateBodies() {
    try { await database.ref(LN_PATH).update({ bodies: bodiesMap(), bodiesMigrated: true }); }
    catch (e) { console.error('bodies 마이그레이션 실패', e); }
}
// 최초 1회: 기존 트리의 '기타관리' 메뉴에 'Lab 인원 기본 정보' 항목을 넣는다.
// 플래그(labnote/rosterItemAdded)로 한 번만 수행 — 나중에 직접 지우면 다시 생기지 않는다.
function ensureRosterItem() {
    const has = data.groups.some(g => g.items.some(it => (it.link || '') === LN_ROSTER_LINK || it.text === LN_ROSTER_TEXT));
    if (has) return false;
    const g = data.groups.find(x => x.name === '기타관리') || data.groups[data.groups.length - 1];
    if (!g) return false;
    g.items.push({ id: newId('i'), text: LN_ROSTER_TEXT, body: '', link: LN_ROSTER_LINK, openNew: false, subs: [] });
    return true;
}
// 최초 1회(2026-12): '논문/특허 관리'에 논문파일 관리·과제별 ACK 정리본 서브탭 추가.
// 플래그(labnote/paperLinks2026_12)로 한 번만 — 나중에 직접 지우면 다시 생기지 않는다. 같은 링크가 이미 있으면 건너뜀.
function ensurePaperLinks() {
    const g = data.groups.find(x => x.id === 'gms38idix4') || data.groups.find(x => /논문/.test(x.name || ''));
    if (!g) return false;
    const has = link => data.groups.some(x => x.items.some(it => it.link === link || it.subs.some(s => s.link === link)));
    let added = false;
    LN_PAPER_LINKS.forEach(p => {
        if (has(p.link)) return;
        g.items.push({ id: newId('i'), text: p.text, body: '', link: p.link, openNew: !!p.openNew, subs: [] });
        added = true;
    });
    return added;
}
// 최초 1회(2026-12 교수님 지시): '논문/특허 관리'의 바깥 링크 서브탭(Journal·Conference·ACK 정리본 등)을
// 누르면 바로 새 창으로 열리게 바꾼다. 플래그(labnote/paperOpenNew2026_12)로 한 번만 — 이후 ⋯메뉴로 되돌리면 그대로 둔다.
// 본문은 그대로이며, 항목 오른쪽 숫자를 누르면 본문을 볼 수 있다.
function paperLinksOpenNew() {
    const g = data.groups.find(x => x.id === 'gms38idix4') || data.groups.find(x => /논문/.test(x.name || ''));
    if (!g) return false;
    let changed = false;
    g.items.forEach(it => { if (/^https?:\/\//i.test(it.link || '') && !it.openNew) { it.openNew = true; changed = true; } });
    return changed;
}
// 최초 1회(2026-12 교수님 지시): '실적평가'의 개인별 실적 전반·과제 실적 전반 등 링크 항목을
// 누르면 그 실적 화면으로 바로 이동하게 바꾼다. 플래그(labnote/perfOpenPage2026_12)로 한 번만.
function perfLinksOpenPage() {
    const g = data.groups.find(x => x.id === 'gms38idix7') || data.groups.find(x => /실적평가/.test(x.name || ''));
    if (!g) return false;
    let changed = false;
    g.items.forEach(it => { if (it.link && !it.openNew) { it.openNew = true; changed = true; } });
    return changed;
}
// 최초 1회(2026-10 교수님 지시): 메뉴 재배치 — 플래그 labnote/menuReorg2026_10 로 한 번만 수행.
//  · 'Lab 세미나'·'Lab 수시업무' 삭제(서브탭이 생겼으면 안전을 위해 삭제하지 않고 뒤로 보냄)
//  · 주간보고→1, 연구논의→2, 논문/특허 관리→3 (운영 중심) · Projects→90, 실적평가→91, 기타관리→99 (참고관리용)
//  · id 우선 매칭(2026-10-20 백업 기준), id가 다르면 이름으로 매칭. 본문(bodies)은 건드리지 않아 복구 가능.
const LN_REORG = [
    { id: 'gms38idix1', name: 'Lab 주간보고',   num: '' },
    { id: 'gms38idix2', name: 'Lab 연구논의',   num: '' },
    { id: 'gms38idix4', name: '논문/특허 관리', num: '' },
    { id: 'gms38idix6', name: 'Projects',        num: '90' },
    { id: 'gms38idix7', name: '실적평가',        num: '91' },
    { id: 'gms38idixa', name: '기타관리',        num: '99' }
];
const LN_REORG_DELETE = [
    { id: 'gms38idix0', name: 'Lab 세미나' },
    { id: 'gms38idix3', name: 'Lab 수시업무' }
];
function reorgMenu2026_10() {
    const pick = (spec) => data.groups.find(g => g.id === spec.id) || data.groups.find(g => g.name === spec.name);
    const ordered = [];
    LN_REORG.forEach(spec => { const g = pick(spec); if (g && !ordered.includes(g)) { g.num = spec.num; ordered.push(g); } });
    if (!ordered.length) return false;   // 아는 메뉴가 하나도 없으면 손대지 않음
    const removed = [];
    LN_REORG_DELETE.forEach(spec => { const g = pick(spec); if (g && !ordered.includes(g) && !g.items.length) removed.push(g); });
    const rest = data.groups.filter(g => !ordered.includes(g) && !removed.includes(g));
    data.groups = ordered.concat(rest);
    return true;
}
// bodies 맵을 인메모리 노드 본문에 병합 (id별 본문 우선, 없으면 뼈대에 남은 구버전 본문 유지)
function mergeBodies(bodies) {
    if (!bodies || typeof bodies !== 'object') return;
    data.groups.forEach(g => {
        if (typeof bodies[g.id] === 'string') g.body = bodies[g.id];
        g.items.forEach(it => {
            if (typeof bodies[it.id] === 'string') it.body = bodies[it.id];
            it.subs.forEach(s => { if (typeof bodies[s.id] === 'string') s.text = bodies[s.id]; });
        });
    });
}
// 전환기 안전벨트: 구버전 클라이언트가 groups 안에 직접 쓴 본문(=bodies에 없는 본문)을 bodies로 구제.
// bodies에 이미 있는 노드는 건드리지 않으므로 남의 최신 내용을 덮어쓸 위험이 없고, 없는 것만 채운다.
async function rescueNestedBodies(bodies) {
    bodies = (bodies && typeof bodies === 'object') ? bodies : {};
    const upd = {};
    const pick = (id, txt) => { if (bodies[id] === undefined && (txt || '') !== '') upd['bodies/' + id] = txt; };
    data.groups.forEach(g => {
        pick(g.id, g.body);
        g.items.forEach(it => { pick(it.id, it.body); it.subs.forEach(s => pick(s.id, s.text)); });
    });
    if (Object.keys(upd).length) {
        try { await database.ref(LN_PATH).update(upd); }
        catch (e) { console.error('본문 구제 실패', e); }
    }
}

async function loadData() {
    setSaveStat('', '불러오는 중...');
    // 경로별 개별 읽기 — 본문(bodies)은 id별로 저장되므로 groups(뼈대)와 나눠 읽고 병합
    const [gSnap, bSnap, cSnap, mSnap, rSnap, qSnap, pSnap, oSnap, fSnap, hSnap, tSnap] = await Promise.all([
        database.ref(LN_PATH + '/groups').once('value'),
        database.ref(LN_PATH + '/bodies').once('value'),
        database.ref(LN_PATH + '/calendar').once('value'),
        database.ref(LN_PATH + '/bodiesMigrated').once('value'),
        database.ref(LN_PATH + '/rosterItemAdded').once('value'),
        database.ref(LN_PATH + '/menuReorg2026_10').once('value'),
        database.ref(LN_PATH + '/paperLinks2026_12').once('value'),
        database.ref(LN_PATH + '/paperOpenNew2026_12').once('value'),
        database.ref(LN_PATH + '/perfOpenPage2026_12').once('value'),
        database.ref(LN_PATH + '/hidden').once('value'),
        database.ref(LN_PATH + '/bodiesTmp').once('value')
    ]);
    data = { groups: gSnap.val(), calendar: cSnap.val() };
    normalize();
    mergeBodies(bSnap.val());
    // 아직 마이그레이션 전이면 현재 본문을 bodies 경로로 1회 복사 (이후 구조 저장이 본문을 지워도 안전)
    if (!mSnap.val()) await migrateBodies();
    else await rescueNestedBodies(bSnap.val());   // 전환기: 구버전이 groups에 직접 쓴 본문을 bodies로 구제
    hiddenIds = hSnap.val() || {};
    await applyStored(bSnap.val(), tSnap.val());
    // 최초 1회: 기타관리에 'Lab 인원 기본 정보' 항목 추가 (본문은 bodies 경로라 뼈대만 기록해도 안전)
    if (!rSnap.val()) {
        const added = ensureRosterItem();
        const upd = { rosterItemAdded: true };
        if (added) upd.groups = skeleton();
        try { await database.ref(LN_PATH).update(upd); }
        catch (e) { console.error('인원 정보 항목 추가 실패', e); }
    }
    // 최초 1회: 2026-10 메뉴 재배치 (삭제 2 · 순서 변경 · 번호 90/91/99). 뼈대만 기록, 본문은 그대로.
    if (!qSnap.val()) {
        const changed = reorgMenu2026_10();
        const upd = { menuReorg2026_10: true };
        if (changed) upd.groups = skeleton();
        try { await database.ref(LN_PATH).update(upd); }
        catch (e) { console.error('메뉴 재배치 실패', e); }
    }
    // 최초 1회: 논문/특허 관리에 논문파일·ACK 링크 서브탭 추가 (뼈대만 기록)
    if (!pSnap.val()) {
        const added = ensurePaperLinks();
        const upd = { paperLinks2026_12: true };
        if (added) upd.groups = skeleton();
        try { await database.ref(LN_PATH).update(upd); }
        catch (e) { console.error('논문 링크 추가 실패', e); }
    }
    // 최초 1회: 논문/특허 관리의 바깥 링크는 누르면 바로 새 창으로
    if (!oSnap.val()) {
        const changed = paperLinksOpenNew();
        const upd = { paperOpenNew2026_12: true };
        if (changed) upd.groups = skeleton();
        try { await database.ref(LN_PATH).update(upd); }
        catch (e) { console.error('논문 링크 새 창 전환 실패', e); }
    }
    // 최초 1회: 실적평가 링크는 누르면 그 실적 화면으로 바로 이동
    if (!fSnap.val()) {
        const changed = perfLinksOpenPage();
        const upd = { perfOpenPage2026_12: true };
        if (changed) upd.groups = skeleton();
        try { await database.ref(LN_PATH).update(upd); }
        catch (e) { console.error('실적평가 링크 전환 실패', e); }
    }
    dirty = false;
    setSaveStat('linked', '동기화됨');
    // 처음엔 메뉴(그룹)만 펼쳐 전체가 한눈에 들어오게
    data.groups.forEach(g => { if (!(g.id in openN)) openN[g.id] = true; });
    // 첫 화면도 메뉴를 클릭한 것과 같은 크기로 — 첫 메뉴를 자동 선택
    if (!cur && data.groups[0]) cur = { type: 'group', id: data.groups[0].id };
    render();
    showBody();
}

// ==================== 트리 렌더 ====================
function render() {
    if (!treeEl) return;
    treeEl.innerHTML = '';
    if (!data || !data.groups.length) {
        treeEl.innerHTML = '<div class="ln-menu-empty">＋ 메뉴 추가로 시작하세요.</div>';
        return;
    }
    const groupEl = (g, gi) => {
        const gLocked = !!g.ownerOnly && !isOwner();   // 이 메뉴가 지금 사용자에게 잠겼는가
        const gNum = g.num || String(gi + 1);           // 직접 지정한 번호(90/91/99 등) 우선, 없으면 순서 번호
        const gEl = document.createElement('div');
        gEl.className = 'ln-grp' + (openN[g.id] !== false ? ' open' : '');
        gEl.appendChild(rowEl({
            type: 'group', node: g, cls: 'ln-g-head', sel: cur && cur.type === 'group' && cur.id === g.id,
            label: g.name, num: gNum, count: g.items.length, locked: gLocked, ownerOnly: g.ownerOnly,
            onToggle: () => toggleN(g.id), onSelect: () => select('group', g.id)
        }));
        const cg = document.createElement('div'); cg.className = 'ln-children-g';
        g.items.forEach((it, ii) => {
            const iEl = document.createElement('div'); iEl.className = 'ln-itm' + (openN[it.id] ? ' open' : '');
            iEl.appendChild(rowEl({
                type: 'item', node: it, cls: 'ln-i-head', sel: cur && cur.type === 'item' && cur.id === it.id,
                label: it.text, num: gNum + '-' + (ii + 1), count: it.subs.length, link: it.link, openNew: it.openNew, locked: gLocked,
                onToggle: () => toggleN(it.id), onSelect: () => select('item', it.id)
            }));
            const ci = document.createElement('div'); ci.className = 'ln-children-i';
            it.subs.forEach((s, si) => {
                ci.appendChild(rowEl({
                    type: 'sub', node: s, cls: 'ln-s-head', sel: cur && cur.type === 'sub' && cur.id === s.id,
                    label: subName(s), num: gNum + '-' + (ii + 1) + '-' + (si + 1), leaf: true, link: s.link, openNew: s.openNew, locked: gLocked,
                    onSelect: () => select('sub', s.id)
                }));
            });
            iEl.appendChild(ci); cg.appendChild(iEl);
        });
        gEl.appendChild(cg);
        return gEl;
    };
    // 2026-12 교수님 지시: 주간보고·공통업무·논문/특허 관리(운영 중심)만 늘 보이게 하고,
    // 번호 90 이상인 참고관리용 메뉴는 '실적 · 참고 관리' 한 묶음 안에 접어 둔다 (실적평가를 맨 위, 그 아래 Projects·기타관리).
    // 화면에서만 묶을 뿐 저장된 메뉴 구조·권한·본문은 그대로다.
    const isRef = g => Number(g.num) >= 90;
    const refGroups = [];
    data.groups.forEach((g, gi) => {
        if (isRef(g)) refGroups.push([g, gi]);
        else treeEl.appendChild(groupEl(g, gi));
    });
    refGroups.sort((x, y) => (/실적/.test(y[0].name) ? 1 : 0) - (/실적/.test(x[0].name) ? 1 : 0));
    if (refGroups.length) {
        // 지금 보고 있는 항목이 묶음 안에 있으면 자동으로 펼친다
        const curGroup = cur && cur.type !== 'calendar' ? groupOfNode(cur.type, cur.id) : null;
        const holdsCur = !!curGroup && isRef(curGroup);
        const open = refOpen || holdsCur;
        const fold = document.createElement('div');
        fold.className = 'ln-fold' + (open ? ' open' : '');
        const head = document.createElement('button');
        head.type = 'button';
        head.className = 'ln-fold-head';
        head.setAttribute('aria-expanded', open ? 'true' : 'false');
        head.innerHTML = '<span class="caret">▶</span><i class="fas fa-folder' + (open ? '-open' : '') + '"></i>'
            + '<span class="label">실적 · 참고 관리</span><span class="ln-fold-names"></span>';
        head.querySelector('.ln-fold-names').textContent = open ? '' : refGroups.map(([g]) => g.name).join(' · ');
        head.onclick = () => {
            refOpen = !open;
            try { localStorage.setItem('ln-ref-open', refOpen ? '1' : '0'); } catch (e) {}
            // 접을 때 보고 있던 항목이 안에 있으면 첫 메뉴로 옮겨 접힌 상태가 유지되게
            if (!refOpen && holdsCur) { const first = data.groups.find(g => !isRef(g)); if (first) { cur = { type: 'group', id: first.id }; showBody(); } }
            render();
        };
        fold.appendChild(head);
        const box = document.createElement('div');
        box.className = 'ln-fold-body';
        refGroups.forEach(([g, gi]) => box.appendChild(groupEl(g, gi)));
        fold.appendChild(box);
        treeEl.appendChild(fold);
    }
    // 하단 고정 메뉴(캘린더) 활성 표시
    const calBtn = document.getElementById('calendarMenuBtn');
    if (calBtn) calBtn.classList.toggle('active', !!(cur && cur.type === 'calendar'));
}

function rowEl(o) {
    const row = document.createElement('div');
    row.className = 'ln-row ' + o.cls + (o.sel ? ' active' : '')
        + ((!o.leaf && o.type === 'group' && openN[o.node.id] !== false) ? ' open' : '')
        + ((!o.leaf && o.type === 'item' && openN[o.node.id]) ? ' open' : '');
    row.dataset.type = o.type; row.dataset.id = o.node.id;

    // 드래그 (이름변경 중이 아니고, 잠기지 않은 경우만)
    if (renameId !== o.node.id && !o.locked) {
        row.draggable = true;
        row.ondragstart = e => { dragSrc = { type: o.type, id: o.node.id }; row.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', o.node.id); };
        row.ondragend = () => { row.classList.remove('dragging'); clearDropMarks(); };
        row.ondragover = e => onDragOver(e, row, o.type, o.node.id);
        row.ondragleave = () => row.classList.remove('drop-before', 'drop-after', 'drop-into');
        row.ondrop = e => onDrop(e, row, o.type, o.node.id);
    }

    // caret (leaf 제외)
    if (!o.leaf) {
        const c = document.createElement('span'); c.className = 'caret'; c.textContent = '▶';
        c.onclick = e => { e.stopPropagation(); o.onToggle(); };
        row.appendChild(c);
    } else {
        const sp = document.createElement('span'); sp.className = 'caret'; sp.style.visibility = 'hidden'; sp.textContent = '•'; row.appendChild(sp);
    }
    // 번호 (1 / 1-1 / 1-1-1) — 점 대신 순서 번호
    if (o.num) { const nm = document.createElement('span'); nm.className = 'ln-num'; nm.textContent = o.num; row.appendChild(nm); }

    // 라벨 또는 이름변경 입력칸
    if (renameId === o.node.id) {
        const inp = document.createElement('input'); inp.className = 'ln-rename'; inp.value = o.label;
        inp.onclick = e => e.stopPropagation();
        inp.onkeydown = e => { if (e.key === 'Enter') commitRename(o.type, o.node.id, inp.value); if (e.key === 'Escape') { renameId = null; render(); } };
        inp.onblur = () => commitRename(o.type, o.node.id, inp.value);
        row.appendChild(inp);
        setTimeout(() => { inp.focus(); inp.select(); }, 0);
    } else {
        const lb = document.createElement('span'); lb.className = 'label';
        lb.textContent = o.label;
        if (o.link) { const ic = document.createElement('i'); ic.className = o.openNew ? 'fas fa-external-link-alt' : 'fas fa-desktop'; lb.appendChild(ic); }
        // 링크: 기본은 본문에 표시(select), openNew면 새 창/페이지 이동
        lb.onclick = () => { if (o.link && o.openNew) openLink(o.link); else o.onSelect(); };
        row.appendChild(lb);
        if (o.count !== undefined) { const cnt = document.createElement('span'); cnt.className = 'cnt'; cnt.textContent = o.count; cnt.onclick = o.onSelect; row.appendChild(cnt); }
    }

    // 잠금 메뉴(상위 계정 전용, 비소유자): 편집 ⋯메뉴 숨김. 아이콘은 메뉴 머리행에만.
    if (o.locked) {
        if (o.type === 'group') {
            const lk = document.createElement('span'); lk.className = 'ln-lock'; lk.title = '상위 계정만 편집 가능 (보기 전용)';
            lk.innerHTML = '<i class="fas fa-lock"></i>';
            row.appendChild(lk);
        }
        if (o.type !== 'group' || !canKeep()) return row;
    }
    // 소유자에게는 잠긴 메뉴 머리행에 표시 아이콘 (편집은 가능)
    if (!o.locked && o.ownerOnly && o.type === 'group' && isOwner()) {
        const lk = document.createElement('span'); lk.className = 'ln-lock owner'; lk.title = '상위 계정 전용 메뉴 (다른 관리자는 보기 전용)';
        lk.innerHTML = '<i class="fas fa-lock"></i>';
        row.appendChild(lk);
    }

    // ... 메뉴
    const kb = document.createElement('button'); kb.className = 'ln-kebab'; kb.textContent = '⋯'; kb.title = '메뉴';
    kb.onclick = e => { e.stopPropagation(); openPop(e.currentTarget, o.type, o.node.id); };
    row.appendChild(kb);
    return row;
}

// 링크 열기: 외부(http)는 새 탭, 내부 페이지는 현재 탭에서 이동
function openLink(url) {
    url = resolveLink(url);
    if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener');
    else window.location.href = url;
}

// 임베드용 주소: 외부는 그대로, 내부 페이지는 ?embed=1(네비/푸터 숨김) + _v(캐시 무력화)
function embedSrc(url) {
    url = resolveLink(url);
    if (/^https?:\/\//i.test(url)) return url;
    const sep = url.indexOf('?') >= 0 ? '&' : '?';
    const q = 'embed=1&_v=' + LN_BUILD;
    const h = url.indexOf('#');
    return h >= 0 ? url.slice(0, h) + sep + q + url.slice(h) : url + sep + q;
}

function toggleN(id) { openN[id] = (openN[id] === false) ? true : !openN[id]; if (openN[id] === undefined) openN[id] = true; render(); }
function expandAll(open) { data.groups.forEach(g => { openN[g.id] = open; g.items.forEach(it => openN[it.id] = open); }); render(); }

// ==================== 팝업(...) 메뉴 ====================
function openPop(btn, type, id) {
    const pop = document.getElementById('lnPop'); pop.innerHTML = '';
    const add = (label, fn, cls) => { const b = document.createElement('button'); if (cls) b.className = cls; b.innerHTML = label; b.onclick = () => { closePop(); fn(); }; pop.appendChild(b); };
    const sep = () => { const s = document.createElement('div'); s.className = 'sep'; pop.appendChild(s); };

    const locked = isLocked(type, id);
    if (locked && !(type === 'group' && canKeep())) return;   // 잠긴 메뉴는 편집 팝업 자체를 열지 않음
    const node = type === 'group' ? findGroup(id) : type === 'item' ? (findItem(id) || {}).it : (findSub(id) || {}).s;
    if (!node) return;

    // 상위 계정만: 메뉴 잠금/해제 토글
    if (type === 'group' && isOwner()) {
        add(node.ownerOnly ? '🔓 공동 편집으로 (잠금 해제)' : '🔒 나만 편집 (잠금)', () => {
            node.ownerOnly = !node.ownerOnly; touch(); render();
        });
        sep();
    }

    if (type === 'group' && canKeep()) {
        if (groupStored(id)) add('👁️ 글 복구', () => restoreGroup(id));
        else add('🙈 글 보관 (빈 페이지로)', () => storeGroup(id));
        if (!locked) sep();
    }
    if (locked) { placePop(pop, btn); return; }
    if (type === 'group') add('➕ 서브탭 추가', () => addChild('group', id));
    if (type === 'item') add('➕ 세부 추가', () => addChild('item', id));
    add('✏️ 이름 바꾸기', () => startRename(id));
    if (type === 'group') {
        add(node.num ? '🔢 번호 바꾸기 (' + node.num + ')' : '🔢 번호 지정', () => {
            const v = prompt('이 메뉴의 번호를 입력하세요.\n(예: 90 · 비우면 순서대로 자동 번호)', node.num || '');
            if (v === null) return;
            node.num = v.trim().slice(0, 6); touch(); render();
        });
    }
    if (type !== 'group') {
        add(node.link ? '🔗 링크 수정' : '🔗 링크 지정', () => setLink(type, id));
        if (node.link) {
            add(node.openNew ? '🖥️ 본문에 표시로 전환' : '↗️ 새 창으로 열기로 전환', () => {
                node.openNew = !node.openNew; touch(); render(); if (cur && cur.id === id) showBody();
            });
            add('⛓️ 링크 해제', () => { node.link = ''; node.openNew = false; touch(); render(); if (cur && cur.id === id) showBody(); });
        }
    }
    sep();
    add('🗑️ 삭제', () => del(type, id), 'danger');
    placePop(pop, btn);
}
function placePop(pop, btn) {
    const r = btn.getBoundingClientRect();
    pop.style.display = 'block';
    let left = r.right - 4, top = r.bottom + 4;
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    if (left + pw > window.innerWidth - 8) left = r.left - pw + 22;
    if (top + ph > window.innerHeight - 8) top = r.top - ph - 4;
    pop.style.left = Math.max(8, left) + 'px'; pop.style.top = Math.max(8, top) + 'px';
}
function closePop() { document.getElementById('lnPop').style.display = 'none'; }

// 링크 지정: 외부 URL 또는 내부 페이지(예: members.html)
function setLink(type, id) {
    const node = type === 'item' ? findItem(id).it : findSub(id).s;
    const v = prompt('연결할 주소를 입력하세요.\n(외부: https://... / 내부 페이지: members.html 등, 비우면 해제)', node.link || '');
    if (v === null) return;
    node.link = v.trim();
    touch(); render();
    if (cur && cur.id === id) showBody();
}

// ==================== 편집 동작 ====================
function addGroup() {
    const g = { id: newId('g'), name: '새 메뉴', color: LN_COLORS[data.groups.length % LN_COLORS.length], items: [], body: '' };
    data.groups.push(g); openN[g.id] = true; touch(); startRename(g.id); render();
}
function addChild(type, id) {
    if (type === 'group') {
        const g = findGroup(id);
        const it = { id: newId('i'), text: '새 서브탭', body: '', link: '', subs: [] };
        g.items.push(it); openN[g.id] = true; openN[it.id] = true; touch(); startRename(it.id); render();
    } else {
        const r = findItem(id);
        const s = { id: newId('s'), name: '새 세부', text: '', link: '' };
        r.it.subs.push(s); openN[r.it.id] = true; touch(); startRename(s.id); render();
    }
}
function startRename(id) { renameId = id; render(); }
function commitRename(type, id, val) {
    val = (val || '').trim(); renameId = null;
    if (val) {
        if (type === 'group') findGroup(id).name = val;
        else if (type === 'item') findItem(id).it.text = val;
        else findSub(id).s.name = val;
        touch();
    }
    render();
    if (cur && cur.id === id) showBody();
}
function del(type, id) {
    const kind = type === 'group' ? '메뉴' : type === 'item' ? '서브탭' : '세부';
    if (!confirm('이 ' + kind + '을(를) 삭제할까요? 하위 내용과 본문도 함께 삭제됩니다.')) return;
    const gone = subtreeIds(type, id);   // 삭제 전에 하위 id 수집 (bodies 정리용)
    if (type === 'group') data.groups = data.groups.filter(g => g.id !== id);
    else if (type === 'item') { const r = findItem(id); r.g.items = r.g.items.filter(x => x.id !== id); }
    else { const r = findSub(id); r.it.subs = r.it.subs.filter(x => x.id !== id); }
    // 삭제된 노드들의 본문(bodies/{id})도 제거해 잔여 데이터가 남지 않게
    // 보관 중인 글의 원본은 남긴다 (복구 때 항목째 되살림)
    gone.forEach(bid => { pendingBodies.delete(bid); if (hiddenIds[bid]) return; database.ref(LN_PATH + '/bodies/' + bid).remove().catch(() => {}); });
    if (cur && cur.id === id) { cur = null; showBody(); }
    touch(); render();
}

// ==================== 드래그 순서변경 ====================
function clearDropMarks() { document.querySelectorAll('.ln-row.drop-before,.ln-row.drop-after,.ln-row.drop-into').forEach(r => r.classList.remove('drop-before', 'drop-after', 'drop-into')); }
function locate(type, id) {
    if (type === 'group') { const arr = data.groups; const i = arr.findIndex(x => x.id === id); return i < 0 ? null : { arr, idx: i, node: arr[i] }; }
    if (type === 'item') { const r = findItem(id); if (!r) return null; const arr = r.g.items; return { arr, idx: arr.indexOf(r.it), node: r.it }; }
    const r = findSub(id); if (!r) return null; const arr = r.it.subs; return { arr, idx: arr.indexOf(r.s), node: r.s };
}
function dropKind(dragType, rowType) {
    if (dragType === rowType) return 'reorder';
    if (dragType === 'item' && rowType === 'group') return 'into';   // 서브탭을 다른 메뉴로
    if (dragType === 'sub' && rowType === 'item') return 'into';     // 세부를 다른 서브탭으로
    return null;
}
function onDragOver(e, row, rowType, rowId) {
    if (!dragSrc) return;
    const kind = dropKind(dragSrc.type, rowType);
    if (!kind) return;
    if (dragSrc.type === rowType && dragSrc.id === rowId) return;   // 자기 자신
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    row.classList.remove('drop-before', 'drop-after', 'drop-into');
    if (kind === 'into') row.classList.add('drop-into');
    else { const r = row.getBoundingClientRect(); row.classList.add(e.clientY > r.top + r.height / 2 ? 'drop-after' : 'drop-before'); }
}
function onDrop(e, row, rowType, rowId) {
    if (!dragSrc) return;
    const kind = dropKind(dragSrc.type, rowType); if (!kind) { clearDropMarks(); return; }
    e.preventDefault(); e.stopPropagation();
    const after = row.classList.contains('drop-after');
    clearDropMarks();
    const src = locate(dragSrc.type, dragSrc.id); if (!src) { dragSrc = null; return; }
    const node = src.node;
    if (kind === 'into') {
        let destArr;
        if (rowType === 'group') { const g = findGroup(rowId); if (!g) return; destArr = g.items; openN[g.id] = true; }
        else { const r = findItem(rowId); if (!r) return; destArr = r.it.subs; openN[r.it.id] = true; }
        if (destArr === src.arr) { dragSrc = null; return; }   // 같은 부모면 무시
        src.arr.splice(src.idx, 1);
        destArr.push(node);
    } else {
        src.arr.splice(src.idx, 1);
        const tgt = locate(rowType, rowId); if (!tgt) { src.arr.splice(src.idx, 0, node); dragSrc = null; return; }
        tgt.arr.splice(tgt.idx + (after ? 1 : 0), 0, node);
    }
    dragSrc = null; touch(); render();
}

// ==================== 본문 (텍스트 편집창) ====================
function select(type, id) { cur = { type, id }; showBody(); render(); }

function bodyOf() {
    if (!cur || cur.type === 'calendar') return null;
    if (cur.type === 'group') { const g = findGroup(cur.id); return g && { crumb: '', title: g.name, link: '', openNew: false, val: g.body || '', set: v => g.body = v }; }
    if (cur.type === 'item') { const r = findItem(cur.id); return r && { crumb: r.g.name, title: r.it.text, link: r.it.link, openNew: r.it.openNew, val: r.it.body || '', set: v => r.it.body = v }; }
    const r = findSub(cur.id); return r && { crumb: r.g.name + ' › ' + r.it.text, title: subName(r.s), link: r.s.link, openNew: r.s.openNew, val: r.s.text || '', set: v => r.s.text = v };
}

// ===== 글자 크기 =====
// 크기는 작게(12px) / 중간(기본) / 크게(20px) 3단계.
// ⚠ execCommand('fontSize') 는 절대 쓰지 말 것: 브라우저가 마킹을 어느 태그에 얹을지
//   (새 span / 기존 <b> / <font> …) 예측이 안 돼 서식 조합에 따라 되다 안 되다 했고,
//   커서만 있을 때는 '다음 입력 스타일'(48px)이 새는 버그까지 있었다.
//   지금은 선택 경계를 쪼개고 텍스트 노드마다 전용 span 에 직접 style 을 넣는다 —
//   어떤 서식(굵게·색·옛 <font size>·중첩)에서도 항상 같은 결과가 나온다.
const LN_SIZE_SMALL = 12, LN_SIZE_LARGE = 20;
// 옛 execCommand 시절 <font size="1~7"> 이 실제로 그려지던 px (크기 판정용)
const LN_LEGACY_PX = { 1: 10, 2: 13, 3: 16, 4: 18, 5: 24, 6: 32, 7: 48 };

// 이 텍스트 노드 위(편집창까지)에 크기 지정이 걸린 조상이 있는가
function hasSizedAncestor(node, ed) {
    for (let x = node.parentNode; x && x !== ed; x = x.parentNode) {
        if (x.style && x.style.fontSize) return true;
        if (x.tagName === 'FONT' && x.getAttribute('size')) return true;
    }
    return false;
}

// 선택 영역의 텍스트에 크기를 지정한다. px=null 이면 중간(=크기 지정 제거).
function applySizeToSelection(px) {
    const ed = document.getElementById('lnEditor');
    const sel = window.getSelection();
    if (!ed || !sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    if (range.collapsed || !ed.contains(range.commonAncestorContainer)) return;

    // 1) 선택 경계가 글자 중간이면 그 자리에서 텍스트 노드를 쪼갠다 (선택 밖 글자 보호)
    if (range.startContainer.nodeType === 3 && range.startOffset > 0) {
        range.setStart(range.startContainer.splitText(range.startOffset), 0);
    }
    if (range.endContainer.nodeType === 3 && range.endOffset < range.endContainer.data.length) {
        range.endContainer.splitText(range.endOffset);
    }

    // 2) 선택에 완전히 들어온 텍스트 노드 수집 (공백뿐인 노드는 제외)
    const texts = [];
    const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!/\S/.test(n.data)) continue;
        const nr = document.createRange();
        nr.setStart(n, 0); nr.setEnd(n, n.data.length);
        if (range.compareBoundaryPoints(Range.START_TO_START, nr) <= 0 &&
            range.compareBoundaryPoints(Range.END_TO_END, nr) >= 0) texts.push(n);
    }
    if (!texts.length) return;

    // 3) 텍스트 노드마다 전용 span 을 확보해 크기를 직접 지정
    const wraps = texts.map(t => {
        const el = t.parentNode;
        let span;
        if (el !== ed && el.childNodes.length === 1 && (el.tagName === 'SPAN' || el.tagName === 'FONT')) {
            span = el;                      // 이미 단독으로 감싸고 있으면 재사용
            span.removeAttribute('size');   // 옛 <font size> 제거 (color 등은 보존)
        } else {
            span = document.createElement('span');   // <b>/<div> 등은 안 건드리고 안에 새 span
            el.insertBefore(span, t);
            span.appendChild(t);
        }
        if (px) {
            span.style.fontSize = px + 'px';   // 명시 px 은 조상 크기를 항상 이긴다
        } else {
            // 중간: 크기 지정을 걷어낸다. 조상(부분 선택으로 쪼개지 못한 바깥 태그)에 크기가
            // 남아 있으면 물려받아 버리므로, 그때만 이 기기의 기본 크기를 명시한다.
            span.style.fontSize = hasSizedAncestor(span, ed) ? edFontSize() + 'px' : '';
            if (!span.getAttribute('style')) span.removeAttribute('style');
        }
        return span;
    });

    // 4) 선택 복원 — 연달아 다른 크기를 골라볼 수 있게
    const nr = document.createRange();
    nr.setStartBefore(wraps[0]);
    nr.setEndAfter(wraps[wraps.length - 1]);
    sel.removeAllRanges(); sel.addRange(nr);
}

// ===== 커서 전용 경로 (선택 없이 크기를 고른 경우) =====
// "크기 고르고 이어서 타이핑" 이 그 크기로 써지도록, 폭 0짜리 보이지 않는 공백(U+200B)을
// 크기 span 으로 넣고 커서를 그 안에 둔다. 공백 자체는 저장할 때 걸러낸다(cleanHtml).
function caretSpanWithSize(px) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    const s = document.createElement('span');
    s.style.fontSize = px + 'px';
    s.appendChild(document.createTextNode('\u200B'));
    r.insertNode(s);
    const nr = document.createRange();
    nr.setStart(s.firstChild, 1); nr.collapse(true);
    sel.removeAllRanges(); sel.addRange(nr);
}
// 커서가 크기 지정 글자 안에 있을 때 '기본'을 고르면: 그 span 을 커서 자리에서 둘로 쪼개고
// 사이에 폭 0 공백을 둬서, 이어서 타이핑하는 글자가 기본 크기(A±)로 써지게 한다.
function caretEscapeSize(ed) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    let node = r.startContainer.nodeType === 3 ? r.startContainer.parentNode : r.startContainer;
    let top = null;   // 크기가 걸린 가장 바깥 조상
    for (let x = node; x && x !== ed; x = x.parentNode) {
        if ((x.style && x.style.fontSize) || (x.tagName === 'FONT' && x.getAttribute('size'))) top = x;
    }
    if (!top) return;   // 이미 기본 크기 위치
    const after = r.cloneRange();
    after.setEndAfter(top);
    const tail = after.extractContents();   // 커서 뒤쪽 절반 (top 의 복제로 감싸져 나옴)
    const zw = document.createTextNode('\u200B');
    top.parentNode.insertBefore(zw, top.nextSibling);
    if ((tail.textContent || '').length) top.parentNode.insertBefore(tail, zw.nextSibling);
    if (!(top.textContent || '').length) top.parentNode.removeChild(top);   // 앞쪽 절반이 비면 정리
    const nr = document.createRange();
    nr.setStart(zw, 1); nr.collapse(true);
    sel.removeAllRanges(); sel.addRange(nr);
}

// 저장용 HTML 정리 — 커서 유지용 폭 0 공백과 그로 인해 빈 span 을 걷어낸다 (화면 DOM 은 안 건드림)
function cleanHtml(h) {
    return String(h == null ? '' : h)
        .replace(/\u200B/g, '')
        .replace(/<span[^>]*>\s*<\/span>/g, '');
}
// 커서 위치 글자의 크기를 크기 버튼(작게/중간/크게)의 눌림 표시로 반영
// 어떤 px 로 저장돼 있든(옛 <font size>·붙여넣은 글 포함) 가장 가까운 3단계로 보여준다.
function syncFontSel() {
    const ed = document.getElementById('lnEditor');
    const btns = document.querySelectorAll('.ln-tb.size-btn');
    const sel = window.getSelection();
    if (!ed || !btns.length || !sel || !sel.rangeCount) return;
    let n = sel.anchorNode;
    if (!n || !ed.contains(n)) return;
    // 기준점이 요소(전체 선택 등)면 그 지점의 첫 텍스트까지 내려가 실제 글자를 본다
    if (n.nodeType === 1 && n.childNodes.length) n = n.childNodes[Math.min(sel.anchorOffset, n.childNodes.length - 1)];
    while (n && n.nodeType === 1 && n.firstChild) n = n.firstChild;
    if (n && n.nodeType === 3) n = n.parentNode;
    if (!n || !ed.contains(n)) return;

    let px = 0;
    for (let x = n; x && x !== ed; x = x.parentNode) {
        if (x.style && x.style.fontSize) { px = Math.round(parseFloat(x.style.fontSize)) || 0; break; }
        if (x.tagName === 'FONT' && x.getAttribute('size')) { px = LN_LEGACY_PX[x.getAttribute('size')] || 0; break; }
    }
    const val = !px ? '' : (px <= 13 ? String(LN_SIZE_SMALL) : (px >= 18 ? String(LN_SIZE_LARGE) : ''));
    btns.forEach(b => b.classList.toggle('on', b.dataset.size === val));
}

// 편집창 기본 글자 크기 — 크기를 따로 지정하지 않은 글자에만 적용 (기기별 저장)
function edFontSize() { const v = Number(localStorage.getItem('ln_edfs')); return (v >= 12 && v <= 24) ? v : 15; }
function setEdFontSize(px) {
    px = Math.min(24, Math.max(12, px));
    try { localStorage.setItem('ln_edfs', String(px)); } catch (e) {}
    const ed = document.getElementById('lnEditor');
    if (ed) ed.style.fontSize = px + 'px';
    const lb = document.getElementById('edFsLbl');
    if (lb) lb.textContent = px + 'px';
}

// ===== 링크 임베드 화면 맞춤 =====
// 임베드 안쪽 스크롤이 끝에 닿으면 바깥 페이지로 이어져(체이닝) 화면이 오르내리던 문제:
// 임베드를 보는 동안은 바깥 페이지 스크롤을 아예 잠그고(ln-embed-lock: 상단바/푸터 숨김 + overflow hidden),
// 임베드 높이를 화면에 남은 공간에 딱 맞춰 모든 스크롤이 임베드 "안에서만" 일어나게 한다.
// (전체화면 fs 모드는 CSS 100vh !important 가 우선. 잠금 해제는 showBody 시작부에서)
function fitEmbed(snap) {
    const wrap = document.getElementById('lnEmbedWrap');
    const ifr = document.getElementById('lnEmbed');
    if (!wrap || !ifr || wrap.classList.contains('fs')) return;
    if (snap) {
        document.body.classList.add('ln-embed-lock');
        window.scrollTo(0, 0);
    }
    const top = wrap.getBoundingClientRect().top;
    ifr.style.height = Math.max(320, window.innerHeight - top - 10) + 'px';
}
window.addEventListener('resize', () => fitEmbed(false));

// 임베드(iframe)만 다시 불러오기 — 바깥 labnote 페이지는 새로고침하지 않는다.
// 같은 출처(내부 페이지)면 iframe 안에서 reload(현재 보던 주소 유지), 외부 사이트는 보안상 접근이 안 되므로 src 재지정으로 처음 주소를 다시 로드.
function reloadEmbed(link) {
    const ifr = document.getElementById('lnEmbed');
    if (!ifr) return;
    try { ifr.contentWindow.location.reload(); return; } catch (e) { /* cross-origin */ }
    ifr.src = embedSrc(link);
}

function showBody() {
    if (!bodyEl) return;
    // 임베드 전체 폭 상태 초기화 (텍스트/캘린더로 가면 원래 폭 복귀)
    const app = document.getElementById('lnApp');
    if (app) app.classList.remove('ln-embed-full');
    document.body.classList.remove('ln-embed-body');
    document.body.classList.remove('ln-embed-lock');   // 임베드 스크롤 잠금 해제 (상단바/푸터 복귀)
    if (cur && cur.type === 'calendar') { renderCalendar(); return; }
    const b = bodyOf();
    if (!b) { bodyEl.innerHTML = '<div class="ln-placeholder">왼쪽 메뉴에서 항목을 선택하세요.</div>'; return; }

    // 링크 항목: 기본은 본문에 iframe 임베드(브라우저 전체 폭), openNew면 바로가기 카드('열기' 버튼)
    if (b.link && !b.openNew) {
        if (app) app.classList.add('ln-embed-full');   // 메뉴 유지 + 전체 폭
        document.body.classList.add('ln-embed-body');
        bodyEl.innerHTML =
            '<div class="ln-title ln-title-row"><span>' + esc(b.title) + '</span>' +
            '<button class="wl-btn" id="lnReload" title="바깥 페이지는 그대로 두고 이 화면(임베드)만 다시 불러오기"><i class="fas fa-sync-alt"></i> 새로고침</button>' +
            '<button class="wl-btn" id="lnFs" title="브라우저 전체 화면으로 크게 보기"><i class="fas fa-expand"></i> 전체화면</button>' +
            '<button class="wl-btn" id="lnNewTab" title="새 탭으로 열기"><i class="fas fa-external-link-alt"></i> 새 탭</button></div>' +
            '<div class="ln-embed-note">화면이 비어 있으면(외부 사이트 보안 정책) <a href="#" id="lnNote">새 탭으로 열기</a>를 눌러주세요.</div>' +
            '<div class="ln-embed-wrap" id="lnEmbedWrap">' +
            '  <button class="wl-btn ln-fs-reload" id="lnFsReload" title="이 화면만 새로고침"><i class="fas fa-sync-alt"></i> 새로고침</button>' +
            '  <button class="wl-btn ln-fs-close" id="lnFsClose" title="전체화면 닫기"><i class="fas fa-compress"></i> 닫기</button>' +
            '  <iframe class="ln-embed" id="lnEmbed" src="' + esc(embedSrc(b.link)) + '" referrerpolicy="no-referrer-when-downgrade"></iframe>' +
            '</div>';
        const wrap = document.getElementById('lnEmbedWrap');
        document.getElementById('lnFs').onclick = () => wrap.classList.add('fs');
        document.getElementById('lnFsClose').onclick = () => { wrap.classList.remove('fs'); fitEmbed(true); };
        document.getElementById('lnReload').onclick = () => reloadEmbed(b.link);
        document.getElementById('lnFsReload').onclick = () => reloadEmbed(b.link);
        document.getElementById('lnNewTab').onclick = () => openLink(b.link);
        document.getElementById('lnNote').onclick = e => { e.preventDefault(); openLink(b.link); };
        requestAnimationFrame(() => fitEmbed(true));   // 제목을 네비 아래로 올리고 임베드를 남은 화면에 딱 맞춤
        return;
    }
    if (b.link) {
        bodyEl.innerHTML =
            (b.crumb ? '<div class="ln-crumb">' + esc(b.crumb) + '</div>' : '') +
            '<div class="ln-title">' + esc(b.title) + '</div>' +
            '<div class="ln-linkbox"><i class="fas fa-external-link-alt"></i> 이 항목은 바로가기 링크입니다.' +
            '<br><a href="#" id="lnLinkGo">열기</a>' +
            '<span class="url">' + esc(b.link) + '</span></div>';
        document.getElementById('lnLinkGo').onclick = e => { e.preventDefault(); openLink(b.link); };
        return;
    }

    // 잠긴 메뉴(상위 계정 전용, 비소유자): 보기 전용 — 툴바/입력 없이 내용만 표시
    if (cur && isLocked(cur.type, cur.id)) {
        bodyEl.innerHTML =
            (b.crumb ? '<div class="ln-crumb">' + esc(b.crumb) + '</div>' : '') +
            '<div class="ln-title">' + esc(b.title) + ' <span class="ln-ro-badge"><i class="fas fa-lock"></i> 보기 전용</span></div>' +
            '<div class="ln-readonly">' + (b.val || '<span class="ln-ro-empty">내용 없음</span>') + '</div>';
        return;
    }

    bodyEl.innerHTML =
        (b.crumb ? '<div class="ln-crumb">' + esc(b.crumb) + '</div>' : '') +
        '<div class="ln-title ln-title-row"><span>' + esc(b.title) + '</span>' +
        '  <span class="wl-savestat" id="bodySaveStat"></span>' +
        '  <button class="wl-btn primary" id="lnSaveOne" title="이 항목 내용만 저장 (다른 사람 작업과 충돌 없이)"><i class="fas fa-save"></i> 저장</button></div>' +
        '<div class="ln-toolbar">' +
        '  <button class="ln-tb date-btn" title="맨 위에 오늘 날짜 머리글 추가 (최근 날짜가 위로)" data-cmd="date">📅 오늘 날짜</button>' +
        '  <span class="ln-sep"></span>' +
        '  <button class="ln-tb" title="굵게" data-cmd="bold"><b>B</b></button>' +
        '  <button class="ln-tb" title="밑줄" data-cmd="underline"><u>U</u></button>' +
        '  <button class="ln-tb" title="취소선" data-cmd="strikeThrough"><s>S</s></button>' +
        '  <span class="ln-sep"></span>' +
        '  <span class="ln-lbl">크기</span>' +
        '  <button class="ln-tb size-btn" data-size="' + LN_SIZE_SMALL + '" title="선택한 글자를 작게 (12px)"><span style="font-size:11px">가</span></button>' +
        '  <button class="ln-tb size-btn" data-size="" title="선택한 글자를 중간(기본 크기)으로">가</button>' +
        '  <button class="ln-tb size-btn" data-size="' + LN_SIZE_LARGE + '" title="선택한 글자를 크게 (20px)"><span style="font-size:16px">가</span></button>' +
        '  <span class="ln-sep"></span>' +
        '  <span class="ln-lbl">글자</span>' +
        '  <button class="ln-tb swatch" style="background:#1f2328" title="검정" data-color="#1f2328">.</button>' +
        '  <button class="ln-tb swatch" style="background:#2563eb" title="파랑" data-color="#2563eb">.</button>' +
        '  <button class="ln-tb swatch" style="background:#dc2626" title="빨강" data-color="#dc2626">.</button>' +
        '  <span class="ln-sep"></span>' +
        '  <span class="ln-lbl">배경</span>' +
        '  <button class="ln-tb swatch" style="background:#fef08a" title="노랑" data-bg="#fef08a">.</button>' +
        '  <button class="ln-tb swatch" style="background:#d9f99d" title="연두" data-bg="#d9f99d">.</button>' +
        '  <button class="ln-tb swatch" style="background:#ffffff;border-color:#cbd5e1" title="지움(흰색)" data-bg="#ffffff">.</button>' +
        '  <span class="ln-sep"></span>' +
        '  <button class="ln-tb" title="서식 지우기" data-cmd="removeFormat">서식↺</button>' +
        '  <span class="wl-spacer"></span>' +
        '  <span class="ln-lbl">기본 크기</span>' +
        '  <button class="ln-tb" title="크기를 따로 지정하지 않은 글자의 기본 크기를 줄입니다 (이 기기에서만, 내용은 안 바뀜)" data-cmd="zoomOut">A−</button>' +
        '  <span class="ln-lbl" id="edFsLbl"></span>' +
        '  <button class="ln-tb" title="크기를 따로 지정하지 않은 글자의 기본 크기를 키웁니다 (이 기기에서만, 내용은 안 바뀜)" data-cmd="zoomIn">A＋</button>' +
        '</div>' +
        '<div class="ln-editor" id="lnEditor" contenteditable="true" spellcheck="false" data-ph="내용을 자유롭게 기재하세요. (서식·글자크기는 붙여넣기 시에도 유지됩니다)"></div>';

    const ed = document.getElementById('lnEditor');
    ed.innerHTML = b.val || '';
    ed.style.fontSize = edFontSize() + 'px';
    setEdFontSize(edFontSize());
    ed.oninput = () => { b.set(cleanHtml(ed.innerHTML)); touchBody(cur && cur.id); if (cur && cur.type === 'sub') refreshLabel(); };

    // 이 항목만 저장 (해당 노드의 본문 경로만 기록 — 다른 사람이 편집 중인 서브탭과 충돌 없음)
    const saveOne = document.getElementById('lnSaveOne');
    if (saveOne) saveOne.onclick = async () => {
        if (!currentUser || !cur || !cur.id) return;
        b.set(cleanHtml(ed.innerHTML));
        pendingBodies.add(cur.id);
        clearTimeout(saveTimer);
        const stat = document.getElementById('bodySaveStat');
        if (stat) stat.textContent = '저장 중...';
        await flushSave();
        if (stat) stat.textContent = pendingBodies.has(cur.id) ? '저장 실패' : '저장됨 ' + hhmm(new Date());
        if (!pendingBodies.has(cur.id)) lnAlert('저장되었습니다.', 'success');
    };

    // 툴바 동작
    bodyEl.querySelector('.ln-toolbar').addEventListener('mousedown', e => {
        if (e.target.closest('.ln-tb')) e.preventDefault();   // 에디터 선택영역 유지
    });
    bodyEl.querySelector('.ln-toolbar').addEventListener('click', e => {
        const btn = e.target.closest('.ln-tb'); if (!btn) return;
        const cmd = btn.dataset.cmd;
        if (cmd === 'date') return insertDateHeading();
        if (cmd === 'zoomIn') return setEdFontSize(edFontSize() + 1);
        if (cmd === 'zoomOut') return setEdFontSize(edFontSize() - 1);
        ed.focus();
        // 크기 버튼(작게/중간/크게) — 드롭다운은 같은 값을 다시 고르면 change 가 안 떠서
        // '뭐는 되고 뭐는 안 되는' 증상이 났다. 버튼은 몇 번을 눌러도 항상 적용된다.
        // (툴바 mousedown 의 preventDefault 덕에 누르는 순간 편집창 선택도 안 풀린다)
        if (btn.dataset.size !== undefined) {
            const v = btn.dataset.size;
            const sel = window.getSelection();
            const inEd = sel && sel.rangeCount && ed.contains(sel.getRangeAt(0).commonAncestorContainer);
            if (!inEd) {   // 커서가 편집창 밖이면 끝으로
                const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false);
                sel.removeAllRanges(); sel.addRange(r);
            }
            if (sel.getRangeAt(0).collapsed) {
                // 선택 없이 커서만: "고른 크기로 이어서 쓰기"
                if (v) caretSpanWithSize(Number(v)); else caretEscapeSize(ed);
            } else {
                applySizeToSelection(v ? Number(v) : null);
            }
            rtSync();          // 직접 DOM 을 고쳤으므로 input 이벤트가 안 뜬다 → 수동 저장 예약
            syncFontSel();
            return;
        }
        if (btn.dataset.color) { document.execCommand('styleWithCSS', false, true); document.execCommand('foreColor', false, btn.dataset.color); }
        else if (btn.dataset.bg) { document.execCommand('styleWithCSS', false, true); if (!document.execCommand('hiliteColor', false, btn.dataset.bg)) document.execCommand('backColor', false, btn.dataset.bg); }
        else if (cmd) document.execCommand(cmd, false, null);
        rtSync();
    });

    // 커서를 옮길 때마다 그 자리 글자 크기를 선택칸에 반영
    ed.addEventListener('keyup', syncFontSel);
    ed.addEventListener('mouseup', syncFontSel);
    ed.addEventListener('focus', syncFontSel);

    // 백스페이스가 커서 유지용 폭 0 공백(U+200B)에 걸려 헛도는 것 방지:
    // 커서 바로 앞이 폭 0 공백이면 먼저 지워서, 한 번에 실제 글자가 지워지게 한다.
    ed.addEventListener('keydown', e => {
        if (e.key !== 'Backspace') return;
        const s = window.getSelection();
        if (!s || !s.rangeCount || !s.getRangeAt(0).collapsed) return;
        const r = s.getRangeAt(0);
        const n = r.startContainer;
        if (n.nodeType === 3 && r.startOffset > 0 && n.data.charAt(r.startOffset - 1) === '\u200B') {
            n.deleteData(r.startOffset - 1, 1);
        }
    });
}

// 오늘 날짜 머리글을 본문 맨 위에 삽입 — 주간보고 등에서 '최근 날짜가 위로' 규칙 유지용
function insertDateHeading() {
    const ed = document.getElementById('lnEditor'); if (!ed) return;
    const n = new Date();
    const label = todayStr() + ' (' + LN_DAYS[n.getDay()] + ')';
    const hadContent = !!ed.firstChild;
    const head = document.createElement('div');
    head.innerHTML = '<b>■ ' + esc(label) + '</b>';
    const line = document.createElement('div');   // 날짜 아래 빈 줄 (여기에 커서)
    line.innerHTML = '<br>';
    ed.insertBefore(head, ed.firstChild);         // 맨 위에 날짜 머리글
    ed.insertBefore(line, head.nextSibling);      // 그 아래 빈 줄
    if (hadContent) {                             // 기존 내용이 있으면 구분 빈 줄 하나 더
        const gap = document.createElement('div'); gap.innerHTML = '<br>';
        ed.insertBefore(gap, line.nextSibling);
    }
    ed.focus();
    const sel = window.getSelection(); const rg = document.createRange();
    rg.setStart(line, 0); rg.collapse(true);
    sel.removeAllRanges(); sel.addRange(rg);
    rtSync();
}

function rtSync() {
    const ed = document.getElementById('lnEditor'); const b = bodyOf();
    if (ed && b) { b.set(cleanHtml(ed.innerHTML)); touchBody(cur && cur.id); if (cur && cur.type === 'sub') refreshLabel(); }
}

// 세부 이름이 본문 첫 줄에서 파생될 때 메뉴 라벨만 갱신 (에디터 포커스 유지)
let _lblTimer = null;
function refreshLabel() {
    clearTimeout(_lblTimer);
    _lblTimer = setTimeout(() => {
        const r = findSub(cur.id); if (!r || r.s.name) return;
        document.querySelectorAll('#lnTree .ln-row.ln-s-head.active .label').forEach(l => l.textContent = subName(r.s));
    }, 400);
}

// ==================== Lab 캘린더 ====================
function selectCalendar() {
    cur = { type: 'calendar' };
    const n = new Date();
    if (calY == null) { calY = n.getFullYear(); calM = n.getMonth(); }
    showBody(); render();
}

function calMove(d) {
    calM += d;
    if (calM < 0) { calM = 11; calY--; }
    if (calM > 11) { calM = 0; calY++; }
    renderCalendar();
}

function renderCalendar() {
    const today = todayStr();
    const first = new Date(calY, calM, 1);
    const startDow = first.getDay();
    const dim = new Date(calY, calM + 1, 0).getDate();
    const dimPrev = new Date(calY, calM, 0).getDate();

    let legend = '';
    Object.keys(LN_EV_TYPES).forEach(t => { legend += '<span class="lg"><i style="background:' + LN_EV_TYPES[t].bg + '"></i>' + t + '</span>'; });

    let html =
        '<div class="ln-cal-head">' +
        '  <button class="ln-cal-nav" id="calPrev" title="이전 달">◀</button>' +
        '  <h2>' + calY + '년 ' + (calM + 1) + '월</h2>' +
        '  <button class="ln-cal-nav" id="calNext" title="다음 달">▶</button>' +
        '  <button class="wl-btn" id="calToday" style="padding:5px 11px;font-size:12.5px;">오늘</button>' +
        '  <div class="ln-cal-legend">' + legend + '</div>' +
        '</div>' +
        '<div class="ln-cal-hint">날짜 칸을 클릭하면 일정을 추가하고(시작일~종료일 지정 가능), 일정을 클릭하면 수정/삭제할 수 있습니다.</div>' +
        '<table class="ln-cal"><thead><tr>';
    LN_DAYS.forEach((d, i) => { html += '<th class="' + (i === 0 ? 'sun' : i === 6 ? 'sat' : '') + '">' + d + '</th>'; });
    html += '</tr></thead><tbody>';

    // 시작일 순으로 정렬 (여러 날 일정은 걸치는 날마다 표시)
    const cal = (data.calendar || []).slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

    let day = 1 - startDow;
    for (let w = 0; w < 6; w++) {
        if (day > dim) break;
        html += '<tr>';
        for (let dow = 0; dow < 7; dow++, day++) {
            let y = calY, m = calM, d = day, out = false;
            if (day < 1) { out = true; m = calM - 1; if (m < 0) { m = 11; y--; } d = dimPrev + day; }
            else if (day > dim) { out = true; m = calM + 1; if (m > 11) { m = 0; y++; } d = day - dim; }
            const ds = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
            const evs = cal.filter(e => e.date <= ds && e.end >= ds);   // 이 날에 걸치는 일정
            let cell = '<span class="dnum">' + d + '</span>';
            evs.slice(0, 3).forEach(e => {
                const c = LN_EV_TYPES[e.type] || LN_EV_TYPES['기타'];
                const multi = e.date !== e.end;
                const rangeTxt = multi ? ' (' + e.date + ' ~ ' + e.end + ')' : '';
                cell += '<span class="ln-ev" data-ev="' + esc(e.id) + '" style="background:' + c.bg + ';color:' + c.fg + '" title="[' + esc(e.type) + '] ' + esc(e.title) + esc(rangeTxt) + '">' + esc(e.title) + '</span>';
            });
            // 칸에는 3개까지만. 나머지는 클릭하면 그날 전체 목록이 열린다(openDayPop)
            if (evs.length > 3) cell += '<span class="ln-ev-more" title="이 날 일정 전체 보기">+' + (evs.length - 3) + '건 더 보기</span>';
            html += '<td class="' + (out ? 'out ' : '') + (dow === 0 ? 'sun ' : dow === 6 ? 'sat ' : '') + (ds === today ? 'today' : '') + '" data-date="' + ds + '">' + cell + '</td>';
        }
        html += '</tr>';
    }
    html += '</tbody></table>';

    bodyEl.innerHTML = '<div class="ln-title"><i class="fas fa-calendar-alt" style="color:#4f46e5;margin-right:6px;"></i>Lab 캘린더</div>' + html;

    document.getElementById('calPrev').onclick = () => calMove(-1);
    document.getElementById('calNext').onclick = () => calMove(1);
    document.getElementById('calToday').onclick = () => { const n = new Date(); calY = n.getFullYear(); calM = n.getMonth(); renderCalendar(); };
    bodyEl.querySelector('.ln-cal tbody').addEventListener('click', e => {
        // '+N건 더 보기' — 칸에 안 들어간 일정까지 그날 전체를 목록으로 (td 핸들러보다 먼저 잡아야 함)
        const more = e.target.closest('.ln-ev-more');
        if (more) {
            e.stopPropagation();
            const cell = more.closest('td[data-date]');
            if (cell) openDayPop(more, cell.dataset.date);
            return;
        }
        const chip = e.target.closest('.ln-ev');
        if (chip) { e.stopPropagation(); openEvPop(chip, 'edit', chip.dataset.ev); return; }
        const td = e.target.closest('td[data-date]');
        if (td) openEvPop(td, 'new', td.dataset.date);
    });
}

// 팝오버를 기준 요소 아래에 띄우되 화면 밖으로 안 나가게 보정
function placeEvPop(pop, anchor) {
    const r = anchor.getBoundingClientRect();
    pop.style.display = 'block';
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;

    let left = r.left;
    if (left + pw > vw - 8) left = vw - pw - 8;
    left = Math.max(8, left);

    let top = r.bottom + 6;
    if (top + ph > vh - 8) top = r.top - ph - 6;        // 아래가 좁으면 위로 뒤집기
    top = Math.max(8, Math.min(top, vh - ph - 8));      // 그래도 넘치면 화면 안으로 밀어 넣기
    if (ph > vh - 16) top = 8;                          // 팝오버가 화면보다 크면 위에 붙이고 내부 스크롤에 맡김

    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
}

// 하루치 일정 전체 목록 — 날짜 칸에 3개까지만 보이므로, 나머지를 여기서 다 본다.
// 항목을 누르면 바로 수정 팝오버로 넘어간다.
function openDayPop(anchor, ds) {
    const pop = document.getElementById('evPop');
    evPopCtx = { mode: 'day', date: ds };

    const evs = (data.calendar || [])
        .filter(e => e.date <= ds && e.end >= ds)
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    const dt = new Date(ds + 'T00:00:00');
    const label = ds + ' (' + LN_DAYS[dt.getDay()] + ')';

    pop.innerHTML =
        '<h4>' + esc(label) + ' · 일정 ' + evs.length + '건</h4>' +
        '<div class="ev-daylist">' +
        evs.map(e => {
            const c = LN_EV_TYPES[e.type] || LN_EV_TYPES['기타'];
            const multi = e.date !== e.end;
            const sub = e.type + (multi ? ' · ' + e.date + ' ~ ' + e.end : '');
            return '<button type="button" class="ev-dayitem" data-ev="' + esc(e.id) + '">' +
                   '<span class="ev-dot" style="background:' + c.bg + '"></span>' +
                   '<span class="ev-daytxt"><b>' + esc(e.title) + '</b>' +
                   '<span class="ev-daysub">' + esc(sub) + '</span></span></button>';
        }).join('') +
        '</div>' +
        '<div class="ev-actions">' +
        '  <span class="wl-spacer"></span>' +
        '  <button class="wl-btn" id="evCancelBtn">닫기</button>' +
        '  <button class="wl-btn primary" id="evAddBtn"><i class="fas fa-plus"></i> 추가</button>' +
        '</div>';

    placeEvPop(pop, anchor);
    document.getElementById('evCancelBtn').onclick = closeEvPop;
    // ⚠ stopPropagation 필수: 여기서 openEvPop 이 팝오버 내용을 통째로 갈아끼우면
    //   눌린 버튼이 DOM 에서 떨어져 나가고, 계속 올라간 클릭을 바깥 클릭 감지가
    //   '팝오버 밖을 눌렀다'고 판단해 방금 연 창을 그대로 닫아버린다.
    document.getElementById('evAddBtn').onclick = e => { e.stopPropagation(); openEvPop(anchor, 'new', ds); };
    pop.querySelectorAll('.ev-dayitem').forEach(b => {
        b.onclick = e => { e.stopPropagation(); openEvPop(anchor, 'edit', b.dataset.ev); };
    });
}

// 일정 추가/수정 팝오버
function openEvPop(anchor, mode, key) {
    const pop = document.getElementById('evPop');
    evPopCtx = { mode, id: mode === 'edit' ? key : null };
    const ev = mode === 'edit' ? data.calendar.find(x => x.id === key) : null;
    if (mode === 'edit' && !ev) return;
    const date = mode === 'edit' ? ev.date : key;
    const end = mode === 'edit' ? (ev.end || ev.date) : key;

    let typeOpts = '';
    Object.keys(LN_EV_TYPES).forEach(t => { typeOpts += '<option value="' + t + '"' + ((ev ? ev.type : '기타') === t ? ' selected' : '') + '>' + t + '</option>'; });

    pop.innerHTML =
        '<h4>' + (mode === 'edit' ? '일정 수정' : '일정 추가') + '</h4>' +
        '<input type="text" id="evTitle" placeholder="일정 내용 (예: 홍길동 휴가)" value="' + esc(ev ? ev.title : '') + '">' +
        '<label class="ev-lbl">시작일</label>' +
        '<input type="date" id="evDate" value="' + esc(date) + '">' +
        '<label class="ev-lbl">종료일 <span>(하루면 시작일과 같게)</span></label>' +
        '<input type="date" id="evEnd" value="' + esc(end) + '">' +
        '<select id="evType">' + typeOpts + '</select>' +
        '<div class="ev-actions">' +
        (mode === 'edit' ? '<button class="wl-btn ev-del" id="evDelBtn"><i class="fas fa-trash"></i></button>' : '') +
        '<span class="wl-spacer"></span>' +
        '<button class="wl-btn" id="evCancelBtn">취소</button>' +
        '<button class="wl-btn primary" id="evOkBtn">' + (mode === 'edit' ? '수정' : '추가') + '</button>' +
        '</div>';

    placeEvPop(pop, anchor);

    document.getElementById('evCancelBtn').onclick = closeEvPop;
    document.getElementById('evOkBtn').onclick = saveEvPop;
    document.getElementById('evTitle').onkeydown = e => { if (e.key === 'Enter') saveEvPop(); if (e.key === 'Escape') closeEvPop(); };
    const delBtn = document.getElementById('evDelBtn');
    if (delBtn) delBtn.onclick = () => {
        if (!confirm('이 일정을 삭제할까요?')) return;
        data.calendar = data.calendar.filter(x => x.id !== evPopCtx.id);
        closeEvPop(); touchCal(); renderCalendar();
    };
    setTimeout(() => document.getElementById('evTitle').focus(), 0);
}
function saveEvPop() {
    const title = document.getElementById('evTitle').value.trim();
    const date = document.getElementById('evDate').value;
    let end = document.getElementById('evEnd').value;
    const type = document.getElementById('evType').value;
    if (!title) { lnAlert('일정 내용을 입력하세요.', 'error'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { lnAlert('시작일을 선택하세요.', 'error'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) end = date;
    if (end < date) end = date;   // 종료일이 시작보다 앞이면 하루짜리로
    if (evPopCtx.mode === 'edit') {
        const ev = data.calendar.find(x => x.id === evPopCtx.id);
        if (ev) { ev.title = title; ev.date = date; ev.end = end; ev.type = type; }
    } else {
        data.calendar.push({ id: newId('e'), date, end, title, type });
    }
    closeEvPop(); touchCal(); renderCalendar();
}
function closeEvPop() { document.getElementById('evPop').style.display = 'none'; evPopCtx = null; }

// ==================== 백업 (내보내기 / 불러오기) ====================
function exportData() {
    const b = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = 'silab-lab노트-data_' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
}
function importData(e) {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
        try {
            const parsed = JSON.parse(ev.target.result);
            if (!confirm('현재 내용을 불러온 파일로 교체할까요? (교수님 초안 test.json 형식도 지원)')) return;
            // 교수님 초안(test.html)의 {knowledge:{groups}} 형식 호환
            data = parsed.knowledge ? { groups: parsed.knowledge.groups, calendar: (data && data.calendar) || [] } : parsed;
            normalize(); cur = null; render(); showBody();
            saveEverything();   // 전체 교체이므로 뼈대·본문·캘린더를 통째로 기록
            lnAlert('불러오기 완료!', 'success');
        } catch (err) { lnAlert('불러오기 실패: ' + err.message, 'error'); }
    };
    r.readAsText(f);
    e.target.value = '';
}

// ==================== 인증 ====================
async function loginUser(email, password) {
    try {
        return await auth.signInWithEmailAndPassword(email, password);
    } catch (error) {
        if (error.code === 'auth/user-not-found') throw new Error('등록되지 않은 계정입니다.');
        if (error.code === 'auth/wrong-password') throw new Error('비밀번호가 틀렸습니다.');
        if (error.code === 'auth/invalid-email') throw new Error('이메일 형식이 올바르지 않습니다.');
        throw error;
    }
}

function updateAuthUI() {
    const authed = !!currentUser;
    const loginBtn = document.getElementById('loginBtn');
    const logoutBtn = document.getElementById('logoutBtn');
    const userInfo = document.getElementById('userInfo');
    const userName = document.getElementById('userName');
    if (loginBtn) loginBtn.style.display = authed ? 'none' : 'flex';
    if (logoutBtn) logoutBtn.style.display = authed ? 'flex' : 'none';
    if (userInfo) userInfo.style.display = authed ? 'flex' : 'none';
    if (userName && currentUser) userName.textContent = currentUser.email;
    if (authGate) authGate.style.display = authed ? 'none' : 'flex';
    if (lnApp) lnApp.style.display = authed ? 'block' : 'none';
    if (!authed) document.body.classList.remove('ln-embed-lock');   // 로그아웃 시 스크롤 잠금 해제
}

// ==================== 초기화 ====================
document.addEventListener('DOMContentLoaded', function () {
    lnApp = document.getElementById('lnApp');
    authGate = document.getElementById('authGate');
    treeEl = document.getElementById('lnTree');
    bodyEl = document.getElementById('lnBody');

    try {
        if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
        auth = firebase.auth();
        database = firebase.database();
    } catch (err) {
        console.error('Firebase 초기화 실패', err);
        return;
    }

    auth.onAuthStateChanged(async (user) => {
        if (user && LN_ALLOWED.includes(user.uid)) {
            currentUser = user;
        } else {
            currentUser = null;
            if (user && LN_ALLOWED.indexOf(user.uid) < 0) await auth.signOut();
        }
        updateAuthUI();
        if (currentUser) {
            try { await loadData(); } catch (e) { console.error(e); setSaveStat('dirty', '로드 실패'); lnAlert('데이터 로드 실패: ' + e.message, 'error'); }
        }
    });

    // 로그인 모달
    const loginModal = document.getElementById('loginModal');
    const loginForm = document.getElementById('loginForm');
    const loginBtn = document.getElementById('loginBtn');
    const gateLoginBtn = document.getElementById('gateLoginBtn');
    const loginClose = document.getElementById('loginClose');
    const logoutBtn = document.getElementById('logoutBtn');
    loginBtn && loginBtn.addEventListener('click', () => loginModal.classList.add('open'));
    gateLoginBtn && gateLoginBtn.addEventListener('click', () => loginModal.classList.add('open'));
    loginClose && loginClose.addEventListener('click', () => loginModal.classList.remove('open'));
    loginModal && loginModal.addEventListener('click', e => { if (e.target === loginModal) loginModal.classList.remove('open'); });
    logoutBtn && logoutBtn.addEventListener('click', async () => { await auth.signOut(); lnAlert('로그아웃되었습니다.', 'success'); });
    loginForm && loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            await loginUser(document.getElementById('email').value.trim(), document.getElementById('password').value);
            loginModal.classList.remove('open');
            loginForm.reset();
            lnAlert('로그인되었습니다.', 'success');
        } catch (err) { lnAlert(err.message || '로그인 실패', 'error'); }
    });

    // 상단 바
    // 상단 전체 저장 버튼은 제거됨 — 본문은 서브탭별 [저장] 버튼, 나머지는 자동 저장(디바운스)으로 처리
    document.getElementById('expandAllBtn').addEventListener('click', () => expandAll(true));
    document.getElementById('collapseAllBtn').addEventListener('click', () => expandAll(false));
    document.getElementById('exportBtn').addEventListener('click', exportData);
    document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());
    document.getElementById('importFile').addEventListener('change', importData);
    document.getElementById('addGroupBtn').addEventListener('click', addGroup);
    document.getElementById('calendarMenuBtn').addEventListener('click', selectCalendar);

    // 팝업/팝오버 바깥 클릭 시 닫기
    document.addEventListener('click', e => {
        if (!e.target.closest('.ln-popmenu') && !e.target.classList.contains('ln-kebab')) closePop();
        if (!e.target.closest('.ln-evpop') && !e.target.closest('.ln-ev') && !e.target.closest('.ln-cal td')) closeEvPop();
    });
    window.addEventListener('resize', () => { closePop(); closeEvPop(); });

    // 저장 전에 떠나면 경고
    window.addEventListener('beforeunload', e => {
        if (dirty) { e.preventDefault(); e.returnValue = ''; }
    });
});
