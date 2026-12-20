// index.js - Firebase 기반 홈페이지 관리
// 설정값은 config.js 참조

if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
const auth     = firebase.auth();
const database = firebase.database();

// ==================== 상태 ====================
let currentUser        = null;
let isEditMode         = false;
let isDeleteMode       = false;
let currentSlideIndex  = 0;
let slideInterval      = null;
let allSlidesData      = [];
let researchCardsData  = [];
let editingCardKey     = null;
let statsAnimated      = false;
let isMutatingSlide    = false; // 슬라이드 추가/삭제/순서변경 동시 실행·더블 클릭 방지 가드
let isMutatingCard     = false; // 연구카드 추가/수정/삭제 동시 실행·더블 클릭 방지 가드
let isMutatingInquiry  = false; // 문의 전송/삭제 동시 실행·더블 클릭 방지 가드

const COLOR_MAP = {
    blue:  { gradient: 'linear-gradient(135deg, #005792 0%, #0077be 100%)', icon: 'fa-microscope' },
    red:   { gradient: 'linear-gradient(135deg, #b91c1c 0%, #dc2626 100%)', icon: 'fa-shield-alt'  },
    green: { gradient: 'linear-gradient(135deg, #166534 0%, #16a34a 100%)', icon: 'fa-chart-line'  }
};

// ==================== 인증 ====================
auth.onAuthStateChanged(user => {
    if (user && ADMIN_EMAILS.indexOf(user.email) >= 0) {
        currentUser = user;
    } else {
        currentUser  = null;
        isEditMode   = false;
        isDeleteMode = false;
        if (user) auth.signOut();
    }
    updateAuthUI();
    renderResearchCardsUI();
    updateSliderDeleteOverlay();
});

function updateAuthUI() {
    const loginBtn   = document.getElementById('loginBtn');
    const logoutBtn  = document.getElementById('logoutBtn');
    const userInfo   = document.getElementById('userInfo');
    const userName   = document.getElementById('userName');
    const adminPanel = document.getElementById('homeAdminPanel');

    if (currentUser) {
        loginBtn.style.display   = 'none';
        logoutBtn.style.display  = 'inline-flex';
        userInfo.style.display   = 'flex';
        userName.textContent     = currentUser.email;
        adminPanel.style.display = 'block';
        updateInquiryBadge();
    } else {
        loginBtn.style.display   = 'inline-flex';
        logoutBtn.style.display  = 'none';
        userInfo.style.display   = 'none';
        adminPanel.style.display = 'none';
    }
}

// ==================== HERO 슬라이더 ====================
// 슬라이드 사진 크기 (2026-11 성능): 업로드 원본(최대 6240×4160)을 그대로 받아 홈 첫 화면만 ~15MB였다.
// Cloudinary 주소에 변환을 넣어 필요한 크기만 받는다 (원본·DB 주소는 그대로). photo.js 의 cldImg 와 같은 규칙.
// 고해상도 화면에서 흐리지 않게 크기별 주소를 srcset 으로 주고 브라우저가 고른다
const CLD_SLIDE = w => `c_limit,w_${w},h_${w},q_auto:good,f_auto`;  // 홈 슬라이더
const SLIDE_W = [1280, 1920, 2560];
const CLD_SLIDE_THUMB = 'c_fill,w_160,h_104,q_auto,f_auto';     // 관리자 '슬라이드 순서' 미리보기
function cldImg(url, transform) {
    const u = String(url || '');
    const m = u.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.*)$/);
    if (!m) return u;
    if (/^[a-z]{1,3}_[^/]*\//.test(m[2]) && !/^v\d+\//.test(m[2])) return u;   // 이미 변환 있음
    return m[1] + transform + '/' + m[2];
}

// 사진 띠 첫 장면 영상 (2026-12): 활동 사진들 앞에 연구 취지(AI 위협 탐지: 관제실 벽면 지도에 공격이 들어오고 AI 가 차단하는 장면)를 보여주는 짧은 영상을 한 번 틀고 사진으로 넘어간다.
// 영상은 AI 로 만든 개념 영상(소리 없음)이라 설명줄에 그렇게 적는다. 빼려면 HERO_VIDEO 를 null 로.
// ⚠ 영상이 0번 장면이라 사진 번호는 화면 번호에서 heroVideoOffset() 만큼 밀린다 (삭제 등 allSlidesData 를 쓸 때 주의)
const HERO_VIDEO = { src: '/hero-video.mp4?v=2', poster: '/hero-video-poster.jpg?v=2', ms: 8000,
                     caption: 'AI 위협 탐지 개념 영상 (AI 생성)',
                     // 영상 위 단계 자막: 영상만으론 무슨 장면인지 안 읽혀서 얹었다. t = 그 단계가 시작되는 초
                     steps: [
                         { t: 0,   label: '공격 유입',     desc: '세계 곳곳에서 공격이 들어옵니다' },
                         { t: 1.8, label: 'AI 탐지·차단',  desc: 'AI가 공격 경로를 찾아 차단합니다' },
                         { t: 5.0, label: '정상 복구',     desc: '위협이 사라지고 관제 화면이 안정됩니다' }
                     ] };
const SLIDE_MS = 4000;
const HERO_PHOTO_CAPTION = '연구실 활동 사진';
let heroVideoOn = !!HERO_VIDEO;   // 파일을 못 불러오면 꺼서 사진만 돌린다
const heroVideoOffset = () => (heroVideoOn ? 1 : 0);
const heroReducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// 영상 위 단계 자막 (.hero-steps): 사진 띠(.hero-media)에 한 번 만들어 두고, 영상 시간에 맞춰 현재 단계만 밝힌다
function ensureHeroSteps() {
    const media = document.querySelector('.hero-media');
    if (!media || !HERO_VIDEO || !HERO_VIDEO.steps) return null;
    let box = document.getElementById('heroSteps');
    if (box) return box;
    box = document.createElement('div');
    box.id = 'heroSteps';
    box.className = 'hero-steps';
    box.hidden = true;
    const row = document.createElement('ol');
    HERO_VIDEO.steps.forEach((st, i) => {
        const li = document.createElement('li');
        const no = document.createElement('span');
        no.className = 'hs-no';
        no.textContent = String(i + 1).padStart(2, '0');
        li.appendChild(no);
        li.appendChild(document.createTextNode(st.label));
        row.appendChild(li);
    });
    const desc = document.createElement('p');
    desc.className = 'hs-desc';
    box.appendChild(row);
    box.appendChild(desc);
    media.appendChild(box);
    return box;
}

