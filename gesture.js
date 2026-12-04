// 手勢選單：食指停在按鈕上約一秒，或對著按鈕捏合，即可點選。三個頁面共用。
// 用法：把追蹤到的手（畫面座標的 21 個節點）交給 GestureUI.filter()，
// 回傳值是「沒有在操作介面」的手，其餘由本模組接管。
(() => {
  const DWELL = 900;                       // 停留多久算點選（毫秒）
  const MOUSE_ONLY = {                     // 瀏覽器或安全考量，不能用手勢觸發
    bImage:'匯入圖片需要用滑鼠或觸控', goImage:'匯入圖片需要用滑鼠或觸控', bFull:'全螢幕需要用滑鼠或鍵盤',
    monthly:'付款操作請用滑鼠或觸控', yearly:'付款操作請用滑鼠或觸控', manage:'訂閱管理請用滑鼠或觸控', login:'登入請用滑鼠或觸控', logout:'登出請用滑鼠或觸控',
  };
  const CLOSES = ['bGame','bPlay','bDemo','bClear','bSave','bNext','bLoop','bRec'];    // 按了就收起選單
  const options = { audio:() => null };
  const tracked = [];
  let active = false, openButton, menu, toast, soundBanner, toastTimer = 0;

  const css = `
  #gOpen{position:fixed;right:14px;top:30%;z-index:20;width:96px;height:96px;border-radius:50%;font:600 21px/1.25 "DFKai-SB","KaiTi","Microsoft JhengHei",sans-serif;
    color:#fff;background:#2a2520d9;border:3px solid #f4ead8;box-shadow:0 4px 18px #0006;cursor:pointer;padding:0}
  #gMenu{position:fixed;inset:0;z-index:30;display:none;align-items:center;justify-content:center;background:#120e0ad0}
  #gMenu .gGrid{width:min(940px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:12px;padding:6px}
  .gTile{min-height:70px;font:600 19px/1.3 "DFKai-SB","KaiTi","Microsoft JhengHei",sans-serif;color:#2a2520;background:#f4ead8;border:3px solid transparent;border-radius:14px;cursor:pointer;padding:6px 8px}
  .gTile.on{background:#a8261c;color:#fff}
  .gTile.gClose{grid-column:1/-1;background:#2a2520;color:#f4ead8;border-color:#f4ead8}
  .gTile.gColor{color:#fff;text-shadow:0 1px 4px #000,0 0 2px #000}
  .gTile.gColor.on{border-color:#ffd45a;box-shadow:0 0 0 4px #a8261c}
  .gHover{outline:4px solid #ff8a3c !important;outline-offset:2px}
  .gCursor{position:fixed;z-index:50;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;pointer-events:none;
    background:conic-gradient(#ff6a2a calc(var(--p,0)*1turn),#ffffff66 0);-webkit-mask:radial-gradient(circle,transparent 17px,#000 18px);mask:radial-gradient(circle,transparent 17px,#000 18px);filter:drop-shadow(0 0 3px #000a)}
  .gDot{position:fixed;z-index:51;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;pointer-events:none;background:#ff6a2a;border:2px solid #fff}
  #gToast,#gSound{position:fixed;left:50%;transform:translateX(-50%);z-index:60;font:600 18px/1.5 "Microsoft JhengHei",sans-serif;color:#fff;background:#2a2520ee;border-radius:12px;padding:10px 20px;max-width:90vw;text-align:center}
  #gToast{top:64px;display:none;pointer-events:none}
  #gSound{bottom:42%;border:2px solid #ffd45a;cursor:pointer}`;

  const make = (tag, id, text, parent = document.body) => { const e = document.createElement(tag); if (id) e.id = id; if (text) e.textContent = text; parent.append(e); return e; };
  function say(text) { toast.textContent = text; toast.style.display = 'block'; clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.style.display = 'none', 2200); }
  function setup() {
    if (openButton) return;
    make('style', null, css, document.head);
    openButton = make('button', 'gOpen', '手勢\n選單'); openButton.type = 'button'; openButton.style.whiteSpace = 'pre-line'; openButton.hidden = true;
    openButton.onclick = openMenu;
    menu = make('div', 'gMenu'); menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', '手勢選單');
    toast = make('div', 'gToast'); toast.setAttribute('role', 'status');
  }

  /* ---------- 放大版選單：把頁面現有的按鈕做成大方塊 ---------- */
  const shown = e => !e.hidden && e.getClientRects().length > 0;
  const clean = text => text.replace(/\s*\([A-Z\[\]]\)\s*$/, '').trim();
  function openMenu() {
    setup(); menu.textContent = '';
    const grid = make('div', null, null, menu); grid.className = 'gGrid';
    const tiles = [];
    const tile = (cls, click, update, repeat) => {
      const b = make('button', null, null, grid); b.type = 'button'; b.className = 'gTile ' + cls;
      if (repeat) b.dataset.repeat = '1';
      b.onclick = () => { click(); for (const t of tiles) t(); };
      if (update) { const run = () => update(b); tiles.push(run); run(); }
      return b;
    };
    tile('gClose', closeMenu).textContent = '✕　關閉選單';
    for (const e of document.querySelectorAll('#tools button, #tools input[type=range], #bar > button, #bar > a, #bar input[type=range]')) {
      if (!shown(e) || MOUSE_ONLY[e.id]) continue;
      if (e.type === 'range') {
        const name = (e.closest('label')?.firstChild?.textContent || e.getAttribute('aria-label') || '數值').trim();
        const min = +e.min || 0, max = +e.max || 100, step = Math.max(+e.step || 1, (max - min) / 12);
        for (const [mark, sign] of [['－', -1], ['＋', 1]]) tile('', () => {
          e.value = Math.max(min, Math.min(max, +e.value + sign * step));
          for (const type of ['input', 'change']) e.dispatchEvent(new Event(type, { bubbles:true }));
        }, b => b.textContent = `${name} ${mark}　${+(+e.value).toFixed(2)}`, true);
        continue;
      }
      const color = e.classList.contains('sw');
      tile(color ? 'gColor' : '', () => {
        if (e.tagName === 'A') return follow(e);
        e.click();
        if (color || e.dataset.tool || CLOSES.includes(e.id)) closeMenu();
      }, b => {
        b.textContent = color ? e.title : clean(e.textContent) || e.title;
        if (color) b.style.background = e.style.background;
        b.classList.toggle('on', e.classList.contains('on'));
      });
    }
    menu.style.display = 'flex'; openButton.hidden = true;
  }
  function closeMenu() { if (!menu) return; menu.style.display = 'none'; openButton.hidden = !active; }

  /* ---------- 點選 ---------- */
  // 換樂器時帶上 ?cam=1，下一頁自動開啟攝影機
  function follow(link) {
    const url = new URL(link.href, location.href);
    if (/\.html$/.test(url.pathname)) url.searchParams.set('cam', '1');
    location.href = url.href;
  }
  function slide(range, x) {
    const r = range.getBoundingClientRect(), u = Math.max(0, Math.min(1, (x - r.left) / r.width));
    const min = +range.min || 0, max = +range.max || 100;
    range.value = min + (max - min) * u;
    for (const type of ['input', 'change']) range.dispatchEvent(new Event(type, { bubbles:true }));
  }
  function activate(control, x) {
    if (control.disabled) return;
    const reason = MOUSE_ONLY[control.id] || MOUSE_ONLY[control.dataset.act];
    if (reason) return say(reason);
    if (control.type === 'range') return slide(control, x);
    if (control.tagName === 'A') return follow(control);
    control.click();
  }

  /* ---------- 手 ---------- */
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function probe(p, held) {
    const el = document.elementFromPoint(p.x, p.y);
    let control = el?.closest('button, a[href], input[type=range]') || null;
    if (!control && held?.isConnected && shown(held)) {                     // 手會抖，停留中的按鈕給一點寬限
      const r = held.getBoundingClientRect();
      if (p.x > r.left - 16 && p.x < r.right + 16 && p.y > r.top - 16 && p.y < r.bottom + 16) control = held;
    }
    return { control, surface:el?.closest('.sheet, #gMenu, #start') || null };
  }
  function highlight(h, control) {
    if (h.target === control) return;
    h.target?.classList.remove('gHover'); control?.classList.add('gHover');
    h.target = control;
  }
  function release(h) { highlight(h, null); h.ring?.remove(); h.dot?.remove(); h.ring = h.dot = null; h.drag = h.scroll = null; }
  function point(h, progress) {
    if (!h.ring) { h.ring = make('div'); h.ring.className = 'gCursor'; h.dot = make('div'); h.dot.className = 'gDot'; }
    for (const e of [h.ring, h.dot]) { e.style.left = h.p.x + 'px'; e.style.top = h.p.y + 'px'; }
    h.ring.style.setProperty('--p', progress.toFixed(2));
  }
  function update(h, pts, now) {
    const palm = dist(pts[0], pts[9]) || 1, gap = dist(pts[4], pts[8]) / palm;
    const curled = [8, 12, 16, 20].filter(i => dist(pts[0], pts[i]) < palm * 1.15).length;
    const was = h.pinch, pinch = curled < 4 && (was ? gap < .5 : gap < .28 && h.age > 2), onset = pinch && !was;
    h.pinch = pinch; h.age++; h.wrist = pts[0]; h.seen = now;
    const aim = pinch ? { x:(pts[4].x + pts[8].x) / 2, y:(pts[4].y + pts[8].y) / 2 } : pts[8];
    h.p = h.p ? { x:h.p.x + (aim.x - h.p.x) * .55, y:h.p.y + (aim.y - h.p.y) * .55 } : { ...aim };
    const { control, surface } = probe(h.p, h.target);
    // 在介面外開始的捏合（作畫、拉弦）整段都交給樂器
    if (!pinch || onset) h.ui = !!(control || surface || (onset && h.target));
    if (!h.ui) { release(h); return false; }
    let progress = 0;
    if (pinch) {
      if (onset) {
        const hit = control || h.target;
        if (hit?.type === 'range') h.drag = hit;
        else if (hit) { h.fired = hit; activate(hit, h.p.x); }
        else {
          const box = surface?.querySelector('.gGrid') || surface;
          if (box && box.scrollHeight > box.clientHeight) h.scroll = { box, y:h.p.y, top:box.scrollTop };
        }
      }
      if (h.drag) slide(h.drag, h.p.x);
      if (h.scroll) h.scroll.box.scrollTop = h.scroll.top - (h.p.y - h.scroll.y) * 1.6;
      progress = 1;
    } else {
      h.drag = h.scroll = null;
      if (control !== h.target) { highlight(h, control); h.since = now; if (control !== h.fired) h.fired = null; }
      if (!control) h.fired = null;
      else if (h.fired !== control) {
        progress = Math.min(1, (now - h.since) / DWELL);
        if (progress >= 1) {
          activate(control, h.p.x);
          if (control.dataset.repeat) h.since = now; else h.fired = control;
          progress = 0;
        }
      }
    }
    point(h, progress);
    return true;
  }
  function filter(found, now) {
    setup();
    if (!active) { active = true; openButton.hidden = false; }
    const free = new Set(tracked), rest = [];
    for (const pts of found) {
      let h = null, best = Math.max(innerWidth, innerHeight) * .22;
      for (const o of free) { const d = dist(o.wrist, pts[0]); if (d < best) { best = d; h = o; } }
      if (h) free.delete(h); else tracked.push(h = { age:0, pinch:false, wrist:pts[0], since:now });
      if (!update(h, pts, now)) rest.push(pts);
    }
    for (const h of [...tracked]) if (now - h.seen > 300) { release(h); tracked.splice(tracked.indexOf(h), 1); }
    return rest;
  }
  setInterval(() => { const now = performance.now(); for (const h of [...tracked]) if (now - h.seen > 600) { release(h); tracked.splice(tracked.indexOf(h), 1); } }, 300);

  /* ---------- 從別的樂器切換過來 ---------- */
  addEventListener('load', () => {
    if (!new URLSearchParams(location.search).has('cam')) return;
    document.getElementById('goCam')?.click();
    setTimeout(() => {
      const ac = options.audio();
      if (!ac || ac.state === 'running') return;
      setup(); soundBanner = make('button', 'gSound', '瀏覽器暫時擋住聲音：請點一下畫面開啟');
      const wake = () => { ac.resume(); soundBanner.remove(); removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true); };
      addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
      ac.onstatechange = () => { if (ac.state === 'running') soundBanner.remove(); };
    }, 1200);
  });

  window.GestureUI = { filter, config:o => Object.assign(options, o), openMenu, closeMenu };
})();
