# -*- coding: utf-8 -*-
"""
업무관리(로그인 전용 도구)의 '어두운 화면' css 를 자동으로 만든다.

    python theme-work-dark/make.py        (Silab 폴더에서 실행)

- 각 페이지 html 이 불러오는 css(common.css → 페이지 css → theme-work.css)를 순서대로 읽어,
  색이 들어간 선언만 같은 선택자로 다시 쓰면서 밝기를 뒤집는다(밝은 바탕 → 어두운 남색, 진한 글자 → 밝은 글자).
  색상(파랑·빨강 등)은 유지하고, 이미 어두운 띠(상단 메뉴·푸터·창 제목 띠)는 건드리지 않는다.
- 결과: theme-work-dark/<페이지>.css. 페이지 <head> 에서 theme-work.css 뒤에 media="not all" 로 붙어 있고,
  상단 메뉴의 해/달 버튼(common.js)이 켜고 끈다.
- 맨 끝에 TAIL(손으로 다듬은 값)을 붙인다. 보기 싫은 곳은 TAIL 에 고쳐 넣고 다시 실행.
- 주의: 업무관리 쪽 css(common.css, worklog/labnote/performance/member-/team-performance/roster css, theme-work.css)를
  고치면 이 스크립트를 다시 돌리고, 해당 html 의 theme-work-dark/*.css?v= 를 올릴 것.
"""
import io, os, re, colorsys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = {
    'labnote': 'labnote/labnote.html',
    'performance': 'performance/performance.html',
    'member-performance': 'member-performance/member-performance.html',
    'team-performance': 'team-performance/team-performance.html',
    'roster': 'roster/roster.html',
}

# 이미 어두운 띠 위에 있는 요소: 뒤집지 않는다
SKIP_SEL = re.compile(r'\.navbar|\.menu\b|\.nav-drop|\.hamburger|\.auth-section|\.login-btn|\.logout-btn|'
                      r'\.user-info|\.theme-toggle|footer|\.footer|\.perf-modal-head|\.logo')

SURFACE = re.compile(r'^(background(-color|-image)?|border(-top|-right|-bottom|-left)?(-color)?|outline(-color)?|'
                     r'fill|stroke|column-rule(-color)?)$')
TEXT = re.compile(r'^(color|caret-color|accent-color|text-decoration-color|-webkit-text-fill-color)$')

COLOR_RE = re.compile(r'#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b')
NAVY_H = 218 / 360.0


def parse_color(t):
    t = t.strip()
    if t == 'white': return 255, 255, 255, 1.0
    if t == 'black': return 0, 0, 0, 1.0
    if t.startswith('#'):
        h = t[1:]
        if len(h) == 3: h = ''.join(c * 2 for c in h)
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
        a = int(h[6:8], 16) / 255.0 if len(h) == 8 else 1.0
        return r, g, b, a
    nums = re.findall(r'[\d.]+%?', t)
    if len(nums) < 3: return None
    r, g, b = (float(n) for n in nums[:3])
    a = 1.0
    if len(nums) > 3:
        a = float(nums[3].rstrip('%')) / (100.0 if nums[3].endswith('%') else 1.0)
    return r, g, b, a


def fmt(r, g, b, a):
    r, g, b = (max(0, min(255, int(round(v)))) for v in (r, g, b))
    if a >= 0.999: return '#%02x%02x%02x' % (r, g, b)
    return 'rgba(%d, %d, %d, %s)' % (r, g, b, ('%.3f' % a).rstrip('0').rstrip('.'))


def map_color(tok, kind):
    """kind: 'surface' | 'text' | 'shadow' | 'token'"""
    c = parse_color(tok)
    if not c: return tok
    r, g, b, a = c
    h, l, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
    if kind == 'shadow' and l < 0.3: return tok            # 검은 그림자는 그대로
    if a < 1 and l < 0.25 and kind != 'token': return tok  # 어두운 반투명 막(창 뒤 가림막 등)
    if kind == 'surface':
        if l < 0.2: return tok                              # 이미 어두운 면
        if s >= 0.35 and 0.22 <= l <= 0.62: return tok      # 진한 색으로 채운 버튼·딱지
    if kind == 'text' and l > 0.96: return tok              # 색 채운 버튼 위의 흰 글자
    nl = 0.16 + (1.0 - l) * 0.80
    if s < 0.12:
        h = NAVY_H
        ns = 0.42 if nl < 0.4 else 0.16
    else:
        ns = min(s, 0.4) if nl < 0.4 else min(s, 0.85)   # 어두운 면은 채도를 눌러 빨강 칸 등이 튀지 않게
    nr, ng, nb = colorsys.hls_to_rgb(h, nl, ns)
    return fmt(nr * 255, ng * 255, nb * 255, a)