function updateHeroSteps(time) {
    const box = document.getElementById('heroSteps');
    if (!box) return;
    const steps = HERO_VIDEO.steps;
    const still = heroReducedMotion();          // 멈춘 화면이면 세 단계를 다 밝히고 설명줄은 비운다
    let cur = 0;
    steps.forEach((st, i) => { if (time >= st.t) cur = i; });
    box.querySelectorAll('li').forEach((li, i) => {
        li.classList.toggle('on', still || i === cur);
        li.classList.toggle('done', !still && i < cur);
    });
    const desc = box.querySelector('.hs-desc');
    const text = still ? '' : steps[cur].desc;
    if (desc.textContent !== text) desc.textContent = text;
}

// 다음 장면으로 넘기는 예약. 영상 장면은 영상 길이만큼, 사진은 4초 머문다
function startSlideTimer() {
    clearTimeout(slideInterval);
    const slides = document.querySelectorAll('#slider-wrapper .slide');
    if (slides.length < 2) return;
    const cur = slides[currentSlideIndex];
    const isVideo = cur && cur.tagName === 'VIDEO' && !heroReducedMotion();
    slideInterval = setTimeout(() => { nextSlide(); startSlideTimer(); }, isVideo ? HERO_VIDEO.ms : SLIDE_MS);
}

function loadAndRenderSlides() {
    const wrapper = document.getElementById('slider-wrapper');
    if (wrapper) wrapper.style.background = 'linear-gradient(135deg, #162d55, #24488c)';

    database.ref('home/slides').once('value').then(snap => {
        const dbData = snap.val();
        if (dbData) {
            allSlidesData = Object.entries(dbData)
                .map(([key, val]) => ({ key, ...val }))
                .sort((a, b) => (a.order || 0) - (b.order || 0));
        } else {
            allSlidesData = [];
        }
        renderSlider();
    });
}

function renderSlider() {
    const wrapper = document.getElementById('slider-wrapper');
    const dotsEl  = document.getElementById('slider-dots');
    if (!wrapper || !dotsEl) return;

    wrapper.innerHTML = '';
    dotsEl.innerHTML  = '';

    if (allSlidesData.length === 0 && !heroVideoOn) {
        wrapper.style.background = 'linear-gradient(135deg, #162d55, #24488c)';
        updateHeroCounter();
        return;
    }
    wrapper.style.background = '';

    const addDot = i => {
        const dot = document.createElement('span');
        dot.className     = 'dot' + (i === 0 ? ' active' : '');
        dot.dataset.index = i;
        dot.addEventListener('click', () => {
            goToSlide(i);
            startSlideTimer();
        });
        dotsEl.appendChild(dot);
    };

    const off = heroVideoOffset();
    if (off) {
        const v = document.createElement('video');
        v.className   = 'slide active';
        v.muted       = true;            // 소리 없는 영상 + 자동 재생 조건
        v.loop        = true;            // 사진이 없을 땐 혼자 반복
        v.playsInline = true;
        v.setAttribute('playsinline', '');
        v.setAttribute('muted', '');
        v.preload     = 'auto';
        v.poster      = HERO_VIDEO.poster;
        v.setAttribute('aria-label', HERO_VIDEO.caption);
        v.addEventListener('error', () => { heroVideoOn = false; renderSlider(); }, { once: true });
        v.src         = HERO_VIDEO.src;
        wrapper.appendChild(v);
        if (ensureHeroSteps()) {
            v.addEventListener('timeupdate', () => updateHeroSteps(v.currentTime));
            updateHeroSteps(0);
        }
        if (!heroReducedMotion()) v.play().catch(() => {});   // 움직임 줄이기 설정이면 첫 화면(poster)만
        addDot(0);
    }

    allSlidesData.forEach((slide, i) => {
        const img = document.createElement('img');
        img.src       = cldImg(slide.url, CLD_SLIDE(SLIDE_W[1]));
        if (img.src !== slide.url) {
            img.srcset = SLIDE_W.map(w => `${cldImg(slide.url, CLD_SLIDE(w))} ${w}w`).join(', ');
            img.sizes  = '(max-width: 900px) 100vw, 1200px';
        }
        img.decoding  = 'async';
        img.alt       = slide.alt || '';
        img.className = 'slide' + (i + off === 0 ? ' active' : '');
        wrapper.appendChild(img);
        addDot(i + off);
    });

    currentSlideIndex = 0;
    updateHeroCounter();
    startSlideTimer();
    updateSliderDeleteOverlay();
}

function goToSlide(index) {
    document.querySelectorAll('#slider-wrapper .slide').forEach((s, i) => s.classList.toggle('active', i === index));
    document.querySelectorAll('#slider-dots .dot').forEach((d, i)     => d.classList.toggle('active', i === index));
    currentSlideIndex = index;
    // 영상 장면: 들어올 때 처음부터 다시 틀고, 나가면 멈춘다
    const v = document.querySelector('#slider-wrapper video.slide');
    if (v) {
        if (v.classList.contains('active')) {
            if (!heroReducedMotion()) { try { v.currentTime = 0; } catch (e) {} v.play().catch(() => {}); }
        } else {
            v.pause();
        }
    }
    updateHeroCounter();
}

// 사진 띠의 '03 / 07' 표시 (관제 테마에서만 보임)
function updateHeroCounter() {
    const el = document.getElementById('heroCounter');
    if (!el) return;
    const total = document.querySelectorAll('#slider-wrapper .slide').length;
    const pad = n => String(n).padStart(2, '0');
    el.textContent = total ? `${pad(currentSlideIndex + 1)} / ${pad(total)}` : '';
    const cap = document.getElementById('heroCaptionText');
    const onVideo = !!(heroVideoOffset() && currentSlideIndex === 0);
    if (cap) cap.textContent = onVideo ? HERO_VIDEO.caption : HERO_PHOTO_CAPTION;
    const steps = document.getElementById('heroSteps');
    if (steps) steps.hidden = !onVideo;
}

function nextSlide() {
    const count = document.querySelectorAll('#slider-wrapper .slide').length;
    if (!count) return;
    goToSlide((currentSlideIndex + 1) % count);
}

function updateSliderDeleteOverlay() {
    const heroSection = document.getElementById('heroSection');
    if (!heroSection) return;
    let overlay = heroSection.querySelector('.slide-delete-overlay');
    if (currentUser && isDeleteMode) {
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.className = 'slide-delete-overlay';
            overlay.style.cssText = 'position:absolute;top:70px;right:16px;z-index:20;';
            overlay.innerHTML = '<button onclick="deleteCurrentSlide()" style="background:rgba(220,53,69,0.9);color:white;border:none;border-radius:6px;padding:8px 16px;cursor:pointer;font-size:13px;display:flex;align-items:center;gap:6px;"><i class=\'fas fa-trash\'></i> 현재 슬라이드 삭제</button>';
            heroSection.appendChild(overlay);
        }
    } else if (overlay) {
        overlay.remove();
    }
}

window.deleteCurrentSlide = function () {
    const photoIndex = currentSlideIndex - heroVideoOffset();   // 영상 장면만큼 밀린 번호를 되돌린다
    if (photoIndex < 0) { alert('영상 장면은 여기서 삭제할 수 없습니다. (index.js 의 HERO_VIDEO)'); return; }
    if (!allSlidesData[photoIndex]) return;
    if (!database) { alert('데이터베이스가 준비되지 않았습니다. 잠시 후 다시 시도해주세요.'); return; }
    if (!currentUser) { alert('로그인이 필요합니다.'); return; }
    const key = allSlidesData[photoIndex].key;
    if (!key) { alert('삭제할 슬라이드를 찾을 수 없습니다.'); return; }
    if (isMutatingSlide) { alert('이전 작업을 처리 중입니다. 잠시만 기다려주세요.'); return; }
    if (!confirm('현재 슬라이드를 삭제하시겠습니까?')) return;
    isMutatingSlide = true;
    database.ref('home/slides/' + key).remove().then(() => {
        allSlidesData.splice(photoIndex, 1);
        renderSlider();
    }).catch(err => alert('삭제 실패: ' + err.message))
      .finally(() => { isMutatingSlide = false; });
};

// ==================== 슬라이드 순서 변경 ====================
let reorderDragSrcIndex = null;

function openSlideReorderModal() {
    const list = document.getElementById('slideReorderList');
    list.innerHTML = '';
    allSlidesData.forEach((slide, i) => {
        const li = document.createElement('li');
        li.draggable       = true;
        li.dataset.index   = i;
        li.style.cssText   = 'display:flex;align-items:center;gap:12px;padding:10px 12px;margin-bottom:8px;border:1px solid #ddd;border-radius:8px;background:#fff;cursor:grab;user-select:none;transition:background 0.15s;';
        li.innerHTML = `
            <i class="fas fa-grip-vertical" style="color:#aaa;font-size:16px;"></i>
            <img src="${cldImg(slide.url, CLD_SLIDE_THUMB)}" alt="${slide.alt || ''}" style="width:80px;height:52px;object-fit:cover;border-radius:4px;flex-shrink:0;">
            <span style="font-size:0.9rem;color:#333;flex:1;">${slide.alt || '(설명 없음)'}</span>
            <span style="font-size:0.8rem;color:#aaa;">#${i + 1}</span>
        `;
        li.addEventListener('dragstart', e => {
            reorderDragSrcIndex = +li.dataset.index;
            e.dataTransfer.effectAllowed = 'move';
            li.style.opacity = '0.5';
        });
        li.addEventListener('dragend',  () => { li.style.opacity = '1'; });
        li.addEventListener('dragover', e => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            li.style.background = '#f0f4ff';
        });
        li.addEventListener('dragleave', () => { li.style.background = '#fff'; });
        li.addEventListener('drop', e => {
            e.preventDefault();
            li.style.background = '#fff';
            const targetIndex = +li.dataset.index;
            if (reorderDragSrcIndex === null || reorderDragSrcIndex === targetIndex) return;
            const moved = allSlidesData.splice(reorderDragSrcIndex, 1)[0];
            allSlidesData.splice(targetIndex, 0, moved);
            openSlideReorderModal();
        });
        list.appendChild(li);
    });
    document.getElementById('slideReorderModal').style.display = 'flex';
}

async function saveSlideOrder() {
    if (!database) { alert('데이터베이스가 준비되지 않았습니다. 잠시 후 다시 시도해주세요.'); return; }
    if (!currentUser) { alert('로그인이 필요합니다.'); return; }
    if (isMutatingSlide) { alert('이전 작업을 처리 중입니다. 잠시만 기다려주세요.'); return; }

    const btn = document.getElementById('slideReorderSaveBtn');
    btn.disabled    = true;
    btn.textContent = '저장 중...';
    isMutatingSlide = true;
    try {
        const updates = {};
        allSlidesData.forEach((slide, i) => {
            updates[`home/slides/${slide.key}/order`] = i;
            slide.order = i;
        });
        await database.ref().update(updates);
        renderSlider();
        document.getElementById('slideReorderModal').style.display = 'none';
    } catch (err) {
        alert('저장 실패: ' + err.message);
    } finally {
        isMutatingSlide = false;
    }
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-save"></i> 저장';
}

// ==================== 슬라이드 추가 ====================
async function addSlideSubmit(e) {
    e.preventDefault();
    const file = document.getElementById('slideFile').files[0];
    const alt  = document.getElementById('slideAlt').value.trim();
    if (!database) { alert('데이터베이스가 준비되지 않았습니다. 잠시 후 다시 시도해주세요.'); return; }
    if (!currentUser) { alert('로그인이 필요합니다.'); return; }
    if (!file) { alert('이미지를 선택해주세요.'); return; }
    if (isMutatingSlide) { alert('이전 작업을 처리 중입니다. 잠시만 기다려주세요.'); return; }

    const btn         = document.getElementById('slideAddBtn');
    const progressDiv = document.getElementById('slideUploadProgress');
    const progressBar = document.getElementById('slideProgressBar');
    btn.disabled               = true;
    progressDiv.style.display  = 'block';
    isMutatingSlide = true;
    try {
        const url = await uploadToCloudinary(file, p => { progressBar.style.width = p + '%'; });
        if (!url) {
            alert('업로드 실패');
            btn.disabled              = false;
            progressDiv.style.display = 'none';
            return;
        }

        const order  = allSlidesData.length;
        const newRef = database.ref('home/slides').push();
        await newRef.set({ url, alt, order, isLocal: false });
        allSlidesData.push({ key: newRef.key, url, alt, order, isLocal: false });
        renderSlider();

        document.getElementById('slideAddModal').style.display = 'none';
        document.getElementById('slideAddForm').reset();
        progressDiv.style.display = 'none';
        progressBar.style.width   = '0%';
        btn.disabled = false;
    } catch (err) {
        alert('저장 실패: ' + err.message);
        btn.disabled              = false;
        progressDiv.style.display = 'none';
    } finally {
        isMutatingSlide = false;
    }
}