def map_value(val, kind):
    return COLOR_RE.sub(lambda m: map_color(m.group(0), kind), val)


def strip_comments(s):
    return re.sub(r'/\*.*?\*/', '', s, flags=re.S)


def split_blocks(s):
    """최상위 블록을 (머리, 몸통) 으로. ';' 로 끝나는 @문장은 건너뜀."""
    out, i, n = [], 0, len(s)
    while i < n:
        j = i
        while j < n and s[j] not in '{;': j += 1
        if j >= n: break
        head = s[i:j].strip()
        if s[j] == ';':
            i = j + 1; continue
        depth, k = 1, j + 1
        while k < n and depth:
            if s[k] == '{': depth += 1
            elif s[k] == '}': depth -= 1
            k += 1
        out.append((head, s[j + 1:k - 1]))
        i = k
    return out


SHORTHAND_TO_COLOR = {
    'border': 'border-color', 'border-top': 'border-top-color', 'border-right': 'border-right-color',
    'border-bottom': 'border-bottom-color', 'border-left': 'border-left-color', 'outline': 'outline-color',
}


def convert_decl(prop, val):
    imp = ''
    if '!important' in val:
        val = val.replace('!important', '').strip(); imp = ' !important'
    p = prop.lower()
    has_lit = bool(COLOR_RE.search(val))
    has_var = 'var(' in val
    if p.startswith('--'):
        # var() 로 다른 토큰을 가리키는 정의도 다시 써야, 앞쪽 파일의 뒤집힌 값이 뒤쪽 정의를 덮지 않는다
        if 'gradient' in val or not (has_lit or has_var): return None
        return '%s: %s%s' % (prop, map_value(val, 'token'), imp)
    if not (has_lit or has_var): return None
    if p in SHORTHAND_TO_COLOR:
        m = COLOR_RE.search(val) or re.search(r'var\([^)]*\)', val)
        if not m: return None
        tok = m.group(0)
        tok = map_color(tok, 'surface') if not tok.startswith('var(') else tok
        return '%s: %s%s' % (SHORTHAND_TO_COLOR[p], tok, imp)
    if p == 'background':
        if re.fullmatch(r'(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|white|black|var\([^)]*\))', val.strip()):
            p2 = 'background-color'
        else:
            p2 = 'background'
        return '%s: %s%s' % (p2, map_value(val, 'surface'), imp)
    if p in ('box-shadow', 'text-shadow'):
        return '%s: %s%s' % (prop, map_value(val, 'shadow'), imp)
    if SURFACE.match(p):
        return '%s: %s%s' % (prop, map_value(val, 'surface'), imp)
    if TEXT.match(p):
        return '%s: %s%s' % (prop, map_value(val, 'text'), imp)
    return None


def convert(css, indent=''):
    out = []
    for head, body in split_blocks(css):
        hl = head.lower()
        if hl.startswith('@media') or hl.startswith('@supports'):
            if 'print' in hl and 'screen' not in hl: continue
            inner = convert(body, indent + '    ')
            if inner.strip(): out.append('%s%s {\n%s%s}\n' % (indent, head, inner, indent))
            continue
        if hl.startswith('@'): continue          # @font-face, @keyframes 등
        sels = [x.strip() for x in head.split(',') if x.strip()]
        sels = [x for x in sels if not SKIP_SEL.search(x)]
        if not sels: continue
        decls = []
        for d in re.split(r';(?![^(]*\))', body):
            if ':' not in d: continue
            prop, val = d.split(':', 1)
            prop, val = prop.strip(), val.strip()
            if not prop or not val: continue
            r = convert_decl(prop, val)
            if r: decls.append(r)
        if decls:
            out.append('%s%s { %s; }\n' % (indent, ', '.join(sels), '; '.join(decls)))
    return ''.join(out)