// ==================== 연구분야 카드 ====================
function loadAndRenderResearchCards() {
    const grid = document.getElementById('research-grid');
    if (!grid) return;
    grid.style.gridTemplateColumns = 'repeat(3, 1fr)';
    grid.innerHTML = [1,2,3].map(() => `
        <div class="skeleton-card">
            <div class="skeleton skeleton-header"></div>
            <div class="skeleton skeleton-line short" style="margin:12px 16px 6px;"></div>
            <div class="skeleton skeleton-line medium" style="margin:6px 16px;"></div>
            <div class="skeleton skeleton-line full" style="margin:6px 16px;"></div>
        </div>
    `).join('');

    database.ref('home/researchCards').once('value').then(snap => {
        const dbData = snap.val();
        if (dbData) {
            researchCardsData = Object.entries(dbData)
                .map(([key, val]) => ({ key, ...val }))
                .sort((a, b) => (a.order || 0) - (b.order || 0));
        } else {
            researchCardsData = [];
        }
        renderResearchCardsUI();
    });
}

function renderResearchCardsUI() {
    const grid = document.getElementById('research-grid');
    if (!grid) return;
    grid.innerHTML = '';

    if (researchCardsData.length === 0 && !currentUser) {
        grid.style.gridTemplateColumns = '1fr';
        grid.innerHTML = `
            <div class="feed-empty">
                <i class="fas fa-flask"></i>
                <p style="margin-top:8px;">등록된 연구분야가 없습니다</p>
                <p style="font-size:0.82rem;margin-top:4px;">관리자가 로그인하여 연구분야를 추가할 수 있습니다.</p>
            </div>`;
        return;
    }

    const count = researchCardsData.length;
    grid.style.gridTemplateColumns = count <= 4 ? `repeat(${count}, 1fr)` : 'repeat(4, 1fr)';

    researchCardsData.sort((a, b) => (a.order || 0) - (b.order || 0));
    researchCardsData.forEach(card => {
        const col    = card.colorScheme || 'blue';
        const colors = COLOR_MAP[col] || COLOR_MAP.blue;
        const itemsHTML = (card.items || []).map(item => `<li>${item}</li>`).join('');

        const div = document.createElement('div');
        div.className     = 'research-card';
        div.dataset.color = col;
        div.innerHTML = `
            <div class="card-header">
                <div class="card-icon"><i class="fas ${colors.icon}"></i></div>
                <div class="card-title">${card.title}</div>
                <div class="card-subtitle">${card.subtitle}</div>
            </div>
            <ul class="research-list">${itemsHTML}</ul>
        `;

        if (currentUser && isEditMode) {
            const editBtn = document.createElement('button');
            editBtn.innerHTML     = '<i class="fas fa-edit"></i>';
            editBtn.title         = '수정';
            editBtn.style.cssText = 'position:absolute;top:14px;right:50px;background:rgba(59,108,247,0.9);color:white;border:none;border-radius:50%;width:30px;height:30px;cursor:pointer;font-size:12px;z-index:10;display:flex;align-items:center;justify-content:center;';
            editBtn.onclick = () => openCardModal('edit', card.key);
            div.appendChild(editBtn);
        }
        if (currentUser && isDeleteMode) {
            const delBtn = document.createElement('button');
            delBtn.innerHTML      = '<i class="fas fa-trash"></i>';
            delBtn.title          = '삭제';
            delBtn.style.cssText  = 'position:absolute;top:14px;right:12px;background:rgba(220,53,69,0.9);color:white;border:none;border-radius:50%;width:30px;height:30px;cursor:pointer;font-size:12px;z-index:10;display:flex;align-items:center;justify-content:center;';
            delBtn.onclick = () => deleteResearchCard(card.key);
            div.appendChild(delBtn);
        }

        grid.appendChild(div);
    });
}

function openCardModal(mode, key) {
    editingCardKey = mode === 'edit' ? key : null;
    document.getElementById('cardModalTitle').textContent = mode === 'edit' ? '연구카드 수정' : '연구카드 추가';

    if (mode === 'edit' && key) {
        const card = researchCardsData.find(c => c.key === key);
        if (card) {
            document.getElementById('cardTitle').value    = card.title || '';
            document.getElementById('cardSubtitle').value = card.subtitle || '';
            document.getElementById('cardColor').value    = card.colorScheme || 'blue';
            document.getElementById('cardItems').value    = (card.items || []).join('\n');
        }
    } else {
        document.getElementById('cardForm').reset();
    }
    document.getElementById('cardModal').style.display = 'flex';
}

function saveResearchCard(e) {
    e.preventDefault();
    if (!database) { alert('데이터베이스가 준비되지 않았습니다. 잠시 후 다시 시도해주세요.'); return; }
    if (!currentUser) { alert('로그인이 필요합니다.'); return; }

    const data = {
        title:       document.getElementById('cardTitle').value.trim(),
        subtitle:    document.getElementById('cardSubtitle').value.trim(),
        colorScheme: document.getElementById('cardColor').value,
        items:       document.getElementById('cardItems').value.split('\n').map(s => s.trim()).filter(Boolean)
    };

    if (!data.title) { alert('카드 제목을 입력해주세요.'); return; }
    if (!data.subtitle) { alert('카드 부제목을 입력해주세요.'); return; }
    if (isMutatingCard) { alert('이전 작업을 처리 중입니다. 잠시만 기다려주세요.'); return; }

    const btn = document.getElementById('cardSaveBtn');
    btn.disabled = true;
    isMutatingCard = true;

    if (editingCardKey) {
        const existing = researchCardsData.find(c => c.key === editingCardKey);
        data.order = existing ? existing.order : researchCardsData.length;
        database.ref('home/researchCards/' + editingCardKey).update(data)
            .then(() => {
                const idx = researchCardsData.findIndex(c => c.key === editingCardKey);
                if (idx !== -1) researchCardsData[idx] = { ...researchCardsData[idx], ...data };
                renderResearchCardsUI();
                document.getElementById('cardModal').style.display = 'none';
                btn.disabled = false;
            })
            .catch(err => { alert('저장 실패: ' + err.message); btn.disabled = false; })
            .finally(() => { isMutatingCard = false; });
    } else {
        data.order = researchCardsData.length + 1;
        const newRef = database.ref('home/researchCards').push();
        newRef.set(data)
            .then(() => {
                researchCardsData.push({ key: newRef.key, ...data });
                renderResearchCardsUI();
                document.getElementById('cardModal').style.display = 'none';
                btn.disabled = false;
            })
            .catch(err => { alert('저장 실패: ' + err.message); btn.disabled = false; })
            .finally(() => { isMutatingCard = false; });
    }
}

function deleteResearchCard(key) {
    if (!database) { alert('데이터베이스가 준비되지 않았습니다. 잠시 후 다시 시도해주세요.'); return; }
    if (!currentUser) { alert('로그인이 필요합니다.'); return; }
    if (!key) { alert('삭제할 연구카드를 찾을 수 없습니다.'); return; }
    if (isMutatingCard) { alert('이전 작업을 처리 중입니다. 잠시만 기다려주세요.'); return; }
    if (!confirm('이 연구카드를 삭제하시겠습니까?')) return;
    isMutatingCard = true;
    database.ref('home/researchCards/' + key).remove()
        .then(() => {
            researchCardsData = researchCardsData.filter(c => c.key !== key);
            renderResearchCardsUI();
        })
        .catch(err => alert('삭제 실패: ' + err.message))
        .finally(() => { isMutatingCard = false; });
}

// ==================== 동적 콘텐츠 통합 로드 (Firebase 중복 읽기 제거) ====================
function loadDynamicContent() {
    Promise.all([
        database.ref('members').once('value'),
        database.ref('publications').once('value'),
        database.ref('current projects').once('value'),
        database.ref('past projects').once('value'),
        database.ref('patents').once('value')
    ]).then(([membersSnap, pubsSnap, curSnap, pastSnap, patentsSnap]) => {
        const members  = membersSnap.val()  || {};
        const pubs     = pubsSnap.val()     || {};
        const curProj  = curSnap.val()      || null;
        const pastProj = pastSnap.val()     || {};
        const patents  = patentsSnap.val()  || {};

        renderStats(members, pubs, curProj, pastProj, patents);
        renderHeroLog(curProj);
        renderRecentPubs(pubs);
        renderRecentProjects(curProj);
    }).catch(err => {
        console.error('동적 콘텐츠 로드 실패:', err);
    });
}