TAIL = r"""
/* ===================== 손으로 다듬은 값 (make.py 의 TAIL) ===================== */
:root {
    color-scheme: dark;
    --w-bg: #0a1426;
    --w-card: #0f1d35;
    --w-ink: #e3eaf5;
    --w-sub: #a9b8cf;
    --w-line: #253a5c;
    --w-accent: #2f8ad9;
    --w-accent-strong: #6cc4ff;
    --w-soft: #14304f;
    --w-signal: #6cc4ff;
    --bg-white: #0f1d35;
    --bg-light: #0a1426;
    --text-dark: #e3eaf5;
    --text-medium: #c9d5e6;
    --text-light: #a9b8cf;
    --text-muted: #8fa0b9;
    --card-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
    --card-shadow-hover: 0 6px 18px rgba(0, 0, 0, 0.35);
}

body {
    background-color: var(--w-bg);
    background-image:
        linear-gradient(rgba(148, 178, 224, 0.045) 1px, transparent 1px),
        linear-gradient(90deg, rgba(148, 178, 224, 0.045) 1px, transparent 1px);
}

::selection { background: rgba(108, 196, 255, 0.3); }

/* 남색으로 채우던 선택 표시는 밝은 글자색이 된 --w-ink 대신 강조색으로 */
.perf-tab.active,
.perf-tab.active:hover,
.tb-btn.active {
    background: var(--w-accent);
    border-color: var(--w-accent);
    color: #ffffff;
}

.wl-btn.primary:hover,
.ln-linkbox a:hover,
.tb-btn.primary:hover,
.login-submit:hover,
.auth-gate .gate-btn:hover { background: #2577c0 !important; }

.ln-body::after { --xh: rgba(108, 196, 255, 0.6); }

/* 업무관리 노트 본문은 '종이'로 남긴다: 글자색·형광펜을 직접 칠한 내용이 어두운 바탕에서 안 보이는 것을 막음 */
.ln-editor,
.ln-readonly {
    color-scheme: light;
    background: #f8fafd;
    color: #1c2b43;
    border-color: #2b4266;
}
.ln-editor:empty:before,
.ln-ro-empty { color: #8a97ab; }
.ln-embed-wrap { background: #ffffff; }

/* 캘린더 '기타' 일정(검정 #1f2328, labnote.js LN_EV_TYPES)이 어두운 바탕에 묻히지 않게 회청색으로 */
.ln-ev[style*="#1f2328"],
.ev-dot[style*="#1f2328"],
.ln-cal-legend [style*="#1f2328"] {
    background: #56698a !important;
}

/* 편집 도구의 색 견본(검정 글자 등)이 어두운 도구줄에서 보이게 테두리 */
.ln-tb.swatch { border-color: #5b6f8f; }

/* 입력칸 */
input, select, textarea { color-scheme: dark; }
"""


def page_css_files(html_path):
    h = io.open(os.path.join(ROOT, html_path), encoding='utf-8').read()
    files = []
    for m in re.finditer(r'<link rel="stylesheet" href="(/[^"?]+\.css)(?:\?v=\d+)?"', h):
        f = m.group(1)
        if f.startswith('/theme-work-dark/'): continue
        files.append(f.lstrip('/'))
    return files


def main():
    for name, html in PAGES.items():
        parts = ['/* 자동 생성 파일 — 직접 고치지 말고 theme-work-dark/make.py 를 고쳐 다시 실행 */\n']
        for f in page_css_files(html):
            css = strip_comments(io.open(os.path.join(ROOT, f), encoding='utf-8').read())
            parts.append('\n/* ---- %s ---- */\n' % f)
            parts.append(convert(css))
        parts.append(TAIL)
        io.open(os.path.join(ROOT, 'theme-work-dark', name + '.css'), 'w', encoding='utf-8', newline='\n').write(''.join(parts))
        print(name, page_css_files(html))


if __name__ == '__main__':
    main()