// 히어로 '연구실 현황' 콘솔: 연구 분야 / 최근 수상 / 최근 착수 과제.
// ⚠ 건수(구성원·논문·특허 수 등)는 홈에 표시하지 않는다 — 교수님 지시(2026-11). 목록만 보여준다.
// 줄마다 animation-delay 를 줘서 한 줄씩 찍히듯 나타난다 (페이지에서 유일한 자동 연출).
function renderHeroLog(curProj) {
    const log = document.getElementById('heroLog');
    if (!log) return;

    // 최근 착수 과제 2건: 과제 번호 내림차순, 기간의 시작 연월 + 과제명
    const projNo = p => { const m = String(p.name || '').match(/\[?\s*PJ?\s*(\d+)/i); return m ? parseInt(m[1], 10) : 0; };
    const recentProj = Object.values(curProj || {})
        .filter(p => p && p.name)
        .sort((a, b) => projNo(b) - projNo(a))
        .slice(0, 2)
        .map(p => {
            const m = String(p.period || '').match(/(20\d{2})\s*[.\-\/]\s*(\d{1,2})/);
            return [m ? `${m[1]}.${m[2].padStart(2, '0')}` : '', String(p.name).replace(/^\s*\[[^\]]*\]\s*/, '')];
        });

    // 최근 수상 3건 (Other Activities 의 awards 노드). content 형식: '수상자들 - 대회·상 이름 (2026.06)'.
    // 날짜는 photo.js awardSortKey 와 같은 규칙(내용 속 마지막 연.월 우선, 없으면 date 필드).
    // 콘솔엔 수상자 이름은 빼고 대회·상 이름만 보여준다.
    const awardKey = a => {
        const re = /(\d{4})\s*[.\-\/년]\s*(\d{1,2})/g;
        let m, last = null;
        while ((m = re.exec(a.content || '')) !== null) last = m;
        if (last && +last[2] >= 1 && +last[2] <= 12) return [+last[1] * 100 + +last[2], `${last[1]}.${last[2].padStart(2, '0')}`];
        const dm = String(a.date || '').match(/^(\d{4})-(\d{2})/);
        return dm ? [+dm[1] * 100 + +dm[2], `${dm[1]}.${dm[2]}`] : [0, ''];
    };
    const awardTitle = a => {
        const parts = String(a.content || '').split(' - ');
        const body = parts.length > 1 ? parts.slice(1).join(' ') : parts[0];
        return body.replace(/\s*\(\s*\d{4}[^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
    };

    const paint = (cards, awards) => {
        // 연구 분야: 홈 연구분야 카드(관리자가 편집)의 부제·제목. 부제의 괄호는 뗀다.
        const focus = (cards || []).map(c => [String(c.subtitle || '').replace(/[()]/g, '').trim(), String(c.title || '')]);
        const recentAwards = (awards || [])
            .filter(a => a && a.content)
            .map(a => ({ k: awardKey(a), t: awardTitle(a) }))
            .sort((x, y) => y.k[0] - x.k[0])
            .slice(0, 3);
        const rows = [];
        if (focus.length) {
            rows.push(['cmd', 'silab research --focus']);
            focus.forEach(([k, v]) => rows.push(['kv', k, escHtml(v)]));
        }
        if (recentAwards.length) {
            rows.push(['cmd', 'ls awards --recent']);
            recentAwards.forEach(a => rows.push(['kv', a.k[1], `<b>${escHtml(a.t)}</b>`]));
        }
        if (recentProj.length) {
            rows.push(['cmd', 'ls projects --latest']);
            recentProj.forEach(([when, name]) => rows.push(['kv', when, escHtml(name)]));
        }
        log.innerHTML = rows.map((r, i) => {
            const delay = `style="animation-delay:${(i * 0.12).toFixed(2)}s"`;
            const last = i === rows.length - 1 ? ' cursor' : '';
            return r[0] === 'cmd'
                ? `<li class="cmd${last}" ${delay}>${escHtml(r[1])}</li>`
                : `<li class="${last.trim()}" ${delay}><span class="k">${escHtml(r[1])}</span><span class="v">${r[2]}</span></li>`;
        }).join('');
    };

    const vals = snap => Object.values(snap.val() || {});
    Promise.all([
        database.ref('home/researchCards').once('value').then(vals).catch(() => []),
        database.ref('awards').once('value').then(vals).catch(() => [])
    ]).then(([cards, awards]) => paint(cards.sort((a, b) => (a.order || 0) - (b.order || 0)), awards));
}

function renderStats(members, pubs, curProj, pastProj, patents) {
    if (statsAnimated) return;
    statsAnimated = true;

    let ft = 0;
    ['phd', 'ms', 'bs'].forEach(g => { if (members[g]) ft += Object.keys(members[g]).length; });
    if (members.professor) ft += 1;

    const counts = {
        fulltime: ft,
        parttime: members.parttime ? Object.keys(members.parttime).length : 0,
        alumni:   members.alumni   ? Object.keys(members.alumni).length   : 0,
        sci:      pubs.sci         ? Object.keys(pubs.sci).length         : 0,
        kci:      pubs.kci         ? Object.keys(pubs.kci).length         : 0,
        conf:     pubs.other       ? Object.keys(pubs.other).length       : 0,
        projects: (curProj  ? Object.keys(curProj).length  : 0)
                + (pastProj ? Object.keys(pastProj).length : 0),
        patents:  Object.keys(patents).length
    };

    animateCount('statFulltime', counts.fulltime);
    animateCount('statParttime', counts.parttime);
    animateCount('statAlumni',   counts.alumni);
    animateCount('statSci',      counts.sci);
    animateCount('statKci',      counts.kci);
    animateCount('statConf',     counts.conf);
    animateCount('statProjects', counts.projects);
    animateCount('statPatents',  counts.patents);
}

function animateCount(elId, target) {
    const el = document.getElementById(elId);
    if (!el) return;
    const duration = 1000;
    const start    = performance.now();
    function step(now) {
        const t    = Math.min((now - start) / duration, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        el.textContent = Math.round(ease * target);
        if (t < 1) requestAnimationFrame(step);
        else el.textContent = target;
    }
    requestAnimationFrame(step);
}

function renderRecentPubs(pubs) {
    const container = document.getElementById('recentPubs');
    if (!container) return;

    // 홈 '최근 논문'은 SCI만 (2026-11 요청). KCI/학회 논문은 Publication 페이지에서만.
    const items = [];
    ['sci'].forEach(type => {
        if (!pubs[type]) return;
        Object.values(pubs[type]).forEach(pub => items.push({ ...pub, _type: type }));
    });

    // Publication 페이지와 동일하게 publicationId(P229 …) 숫자 내림차순 → 맨 위 3건이 곧 '최근'.
    // (예전엔 존재하지 않는 year 필드로 정렬해 등록 순서의 SCI 첫 3건이 고정으로 나왔음)
    const pubNo = p => parseInt(String(p.publicationId || '').replace(/[^\d]/g, ''), 10) || 0;
    items.sort((a, b) => pubNo(b) - pubNo(a) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    const recent = items.slice(0, 3);

    container.innerHTML = '';
    if (recent.length === 0) {
        container.innerHTML = '<div class="feed-empty"><i class="fas fa-file-alt"></i><p style="margin-top:8px;">등록된 논문이 없습니다</p></div>';
        return;
    }

    recent.forEach(pub => {
        const venue = pub.journal || pub.conference || '';
        // 연도는 별도 필드가 없고 저널란의 '(2026.11)' 같은 표기에서 뽑는다
        const ym = String(venue).match(/(20\d{2})(?:[.\-\/]\s?(\d{1,2}))?/);
        const when = ym ? (ym[2] ? `${ym[1]}.${ym[2].padStart(2, '0')}` : ym[1]) : '';
        // 날짜는 오른쪽에 따로 보여주므로 저널명 뒤의 '(2026.11)'은 뗀다 (섹션 제목이 SCI라 배지도 생략)
        const journal = String(venue).replace(/\s*\(\s*20\d{2}[^)]*\)/, '').replace(/,\s*(·|$)/, ' $1').trim();
        const card = document.createElement('div');
        card.className = 'pub-card';
        card.innerHTML = `
            <div class="pub-venue">
                ${journal ? `<span class="pub-journal">${escHtml(journal)}</span>` : '<span></span>'}
                ${when ? `<span class="pub-date">${escHtml(when)}</span>` : ''}
            </div>
            <div class="pub-title">${escHtml(pub.title || '(제목 없음)')}</div>
            ${pub.authors ? `<div class="pub-authors">${escHtml(pub.authors)}</div>` : ''}
        `;
        container.appendChild(card);
    });
}

// 과제 기간 문자열에서 시작·종료일을 뽑아 경과율을 계산한다.
// 표기가 제각각이다: '2026.07.01 ~ 2031.12.31', '2026.07.01 – 2029-06-30', '2026.04~2029.12', '2023.4 ~ 2027.12'
// 종료일에 일이 없으면 그달 말일로 본다. 날짜 두 개를 못 찾으면 null.
function projectProgress(period, now) {
    const re = /(20\d{2})\s*[.\-\/]\s*(\d{1,2})(?:\s*[.\-\/]\s*(\d{1,2}))?/g;
    const found = [];
    let m;
    while ((m = re.exec(String(period || ''))) && found.length < 2) found.push(m);
    if (found.length < 2) return null;
    const [s, e] = found;
    const start = new Date(+s[1], +s[2] - 1, s[3] ? +s[3] : 1);
    const end   = e[3] ? new Date(+e[1], +e[2] - 1, +e[3], 23, 59, 59)
                       : new Date(+e[1], +e[2], 0, 23, 59, 59);
    if (!(end > start)) return null;
    const t = (now || new Date()).getTime();
    const ratio = Math.min(1, Math.max(0, (t - start) / (end - start)));
    // 남은 개월 수 (올림)
    const monthsLeft = Math.max(0, Math.ceil((end - t) / (1000 * 60 * 60 * 24 * 30.44)));
    let label;
    if (t < start) label = '시작 전';
    else if (monthsLeft === 0) label = '종료 임박';
    else if (monthsLeft < 12) label = `${monthsLeft}개월 남음`;
    else {
        const y = Math.floor(monthsLeft / 12), mo = monthsLeft % 12;
        label = mo ? `${y}년 ${mo}개월 남음` : `${y}년 남음`;
    }
    return { ratio, label };
}

function renderRecentProjects(curProj) {
    const container = document.getElementById('recentProjects');
    if (!container) return;

    container.innerHTML = '';
    if (!curProj) {
        container.innerHTML = '<div class="feed-empty"><i class="fas fa-project-diagram"></i><p style="margin-top:8px;">진행 중인 프로젝트가 없습니다</p></div>';
        return;
    }

    // 과제 번호([PJ53], [P52] …) 내림차순 → 최신 과제가 위. 번호가 없으면 displayOrder 순.
    // (예전엔 displayOrder 순이었는데 새로 등록한 과제엔 그 값이 없어 맨 아래에 붙었음)
    const projNo = p => { const m = String(p.name || '').match(/\[?\s*PJ?\s*(\d+)/i); return m ? parseInt(m[1], 10) : 0; };
    const items = Object.values(curProj)
        .filter(p => p && p.name)
        .sort((a, b) => projNo(b) - projNo(a) || (a.displayOrder || 0) - (b.displayOrder || 0));

    if (items.length === 0) {
        container.innerHTML = '<div class="feed-empty"><i class="fas fa-project-diagram"></i><p style="margin-top:8px;">진행 중인 프로젝트가 없습니다</p></div>';
        return;
    }

    items.forEach(proj => {
        const item = document.createElement('div');
        item.className = 'project-feed-item';
        // 섹션 제목이 이미 '진행 중'이라 행마다 같은 배지·아이콘 대신 과제 기간 경과율을 보여준다
        const prog = projectProgress(proj.period);
        const pct  = prog ? Math.round(prog.ratio * 100) : 0;
        item.innerHTML = `
            <div class="project-feed-body">
                <div class="project-feed-name">${escHtml(proj.name || '(제목 없음)')}</div>
                <div class="project-feed-meta">
                    ${String(proj.period || '').trim() ? `<span><i class="fas fa-calendar"></i>${escHtml(String(proj.period).trim())}</span>` : ''}
                </div>
            </div>
            ${prog ? `
            <div class="project-progress" title="과제 기간 ${pct}% 경과">
                <span class="project-progress-label">${prog.label}</span>
                <span class="project-progress-track" role="progressbar" aria-label="과제 기간 경과율" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
                    <span class="project-progress-fill" style="width:${pct}%"></span>
                </span>
            </div>` : ''}
        `;
        container.appendChild(item);
    });
}

// ==================== 이미지 압축 ====================
async function compressImage(file) {
    const COMPRESS_TARGET = 8 * 1024 * 1024;
    return new Promise(resolve => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(url);
            const canvas = document.createElement('canvas');
            let { width, height } = img;
            const MAX_PX = 4000;
            if (width > MAX_PX || height > MAX_PX) {
                const ratio = Math.min(MAX_PX / width, MAX_PX / height);
                width  = Math.round(width  * ratio);
                height = Math.round(height * ratio);
            }
            canvas.width  = width;
            canvas.height = height;
            canvas.getContext('2d').drawImage(img, 0, 0, width, height);
            let quality = 0.85;
            const tryCompress = () => {
                canvas.toBlob(blob => {
                    if (!blob) { resolve(file); return; }
                    if (blob.size <= COMPRESS_TARGET || quality <= 0.3) {
                        resolve(new File([blob], file.name, { type: 'image/jpeg' }));
                    } else {
                        quality -= 0.1;
                        tryCompress();
                    }
                }, 'image/jpeg', quality);
            };
            tryCompress();
        };
        img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
        img.src = url;
    });
}

// ==================== Cloudinary 업로드 ====================
async function uploadToCloudinary(file, onProgress) {
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE) file = await compressImage(file);

    return new Promise(resolve => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

        const xhr = new XMLHttpRequest();
        xhr.open('POST', `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`);
        xhr.upload.onprogress = e => {
            if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100));
        };
        xhr.onload  = () => { if (xhr.status === 200) resolve(JSON.parse(xhr.responseText).secure_url); else resolve(null); };
        xhr.onerror = () => resolve(null);
        xhr.send(formData);
    });
}

// ==================== 학생 문의 (연락하기) ====================
function escapeHtml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatInquiryDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function submitContact(e) {
    e.preventDefault();
    if (!database) { alert('데이터베이스가 준비되지 않았습니다. 잠시 후 다시 시도해주세요.'); return; }

    const btn = document.getElementById('contactSubmitBtn');
    const data = {
        name:    document.getElementById('contactName').value.trim(),
        email:   document.getElementById('contactEmail').value.trim(),
        phone:   document.getElementById('contactPhone').value.trim(),
        message: document.getElementById('contactMessage').value.trim(),
        createdAt: firebase.database.ServerValue.TIMESTAMP,
        read: false
    };
    if (!data.name || !data.email || !data.message) {
        alert('이름, 이메일, 문의 내용을 입력해 주세요.');
        return;
    }
    if (isMutatingInquiry) { alert('이전 작업을 처리 중입니다. 잠시만 기다려주세요.'); return; }

    btn.disabled = true;
    const originalHtml = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 전송 중...';
    isMutatingInquiry = true;

    database.ref('inquiries').push(data)
        .then(() => {
            alert('문의가 전송되었습니다. 확인 후 연락드리겠습니다. 감사합니다!');
            document.getElementById('contactForm').reset();
            document.getElementById('contactModal').style.display = 'none';
        })
        .catch(err => alert('전송 실패: ' + err.message))
        .finally(() => {
            btn.disabled = false;
            btn.innerHTML = originalHtml;
            isMutatingInquiry = false;
        });
}

function updateInquiryBadge() {
    if (!currentUser) return;
    const badge = document.getElementById('inquiryBadge');
    if (!badge) return;
    database.ref('inquiries').once('value').then(snap => {
        const data = snap.val() || {};
        const unread = Object.values(data).filter(i => i && !i.read).length;
        if (unread > 0) {
            badge.textContent = unread;
            badge.style.display = 'inline-block';
        } else {
            badge.style.display = 'none';
        }
    }).catch(() => {});
}

function openInquiryModal() {
    document.getElementById('inquiryModal').style.display = 'block';
    const list = document.getElementById('inquiryList');
    list.innerHTML = '<div class="feed-loading"><i class="fas fa-spinner fa-spin"></i> 로딩 중...</div>';

    database.ref('inquiries').once('value').then(snap => {
        const data = snap.val() || {};
        const items = Object.entries(data)
            .map(([key, val]) => ({ key, ...val }))
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        renderInquiryList(items);

        // 열람 시 읽음 처리
        const updates = {};
        items.forEach(i => { if (!i.read) updates[`inquiries/${i.key}/read`] = true; });
        if (Object.keys(updates).length) {
            database.ref().update(updates).then(updateInquiryBadge);
        }
    }).catch(err => {
        list.innerHTML = `<div class="feed-empty">불러오기 실패: ${escapeHtml(err.message)}</div>`;
    });
}

function renderInquiryList(items) {
    const list = document.getElementById('inquiryList');
    if (!items.length) {
        list.innerHTML = '<div class="feed-empty"><i class="fas fa-inbox"></i><p style="margin-top:8px;">받은 문의가 없습니다</p></div>';
        return;
    }
    list.innerHTML = items.map(i => `
        <div class="inquiry-item${i.read ? '' : ' unread'}">
            <div class="inquiry-head">
                <span class="inquiry-name">${escapeHtml(i.name)}${i.read ? '' : '<span class="inquiry-new">NEW</span>'}</span>
                <span class="inquiry-date">${formatInquiryDate(i.createdAt)}</span>
            </div>
            <div class="inquiry-contact">
                <i class="fas fa-envelope"></i> <a href="mailto:${escapeHtml(i.email)}">${escapeHtml(i.email)}</a>
                ${i.phone ? ` &nbsp;·&nbsp; <i class="fas fa-phone"></i> ${escapeHtml(i.phone)}` : ''}
            </div>
            <div class="inquiry-message">${escapeHtml(i.message)}</div>
            <div class="inquiry-actions">
                <button class="inquiry-del-btn" data-key="${escapeHtml(i.key)}"><i class="fas fa-trash"></i> 삭제</button>
            </div>
        </div>
    `).join('');

    list.querySelectorAll('.inquiry-del-btn').forEach(btn => {
        btn.addEventListener('click', () => deleteInquiry(btn.dataset.key));
    });
}

function deleteInquiry(key) {
    if (!database) { alert('데이터베이스가 준비되지 않았습니다. 잠시 후 다시 시도해주세요.'); return; }
    if (!currentUser) { alert('로그인이 필요합니다.'); return; }
    if (!key) { alert('삭제할 문의를 찾을 수 없습니다.'); return; }
    if (isMutatingInquiry) { alert('이전 작업을 처리 중입니다. 잠시만 기다려주세요.'); return; }
    if (!confirm('이 문의를 삭제하시겠습니까?')) return;
    isMutatingInquiry = true;
    database.ref('inquiries/' + key).remove()
        .then(() => { openInquiryModal(); updateInquiryBadge(); })
        .catch(err => alert('삭제 실패: ' + err.message))
        .finally(() => { isMutatingInquiry = false; });
}

// ==================== DOMContentLoaded ====================
document.addEventListener('DOMContentLoaded', () => {
    loadAndRenderSlides();
    loadAndRenderResearchCards();
    loadDynamicContent();

    // 로그인/로그아웃
    document.getElementById('loginBtn').addEventListener('click', () => {
        document.getElementById('loginModal').style.display = 'flex';
    });
    document.getElementById('loginClose').addEventListener('click', () => {
        document.getElementById('loginModal').style.display = 'none';
    });
    document.getElementById('loginModal').addEventListener('click', e => {
        if (e.target === document.getElementById('loginModal'))
            document.getElementById('loginModal').style.display = 'none';
    });
    document.getElementById('loginForm').addEventListener('submit', e => {
        e.preventDefault();
        auth.signInWithEmailAndPassword(
            document.getElementById('email').value,
            document.getElementById('password').value
        ).then(() => {
            document.getElementById('loginModal').style.display = 'none';
            document.getElementById('loginForm').reset();
        }).catch(err => alert('로그인 실패: ' + err.message));
    });
    document.getElementById('logoutBtn').addEventListener('click', () => auth.signOut());

    // 관리자 패널
    document.getElementById('addSlideBtn').addEventListener('click', () => {
        document.getElementById('slideAddModal').style.display = 'flex';
    });
    document.getElementById('addCardBtn').addEventListener('click', () => openCardModal('add'));
    document.getElementById('reorderSlideBtn').addEventListener('click', openSlideReorderModal);

    document.getElementById('homeEditModeBtn').addEventListener('click', () => {
        isEditMode = !isEditMode;
        if (isEditMode) isDeleteMode = false;
        document.getElementById('homeEditModeBtn').style.background  = isEditMode  ? '#f39c12' : '';
        document.getElementById('homeDeleteModeBtn').style.background = '';
        renderResearchCardsUI();
        updateSliderDeleteOverlay();
    });
    document.getElementById('homeDeleteModeBtn').addEventListener('click', () => {
        isDeleteMode = !isDeleteMode;
        if (isDeleteMode) isEditMode = false;
        document.getElementById('homeDeleteModeBtn').style.background = isDeleteMode ? '#e74c3c' : '';
        document.getElementById('homeEditModeBtn').style.background   = '';
        renderResearchCardsUI();
        updateSliderDeleteOverlay();
    });

    // 슬라이드 추가 모달
    document.getElementById('slideAddClose').addEventListener('click', () => {
        document.getElementById('slideAddModal').style.display = 'none';
    });
    document.getElementById('slideAddModal').addEventListener('click', e => {
        /* 편집 모달: 바깥 클릭 닫힘 비활성화 (입력 중 실수 닫힘 방지) */
    });
    document.getElementById('slideAddForm').addEventListener('submit', addSlideSubmit);

    // 슬라이드 순서 변경 모달
    document.getElementById('slideReorderClose').addEventListener('click', () => {
        document.getElementById('slideReorderModal').style.display = 'none';
        loadAndRenderSlides();
    });
    document.getElementById('slideReorderModal').addEventListener('click', e => {
        /* 편집 모달: 바깥 클릭 닫힘 비활성화 (입력 중 실수 닫힘 방지) */
    });
    document.getElementById('slideReorderSaveBtn').addEventListener('click', saveSlideOrder);

    // 카드 모달
    document.getElementById('cardModalClose').addEventListener('click', () => {
        document.getElementById('cardModal').style.display = 'none';
    });
    document.getElementById('cardModal').addEventListener('click', e => {
        /* 편집 모달: 바깥 클릭 닫힘 비활성화 (입력 중 실수 닫힘 방지) */
    });
    document.getElementById('cardForm').addEventListener('submit', saveResearchCard);

    // 연락(문의) 모달
    document.getElementById('openContactBtn').addEventListener('click', () => {
        document.getElementById('contactModal').style.display = 'flex';
    });
    document.getElementById('contactClose').addEventListener('click', () => {
        document.getElementById('contactModal').style.display = 'none';
    });
    document.getElementById('contactModal').addEventListener('click', e => {
        /* 입력 폼: 바깥 클릭 닫힘 비활성화 (입력 중 실수 닫힘 방지) */
    });
    document.getElementById('contactForm').addEventListener('submit', submitContact);

    // 문의 게시판 모달 (관리자)
    document.getElementById('viewInquiryBtn').addEventListener('click', openInquiryModal);
    document.getElementById('inquiryClose').addEventListener('click', () => {
        document.getElementById('inquiryModal').style.display = 'none';
    });
    document.getElementById('inquiryModal').addEventListener('click', e => {
        if (e.target === document.getElementById('inquiryModal'))
            document.getElementById('inquiryModal').style.display = 'none';
    });

    // 키보드 슬라이더
    document.addEventListener('keydown', e => {
        const count = document.querySelectorAll('#slider-wrapper .slide').length;
        if (!count) return;
        if (e.key === 'ArrowLeft') {
            clearInterval(slideInterval);
            goToSlide((currentSlideIndex - 1 + count) % count);
            startSlideTimer();
        } else if (e.key === 'ArrowRight') {
            clearInterval(slideInterval);
            goToSlide((currentSlideIndex + 1) % count);
            startSlideTimer();
        }
    });

    // 슬라이더 마우스 호버 시 일시정지
    const heroSlider = document.getElementById('slider-wrapper');
    if (heroSlider) {
        heroSlider.addEventListener('mouseenter', () => clearInterval(slideInterval));
        heroSlider.addEventListener('mouseleave', () => {
            startSlideTimer();
        });
    }
});
