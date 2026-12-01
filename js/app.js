/* 家宴 Jiayan — 界面与交互（纯前端，无网络请求） */
(function () {
  'use strict';

  var state = JY.load();
  var view = 'recipes';
  var viewShown = false;   /* 首屏不播「从哪边滑进来」，切换时才播 */
  var detailFrom = 'recipes';   /* 从哪一页点进菜谱详情的，返回时回那儿 */
  var filter = { cat: '全部', q: '' };
  /* 分类图标：统一 24×24、1.7 描边、圆角端点的线性图标，比 emoji 更稳定也更像设计过的 */
  var CAT_PATHS = {
    '炸物': '<path d="M4 10h16l-1.6 8.2a2 2 0 0 1-2 1.8H7.6a2 2 0 0 1-2-1.8Z"/><path d="M8 10 9.4 3.8M12 10V3.4M16 10 14.6 3.8"/>',
    '家常菜': '<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0Z"/><path d="M20.5 11.5H23M3.5 11.5H1"/>',
    '硬菜': '<path d="M3.5 17.5h17"/><path d="M5.5 17.5a6.5 6.5 0 0 1 13 0"/><path d="M12 6.6V5.2"/>',
    '素菜': '<path d="M20 4C10.5 4 4 9 4 15a5 5 0 0 0 5 5c6 0 11-6.5 11-16Z"/><path d="M6.6 17.4C9 13 12.4 10 16 8"/>',
    '主食': '<path d="M3.5 11h17a8.5 8.5 0 0 1-17 0Z"/><path d="M8 8.2c0-2 1.4-2.9 1.4-3.9M12 7.6c0-2.4 1.4-3.3 1.4-4.3M16 8.2c0-2 1.4-2.9 1.4-3.9"/>',
    '汤': '<path d="M4 12h16a8 8 0 0 1-16 0Z"/><path d="M9 8.6c0-2 1.4-2.6 1.4-3.9M14 8.6c0-2 1.4-2.6 1.4-3.9"/>',
    '凉菜': '<path d="M20 4C10.5 4 4 9 4 15a5 5 0 0 0 5 5c6 0 11-6.5 11-16Z"/><path d="M6.6 17.4C9 13 12.4 10 16 8"/>'
  };

  function catIcon(cat, extraClass) {
    var d = CAT_PATHS[cat] || '<circle cx="12" cy="12" r="8.5"/>';
    return '<span class="cat-ico' + (extraClass ? ' ' + extraClass : '') + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg></span>';
  }

  var ALL = '全部';
  var APP_VER = 'v54';   /* 改动时跟着 index.html 的 ?v= 一起升，用来确认没有读到缓存 */

  /* 小线性图标：详情页顶部那几个不用 emoji，跟全局风格保持一致 */
  var ICO_PATHS = {
    user: '<circle cx="12" cy="8" r="3.4"/><path d="M5.5 20c.6-3.4 3.2-5.2 6.5-5.2s5.9 1.8 6.5 5.2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/>',
    leaf: '<path d="M20 4c-8 0-14 3.6-14 10a6 6 0 0 0 6 6c6.4 0 8-6 8-16Z"/><path d="M11 13c2-2.5 4-4 7-5"/>'
  };

  function ico(name) {
    return '<svg class="rm-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICO_PATHS[name] || '') + '</svg>';
  }

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function fmt(n) {
    var v = Math.round(Number(n) * 100) / 100;
    return String(v);
  }

  /* 数字变的时候滚一格：加号往上、减号往下，借的是滚筒步进器的意思 */
  function bumpNumber(el, dir) {
    if (!el || !el.classList) return;
    el.classList.remove('num-up', 'num-down');
    void el.offsetWidth;
    el.classList.add(dir >= 0 ? 'num-up' : 'num-down');
  }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('on'); }, 1900);
  }
  function persist() { if (!JY.save(state)) toast('本地存储不可用，数据仅在本次会话有效'); }

  /* ---------- 照片：IndexedDB ---------- */
  var DB = null;
  function openDB() {
    return new Promise(function (res) {
      if (DB || !window.indexedDB) return res(DB);
      var rq = indexedDB.open('jiayan', 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('photos'); };
      rq.onsuccess = function () { DB = rq.result; res(DB); };
      rq.onerror = function () { res(null); };
    });
  }
  function putPhoto(k, blob) {
    return openDB().then(function (db) {
      if (!db) return;
      return new Promise(function (res) {
        var tx = db.transaction('photos', 'readwrite');
        tx.objectStore('photos').put(blob, k);
        tx.oncomplete = res; tx.onerror = res;
      });
    });
  }
  function getPhoto(k) {
    return openDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (res) {
        var rq = db.transaction('photos').objectStore('photos').get(k);
        rq.onsuccess = function () { res(rq.result || null); };
        rq.onerror = function () { res(null); };
      });
    });
  }
  function delPhoto(k) {
    return openDB().then(function (db) {
      if (!db) return;
      return new Promise(function (res) {
        var tx = db.transaction('photos', 'readwrite');
        tx.objectStore('photos')['delete'](k);
        tx.oncomplete = res; tx.onerror = res;
      });
    });
  }
  function compress(file) {
    return new Promise(function (res) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 640, w = img.width, h = img.height;
        if (w > h && w > max) { h = Math.round(h * max / w); w = max; }
        else if (h >= w && h > max) { w = Math.round(w * max / h); h = max; }
        var cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { res(b); }, 'image/jpeg', 0.72);
      };
      img.onerror = function () { URL.revokeObjectURL(url); res(null); };
      img.src = url;
    });
  }

  /* ---------- 路由 ---------- */
  function route() {
    var h = (location.hash || '#/recommend').replace(/^#\/?/, '');
    var parts = h.split('/');
    if (parts[0] === 'recipe' && parts[1]) { renderDetail(decodeURIComponent(parts[1])); show('detail'); }
    else if (parts[0] === 'pantry') { renderPantry(); show('pantry'); }
    else if (parts[0] === 'shopping') { renderShopping(); show('shopping'); }
    else if (parts[0] === 'logs') { renderLogs(); show('logs'); }
    else if (parts[0] === 'menu') { renderMenu(); show('menu'); }
    else if (parts[0] === 'recommend' || parts[0] === '') { renderRecConds(); show('recommend'); }
    else { renderRecipes(); show('recipes'); }
  }

  function show(v) {
    var prev = view;
    view = v;
    /* 离开菜谱详情就把「刚做完」的提示意图清掉，别带到下次随便翻菜谱时 */
    if (v !== 'detail') {
      justLowNames = [];
      tmLeaveDetail();
    } else {
      if (prev && prev !== 'detail') detailFrom = prev;
      tmEnterDetail();
    }
    $$('.view').forEach(function (el) { el.classList.remove('on'); });
    var map = { recommend: '#v-recommend', menu: '#v-menu', recipes: '#v-recipes', detail: '#v-detail', pantry: '#v-pantry', shopping: '#v-shopping', logs: '#v-logs' };
    var el = $(map[v]); if (el) el.classList.add('on');

    /* 页面切换：按 tab 的左右顺序决定从哪边滑进来，看得出「往哪走」。
       首次进入不播方向动画，用 CSS 里那段轻微上浮就够 */
    if (el && viewShown && prev && prev !== v) {
      var ORDER = ['recommend', 'menu', 'recipes', 'detail', 'pantry', 'shopping', 'logs'];
      var a = ORDER.indexOf(prev), b = ORDER.indexOf(v);
      var dir = (a >= 0 && b >= 0 && b < a) ? -1 : 1;
      el.style.setProperty('--vx', (dir * 18) + 'px');
      el.classList.remove('view-in');
      void el.offsetWidth;
      el.classList.add('view-in');
    }
    viewShown = true;
    var tab = v === 'detail' ? 'recipes' : v;
    var tabEl = null;
    $$('#tabbar a').forEach(function (a) {
      var on = a.dataset.tab === tab;
      a.classList.toggle('on', on);
      if (on) tabEl = a;
    });
    moveTabInk(tabEl);
    window.scrollTo(0, 0);
    refreshLow();
  }

  /* 底栏选中块：换 tab 时翻着过去——途中侧起来、抬一点、压暗一下，落地再展开 */
  function moveTabInk(el) {
    var ink = $('#tabInk');
    if (!ink || !el) return;
    var w = el.offsetWidth, h = el.offsetHeight, x = el.offsetLeft, y = el.offsetTop;
    ink.style.width = w + 'px';
    ink.style.height = h + 'px';
    ink.style.top = y + 'px';

    var prev = parseFloat(ink.getAttribute('data-x'));
    if (isNaN(prev) || !ink.animate) {
      ink.style.transform = 'translateX(' + x + 'px)';
      ink.setAttribute('data-x', x);
      return;
    }
    if (prev === x) {
      ink.style.transform = 'translateX(' + x + 'px)';
      return;
    }

    var turn = x > prev ? -180 : 180;
    ink.style.transform = 'translateX(' + x + 'px) rotateY(' + turn + 'deg)';
    ink.animate([
      { transform: 'translateX(' + prev + 'px) rotateY(0deg)', filter: 'brightness(1)' },
      {
        transform: 'translateX(' + ((prev + x) / 2) + 'px) translateZ(12px) rotateY(' + (turn / 2) + 'deg) scaleY(1.1)',
        filter: 'brightness(.9)', offset: 0.5
      },
      { transform: 'translateX(' + x + 'px) rotateY(' + turn + 'deg)', filter: 'brightness(1)' }
    ], { duration: 440, easing: 'cubic-bezier(.45,.05,.25,1)' });
    ink.setAttribute('data-x', x);
  }

  /* ---------- 低量提醒 ---------- */
  function refreshLow() {
    var low = JY.lowList(state);
    /* 都补回来了就把「已看过」清掉，下次再低还能提醒一次 */
    if (!low.length && (state.lowAck || []).length) {
      state.lowAck = [];
      persist();
    }
    var pend = JY.lowPending(state);
    var b = $('#lowBadge');
    if (!b) return;
    b.hidden = !pend.length;
    b.textContent = pend.length;
  }

  /* ---------- 菜谱列表 ---------- */
  function renderRecipes() {
    var cats = [ALL];
    JY.recipes().forEach(function (r) { if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category); });
    $('#cats').innerHTML = cats.map(function (c) {
      return '<button class="chip' + (filter.cat === c ? ' on' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');

    var q = filter.q.trim().toLowerCase();
    var list = JY.recipes().filter(function (r) {
      if (filter.cat !== ALL && r.category !== filter.cat) return false;
      if (!q) return true;
      if (r.name.toLowerCase().indexOf(q) >= 0) return true;
      return (r.ingredients || []).some(function (i) { return String(i.name).toLowerCase().indexOf(q) >= 0; });
    });

    if (!list.length) {
      $('#recipeList').innerHTML = '<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><p>没找到这道菜，换个关键词试试</p></div>';
      return;
    }
    /* 有菜停在半截就在列表最上面给一条「接着做」，不用自己翻回去找 */
    var doing = q ? null : JY.cookingNow(state)[0];
    var doingR = doing ? JY.findRecipe(doing.id) : null;
    var doingHtml = doingR
      ? '<button type="button" class="doing-card" data-id="' + esc(doingR.id) + '">' +
        '<span class="d-k">还在做</span>' +
        '<b>' + esc(doingR.name) + '</b>' +
        '<span class="d-p">' + doing.done + '/' + (doingR.steps || []).length + ' 步</span>' +
        '</button>'
      : '';

    $('#recipeList').innerHTML = doingHtml + list.map(function (r, i) {
      var af = r.airfryer && r.airfryer.usable;
      var imp = JY.isImported(r);
      var mine = JY.isManual(r);
      return '<div class="rcard" data-id="' + esc(r.id) + '" style="animation-delay:' + Math.min(i, 9) * 26 + 'ms">' +
        catIcon(r.category) +
        '<div class="rb">' +
          '<h3><span class="nm">' + esc(r.name) + '</span>' +
            (af ? '<span class="tag af">空气炸锅</span>' : '') +
            (mine ? '<span class="tag src">自己写的</span>' : (imp ? '<span class="tag src">收来的</span>' : '')) +
          '</h3>' +
          '<div class="rmeta sub"><span>' + esc(r.serving || '') + '</span>' +
            '<span class="vsep"></span><span>' + esc(r.time || '') + '</span></div>' +
          (imp && !mine && r.source && r.source.site ? '<div class="src-line">来自 ' + esc(r.source.site) + '</div>' : '') +
        '</div>' +
        '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>' +
        '</div>';
    }).join('');
  }

  /* ---------- 详情 ---------- */
  function renderDetail(id) {
    var r = JY.findRecipe(id);
    if (!r) { $('#v-detail').innerHTML = '<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12l1 5H5z"/><path d="M5 8h14v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/></svg><p>菜谱不存在</p></div>'; return; }

    var miss = JY.missingFor(state, r);
    var dsp = JY.missingSplitFor(state, r);
    var missMap = {};
    miss.missing.forEach(function (m) { missMap[m.name] = m; });
    var cartSet = {};
    dsp.cart.forEach(function (m) { cartSet[JY.normName(m.name)] = 1; });

    var ings = (r.ingredients || []).map(function (i) {
      var item = null, n = JY.normName(i.name);
      for (var k = 0; k < state.pantry.length; k++) {
        if (JY.normName(state.pantry[k].name) === n) { item = state.pantry[k]; break; }
      }
      var bad = missMap[item ? item.name : n];
      /* 缺了和「缺了但已经记在清单上」是两回事，别都用红色吓人 */
      var pend = !!(bad && cartSet[n]);
      var tagTxt = item ? ('库存 ' + fmt(item.qty) + esc(item.unit)) : '未入库';
      if (pend) tagTxt += ' · 已记清单';
      return '<div class="ing' + (bad ? (pend ? ' pending' : ' short') : '') + '">' +
        '<span class="n">' + esc(i.name) +
        '<span class="have' + (bad ? (pend ? ' pending' : ' no') : '') + '">' + tagTxt + '</span>' +
        '</span><span class="q">' + esc(i.qty) + '</span></div>';
    }).join('');

    /* 做法步骤可以一条条划掉：做到第几步、还剩几步，一眼看得出。
       划到哪儿是存下来的——中途去看别的菜、刷新页面都还能接着做 */
    var doneSteps = JY.cookProgress(state, r.id);
    var steps = (r.steps || []).map(function (s, i) {
      var on = doneSteps.indexOf(i) >= 0;
      return '<li data-si="' + i + '" role="checkbox" tabindex="0" aria-checked="' + (on ? 'true' : 'false') + '"' +
        (on ? ' class="on"' : '') + '>' +
        '<span class="stx">' + esc(s) + '</span></li>';
    }).join('');

    /* 只在真的能用空气炸锅时给温度和时长；用不上就整块不出现，
       不写一句「不适用」占地方——显示得出来就代表能用 */
    var af = r.airfryer;
    var afHtml = '';
    if (af && af.usable) {
      afHtml = '<div class="block"><h3><span class="dot"></span>空气炸锅也能做</h3>' +
        '<div class="afbox"><span class="af-k">' + esc(af.temp || '') + '</span><span class="af-k">' + esc(af.time || '') + '</span></div>' +
        (af.note ? '<div class="note" style="margin-top:10px">' + esc(af.note) + '</div>' : '') + '</div>';
    }

    /* 只为「刚做完这道菜、有食材掉到线下」提示一次；平时浏览菜谱不该被库存通知打扰 */
    var lowNow = (lowHintOff || !justLowNames.length) ? [] : JY.lowList(state).filter(function (p) {
      return justLowNames.indexOf(JY.normName(p.name)) >= 0;
    });
    justLowNames = [];
    var lowHtml = lowNow.length
      ? '<div class="lowhint">' +
        '<span>刚做完这道，' + esc(lowNow.slice(0, 3).map(function (p) { return p.name; }).join('、')) +
        (lowNow.length > 3 ? ' 等' : '') + ' 到提醒线了</span>' +
        '<button class="btn sm" id="lowAddAll">加进清单</button>' +
        '<button class="x" id="lowOff" aria-label="先不管">×</button>' +
        '</div>'
      : '';

    $('#v-detail').innerHTML =
      '<button type="button" class="back" id="btnBack">' +
      '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>' +
      '返回</button>' +
      lowHtml +
      '<div class="detail-hero">' +
      '<div class="kicker">' + esc(r.category || '') + '</div>' +
      '<h1>' + esc(r.name) + '</h1>' +
      '<div class="rmeta">' +
        '<span>' + ico('user') + esc(r.serving || '') + '</span>' +
        '<span>' + ico('clock') + esc(r.time || '') + '</span>' +
        '<span>' + ico('leaf') + (r.ingredients || []).length + ' 种食材</span>' +
      '</div></div>' +

      '<div class="block"><h3><span class="dot"></span>食材</h3>' + ings + '</div>' +
      (r.induction ? '<div class="block"><h3><span class="dot"></span>火候</h3><div class="note">' + esc(r.induction) + '</div></div>' : '') +
      '<div class="block"><h3><span class="dot"></span>做法<span class="stp-hint" id="stepHint"></span>' +
        '<button type="button" class="stp-reset" id="stepReset" hidden>重来</button></h3>' +
        '<ol class="steps" id="stepList">' + steps + '</ol></div>' +
      afHtml +
      (r.tips ? '<div class="block"><h3><span class="dot"></span>小贴士</h3><div class="note">' + esc(r.tips) + '</div></div>' : '') +

      (JY.isManual(r)
        ? '<div class="block"><h3><span class="dot"></span>来源</h3>' +
          '<div class="note">这道菜是你自己写进来的。</div></div>'
        : (JY.isImported(r) ? '<div class="block"><h3><span class="dot"></span>来源</h3>' +
          '<div class="note">这道菜是从「' + esc(r.source.site) + '」收进来的' +
          (r.source.title && r.source.title !== r.name ? '（原标题：' + esc(r.source.title) + '）' : '') +
          '，做法与用料照原文整理，没有经过改写。</div></div>' : '')) +

      '<div class="actions"><button class="btn" id="btnMiss">看看缺什么</button>' +
      '<button class="btn primary" id="btnCook">做好了</button></div>' +
      '<div class="actions" style="margin-top:0"><button class="btn ghost" id="btnTimer">计时器</button>' +
      '<button class="btn ghost" id="btnShareRecipe">分享这道</button>' +
      (JY.isImported(r) ? '<button class="btn ghost" id="btnRemove">从菜谱书里移除</button>' : '') + '</div>' +
      '<p style="text-align:center;font-size:11.5px;color:#a99e91;margin:10px 0 4px">' +
      '库存已按这份菜谱实时核对' +
      (miss.missing.length
        ? '，缺 ' + miss.missing.length + ' 项' + (dsp.cart.length ? '（其中 ' + dsp.cart.length + ' 样已在购物清单）' : '')
        : '') + '</p>';

    if ($('#btnBack')) {
      $('#btnBack').onclick = function () {
        location.hash = '#/' + (detailFrom === 'detail' ? 'recipes' : detailFrom);
      };
    }

    if ($('#btnRemove')) {
      $('#btnRemove').onclick = function () {
        openSheet('<h2>移除「' + esc(r.name) + '」？</h2><p class="sub">只从你的菜谱书里删掉，浏览器里的原始网页不受影响。</p>' +
          '<div class="actions"><button class="btn ghost" data-close>算了</button>' +
          '<button class="btn primary" id="doRemove">移除</button></div>');
        bindClose();
        $('#doRemove').onclick = function () {
          JY.removeRecipe(state, r.id);
          persist();
          closeSheet();
          toast('已移除');
          location.hash = '#/recipes';
        };
      };
    }

    $('#btnMiss').onclick = function () { missSheet(r, miss); };
    $('#btnCook').onclick = function () { cookSheet(r); };
    $('#btnShareRecipe').onclick = function () { shareRecipe(r); };

    /* 步骤划线：点一条划掉一条，标题右边显示还剩几步；进度随手存下来 */
    (function bindSteps() {
      var list = $('#stepList');
      if (!list) return;
      var hint = $('#stepHint');
      var reset = $('#stepReset');

      function paint() {
        if (!hint) return;
        var all = list.querySelectorAll('li').length;
        var done = list.querySelectorAll('li.on').length;
        hint.textContent = done ? ('还剩 ' + (all - done) + ' 步') : ('共 ' + all + ' 步');
        if (reset) reset.hidden = !done;
      }

      function save() {
        var idx = $$('li.on', list).map(function (li) { return Number(li.dataset.si); });
        JY.setCookProgress(state, r.id, idx);
        persist();
      }

      function toggle(li) {
        var on = !li.classList.contains('on');
        li.classList.toggle('on', on);
        li.setAttribute('aria-checked', on ? 'true' : 'false');
        paint();
        save();
      }

      list.onclick = function (e) {
        var li = e.target.closest ? e.target.closest('li[data-si]') : null;
        if (li) toggle(li);
      };
      list.onkeydown = function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var li = e.target.closest ? e.target.closest('li[data-si]') : null;
        if (!li) return;
        e.preventDefault();
        toggle(li);
      };
      if (reset) {
        reset.onclick = function () {
          JY.clearCookProgress(state, r.id);
          persist();
          renderDetail(r.id);
          toast('从头开始，步骤都回来了');
        };
      }
      paint();
    })();
    tmLoadRecipe(r);
    if ($('#btnTimer')) {
      $('#btnTimer').onclick = function () {
        var box = $('#tmFloat');
        tmShow(!box || box.hidden);
      };
    }

    if ($('#lowAddAll')) {
      $('#lowAddAll').onclick = function () {
        lowNow.forEach(function (p) {
          /* 补到提醒线以上，并按能买到的量折算（不给你「买 5ml」这种单子） */
          var buy = JY.purchaseFor(state, { name: p.name, num: Math.max(1, Number(p.low) || 1), unit: p.unit });
          JY.addShopping(state, p.name, buy.num, buy.unit);
        });
        persist();
        toast('已加入购物清单 ' + lowNow.length + ' 样');
        renderDetail(r.id);
      };
    }
    if ($('#lowOff')) {
      $('#lowOff').onclick = function () {
        lowHintOff = true;
        renderDetail(r.id);
      };
    }
  }

  /* ---------- 缺料弹层（勾选要买的） ---------- */
  function missSheet(r, miss) {
    var sp = JY.missingSplitFor(state, r);
    var need = sp.need, cart = sp.cart;
    var unsure = (miss.unsure || []).length
      ? '<p class="sub" style="margin-top:12px">这些用量是「' + esc(miss.unsure.map(function (u) { return u.name; }).slice(0, 6).join('、')) + '」等模糊描述，无法精确核对，请自己看一眼。</p>' : '';
    var cartTxt = cart.length
      ? '<p class="sub" style="margin-top:12px">另有 ' + cart.length + ' 样已经在购物清单待买：' +
        esc(cart.map(function (m) { return m.name; }).slice(0, 6).join('、')) + '，买回来勾选就入库。</p>'
      : '';

    if (!need.length) {
      openSheet('<h2>' + (cart.length ? '缺的都在购物清单里了' : '食材齐全') + '</h2>' +
        '<p class="sub">' + (cart.length ? '这道菜还差 ' + cart.length + ' 样，已经记在购物清单上，不用重复添加。' : '这道菜的食材库存都够，直接开火吧。') + '</p>' +
        cartTxt + unsure +
        '<div class="actions"><button class="btn ghost" data-close>知道了</button>' +
        (cart.length ? '<button class="btn primary" id="goShop">去购物清单</button>' : '') + '</div>');
      if ($('#goShop')) {
        $('#goShop').onclick = function () { closeSheet(); location.hash = '#/shopping'; };
      }
      return;
    }

    var picks = need.map(function (m, i) {
      var buy = JY.purchaseFor(state, m);
      var q = '买 ' + fmt(buy.num) + esc(buy.unit || '');
      var sub = m.reason === 'no-stock'
        ? ('冰箱里没有 · 菜谱需 ' + esc(m.need))
        : ('菜谱需 ' + esc(m.need) + '，现有 ' + fmt(m.have) + esc(m.unit || ''));
      return '<button class="pick on" data-mi="' + i + '" role="checkbox" aria-checked="true">' +
        '<span class="pk-box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 5 5L19 7"/></svg></span>' +
        '<span class="pk-n">' + esc(m.name) + '<small>' + sub + '</small></span>' +
        '<span class="pk-q">' + q + '</span>' +
        '</button>';
    }).join('');

    openSheet('<h2>还缺 ' + need.length + ' 样</h2>' +
      '<p class="sub">' + esc(r.name) + ' · 勾选这次要买的，缺着也能开做</p>' +
      '<div class="picks">' + picks + '</div>' + cartTxt + unsure +
      '<div class="actions"><button class="btn ghost" data-close>先不买</button>' +
      '<button class="btn ghost" id="missCook">就这样开做</button>' +
      '<button class="btn primary" id="addSel">加入购物清单</button></div>');

    var on = need.map(function () { return true; });

    function syncBtn() {
      var n = on.filter(Boolean).length;
      var btn = $('#addSel');
      btn.textContent = n ? '加入购物清单（' + n + ' 样）' : '没选中要买的';
      btn.disabled = !n;
    }

    $$('[data-mi]').forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.mi);
        on[i] = !on[i];
        b.classList.toggle('on', on[i]);
        b.setAttribute('aria-checked', on[i] ? 'true' : 'false');
        syncBtn();
      };
    });
    syncBtn();

    $('#addSel').onclick = function () {
      var items = need.filter(function (_, i) { return on[i]; }).map(function (m) {
        var buy = JY.purchaseFor(state, m);
        return { name: m.name, num: buy.num, unit: buy.unit };
      });
      JY.addShoppingMany(state, items);
      persist();
      closeSheet();
      toast('已加入购物清单 ' + items.length + ' 样');
      if (view === 'shopping') renderShopping();
    };

    /* 缺着也能做：直接进「做好了」流程，库存怎么扣由用户自己决定 */
    $('#missCook').onclick = function () {
      closeSheet();
      cookSheet(r);
    };
  }

  /* ---------- 做菜 ---------- */
  var pendingPhoto = null;
  var lowHintOff = false;   /* 点过「先不管」就把低量提示条收起来，本次会话不再烦 */
  var justLowNames = [];    /* 刚做完这道菜才掉到线下的那样，提示条只为它出现 */

  /* ---------- 做菜计时：倒计时 / 秒表，悬浮窗可拖可收 ---------- */
  var tm = {
    mode: 'down',   /* down = 倒计时，up = 秒表 */
    target: 300,    /* 倒计时设定的总时长 */
    left: 300,      /* 倒计时剩余 */
    elapsed: 0,     /* 秒表已用 */
    running: false, iv: null,
    collapsed: false, autoCollapsed: false, pos: null,
    recipeId: null, recipeName: '',   /* 这个计时器是为哪道菜开的 */
    userSet: false, /* 用户自己选过时长，别再被菜谱默认值盖掉 */
    steps: [],      /* 当前菜谱里能用的步骤时间 */
    /* 跑起来时按「时刻」记，不靠一秒一次的自减：
       endsAt = 倒计时结束时刻，upStart = 本段秒表起点，elapsedBase = 本段之前已用 */
    endsAt: 0, upStart: 0, elapsedBase: 0
  };

  function tmFmt(s) {
    s = Math.max(0, Math.round(s));
    var m = Math.floor(s / 60), ss = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
  }

  function tmStop() {
    if (tm.iv) { clearInterval(tm.iv); tm.iv = null; }
    if (tm.running && tm.mode === 'up') tm.elapsedBase = tm.elapsed;
    tm.running = false;
    tm.endsAt = 0;
    tm.upStart = 0;
  }

  /* ---------- 计时器存档 ---------- */
  /* 倒计时存的是「结束时刻」而不是剩余秒数：页面被浏览器回收、
     在后台被节流，回来按真实时间一算就知道还剩多少，不会白等也不会错点。 */
  function tmSave() {
    var box = $('#tmFloat');
    state.timer = {
      recipeId: tm.recipeId || null,
      recipeName: tm.recipeName || '',
      mode: tm.mode,
      running: !!tm.running,
      target: tm.target,
      left: tm.left,
      elapsed: tm.elapsed,
      endsAt: tm.endsAt || 0,
      upStart: tm.upStart || 0,
      elapsedBase: tm.elapsedBase || 0,
      collapsed: !!tm.collapsed,
      shown: !!(box && !box.hidden)
    };
    persist();
  }

  function tmForget() {
    if (!state.timer) return;
    delete state.timer;
    persist();
  }

  /* 每秒一次，外加「页面重新可见」「从存档恢复」时各补一次校准 */
  function tmTick() {
    if (!tm.running) return;
    if (tm.mode === 'down') {
      var left = Math.round((tm.endsAt - Date.now()) / 1000);
      if (left <= 0) {
        tm.left = 0;
        tmStop();
        tmSave();
        tmPaint();
        toast('时间到了');
        if (navigator.vibrate) navigator.vibrate([220, 120, 220]);
        return;
      }
      tm.left = left;
    } else {
      tm.elapsed = (tm.elapsedBase || 0) + Math.floor((Date.now() - (tm.upStart || Date.now())) / 1000);
    }
    tmPaint();
  }

  /* 从存档接着算：把跑着的倒计时/秒表按真实时间接回来 */
  function tmRestore() {
    var s = state && state.timer;
    if (!s || !s.mode) return;
    tm.mode = s.mode === 'up' ? 'up' : 'down';
    tm.target = Math.max(1, Number(s.target) || 300);
    tm.left = Math.max(0, Number(s.left) || 0);
    tm.elapsed = Math.max(0, Number(s.elapsed) || 0);
    tm.elapsedBase = Math.max(0, Number(s.elapsedBase) || 0);
    tm.recipeId = s.recipeId || null;
    tm.recipeName = s.recipeName || '';
    tm.collapsed = !!s.collapsed;
    tm.userSet = true;

    var late = false;
    if (s.running) {
      if (tm.mode === 'down') {
        var left = Math.round((Number(s.endsAt) - Date.now()) / 1000);
        if (left > 0) {
          tm.left = left;
          tm.running = true;
          tm.endsAt = Number(s.endsAt);
        } else {
          tm.left = 0;
          late = true;
        }
      } else {
        tm.upStart = Number(s.upStart) || Date.now();
        tm.elapsed = tm.elapsedBase + Math.floor((Date.now() - tm.upStart) / 1000);
        tm.running = true;
      }
    }

    tmPaint();
    tmPaintQuick();
    if (s.shown) tmShow(true, true);
    if (tm.running) {
      if (tm.iv) clearInterval(tm.iv);
      tm.iv = setInterval(tmTick, 1000);
    }
    if (late) {
      tmSave();
      toast('这道菜的计时在你离开的时候到点了');
      if (navigator.vibrate) navigator.vibrate([220, 120, 220]);
    }
  }

  var RING_C = 2 * Math.PI * 52;   /* 和 index.html 里 circle r=52 对应 */

  function tmPaint() {
    var txt = tmFmt(tm.mode === 'down' ? tm.left : tm.elapsed);
    var isDone = tm.mode === 'down' && tm.left <= 0;

    var t = $('#tmfTime');
    if (t) { t.textContent = txt; t.classList.toggle('done', isDone); }
    var mini = $('#tmfTimeMini');
    if (mini) mini.textContent = txt;

    /* 环形进度：倒计时看剩余比例；秒表没有总量，就每分钟绕一圈 */
    var ring = $('#tmfRing');
    if (ring) {
      var ratio;
      if (tm.mode === 'down') ratio = tm.target > 0 ? Math.max(0, Math.min(1, tm.left / tm.target)) : 0;
      else ratio = (tm.elapsed % 60) / 60;
      ring.style.strokeDashoffset = (RING_C * (1 - ratio)).toFixed(1);
    }
    var dial = $('#tmfDial');
    if (dial) dial.classList.toggle('done', isDone);

    var b = $('#tmfToggle');
    if (b) b.textContent = tm.running ? '暂停' : '开始';
    var box = $('#tmFloat');
    if (box) box.classList.toggle('collapsed', tm.collapsed);
    var down = $('#tmfDown');
    if (down) down.hidden = tm.mode !== 'down';
    var td = $('#tmfTabDown'), tu = $('#tmfTabUp');
    if (td) td.classList.toggle('on', tm.mode === 'down');
    if (tu) tu.classList.toggle('on', tm.mode === 'up');

    /* 「回到这道菜」：只有不在那道菜的详情页时才露出来 */
    var go = $('#tmfGoRecipe');
    if (go) {
      var canGo = !!(tm.recipeId && !tmOnRecipe());
      go.hidden = !canGo;
      if (canGo) go.textContent = '回到「' + (tm.recipeName || '这道菜') + '」';
    }
  }

  /* 菜谱步骤里的时间 → 快捷档；没有就用默认几档 */
  function tmPaintQuick() {
    var box = $('#tmfQuick');
    if (!box) return;
    var list = tm.steps.length
      ? tm.steps
      : [{ sec: 60, label: '1 分' }, { sec: 180, label: '3 分' }, { sec: 300, label: '5 分' },
         { sec: 600, label: '10 分' }, { sec: 900, label: '15 分' }];
    box.innerHTML = list.map(function (x, i) {
      return '<button type="button" data-tmf="' + x.sec + '" title="' + esc(x.step || x.label) + '">' +
        esc(x.label) + '</button>';
    }).join('');
    $$('[data-tmf]', box).forEach(function (b) {
      b.onclick = function () {
        tmSetDown(Number(b.dataset.tmf));
        if (b.title) toast('倒计时 ' + b.title);
      };
    });
  }

  function tmSetDown(sec) {
    tm.userSet = true;
    tmStop();
    tm.mode = 'down';
    tm.target = sec;
    tm.left = sec;
    tmPaint();
    tmSave();
  }

  function tmSetUp() {
    tm.userSet = true;
    tmStop();
    tm.mode = 'up';
    tmPaint();
    tmSave();
  }

  /* 复位：倒计时回到你设定的那个时长，秒表回到 0 */
  function tmReset() {
    tmStop();
    if (tm.mode === 'down') tm.left = tm.target;
    else { tm.elapsed = 0; tm.elapsedBase = 0; }
    tmPaint();
    tmSave();
  }

  function tmStart() {
    if (tm.running) {
      tmTick();
      tmStop();
      tmSave();
      tmPaint();
      return;
    }
    if (tm.mode === 'down' && tm.left <= 0) tm.left = tm.target;
    tm.running = true;
    if (tm.mode === 'down') tm.endsAt = Date.now() + tm.left * 1000;
    else { tm.elapsedBase = tm.elapsed; tm.upStart = Date.now(); }
    tmSave();
    tmPaint();
    if (tm.iv) clearInterval(tm.iv);
    tm.iv = setInterval(tmTick, 1000);
  }

  function tmShow(on, quiet) {
    var box = $('#tmFloat');
    if (!box) return;
    var changed = box.hidden === !!on;
    box.hidden = !on;
    if (on) { tmPaintQuick(); tmPaint(); tmClamp(); }
    if (changed && !quiet) tmSave();
  }

  /* 浮动面板不许跑出屏幕：横屏、键盘弹起把视口压矮时，头部（关掉按钮在那儿）会被顶到屏幕外，
     看上去就成了「关不掉」。所以位置随时夹回视口以内。 */
  function tmClamp() {
    var box = $('#tmFloat');
    if (!box || box.hidden) return;
    var vv = window.visualViewport;
    var W = Math.round((vv && vv.width) || window.innerWidth || 375);
    var H = Math.round((vv && vv.height) || window.innerHeight || 700);
    var r = box.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var l = Math.min(Math.max(4, r.left), Math.max(4, W - r.width - 4));
    var t = Math.min(Math.max(4, r.top), Math.max(4, H - r.height - 4));
    if (Math.abs(l - r.left) < 1 && Math.abs(t - r.top) < 1) return;
    box.style.left = l + 'px';
    box.style.top = t + 'px';
    box.style.right = 'auto';
    box.style.bottom = 'auto';
    tm.pos = { left: l, top: t };
  }

  /* 走出菜谱页：没在跑的收起来，跑着的收成一条，别整块面板糊在别的页面上 */
  function tmLeaveDetail() {
    var box = $('#tmFloat');
    if (!box || box.hidden) return;
    if (tm.running) {
      if (!tm.collapsed) { tm.collapsed = true; tm.autoCollapsed = true; tmPaint(); tmClamp(); }
    } else {
      tm.collapsed = false;
      tmShow(false);
    }
  }

  /* 回到菜谱页：刚才因为离开而收成一条的，自动摊回来；用户自己收的保持原样 */
  function tmEnterDetail() {
    if (!tm.autoCollapsed) return;
    tm.autoCollapsed = false;
    tm.collapsed = false;
    tmPaint();
    tmClamp();
  }

  /* 现在是不是已经站在正在做的那道菜的详情页上 */
  function tmOnRecipe() {
    return !!(tm.recipeId && location.hash === '#/recipe/' + encodeURIComponent(tm.recipeId));
  }

  /* 从别的页面直接走回正在做的那道菜 */
  function tmBackToRecipe() {
    if (!tm.recipeId) return;
    location.hash = '#/recipe/' + encodeURIComponent(tm.recipeId);
  }

  /* 换到另一道菜时，把这道菜步骤里的时间摆上来；用户自己设过就不打扰他 */
  function tmLoadRecipe(r) {
    var steps = JY.stepTimers(r);
    tm.steps = steps;
    /* 正在计时的那道菜还在灶上，翻别的菜谱不能把「这是谁的计时」改掉 */
    if (!tm.running) {
      tm.recipeId = r.id;
      tm.recipeName = r.name;
    }
    if (!tm.userSet && !tm.running) {
      tmStop();
      tm.mode = 'down';
      tm.target = steps.length ? steps[0].sec : 300;
      tm.left = tm.target;
    }
    tmPaintQuick();
    tmPaint();
  }

  /* 拖动：整块面板按着走，按钮和输入框除外；收起态点一下时间条就展开 */
  function bindTimerDrag() {
    var box = $('#tmFloat');
    if (!box) return;

    var down = false, moved = false, sx = 0, sy = 0, sl = 0, st = 0;
    var THRESHOLD = 4;

    function onMove(e) {
      if (!down) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved) {
        if (Math.abs(dx) < THRESHOLD && Math.abs(dy) < THRESHOLD) return;
        moved = true;
        box.style.left = sl + 'px';
        box.style.top = st + 'px';
        box.style.right = 'auto';
        box.style.bottom = 'auto';
        box.classList.add('dragging');
      }
      var nl = sl + dx, nt = st + dy;
      var vv = window.visualViewport;
      var VW = Math.round((vv && vv.width) || window.innerWidth || 375);
      var VH = Math.round((vv && vv.height) || window.innerHeight || 700);
      var maxL = Math.max(4, VW - (box.offsetWidth || 208) - 4);
      var maxT = Math.max(4, VH - (box.offsetHeight || 150) - 4);
      nl = Math.min(Math.max(4, nl), maxL);
      nt = Math.min(Math.max(4, nt), maxT);
      box.style.left = nl + 'px';
      box.style.top = nt + 'px';
      tm.pos = { left: nl, top: nt };
    }

    function onUp() {
      if (!down) return;
      down = false;
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      if (moved) {
        box.classList.remove('dragging');
        tm.justDragged = true;
        setTimeout(function () { tm.justDragged = false; }, 260);
      } else if (box.classList.contains('collapsed')) {
        /* 收起时点一下：不在那道菜的页面上就直接走回去，已经在了就摊开面板 */
        if (tm.recipeId && !tmOnRecipe()) {
          tmBackToRecipe();
        } else {
          tm.collapsed = false;
          tm.autoCollapsed = false;
          tmPaint();
        }
      }
    }

    box.addEventListener('pointerdown', function (e) {
      var t = e.target;
      if (t && t.closest && (t.closest('#tmfMin') || t.closest('button') || t.closest('input'))) return;
      var rect = box.getBoundingClientRect();
      down = true;
      moved = false;
      sx = e.clientX; sy = e.clientY;
      sl = rect.left; st = rect.top;
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    });
  }

  function bindTimer() {
    var box = $('#tmFloat');
    if (!box) return;
    if (tm.pos) {
      box.style.left = tm.pos.left + 'px';
      box.style.top = tm.pos.top + 'px';
      box.style.right = 'auto';
      box.style.bottom = 'auto';
    }
    if ($('#tmfTabDown')) {
      $('#tmfTabDown').onclick = function () {
        if (tm.justDragged) return;
        tm.mode = 'down';
        tmStop();
        tmPaint();
      };
    }
    if ($('#tmfTabUp')) {
      $('#tmfTabUp').onclick = function () {
        if (tm.justDragged) return;
        tmSetUp();
      };
    }
    if ($('#tmfToggle')) $('#tmfToggle').onclick = tmStart;
    if ($('#tmfReset')) $('#tmfReset').onclick = tmReset;
    if ($('#tmfGoRecipe')) $('#tmfGoRecipe').onclick = tmBackToRecipe;
    if ($('#tmfMin')) {
      $('#tmfMin').onclick = function () {
        tm.collapsed = !tm.collapsed;
        tm.autoCollapsed = false;
        tmPaint();
      };
    }
    if ($('#tmfClose')) {
      $('#tmfClose').onclick = function () {
        tmStop();
        tm.collapsed = false;
        tm.autoCollapsed = false;
        tmShow(false, true);
        tmForget();
      };
    }
    if ($('#tmfSetCustom')) {
      $('#tmfSetCustom').onclick = function () {
        var m = Number(($('#tmfMinIn').value || '0').trim()) || 0;
        var s = Number(($('#tmfSecIn').value || '0').trim()) || 0;
        var sec = Math.round(m * 60 + s);
        if (!sec) { toast('先写个时长'); return; }
        if (sec > 7200) { toast('最多 2 小时'); return; }
        tmSetDown(sec);
        toast('倒计时 ' + tmFmt(sec));
      };
    }
    bindTimerDrag();
    tmPaint();
  }


  function cookSheet(r) {
    var miss = JY.missingFor(state, r);
    var last = JY.lastCookFor(state, r.id);
    var willDeduct = [];
    (r.ingredients || []).forEach(function (ing, idx) {
      var n = JY.normName(ing.name);
      for (var i = 0; i < state.pantry.length; i++) {
        var p = state.pantry[i];
        if (JY.normName(p.name) === n) {
          var pq = JY.parseQty(ing.qty);
          var need = pq ? JY.toStockUnit(p, pq) : null;
          if (need != null) {
            willDeduct.push({
              idx: idx, name: p.name, need: need, unit: p.unit, qty: p.qty,
              plan: ing.qty, ref: p,
              /* 输入框用菜谱自己的单位（g / 个 / 根），别给用户看「0.06 袋」 */
              pu: pq && pq.unit ? JY.normUnit(pq.unit) || pq.unit : p.unit,
              pnum: pq ? pq.num : null
            });
          }
          break;
        }
      }
    });

    /* 上一次做这道菜的实际情况，作为这次默认值 */
    function lastAmt(name) {
      if (!last || !Array.isArray(last.actual)) return null;
      var a = last.actual.filter(function (x) { return JY.normName(x.name) === JY.normName(name); })[0];
      return a && a.amount != null && isFinite(Number(a.amount)) ? Number(a.amount) : null;
    }

    var servDefault = (last && last.servings) ? last.servings : '';
    if (!servDefault) {
      var sm = String(r.serving || '').match(/\d+(?:\.\d+)?/);
      servDefault = sm ? sm[0] : '';
    }
    var minDefault = (last && last.minutes) ? last.minutes : (JY.parseMinutes(r.time) || '');
    var lastTxt = (last && (last.servings || last.minutes))
      ? '<p class="mini" style="text-align:left;margin:0 2px 8px">上次做：' +
        esc([last.servings ? last.servings + ' 人份' : '', last.minutes ? last.minutes + ' 分钟' : ''].filter(Boolean).join(' · ')) +
        '，用量已按上次填好</p>'
      : '';

    var rows = willDeduct.map(function (d, i) {
      var la = lastAmt(d.name);
      /* 默认值按菜谱单位显示：上次用了菜谱量的几成，就填几成 */
      var def;
      if (la != null && d.need > 0) def = Math.round((d.pnum == null ? 1 : d.pnum) * (la / d.need) * 1000) / 1000;
      else def = d.pnum == null ? d.need : d.pnum;
      return '<div class="use-row">' +
        '<span class="un">' + esc(d.name) +
        '<small>菜谱 ' + esc(d.plan || '') + ' · 现有 ' + fmt(d.qty) + esc(d.unit) + '</small></span>' +
        '<input class="use-in" type="number" inputmode="decimal" step="any" min="0" data-use="' + i + '" ' +
        'value="' + fmt(def) + '" aria-label="' + esc(d.name) + ' 实际用量">' +
        '<span class="uu">' + esc(d.pu || d.unit) + '</span>' +
        '</div>';
    }).join('');

    pendingPhoto = null;
    openSheet('<h2>做好了：' + esc(r.name) + '</h2>' +
      '<p class="sub">记一下这次的实际情况，下次照着参考</p>' +
      lastTxt +
      '<div class="field" style="margin:10px 0 6px">' +
        '<label class="uf"><input id="cookServ" inputmode="decimal" placeholder="几" value="' + esc(String(servDefault)) + '"><span>人份</span></label>' +
        '<label class="uf"><input id="cookMin" inputmode="numeric" placeholder="多久" value="' + esc(String(minDefault)) + '"><span>分钟</span></label>' +
      '</div>' +
      (rows
        ? '<h3 class="sh-t" style="margin-top:14px">实际用了多少</h3>' +
          '<p class="sh-s">默认按菜谱量，用得不一样就直接改</p>' + rows
        : '<p class="sub">这份菜谱的食材都还没入库，不会扣任何库存。</p>') +
      (miss.missing.length ? '<div class="note warn" style="margin:10px 0">注意：有 ' + miss.missing.length + ' 项食材库存不足，扣减会停到 0。</div>' : '') +
      '<div class="photobox"><div class="pv" id="pv">拍照</div>' +
      '<button class="btn sm" id="btnPhoto">添加照片</button>' +
      '<span style="font-size:12px;color:#a99e91">可选，存在本机</span></div>' +
      '<textarea id="cookNote" placeholder="备注：咸淡、火候、下次改进…">' + (last && last.note ? esc(last.note) : '') + '</textarea>' +
      '<div class="actions"><button class="btn ghost" data-close>取消</button>' +
      '<button class="btn green" id="doCook">确认完成</button></div>');

    bindClose();
    $('#btnPhoto').onclick = function () { $('#filePick').click(); };
    $('#filePick').onchange = function () {
      var f = this.files && this.files[0];
      this.value = '';
      if (!f) return;
      compress(f).then(function (blob) {
        if (!blob) { toast('这张图片读不了'); return; }
        pendingPhoto = blob;
        var url = URL.createObjectURL(blob);
        $('#pv').innerHTML = '<img src="' + url + '">';
      });
    };

    $('#doCook').onclick = function () {
      var note = ($('#cookNote').value || '').trim();
      /* 收集用户改过的实际用量（输入是按菜谱单位填的，这里换算成库存单位） */
      var amounts = willDeduct.map(function (d, i) {
        var el = $('[data-use="' + i + '"]');
        var raw = el ? String(el.value).trim() : '';
        var amt;
        if (raw === '') {
          amt = d.need;
        } else {
          var conv = JY.toStockUnit(d.ref, { num: Number(raw), unit: d.pu });
          amt = (conv == null || !isFinite(conv)) ? Number(raw) : conv;
        }
        var val = isFinite(amt) ? Math.round(amt * 1000) / 1000 : d.need;
        return { name: d.name, amount: val, unit: d.unit };
      });

      var res = JY.cook(state, r, {
        amounts: amounts.length ? amounts : null,
        servings: ($('#cookServ').value || '').trim(),
        minutes: ($('#cookMin').value || '').trim()
      });
      res.record.note = note;
      /* 这道菜做完了，步骤进度就不用留着了 */
      JY.clearCookProgress(state, r.id);
      /* 在这一桌里打勾，菜单立刻跟着变 */
      var inPlan = JY.markPlanDone(state, r.id);
      /* 这一趟刚掉到线下的食材，留给下一道菜的页面提示一次 */
      justLowNames = res.low.map(function (x) { return JY.normName(x.name); });
      persist();
      if (pendingPhoto) putPhoto(res.record.id, pendingPhoto);
      pendingPhoto = null;
      closeSheet();

      /* 做完这道就接下一道，中间不再拿弹层拦住流程 */
      var next = inPlan ? JY.planNextAfter(state, r.id) : null;
      var doneN = JY.planDoneCount(state);
      var lowTxt = res.low.length
        ? ' · ' + res.low.map(function (x) { return x.name + ' 快用完了'; }).join('，')
        : '';

      refreshPlanViews();
      if (next) {
        location.hash = '#/recipe/' + encodeURIComponent(next.id);
        toast('下一道：' + next.name + lowTxt);
      } else if (inPlan && doneN) {
        location.hash = '#/menu';
        toast('这一桌 ' + doneN + ' 道都做好了' + lowTxt);
      } else {
        renderDetail(r.id);
        if (lowTxt) toast('已记录 · ' + res.low.map(function (x) { return x.name + ' 快用完了'; }).join('，'));
      }
    };
  }

  /* ---------- 库存 ---------- */
  var pantryQ = '';

  function pestMeta(p) {
    var bits = [];
    var age = JY.ageDays(p);
    if (age != null) bits.push(age === 0 ? '今天买的' : '买了 ' + age + ' 天');
    if (p.low > 0) bits.push('提醒线 ' + fmt(p.low) + esc(p.unit));
    return bits.join(' · ');
  }

  var pantryEntered = false;   /* 入场动画只在第一次进页面播一次，之后重绘别再闪 */

  function paintPantryStat() {
    var q = pantryQ.trim().toLowerCase();
    var lowN = JY.lowList(state).length;
    var n = q
      ? state.pantry.filter(function (p) {
          return String(p.name).toLowerCase().indexOf(q) >= 0 ||
            String(p.category || '').toLowerCase().indexOf(q) >= 0;
        }).length
      : state.pantry.length;
    $('#pantryStat').textContent = q
      ? '找到 ' + n + ' 项'
      : (n + ' 项' + (lowN ? ' · ' + lowN + ' 项偏低' : ''));
  }

  function renderPantry() {
    var q = pantryQ.trim().toLowerCase();
    var list = q
      ? state.pantry.filter(function (p) {
          return String(p.name).toLowerCase().indexOf(q) >= 0 ||
            String(p.category || '').toLowerCase().indexOf(q) >= 0;
        })
      : state.pantry;

    var groups = {};
    list.forEach(function (p) { (groups[p.category] = groups[p.category] || []).push(p); });

    var order = JY.categoriesOf(state);
    var keys = Object.keys(groups).sort(function (a, b) {
      var ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });

    paintPantryStat();

    if (!state.pantry.length) {
      $('#pantryList').innerHTML =
        '<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12l1 5H5z"/><path d="M5 8h14v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M10 12h4"/></svg><p>库存还是空的<br>点右上角「+ 添加食材」，或从购物清单勾选入库</p></div>';
      return;
    }

    if (!list.length) {
      $('#pantryList').innerHTML =
        '<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><p>库存里没有「' + esc(q) + '」<br>换个词，或者点右上角加一项</p></div>';
      return;
    }

    $('#pantryList').innerHTML = keys.map(function (k) {
      return '<div class="pgroup"><div class="gt">' + esc(k) + '<span class="gt-n">' + groups[k].length + '</span></div>' +
        groups[k].map(function (p, i) {
          var isLow = p.low > 0 && p.qty <= p.low;
          return '<div class="pitem' + (isLow ? ' low' : '') + '" data-id="' + esc(p.id) + '"' +
            (pantryEntered ? '' : ' style="animation-delay:' + Math.min(i, 8) * 22 + 'ms"') + '>' +
            '<div class="pn" data-edit="1" role="button" tabindex="0" aria-label="编辑 ' + esc(p.name) + '">' +
              '<b>' + esc(p.name) + (isLow ? '<span class="lowdot" aria-hidden="true"></span>' : '') + '</b>' +
              (pestMeta(p) ? '<span>' + pestMeta(p) + '</span>' : '') +
            '</div>' +
            '<div class="stepper">' +
              '<button data-act="minus" aria-label="减少">−</button>' +
              '<span class="val">' + fmt(p.qty) + '<i>' + esc(p.unit) + '</i></span>' +
              '<button data-act="plus" aria-label="增加">+</button>' +
            '</div></div>';
        }).join('') + '</div>';
    }).join('');
    pantryEntered = true;
  }

  function pantrySheet(id) {
    var isNew = !id;
    var p = isNew
      ? { name: '', qty: 0, unit: '个', low: 0, category: '其他', boughtAt: null }
      : JY.findPantryById(state, id);
    if (!p) { toast('没找到这一项'); return; }

    var bought = p.boughtAt ? String(p.boughtAt).slice(0, 10) : '';
    var units = JY.unitsOf(state).slice();
    var cats = JY.categoriesOf(state).slice();
    if (p.unit && units.indexOf(p.unit) < 0) units.unshift(p.unit);
    if (p.category && cats.indexOf(p.category) < 0) cats.unshift(p.category);

    openSheet(
      '<h2>' + (isNew ? '添加食材' : esc(p.name)) + '</h2>' +
      '<p class="sub">' + (isNew ? '填好数量和单位，它就能参与缺料计算和推荐。' : '数量、单位、提醒线、购买时间都可以改。') + '</p>' +

      (isNew ? '<label class="fld"><span>名称</span><input id="fName" placeholder="比如 五花肉" autocomplete="off"></label>' : '') +

      '<label class="fld"><span>数量</span>' +
        '<input id="fQty" type="number" inputmode="decimal" min="0" step="any" value="' + (isNew ? '' : fmt(p.qty)) + '" placeholder="0"></label>' +

      '<div class="fld"><span>单位</span>' +
        '<select id="fUnit">' +
          units.map(function (u) {
            return '<option value="' + esc(u) + '"' + (p.unit === u ? ' selected' : '') + '>' + esc(u) + '</option>';
          }).join('') +
          '<option value="__new">+ 自定义单位…</option>' +
        '</select></div>' +
      '<div class="fld" id="fUnitRow" hidden><span>单位名</span>' +
        '<input id="fUnitNew" placeholder="比如 把 / 份" autocomplete="off">' +
        '<button class="btn sm ghost" id="fUnitAdd">加入</button></div>' +

      '<label class="fld"><span>提醒线</span>' +
        '<input id="fLow" type="number" inputmode="decimal" min="0" step="any" value="' + (isNew ? '' : fmt(p.low)) + '" placeholder="0">' +
        '<small>低于这个数就在顶栏亮红点，填 0 表示不提醒</small></label>' +

      '<label class="fld"><span>购买时间</span>' +
        '<input id="fDate" type="date" value="' + bought + '">' +
        '<small>买得久的食材，推荐时会优先帮你用掉</small></label>' +

      '<div class="fld"><span>分类</span>' +
        '<select id="fCat">' +
          cats.map(function (c) {
            return '<option value="' + esc(c) + '"' + (p.category === c ? ' selected' : '') + '>' + esc(c) + '</option>';
          }).join('') +
          '<option value="__new">+ 自定义分类…</option>' +
        '</select></div>' +
      '<div class="fld" id="fCatRow" hidden><span>分类名</span>' +
        '<input id="fCatNew" placeholder="比如 我的干货" autocomplete="off">' +
        '<button class="btn sm ghost" id="fCatAdd">加入</button></div>' +

      '<div class="actions">' +
        (isNew ? '' : '<button class="btn ghost" id="fDel">删除</button>') +
        '<button class="btn ghost" data-close>取消</button>' +
        '<button class="btn primary" id="fSave">保存</button>' +
      '</div>');

    $('#fUnit').onchange = function () {
      var isNewOpt = this.value === '__new';
      $('#fUnitRow').hidden = !isNewOpt;
      if (isNewOpt) $('#fUnitNew').focus();
    };
    $('#fCat').onchange = function () {
      var isNewOpt = this.value === '__new';
      $('#fCatRow').hidden = !isNewOpt;
      if (isNewOpt) $('#fCatNew').focus();
    };

    $('#fUnitAdd').onclick = function () {
      var v = $('#fUnitNew').value.trim();
      if (!v) { toast('先写个单位'); return; }
      JY.addUnit(state, v);
      persist();
      var opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      var sel = $('#fUnit');
      sel.insertBefore(opt, sel.lastElementChild);
      sel.value = v;
      $('#fUnitRow').hidden = true;
      $('#fUnitNew').value = '';
    };

    $('#fCatAdd').onclick = function () {
      var v = $('#fCatNew').value.trim();
      if (!v) { toast('先写个分类'); return; }
      JY.addCategory(state, v);
      persist();
      var opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      var sel = $('#fCat');
      sel.insertBefore(opt, sel.lastElementChild);
      sel.value = v;
      $('#fCatRow').hidden = true;
      $('#fCatNew').value = '';
    };

    $('#fSave').onclick = function () {
      var unit = $('#fUnit').value;
      var cat = $('#fCat').value;
      if (unit === '__new' || cat === '__new') { toast('先把自定义的单位或分类「加入」'); return; }

      var data = {
        qty: $('#fQty').value === '' ? 0 : Number($('#fQty').value),
        low: $('#fLow').value === '' ? 0 : Number($('#fLow').value),
        unit: unit,
        category: cat,
        boughtAt: $('#fDate').value ? new Date($('#fDate').value + 'T00:00:00').toISOString() : null
      };

      if (isNew) {
        var nm = $('#fName').value.trim();
        if (!nm) { toast('先写个名字'); return; }
        data.name = nm;
        var r = JY.addPantryItem(state, data);
        if (r && r.dup) { toast('库存里已经有「' + nm + '」了'); return; }
      } else {
        JY.updatePantry(state, p.id, data);
      }

      persist();
      closeSheet();
      renderPantry();
      refreshLow();
      toast('已保存');
    };

    if ($('#fDel')) {
      $('#fDel').onclick = function () {
        JY.removePantry(state, p.id);
        persist();
        closeSheet();
        renderPantry();
        refreshLow();
        toast('已删除');
      };
    }
  }

  function bindPantry() {
    $('#pantryList').addEventListener('click', function (e) {
      var row = e.target.closest('.pitem');
      if (!row) return;
      var p = JY.findPantryById(state, row.dataset.id);
      if (!p) return;

      var btn = e.target.closest('button[data-act]');
      if (btn) {
        var step = JY.stepOf(p);
        var dir = btn.dataset.act === 'plus' ? 1 : -1;
        p.qty = JY.trim(Math.max(0, p.qty + dir * step));
        persist();

        /* 只改这一行的数字，不重绘整页——重绘会把所有行的入场动画重播一遍 */
        var valEl = row.querySelector('.stepper .val');
        if (valEl) {
          valEl.innerHTML = fmt(p.qty) + '<i>' + esc(p.unit) + '</i>';
          bumpNumber(valEl, dir);
        }
        var isLowNow = p.low > 0 && p.qty <= p.low;
        row.classList.toggle('low', isLowNow);
        var nameB = row.querySelector('.pn b');
        if (nameB) {
          var dot = nameB.querySelector('.lowdot');
          if (isLowNow && !dot) nameB.insertAdjacentHTML('beforeend', '<span class="lowdot" aria-hidden="true"></span>');
          else if (!isLowNow && dot) dot.parentNode.removeChild(dot);
        }
        paintPantryStat();
        refreshLow();
        return;
      }

      if (e.target.closest('[data-edit]')) pantrySheet(p.id);
    });

    $('#btnAddItem').onclick = function () { pantrySheet(null); };
  }

  /* ---------- 购物 ---------- */
  /* 购物页顶部：让「今晚菜单」随时可回到 */
  function renderShopBanner() {
    var box = $('#shopBanner');
    if (!box) return;
    var sum = JY.planSummary(state);
    if (!sum.count) { box.innerHTML = ''; return; }
    box.innerHTML = '<a class="banner" href="#/menu">' +
      '<span>今晚菜单 · ' + sum.count + ' 道</span>' +
      '<b>去看看 →</b></a>';
  }

  var shopEntered = false;

  function paintShopStat() {
    var left = state.shopping.filter(function (s) { return !s.done; }).length;
    var doneAll = state.shopping.filter(function (s) { return s.done; }).length;
    $('#shopStat').textContent = (left ? left + ' 项待买' : '都买齐了') +
      (doneAll ? ' · ' + doneAll + ' 项已买' : '');
  }

  function renderShopping() {
    var left = state.shopping.filter(function (s) { return !s.done; }).length;
    var doneAll = state.shopping.filter(function (s) { return s.done; }).length;
    paintShopStat();
    renderShopBanner();
    if (!state.shopping.length) {
      $('#shopList').innerHTML = '<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6h15l-1.5 8.5a2 2 0 0 1-2 1.5H9.5a2 2 0 0 1-2-1.6L6 3H3"/><circle cx="9.5" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/></svg><p>清单是空的<br>买回来的已经记进冰箱了，缺什么去菜谱页「看看缺什么」加</p></div>';
      return;
    }
    var sorted = state.shopping.slice().sort(function (a, b) { return a.done - b.done; });
    $('#shopList').innerHTML = sorted.map(function (s, i) {
      var numTxt = s.num == null ? '' : fmt(s.num);
      return '<div class="sitem' + (s.done ? ' done' : '') + '" data-id="' + esc(s.id) + '"' +
        (shopEntered ? '' : ' style="animation-delay:' + Math.min(i, 8) * 22 + 'ms"') + '>' +
        '<div class="s-top">' +
          '<button class="ck' + (s.done ? ' on' : '') + '" data-check="1" role="checkbox" ' +
            'aria-checked="' + (s.done ? 'true' : 'false') + '" aria-label="标记 ' + esc(s.name) + ' 已买">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 5 5L19 7"/></svg>' +
          '</button>' +
          '<span class="sn">' + esc(s.name) + '</span>' +
          '<button class="del" data-del="1" aria-label="删除">×</button>' +
        '</div>' +
        '<div class="s-qty">' +
          '<button class="st" data-step="-1" aria-label="减少">−</button>' +
          '<input class="qn" type="number" inputmode="decimal" step="any" min="0" data-num="1" ' +
            'value="' + numTxt + '" placeholder="数量" aria-label="' + esc(s.name) + ' 数量">' +
          '<button class="un" data-unit="1" aria-label="换单位">' + (s.unit ? esc(s.unit) : '单位') +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>' +
          '</button>' +
          '<button class="st" data-step="1" aria-label="增加">+</button>' +
        '</div>' +
        '</div>';
    }).join('') + (function () {
      var btns = '';
      if (left) btns += '<button class="btn primary" id="shopBuyAll">全部已购（' + left + ' 项）</button>';
      if (doneAll) btns += '<button class="btn ghost" id="shopClearDone">清空已购（' + doneAll + ' 项）</button>';
      return btns ? '<div class="actions" style="margin:14px 0 6px">' + btns + '</div>' : '';
    })();
    shopEntered = true;

    /* 买完回来：一键入库，买完的就不再占着清单了 */
    if ($('#shopBuyAll')) {
      $('#shopBuyAll').onclick = function () {
        var n = state.shopping.filter(function (s) { return !s.done; }).length;
        openSheet('<h2>这 ' + n + ' 项都买到了？</h2>' +
          '<p class="sub">会全部入库，清单随即清空——买回来的东西已经记在冰箱里了。</p>' +
          '<div class="actions"><button class="btn ghost" data-close>还没有</button>' +
          '<button class="btn primary" id="shopBuyDo">都买到了</button></div>');
        bindClose();
        $('#shopBuyDo').onclick = function () {
          var got = JY.markAllBought(state);
          JY.clearDoneShopping(state);
          persist();
          closeSheet();
          renderShopping();
          refreshLow();
          toast('已入库 ' + got + ' 项，清单清空了');
        };
      };
    }

    /* 已购的从清单上清掉，库存保留 */
    if ($('#shopClearDone')) {
      $('#shopClearDone').onclick = function () {
        var doneN = state.shopping.filter(function (s) { return s.done; }).length;
        openSheet('<h2>清空这 ' + doneN + ' 项？</h2>' +
          '<p class="sub">它们已经入过库了，这里只把清单上的勾清掉，冰箱里的数量不变。<br>想撤销某次购买，请点那一行的 ×。</p>' +
          '<div class="actions"><button class="btn ghost" data-close>算了</button>' +
          '<button class="btn primary danger" id="shopClearDo">清空</button></div>');
        bindClose();
        $('#shopClearDo').onclick = function () {
          var n = JY.clearDoneShopping(state);
          persist();
          closeSheet();
          renderShopping();
          refreshLow();
          toast('已清空 ' + n + ' 项');
        };
      };
    }
  }

  /* 单位选择：可选可加 */
  function unitSheet(s) {
    var units = JY.unitsOf(state).slice();
    if (s.unit && units.indexOf(s.unit) < 0) units.unshift(s.unit);

    openSheet('<h2>选单位</h2><p class="sub">' + esc(s.name) + ' 买多少，用哪个单位</p>' +
      '<div class="qk units">' +
        units.map(function (u) {
          return '<button data-u="' + esc(u) + '" class="' + (s.unit === u ? 'on' : '') + '">' + esc(u) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="field" style="margin-top:14px">' +
        '<input id="newUnit" placeholder="加一个自己的单位，比如 斤" autocomplete="off">' +
        '<button class="btn primary sm" id="newUnitOk">添加</button>' +
      '</div>' +
      '<div class="actions"><button class="btn ghost" data-close>取消</button></div>');

    function choose(u) {
      JY.setShoppingQty(state, s.id, s.num, u);
      persist();
      closeSheet();
      renderShopping();
    }

    $$('[data-u]').forEach(function (b) {
      b.onclick = function () { choose(b.dataset.u); };
    });

    $('#newUnitOk').onclick = function () {
      var v = $('#newUnit').value.trim();
      if (!v) { toast('先写个单位'); return; }
      JY.addUnit(state, v);
      persist();
      choose(v);
    };
  }

  function bindShopping() {
    /* 名字输入时给候选：来自冰箱、菜谱食材和以前的清单，选中就带上单位 */
    function suggestPool() {
      var seen = {}, out = [];
      function add(name, unit, tag) {
        var k = JY.normName(name);
        if (!name || seen[k]) return;
        seen[k] = 1;
        out.push({ name: name, unit: unit || JY.defaultUnitFor(state, name), tag: tag });
      }
      state.pantry.forEach(function (p) { add(p.name, p.unit, '冰箱'); });
      JY.recipes().forEach(function (r) {
        (r.ingredients || []).forEach(function (i) { add(i.name, '', ''); });
      });
      state.shopping.forEach(function (s) { add(s.name, s.unit, '清单'); });
      return out;
    }
    var sugPool = null;

    function hideSuggest() {
      var box = $('#shopSuggest');
      if (!box) return;
      box.hidden = true;
      box.innerHTML = '';
      var inp = $('#shopName');
      if (inp) inp.setAttribute('aria-expanded', 'false');
    }

    function showSuggest(q) {
      var box = $('#shopSuggest');
      if (!box) return;
      q = String(q || '').trim();
      if (!q) { hideSuggest(); return; }
      if (!sugPool) sugPool = suggestPool();
      var k = JY.normName(q);
      var hits = sugPool.filter(function (x) {
        return JY.normName(x.name).indexOf(k) >= 0;
      }).slice(0, 6);
      if (!hits.length) { hideSuggest(); return; }

      box.innerHTML = hits.map(function (x, i) {
        return '<button type="button" data-sg="' + i + '">' +
          '<span class="sg-n">' + esc(x.name) + '</span>' +
          '<span class="sg-u">' + esc(x.unit) + '</span>' +
          (x.tag ? '<span class="sg-t">' + esc(x.tag) + '</span>' : '') +
          '</button>';
      }).join('');
      box.hidden = false;
      $('#shopName').setAttribute('aria-expanded', 'true');

      $$('[data-sg]', box).forEach(function (b) {
        b.onclick = function () {
          var picked = hits[Number(b.dataset.sg)];
          $('#shopName').value = picked.name;
          $('#shopQty').value = '1' + (picked.unit || '');
          hideSuggest();
          $('#shopQty').focus();
        };
      });
    }

    $('#shopName').addEventListener('input', function () { showSuggest(this.value); });
    $('#shopName').addEventListener('focus', function () { sugPool = null; });
    $('#shopName').addEventListener('blur', function () {
      setTimeout(hideSuggest, 160);
    });

    $('#shopAdd').onclick = function () {
      var n = $('#shopName').value.trim();
      if (!n) { toast('先写个名字'); return; }
      var raw = $('#shopQty').value.trim();
      var m = raw.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
      var num, unit;
      if (!raw) {
        num = 1;
        unit = JY.defaultUnitFor(state, n);
      } else if (m) {
        num = Number(m[1]);
        unit = (m[2] || '').trim() || JY.defaultUnitFor(state, n);
      } else if (JY.unitsOf(state).indexOf(raw) >= 0) {
        num = 1;
        unit = raw;
      } else {
        num = null;
        unit = raw;
      }
      JY.addShopping(state, n, num, unit);
      sugPool = null;
      $('#shopName').value = '';
      $('#shopQty').value = '';
      persist();
      renderShopping();
      toast('已加入 · ' + (num == null ? '' : fmt(num)) + (unit || ''));
    };
    $('#shopName').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#shopAdd').click(); });
    $('#shopQty').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#shopAdd').click(); });

    /* 数量框：直接改（局部更新，不重绘整页） */
    $('#shopList').addEventListener('change', function (e) {
      var inp = e.target.closest('[data-num]');
      if (!inp) return;
      var row = inp.closest('.sitem');
      var s = JY.findShopping(state, row.dataset.id);
      if (!s) return;
      JY.setShoppingQty(state, s.id, inp.value, s.unit);
      persist();
      inp.value = s.num == null ? '' : fmt(s.num);
      paintShopStat();
      refreshLow();
    });

    $('#shopList').addEventListener('click', function (e) {
      var row = e.target.closest('.sitem');
      if (!row) return;
      var s = JY.findShopping(state, row.dataset.id);
      if (!s) return;

      if (e.target.closest('[data-del]')) {
        JY.removeShopping(state, s.id);
        persist();
        renderShopping();
        refreshLow();
        return;
      }

      if (e.target.closest('[data-unit]')) { unitSheet(s); return; }

      var step = e.target.closest('[data-step]');
      if (step) {
        var base = s.num == null ? 0 : Number(s.num);
        var stepSize = 1;
        var dir = Number(step.dataset.step);
        var next = Math.max(0, JY.trim(base + dir * stepSize));
        JY.setShoppingQty(state, s.id, next, s.unit);
        persist();
        /* 只动这一行的那两个数字，整页不重绘 */
        var qn = row.querySelector('.qn');
        if (qn) {
          qn.value = next == null ? '' : fmt(next);
          bumpNumber(qn, dir);
        }
        paintShopStat();
        refreshLow();
        return;
      }

      if (e.target.closest('[data-check]')) {
        var was = s.done;
        JY.toggleShopping(state, s.id, !s.done);
        persist();
        renderShopping();
        refreshLow();
        toast(was ? '已取消，库存已扣回' : '已入库：' + s.name);
      }
    });
  }

  /* ---------- 记录 ---------- */
  /* ---------- 做菜记录 ---------- */
  var logSel = null;   /* null = 普通浏览；对象 = 多选模式，键是要删的记录 id */

  function confirmDelLog(ids) {
    if (!ids.length) return;
    openSheet('<h2>' + (ids.length > 1 ? ('删掉这 ' + ids.length + ' 条记录？') : '删掉这条记录？') + '</h2>' +
      '<p class="sub">只删记录，库存不会退回来。</p>' +
      '<div class="actions"><button class="btn ghost" data-close>算了</button>' +
      '<button class="btn primary danger" id="logDelDo">删除</button></div>');
    bindClose();
    $('#logDelDo').onclick = function () {
      ids.forEach(function (id) { delPhoto(id); });
      JY.removeCook(state, ids);
      persist();
      closeSheet();
      logSel = null;
      renderLogs();
      toast('已删除 ' + ids.length + ' 条记录');
    };
  }

  function renderLogs() {
    var list = state.cook || [];
    var selMode = !!logSel;
    var selN = selMode ? Object.keys(logSel).length : 0;

    $('#logStat').textContent = list.length
      ? (list.length + ' 次' + (selMode ? ' · 已选 ' + selN : ''))
      : '';

    var mgr = $('#logManage');
    if (mgr) {
      mgr.hidden = !list.length;
      mgr.textContent = selMode ? '取消' : '管理';
      mgr.onclick = function () {
        logSel = selMode ? null : {};
        renderLogs();
      };
    }

    if (!list.length) {
      $('#logList').innerHTML = '<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/></svg><p>还没有做菜记录<br>在菜谱页点「做好了」就会记一笔</p></div>';
      return;
    }

    var plateSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3.5"/></svg>';

    var bar = selMode
      ? '<div class="logbar">' +
        '<button class="link" id="logAll">' + (selN === list.length ? '取消全选' : '全选') + '</button>' +
        '<button class="btn primary sm" id="logDelSel"' + (selN ? '' : ' disabled') + '>' +
        (selN ? '删除 ' + selN + ' 条' : '删除') + '</button>' +
        '</div>'
      : '';

    var items = list.map(function (c) {
      var d = new Date(c.at);
      var t = isNaN(d) ? '' : (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
      var meta = [t, c.servings ? c.servings + ' 人份' : '', c.minutes ? c.minutes + ' 分钟' : '']
        .filter(Boolean).join(' · ');
      var on = selMode && logSel[c.id];
      return '<div class="citem' + (on ? ' on' : '') + '" data-id="' + esc(c.id) + '">' +
        (selMode
          ? '<span class="pck' + (on ? ' on' : '') + '" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 5 5L19 7"/></svg></span>'
          : '') +
        '<div class="ph" data-ph="' + esc(c.id) + '">' + plateSvg + '</div>' +
        '<div class="cb"><b>' + esc(c.name) + '</b><div class="t">' + esc(meta) + '</div>' +
        (c.note ? '<div class="nt">' + esc(c.note) + '</div>' : '') + '</div>' +
        (selMode ? '' : '<button class="cdel" data-del="1" aria-label="删除这条记录">×</button>') +
        '</div>';
    }).join('');

    $('#logList').innerHTML = bar + items;

    list.forEach(function (c) {
      getPhoto(c.id).then(function (blob) {
        if (!blob) return;
        var box = $('[data-ph="' + c.id + '"]');
        if (!box) return;
        var url = URL.createObjectURL(blob);
        box.innerHTML = '<img src="' + url + '">';
      });
    });

    $$('[data-del]', $('#logList')).forEach(function (b) {
      b.onclick = function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        var el = b.closest('[data-id]');
        if (el) confirmDelLog([el.dataset.id]);
      };
    });

    if (selMode) {
      if ($('#logAll')) {
        $('#logAll').onclick = function () {
          if (selN === list.length) logSel = {};
          else list.forEach(function (c) { logSel[c.id] = 1; });
          renderLogs();
        };
      }
      var delSel = $('#logDelSel');
      if (delSel) {
        delSel.onclick = function () {
          confirmDelLog(Object.keys(logSel));
        };
      }
      $$('.citem', $('#logList')).forEach(function (el) {
        el.onclick = function () {
          var id = el.dataset.id;
          if (logSel[id]) delete logSel[id]; else logSel[id] = 1;
          renderLogs();
        };
      });
    }
  }

  /* ---------- 弹层基础 ---------- */
  function openSheet(html) {
    $('#sheet').innerHTML = '<div class="grab"></div>' + html;
    /* 取消/关闭按钮统一在这里挂，省得每个弹层各写一遍、漏一个就点不动 */
    bindClose();
    $('#mask').classList.add('on');
  }
  function closeSheet() { $('#mask').classList.remove('on'); }
  function bindClose() {
    $$('[data-close]', $('#sheet')).forEach(function (b) { b.onclick = closeSheet; });
  }

  /* ---------- 更多 ---------- */
  function moreMenu() {
    openSheet('<h2>家宴</h2><p class="sub">数据全部保存在这台设备上，不上传任何服务器。</p>' +
      '<button class="btn primary" style="width:100%;margin-bottom:8px" id="mImportRecipe">从网页收一道菜谱</button>' +
      '<button class="btn" style="width:100%;margin-bottom:8px" id="mExport">导出数据（JSON 备份）</button>' +
      '<button class="btn" style="width:100%;margin-bottom:8px" id="mImport">导入备份</button>' +
      '<button class="btn ghost" style="width:100%;margin-bottom:8px" id="mReset">清空数据，回到初始状态</button>' +
      '<button class="btn ghost" style="width:100%" data-close>关闭</button>' +
      '<p style="font-size:11.5px;color:#a99e91;margin-top:14px;text-align:center">家宴 · ' + APP_VER +
      '<br>用料与做法整理自公开菜谱，供个人参考</p>');
    bindClose();
    $('#mImportRecipe').onclick = function () { importSheet(); };

    $('#mExport').onclick = function () {
      var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'jiayan-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
      toast('已导出');
    };
    $('#mImport').onclick = function () {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'application/json,.json';
      inp.onchange = function () {
        var f = inp.files[0]; if (!f) return;
        var fr = new FileReader();
        fr.onload = function () {
          try {
            var s = JSON.parse(fr.result);
            if (!s || !Array.isArray(s.pantry)) throw new Error();
            state = s; persist(); closeSheet(); route(); toast('导入成功');
          } catch (e) { toast('文件格式不对'); }
        };
        fr.readAsText(f);
      };
      inp.click();
    };
    /* 这是会清空本地数据的操作，先问一句，并提醒可以先导出 */
    $('#mReset').onclick = function () {
      openSheet('<h2>清空所有数据？</h2>' +
        '<p class="sub">库存、购物清单、做菜记录、自己写的菜谱都会被清掉，回到刚安装的样子。' +
        '<br>这一步没法撤销——想留一份的话，先「导出数据」。</p>' +
        '<div class="actions"><button class="btn ghost" data-close>算了</button>' +
        '<button class="btn primary danger" id="mResetDo">清空</button></div>');
      bindClose();
      $('#mResetDo').onclick = function () {
        state = JY.reset();
        closeSheet();
        route();
        toast('已清空，回到初始状态');
      };
    };
  }

  /* ---------- 推荐 ---------- */
  var REC_WANT = ['都行', '炸物', '家常菜', '硬菜', '素菜', '主食', '汤'];
  var REC_TIME = [{ v: 15, l: '15 分钟' }, { v: 30, l: '30 分钟' }, { v: 60, l: '1 小时' }, { v: 0, l: '不着急' }];
  var recBusy = false;

  function shuffle(arr, n) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a.slice(0, Math.min(n || a.length, a.length));
  }

  function renderRecConds() {
    var p = state.prefs || { want: '都行', minutes: 30, count: 2 };
    $('#recWant').innerHTML = REC_WANT.map(function (w) {
      return '<button class="chip' + (p.want === w ? ' on' : '') + '" data-want="' + esc(w) + '">' + esc(w) + '</button>';
    }).join('');
    $('#recTime').innerHTML = REC_TIME.map(function (t) {
      return '<button class="chip' + (p.minutes === t.v ? ' on' : '') + '" data-rtime="' + t.v + '">' + t.l + '</button>';
    }).join('');
    if ($('#recCount')) $('#recCount').value = p.count || 2;
    renderPlan();   /* 空态和已有这一桌都由 renderPlan 负责画 */
  }

  function rollRec() {
    if (recBusy) return;
    var all = JY.recipes();
    if (!all.length) { toast('菜谱书是空的'); return; }

    recBusy = true;
    var btn = $('#btnRec');
    btn.disabled = true;

    var names = shuffle(all.map(function (r) { return r.name; }), 14);
    var subs = ['正在翻你的冰箱…', '正在算缺几样…', '正在比时间够不够…', '正在避开你上周做过的…'];
    $('#recSlot').innerHTML =
      '<div class="rec-rolling"><div class="rl-name" id="rlName">' + esc(names[0]) + '</div>' +
      '<div class="rl-sub" id="rlSub">' + subs[0] + '</div></div>';

    var i = 0;
    var nameEl = $('#rlName');
    var subEl = $('#rlSub');
    var timer = setInterval(function () {
      i++;
      nameEl.textContent = names[i % names.length];
      /* 每换一个名字重跑一次「翻上来」的动画，做出滚筒抽签的感觉 */
      nameEl.classList.remove('rl-in');
      void nameEl.offsetWidth;
      nameEl.classList.add('rl-in');
      if (i % 3 === 0) subEl.textContent = subs[(i / 3 | 0) % subs.length];
    }, 95);

    setTimeout(function () {
      clearInterval(timer);
      recBusy = false;
      btn.disabled = false;

      try {
        var p = state.prefs || {};
        var count = Math.max(1, Math.min(6, Number(p.count) || 2));
        var list = JY.recommend(state, {
          want: p.want || '都行',
          minutes: p.minutes || 0,
          exclude: state.rejected || [],
          count: count
        });

        if (!list || !list.length) {
          $('#recSlot').innerHTML = '<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.8 15.2c.9-1.1 2-1.7 3.2-1.7s2.3.6 3.2 1.7"/><path d="M9.2 9.6h.01M14.8 9.6h.01"/></svg><p>菜谱书里暂时挑不出合适的<br>去「菜谱」页收几道进来试试</p></div>';
          return;
        }

        JY.setPlan(state, list.map(function (c) {
          return { id: c.recipe.id, reasons: c.reasons, prep: c.prep };
        }));
        state.rejected = [];
        persist();
        refreshPlanViews();
      } catch (err) {
        if (window.console && console.error) console.error(err);
        $('#recSlot').innerHTML = '<div class="empty"><p>配菜时出了点问题<br>再点一次「帮我挑一个」试试</p></div>';
        toast('刚才没配出来，再试一次');
      }
    }, 820);
  }

  function planIds() {
    return (state.plan || []).map(function (x) { return x.id; });
  }

  function ml(k, v, cls) {
    return '<div class="mline"><span class="k">' + k + '</span><span class="dots"></span>' +
      '<span class="v ' + (cls || '') + '">' + v + '</span></div>';
  }

  /* 画「今晚这一桌」：每道可勾选、可单独换，最后整体确认 */
  function renderPlan() {
    var plan = state.plan || [];
    if (!plan.length) {
      $('#recSlot').innerHTML =
        '<div class="rec-idle">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0Z"/><path d="M20.5 11.5H23M3.5 11.5H1"/><path d="M9 8.2c0-1.8 1.3-2.6 1.3-3.7M14 8.2c0-1.8 1.3-2.6 1.3-3.7"/></svg>' +
          '<p>设好条件，点上面的按钮<br>它会在你的 ' + JY.recipes().length + ' 道菜里配一桌</p>' +
        '</div>';
      return;
    }

    var sum = JY.planSummary(state);
    var sp = JY.planMissingSplit(state);

    var html = '<div class="rec-bar"><span>今晚这桌 · <b id="planCount">' + sum.count + '</b> 道</span>' +
      '<button class="link" id="recShare">分享这桌</button>' +
      '<button class="link" id="recAgain">整桌换一批</button></div>';

    html += plan.map(function (x, i) {
      var r = JY.findRecipe(x.id);
      return r ? planCardHtml(r, x, i) : '';
    }).join('');

    var pendRec = JY.planCartPending(state);
    var missTxt;
    if (sp.need.length) {
      missTxt = '还缺 ' + sp.need.length + ' 样：' + esc(sp.need.slice(0, 4).map(function (m) { return m.name; }).join('、')) +
        (sp.need.length > 4 ? ' 等' : '') +
        (sp.cart.length ? '；另外 ' + sp.cart.length + ' 样已经在购物清单里' : '');
    } else if (sp.cart.length) {
      missTxt = sp.cart.length + ' 样已经在购物清单待买，买回来勾选就入库';
    } else if (pendRec.length) {
      missTxt = '材料齐了，购物清单里还有 ' + pendRec.length + ' 样待买';
    } else {
      missTxt = '食材全齐，不用出门';
    }

    var budgetNow = (state.prefs || {}).minutes || 0;
    var overTxt = (budgetNow && sum.meal > budgetNow)
      ? '<span class="over">这桌约 ' + sum.meal + ' 分钟，比你给的 ' + budgetNow + ' 分钟长 · 想快就减一道</span>'
      : '';

    /* 说了想吃某类，但菜谱里这类就那么几道，凑不够一桌得说清楚 */
    var wantNow = (state.prefs || {}).want || '都行';
    var wantN = wantNow === '都行' ? 0 : JY.recipes().filter(function (r) {
      return r.category === wantNow;
    }).length;
    var wantTxt = (wantN && wantN < sum.count)
      ? '<span class="over">菜谱里只有 ' + wantN + ' 道' + esc(wantNow) + '，另外 ' +
        (sum.count - wantN) + ' 道按其他条件配的</span>'
      : '';

    html += '<div class="plan-sum">' +
      '<div class="ps-grid">' +
        '<div class="ps"><b>' + sum.count + '</b><span>道菜</span></div>' +
        '<div class="ps"><b>' + (sum.meal ? sum.meal + '分钟' : '—') + '</b><span>一桌约</span></div>' +
        '<div class="ps"><b>¥' + sum.cost + '</b><span>大概花费</span></div>' +
      '</div>' +
      '<p class="ps-miss">' + overTxt + wantTxt + missTxt + '</p>' +
      '<button class="btn primary big" id="planGo">就这几个了</button>' +
      '</div>';

    $('#recSlot').innerHTML = html;

    if ($('#recAgain')) {
      $('#recAgain').onclick = function () {
        planIds().forEach(function (id) { JY.reject(state, id); });
        persist();
        rollRec();
      };
    }
    var recShareBtn = $('#recSlot').querySelector('#recShare');
    if (recShareBtn) recShareBtn.onclick = shareMenu;
    bindPlanCards($('#recSlot'));
    var recGo = $('#recSlot').querySelector('#planGo');
    if (recGo) recGo.onclick = openPlanSheet;
  }

  function planCardHtml(r, item, idx) {
    var pc = JY.pantryCheck(state, r);
    var ms = JY.missingSplitFor(state, r);
    var missN = ms.all.length;
    var cartN = ms.cart.length;
    var missTxt = missN === 0
      ? '全齐'
      : ('缺 ' + missN + ' 样' +
        (cartN ? '（' + (cartN === missN ? '已在购物清单' : cartN + ' 样在购物清单') + '）' : ''));
    var p = state.prefs || {};
    var minutes = JY.parseMinutes(r.time);
    var sum = JY.planSummary(state);
    var over = !!(p.minutes && sum.meal > p.minutes);
    /* 一桌几道就得说整桌的时间，单说这道 15 分钟会让人以为 30 分钟能全上桌 */
    var tableTxt = sum.count > 1
      ? ('这桌 ' + sum.count + ' 道约 ' + sum.meal + ' 分钟' +
        (p.minutes ? (over ? '，超出你给的 ' + p.minutes + ' 分钟' : '，在你给的 ' + p.minutes + ' 分钟以内') : ''))
      : (minutes ? minutes + ' 分钟' : '—');
    var reasons = (item.reasons && item.reasons.length) ? item.reasons : ['按你的冰箱和条件挑的'];
    var done = !!item.doneAt;

    var why = reasons.slice(0, 2).map(function (t) {
      return '<li>' + esc(t) + '</li>';
    }).join('') + (item.prep ? '<li class="warn">' + esc(item.prep) + '</li>' : '');

    return '<div class="rec-card plan' + (item.on ? '' : ' off') + (done ? ' done' : '') + '" data-id="' + esc(r.id) + '" style="animation-delay:' + (idx * 55) + 'ms">' +
      '<div class="rc-h">' +
        (done
          ? '<span class="pck on done-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 5 5L19 7"/></svg></span>'
          : '<button class="pck' + (item.on ? ' on' : '') + '" data-pick="1" role="checkbox" ' +
            'aria-checked="' + (item.on ? 'true' : 'false') + '" aria-label="这顿做 ' + esc(r.name) + '">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 5 5L19 7"/></svg>' +
            '</button>') +
        '<div class="t">' +
          '<h2>' + esc(r.name) + '</h2>' +
          '<p class="rc-cat">' + esc(r.time || '') + (r.time && r.serving ? ' · ' : '') + esc(r.serving || '') + (done ? ' · 已做好' : '') + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="rec-lines">' +
        ml('冰箱食材', pc.have.length + '/' + pc.total + ' · ' + missTxt, (missN - cartN) > 0 ? 'warn' : (missN ? '' : 'ok')) +
        ml('要做多久', tableTxt, over ? 'warn' : '') +
        ml('大概花费', '¥' + JY.priceOf(state, r), '') +
        ml('要做几步', (r.steps || []).length + ' 步', '') +
      '</div>' +
      '<div class="rec-why"><h4>为什么是它</h4><ul>' + why + '</ul></div>' +
      '<div class="rc-acts">' +
        (done
          ? '<button class="btn ghost sm" data-detail="1">再看做法</button>'
          : '<button class="btn ghost sm" data-swap="1">换一道</button>' +
            '<button class="btn ghost sm" data-detail="1">看做法</button>' +
            '<button class="btn ghost sm danger" data-drop="1">去掉</button>') +
      '</div>' +
      '</div>';
  }

  /* 两个视图（推荐页 / 菜单页）共用同一份 plan，任何改动都同步刷新 */
  function refreshPlanViews() {
    renderPlan();
    renderMenu();
    updateMenuDot();
  }

  function updateMenuDot() {
    var dot = $('#menuDot');
    if (!dot) return;
    var n = JY.planOn(state).length;
    dot.hidden = !n;
    dot.textContent = n > 9 ? '9+' : String(n || '');
  }

  function dropPlanDish(id) {
    JY.removePlanDish(state, id);
    persist();
    refreshPlanViews();
    toast('已从菜单里去掉');
  }

  function bindPlanCards(root) {
    if (!root) return;

    $$('[data-pick]', root).forEach(function (b) {
      b.onclick = function () {
        JY.togglePlan(state, b.closest('[data-id]').dataset.id);
        persist();
        refreshPlanViews();
      };
    });

    $$('[data-drop]', root).forEach(function (b) {
      b.onclick = function () { dropPlanDish(b.closest('[data-id]').dataset.id); };
    });

    $$('[data-swap]', root).forEach(function (b) {
      b.onclick = function () { swapDish(b.closest('[data-id]').dataset.id); };
    });

    $$('[data-detail]', root).forEach(function (b) {
      b.onclick = function () {
        location.hash = '#/recipe/' + encodeURIComponent(b.closest('[data-id]').dataset.id);
      };
    });
  }

  /* 菜单页：这一桌的清单式视图 */
  function renderMenu() {
    var box = $('#menuSlot');
    if (!box) return;

    var plan = state.plan || [];
    var sum = JY.planSummary(state);
    var sp = JY.planMissingSplit(state);
    var miss = sp.all;

    if (!plan.length) {
      $('#menuStat').textContent = '';
      box.innerHTML =
        '<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="3" width="15" height="18" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>' +
        '<p>菜单还是空的<br>去「推荐」摇一桌，或者从菜谱里挑</p></div>' +
        '<div class="actions" style="padding:0 24px 24px"><a class="btn primary" href="#/recommend">去配一桌</a></div>';
      return;
    }

    var doneN = JY.planDoneCount(state);
    var allN = JY.planAllOn(state).length;
    $('#menuStat').textContent = doneN
      ? ('还剩 ' + sum.count + ' 道 · 已做 ' + doneN + ' / 共 ' + allN + ' 道')
      : (sum.count + ' 道在做 / 共 ' + plan.length + ' 道');


    var rows = plan.map(function (x) {
      var r = JY.findRecipe(x.id);
      if (!r) return '';
      var done = !!x.doneAt;
      var ms = JY.missingSplitFor(state, r);
      /* 已经在购物清单里的，说的是「待买」，不是「缺」——不然用户会以为清单白加了 */
      var status = done ? '已做好' : (ms.need.length
        ? ('缺 ' + ms.need.length + ' 样')
        : (ms.cart.length ? ('待买 ' + ms.cart.length + ' 样') : '食材齐'));
      return '<div class="mrow' + (x.on ? '' : ' off') + (done ? ' done' : '') + '" data-id="' + esc(r.id) + '">' +
        (done
          ? '<span class="pck on done-mark" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 5 5L19 7"/></svg></span>'
          : '<button class="pck' + (x.on ? ' on' : '') + '" data-pick="1" role="checkbox" ' +
            'aria-checked="' + (x.on ? 'true' : 'false') + '" aria-label="这顿做 ' + esc(r.name) + '">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 5 5L19 7"/></svg>' +
            '</button>') +
        '<div class="mt">' +
          '<b>' + esc(r.name) + '</b>' +
          '<span>' + esc(r.time || '') + ' · ¥' + JY.priceOf(state, r) + ' · ' + status + '</span>' +
        '</div>' +
        (done ? '' : (
          '<button class="mact" data-detail="1">做这道</button>' +
          '<button class="mact" data-swap="1">换</button>' +
          '<button class="mdrop" data-drop="1" aria-label="从菜单去掉 ' + esc(r.name) + '">×</button>'
        )) +
        '</div>';
    }).join('');

    var pend = JY.planCartPending(state);
    var nameList = function (arr) {
      return esc(arr.slice(0, 4).map(function (m) { return m.name; }).join('、')) + (arr.length > 4 ? ' 等' : '');
    };
    var missTxt;
    if (!sum.dishes.length) {
      missTxt = doneN ? ('这一桌 ' + doneN + ' 道都做好了') : '上面还没有勾选要做的菜';
    } else if (sp.need.length) {
      missTxt = '还缺 ' + sp.need.length + ' 样：' + nameList(sp.need) +
        (sp.cart.length ? '；另外 ' + sp.cart.length + ' 样已经在购物清单里' : '');
    } else if (sp.cart.length) {
      missTxt = sp.cart.length + ' 样已经在购物清单待买：' + nameList(sp.cart) + '，买回来勾选就入库';
    } else if (pend.length) {
      missTxt = '冰箱里的材料齐了，购物清单里还有 ' + pend.length + ' 样待买（' +
        esc(pend.slice(0, 3).map(function (s) { return s.name; }).join('、')) + (pend.length > 3 ? ' 等' : '') + '）';
    } else {
      missTxt = '食材全齐，可以直接开火';
    }

    /* 主按钮永远是「开做」：进菜单页的人是想做饭，不是想去超市。
       缺料只在下面一行说明，另给一个次要入口通向量清单 */
    var buyLabel = sp.need.length ? '去采购' : (sp.cart.length ? '去购物清单' : '');
    var cookLabel = doneN ? '做下一道' : '开始做第一道';
    var footBtns;
    if (!sum.dishes.length) {
      footBtns = '';
    } else if (buyLabel) {
      footBtns = '<div class="actions">' +
        '<button class="btn ghost" id="planBuy">' + buyLabel + '</button>' +
        '<button class="btn primary" id="planCookFirst">' + cookLabel + '</button>' +
        '</div>';
    } else {
      footBtns = '<button class="btn primary big" id="planCookFirst">' + cookLabel + '</button>';
    }

    var budgetM = (state.prefs || {}).minutes || 0;
    var overM = (budgetM && sum.meal > budgetM)
      ? '<span class="over">比你给的 ' + budgetM + ' 分钟长 · 想快就去掉一道</span>'
      : '';

    box.innerHTML = '<div class="menu-list">' + rows + '</div>' +
      '<div class="plan-sum">' +
        '<div class="ps-grid">' +
          '<div class="ps"><b>' + sum.count + '</b><span>' + (doneN ? '道待做' : '道菜') + '</span></div>' +
          '<div class="ps"><b>' + (sum.meal ? sum.meal + '分钟' : '—') + '</b><span>一桌约</span></div>' +
          '<div class="ps"><b>¥' + sum.cost + '</b><span>大概花费</span></div>' +
        '</div>' +
        '<p class="ps-miss">' + overM + (doneN && sum.count ? '已做好 ' + doneN + ' 道 · ' : '') + missTxt + '</p>' +
        footBtns +
      '</div>';

    bindPlanCards(box);
    var cookBtn = box.querySelector('#planCookFirst');
    if (cookBtn) {
      cookBtn.onclick = function () {
        var first = sum.dishes[0];
        if (first) location.hash = '#/recipe/' + encodeURIComponent(first.id);
      };
    }
    var buyBtn = box.querySelector('#planBuy');
    if (buyBtn) {
      buyBtn.onclick = function () {
        if (sp.need.length) { openPlanSheet(); return; }
        location.hash = '#/shopping';
      };
    }
  }

  /* 只换这一道，位置不变 */
  function swapDish(id) {
    var p = state.prefs || {};
    /* 桌上其他菜的时间也交给推荐引擎，换进来的菜才不会把整桌拖出预算 */
    var others = (state.plan || []).filter(function (x) { return x.id !== id; })
      .map(function (x) {
        var r = JY.findRecipe(x.id);
        return r ? (JY.parseMinutes(r.time) || 0) : 0;
      });
    var list = JY.recommend(state, {
      want: p.want || '都行',
      minutes: p.minutes || 0,
      baseMinutes: others,
      exclude: planIds().concat(state.rejected || []),
      count: 1
    });
    if (!list || !list.length) { toast('没有更多合适的了，把条件放宽点再试'); return; }

    var i = JY.findPlanIdx(state, id);
    if (i < 0) return;
    state.plan[i] = { id: list[0].recipe.id, on: 1, reasons: list[0].reasons, prep: list[0].prep };
    persist();
    refreshPlanViews();
    toast('换成了「' + list[0].recipe.name + '」');
  }

  /* 这一桌的确认弹层：可以勾选要买的，而不是一股脑全加 */
  function openPlanSheet() {
    var sum = JY.planSummary(state);
    var sp = JY.planMissingSplit(state);
    var need = sp.need, cart = sp.cart;
    var cartNames = esc(cart.slice(0, 4).map(function (m) { return m.name; }).join('、')) + (cart.length > 4 ? ' 等' : '');

    var dishRows = sum.dishes.map(function (r) {
      return '<div class="pl-dish"><span>' + esc(r.name) + '</span><b>' + esc(r.time || '') + '</b></div>';
    }).join('');

    var missHtml;
    if (need.length) {
      missHtml = '<h3 class="sh-t">还需要补 ' + need.length + ' 样</h3>' +
        '<p class="sh-s">勾掉这次不打算买的</p>' +
        '<div class="picks">' +
          need.map(function (m, i) {
            var buy = JY.purchaseFor(state, m);
            var sub = m.noStock
              ? ('冰箱里没有 · 菜谱需 ' + esc(m.need))
              : ('菜谱需 ' + esc(m.need) + '，现有 ' + fmt(m.have) + esc(m.unit || ''));
            return '<button class="pick on" data-mi="' + i + '" role="checkbox" aria-checked="true">' +
              '<span class="pk-box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 5 5L19 7"/></svg></span>' +
              '<span class="pk-n">' + esc(m.name) + '<small>' + sub + '</small></span>' +
              '<span class="pk-q">买 ' + fmt(buy.num) + esc(buy.unit || '') + '</span>' +
              '</button>';
          }).join('') +
        '</div>' +
        (cart.length
          ? '<p class="sh-s" style="margin-top:12px">另外 ' + cart.length + ' 样已经在购物清单里了：' + cartNames + '</p>'
          : '');
    } else if (cart.length) {
      missHtml = '<div class="note" style="margin-top:14px">' +
        cart.length + ' 样已经在购物清单待买（' + cartNames + '），买回来勾选就入库，不用重复添加。' +
        '</div>';
    } else {
      var pend = JY.planCartPending(state);
      missHtml = '<div class="note" style="margin-top:14px">' +
        (pend.length
          ? '冰箱里的材料齐全了，购物清单里还有 ' + pend.length + ' 样待买（' +
            esc(pend.slice(0, 3).map(function (s) { return s.name; }).join('、')) +
            (pend.length > 3 ? ' 等' : '') + '），买回来记得勾选入库。'
          : '食材都齐了，直接开火。') +
        '</div>';
    }

    /* 缺料不是拦路的理由：左边永远留一条「照做」，右边才是去买 */
    var mainBtns;
    if (need.length) {
      mainBtns = '<button class="btn ghost" id="planCookAny">不管了，开做</button>' +
        '<button class="btn primary" id="planShop">加进购物清单</button>';
    } else if (cart.length) {
      mainBtns = '<button class="btn ghost" id="planCookAny">现在开做</button>' +
        '<button class="btn primary" id="planGoShop">去购物清单</button>';
    } else {
      mainBtns = '<button class="btn primary" id="planCook">开始做第一道</button>';
    }

    openSheet('<h2>今晚就做这几道</h2>' +
      '<p class="sub">一桌约 ' + (sum.meal || '—') + ' 分钟 · 大概 ¥' + sum.cost + '</p>' +
      dishRows + missHtml +
      '<div class="actions">' + mainBtns + '</div>' +
      '<div class="actions" style="margin-top:9px">' +
        '<button class="btn ghost" data-close>再调一下</button>' +
        '<button class="btn ghost" id="planClear">清空这一桌</button>' +
      '</div>');

    var picked = need.map(function () { return true; });

    function syncShopBtn() {
      var btn = $('#planShop');
      if (!btn) return;
      var n = picked.filter(Boolean).length;
      btn.textContent = n ? '加进购物清单（' + n + ' 样）' : '没选中要买的';
      btn.disabled = !n;
    }

    $$('[data-mi]').forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.mi);
        picked[i] = !picked[i];
        b.classList.toggle('on', picked[i]);
        b.setAttribute('aria-checked', picked[i] ? 'true' : 'false');
        syncShopBtn();
      };
    });
    syncShopBtn();

    if ($('#planShop')) {
      $('#planShop').onclick = function () {
        var items = need.filter(function (_, i) { return picked[i]; }).map(function (m) {
          var buy = JY.purchaseFor(state, m);
          return { name: m.name, num: buy.num, unit: buy.unit };
        });
        JY.addShoppingMany(state, items);
        persist();
        closeSheet();
        toast('已加入购物清单 ' + items.length + ' 样');
        location.hash = '#/shopping';
      };
    }

    if ($('#planGoShop')) {
      $('#planGoShop').onclick = function () {
        closeSheet();
        location.hash = '#/shopping';
      };
    }

    if ($('#planCook')) {
      $('#planCook').onclick = function () {
        closeSheet();
        if (sum.dishes[0]) location.hash = '#/recipe/' + encodeURIComponent(sum.dishes[0].id);
      };
    }

    /* 缺着也能开做：不拦，直接进第一道的「做好了」页面 */
    if ($('#planCookAny')) {
      $('#planCookAny').onclick = function () {
        closeSheet();
        if (sum.dishes[0]) location.hash = '#/recipe/' + encodeURIComponent(sum.dishes[0].id);
      };
    }

    $('#planClear').onclick = function () {
      JY.setPlan(state, []);
      persist();
      closeSheet();
      refreshPlanViews();
      toast('已清空，可以重新配一桌');
    };
  }

  /* ---------- 收菜谱：扩展导入 ---------- */
  function importSheet() {
    openSheet('<h2>收一道菜谱</h2>' +
      '<p class="sub">在菜谱网页上用「家宴食谱收录」扩展点一下，回来把导入码粘贴到这里；也可以直接选扩展导出的 JSON 文件。</p>' +
      '<textarea id="impText" placeholder="粘贴导入码…"></textarea>' +
      '<div class="actions">' +
        '<button class="btn ghost" id="impPaste">读剪贴板</button>' +
        '<button class="btn ghost" id="impFile">选文件</button>' +
      '</div>' +
      '<div class="actions">' +
        '<button class="btn ghost" data-close>取消</button>' +
        '<button class="btn primary" id="impDo">导入</button>' +
      '</div>' +
      '<p class="mini" style="text-align:left;margin-top:14px">收进来的菜谱和内置菜谱一样，能参与推荐、算缺料、进购物清单。数据只存这台设备。</p>');
    bindClose();

    $('#impPaste').onclick = function () {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (t) {
          $('#impText').value = t;
          toast(t ? '已读取剪贴板' : '剪贴板是空的');
        }, function () { toast('读不了剪贴板，手动粘贴吧'); });
      } else toast('这个浏览器不支持直接读，长按输入框粘贴');
    };
    $('#impFile').onclick = function () {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'application/json,.json,.txt';
      inp.onchange = function () {
        var f = inp.files[0];
        if (!f) return;
        var fr = new FileReader();
        fr.onload = function () { $('#impText').value = String(fr.result || ''); toast('读到了，点导入'); };
        fr.readAsText(f);
      };
      inp.click();
    };
    $('#impDo').onclick = function () { doImport($('#impText').value); };
  }

  function parseImportPayload(raw) {
    var t = String(raw || '').trim();
    if (!t) return null;
    t = t.replace(/^```[a-zA-Z]*\s*/, '').replace(/```\s*$/, '').trim();
    try {
      var o = JSON.parse(t);
      if (Array.isArray(o)) return o;
      if (o && Array.isArray(o.recipes)) return o.recipes;
      if (o && (o.name || o.title)) return [o];
      return null;
    } catch (e) {
      return null;
    }
  }

  function doImport(raw) {
    var list = parseImportPayload(raw);
    if (!list) { toast('这段内容不是菜谱导入码'); return; }

    var res = JY.importRecipes(state, list);
    persist();

    if (!res.added.length) {
      var reason = res.skipped.length && res.skipped[0].reason === '同名菜谱已在书里';
      toast(reason ? '这本菜谱书里已经有这道了' : '没读到可用的菜谱');
      return;
    }

    closeSheet();
    toast('收进来了：' + res.added.map(function (x) { return x.name; }).join('、'));
    if (location.hash === '#/recipes') renderRecipes();
    else location.hash = '#/recipes';
  }

  /* ---------- 加一道菜谱：手动写 / 从网页收，一个入口 ---------- */
  function addRecipeSheet() {
    openSheet('<h2>加一道菜谱</h2><p class="sub">自己写，或者把网页上的收进来</p>' +
      '<button class="btn primary" style="width:100%;margin-bottom:9px" id="pickWrite">手动写一道</button>' +
      '<button class="btn" style="width:100%" id="pickImport">从网页收一道</button>' +
      '<p class="mini" style="text-align:left;margin-top:14px">网页收谱要靠「家宴食谱收录」扩展，或者在电脑上把导入码复制过来。</p>' +
      '<div class="actions"><button class="btn ghost" data-close>取消</button></div>');
    bindClose();
    $('#pickWrite').onclick = newRecipeSheet;
    $('#pickImport').onclick = importSheet;
  }

  /* ---------- 自己写一道菜谱 ---------- */
  var REC_CATS = ['家常菜', '炸物', '硬菜', '素菜', '主食', '汤'];

  function newRecipeSheet() {
    openSheet('<h2>写一道菜谱</h2>' +
      '<p class="sub">一行一样，写完就能参与推荐、算缺料</p>' +
      '<div class="field"><input id="nrName" placeholder="菜名，比如 西红柿打卤面" autocomplete="off"></div>' +
      '<div class="qk nr-cats" id="nrCats"></div>' +
      '<div class="field">' +
        '<input id="nrTime" placeholder="约 20 分钟" autocomplete="off">' +
        '<input id="nrServing" placeholder="2 人份" autocomplete="off">' +
      '</div>' +
      '<p class="mini" style="text-align:left;margin:2px 2px 6px">食材 · 一行一份，写成「鸡腿 2 只」这样</p>' +
      '<textarea id="nrIng" placeholder="鸡蛋 3 个&#10;番茄 2 个&#10;葱花 一小把"></textarea>' +
      '<p class="mini" style="text-align:left;margin:10px 2px 6px">做法 · 一行一步</p>' +
      '<textarea id="nrSteps" placeholder="鸡蛋打散，热油炒至凝固盛出&#10;番茄切块下锅炒出汁&#10;倒回鸡蛋翻匀，撒葱花"></textarea>' +
      '<div class="field"><input id="nrTips" placeholder="小贴士（可不填）" autocomplete="off"></div>' +
      '<div class="actions">' +
        '<button class="btn ghost" data-close>取消</button>' +
        '<button class="btn primary" id="nrSave">存进菜谱书</button>' +
      '</div>');

    var cat = REC_CATS[0];
    var catEditing = false;   /* 正在原地输入新分类名 */

    /* 分类按钮：内置六类 + 你加过的 + 现有菜谱用到的。
       点「＋自定义分类」就地变成输入框，打完回车（或点别处）就成 —— 不再单开一行 */
    function paintCats() {
      var box = $('#nrCats');
      if (!box) return;
      var list = JY.recipeCatsOf(state);
      if (!list || !list.length) list = REC_CATS.slice();
      if (list.indexOf(cat) < 0) cat = list[0];

      var html = list.map(function (c) {
        return '<button type="button" data-nrc="' + esc(c) + '" class="' + (c === cat ? 'on' : '') + '">' + esc(c) + '</button>';
      }).join('');

      html += catEditing
        ? '<input id="nrCatInput" class="cat-in" placeholder="分类名" autocomplete="off">'
        : '<button type="button" id="nrCatNew" class="ghost">＋ 自定义分类</button>';

      box.innerHTML = html;

      if (catEditing) {
        var inp = $('#nrCatInput');
        if (!inp) return;
        inp.focus();
        inp.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); commitNewCat(inp.value); }
          else if (e.key === 'Escape') { catEditing = false; paintCats(); }
        });
        inp.addEventListener('blur', function () {
          setTimeout(function () {
            if (catEditing) commitNewCat(inp.value);
          }, 140);
        });
      }
    }

    function commitNewCat(raw) {
      var name = String(raw || '').trim();
      catEditing = false;
      if (!name) { paintCats(); return; }
      if (JY.recipeCatsOf(state).indexOf(name) >= 0) {
        cat = name;
        paintCats();
        return;
      }
      JY.addRecipeCat(state, name);
      persist();
      cat = name;
      paintCats();
      toast('分类「' + name + '」加好了');
    }

    paintCats();

    /* 事件挂在容器上，按钮怎么重绘都不影响 */
    $('#nrCats').onclick = function (e) {
      var t = e.target;
      var b = t && t.closest ? t.closest('[data-nrc]') : null;
      if (b) {
        cat = b.dataset.nrc;
        catEditing = false;
        paintCats();
        return;
      }
      var nb = t && t.closest ? t.closest('#nrCatNew') : null;
      if (nb) {
        catEditing = true;
        paintCats();
      }
    };

    $('#nrSave').onclick = function () {
      var name = ($('#nrName').value || '').trim();
      if (!name) { toast('先写个菜名'); return; }

      var ings = ($('#nrIng').value || '').split('\n').map(function (line) {
        var t = line.replace(/\s+/g, ' ').trim();
        if (!t) return null;
        var m = t.match(/^(\S+)\s*(.*)$/);
        return { name: (m[1] || t).trim(), qty: (m[2] || '').trim() };
      }).filter(Boolean);

      var steps = ($('#nrSteps').value || '').split('\n').map(function (line) {
        return line.replace(/\s+/g, ' ').trim();
      }).filter(Boolean);

      if (!ings.length || !steps.length) { toast('食材和做法各写一点'); return; }

      var res = JY.importRecipes(state, [{
        name: name,
        category: cat,
        time: ($('#nrTime').value || '').trim(),
        serving: ($('#nrServing').value || '').trim(),
        ingredients: ings,
        steps: steps,
        tips: ($('#nrTips').value || '').trim(),
        manual: true
      }]);
      persist();

      if (!res.added.length) {
        toast(res.skipped.length && res.skipped[0].reason === '同名菜谱已在书里'
          ? '这本菜谱书里已经有这道了' : '没存上，检查一下内容');
        return;
      }
      closeSheet();
      toast('写好了：' + res.added[0].name);
      filter.cat = '全部';
      filter.q = '';
      if (location.hash === '#/recipes') renderRecipes();
      else location.hash = '#/recipes';
    };
  }

  /* ---------- 分享 ---------- */
  /* 复制文本：优先 Clipboard API，但它只在 https / localhost 下可用。
     局域网用 http 打开时它是 undefined，所以这里用 execCommand 兜底，
     不然手机上就只剩「长按手动复制」一条路 */
  function copyText(text) {
    return new Promise(function (resolve) {
      function fallback() {
        try {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '-1000px';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          if (ta.setSelectionRange) ta.setSelectionRange(0, text.length);
          var ok = document.execCommand && document.execCommand('copy');
          document.body.removeChild(ta);
          resolve(!!ok);
        } catch (e) {
          resolve(false);
        }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { resolve(true); }, fallback);
      } else {
        fallback();
      }
    });
  }

  function shareSheet(title, text) {
    openSheet('<h2>分享出去</h2><p class="sub">' + esc(title) + '</p>' +
      '<textarea id="shareText" readonly style="min-height:180px">' + esc(text) + '</textarea>' +
      '<div class="actions"><button class="btn ghost" data-close>关闭</button>' +
      '<button class="btn primary" id="shareCopy">复制</button></div>');
    bindClose();
    $('#shareCopy').onclick = function () {
      var btn = this;
      var ta = $('#shareText');
      copyText(text).then(function (okCopy) {
        if (okCopy) {
          btn.textContent = '已复制 ✓';
          btn.classList.add('copied');
          setTimeout(function () {
            btn.textContent = '复制';
            btn.classList.remove('copied');
          }, 1500);
        } else {
          if (ta && ta.select) ta.select();
          toast('这个环境不让写剪贴板，长按框里的字复制');
        }
      });
    };
  }

  function share(title, text) {
    if (navigator.share) {
      navigator.share({ title: title, text: text }).catch(function () { });
      return;
    }
    shareSheet(title, text);
  }

  function shareRecipe(r) {
    var lines = ['家宴 · ' + r.name];
    var meta = [r.category, r.time, r.serving].filter(Boolean).join(' · ');
    if (meta) lines.push(meta);
    lines.push('');
    lines.push('食材');
    (r.ingredients || []).forEach(function (i) { lines.push('· ' + i.name + (i.qty ? ' ' + i.qty : '')); });
    if ((r.steps || []).length) {
      lines.push('');
      lines.push('做法');
      r.steps.forEach(function (s, i) { lines.push((i + 1) + '. ' + s); });
    }
    if (r.tips) { lines.push(''); lines.push('小贴士：' + r.tips); }
    lines.push('');
    lines.push('—— 来自「家宴」，可以把这段存成菜谱');
    share('分享菜谱：' + r.name, lines.join('\n'));
  }

  function shareMenu() {
    var sum = JY.planSummary(state);
    if (!sum.count) { toast('菜单里还没有菜'); return; }
    var sp = JY.planMissingSplit(state);
    var lines = ['今晚这一桌（家宴）', ''];
    sum.dishes.forEach(function (r) {
      lines.push('· ' + r.name + (r.time ? '　' + r.time : ''));
    });
    lines.push('');
    lines.push(sum.count + ' 道，一桌约 ' + sum.meal + ' 分钟，大概 ¥' + sum.cost);
    if (sp.all.length) {
      lines.push('还要买：' + sp.all.map(function (m) {
        var buy = JY.purchaseFor(state, m);
        return m.name + ' ' + fmt(buy.num) + (buy.unit || '');
      }).join('、'));
    }
    lines.push('');
    lines.push('—— 来自「家宴」');
    share('分享这一桌', lines.join('\n'));
  }

  /* ---------- 事件绑定 ---------- */
  function bind() {
    window.addEventListener('hashchange', route);
    $('#q').addEventListener('input', function () { filter.q = this.value; renderRecipes(); });
    $('#cats').addEventListener('click', function (e) {
      var c = e.target.closest('.chip'); if (!c) return;
      filter.cat = c.dataset.cat; renderRecipes();
    });
    $('#recipeList').addEventListener('click', function (e) {
      var card = e.target.closest('.rcard, .doing-card'); if (!card) return;
      location.hash = '#/recipe/' + encodeURIComponent(card.dataset.id);
    });
    $('#btnLow').onclick = function () {
      var low = JY.lowList(state);
      if (!low.length) { toast('库存都还够用'); return; }

      var lowPicks = low.map(function (p, i) {
        var buy = JY.purchaseFor(state, { name: p.name, num: Math.max(1, Number(p.low) || 1), unit: p.unit });
        return '<button class="pick on" data-lm="' + i + '" role="checkbox" aria-checked="true">' +
          '<span class="pk-box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 5 5L19 7"/></svg></span>' +
          '<span class="pk-n">' + esc(p.name) + '<small>剩 ' + fmt(p.qty) + esc(p.unit) +
          ' · 提醒线 ' + fmt(p.low) + esc(p.unit) + '</small></span>' +
          '<span class="pk-q">买 ' + fmt(buy.num) + esc(buy.unit || '') + '</span>' +
          '</button>';
      }).join('');

      openSheet('<h2>库存偏低</h2><p class="sub">这 ' + low.length + ' 项已经到提醒线了 · 勾掉这次不买的</p>' +
        '<div class="picks">' + lowPicks + '</div>' +
        '<div class="actions"><button class="btn ghost" id="lowAckBtn">知道了</button>' +
        '<button class="btn primary" id="lowAddSel">加入购物清单</button></div>');

      var picked = low.map(function () { return true; });

      function syncLowBtn() {
        var btn = $('#lowAddSel');
        if (!btn) return;
        var n = picked.filter(Boolean).length;
        btn.textContent = n ? '加入购物清单（' + n + ' 样）' : '没选中要买的';
        btn.disabled = !n;
      }

      $$('[data-lm]').forEach(function (b) {
        b.onclick = function () {
          var i = Number(b.dataset.lm);
          picked[i] = !picked[i];
          b.classList.toggle('on', picked[i]);
          b.setAttribute('aria-checked', picked[i] ? 'true' : 'false');
          syncLowBtn();
        };
      });
      syncLowBtn();

      /* 点「知道了」就把红点收起来：红点只提示还没看过的 */
      function ackAndClose(msg) {
        JY.ackLow(state);
        persist();
        refreshLow();
        closeSheet();
        if (msg) toast(msg);
      }
      $('#lowAckBtn').onclick = function () { ackAndClose('红点先收起来了，库存页还能看到'); };
      $('#lowAddSel').onclick = function () {
        var items = low.filter(function (_, i) { return picked[i]; }).map(function (p) {
          var buy = JY.purchaseFor(state, { name: p.name, num: Math.max(1, Number(p.low) || 1), unit: p.unit });
          return { name: p.name, num: buy.num, unit: buy.unit };
        });
        JY.addShoppingMany(state, items);
        ackAndClose('已加入购物清单 ' + items.length + ' 样');
      };
    };
    $('#btnMore').onclick = moreMenu;
    $('#mask').addEventListener('click', function (e) { if (e.target.id === 'mask') closeSheet(); });
    bindPantry(); bindShopping(); bindTimer();
    /* 上次开着计时器就走人也不怕：按存档里的结束时刻接着算 */
    tmRestore();

    /* 有菜正在灶上（计时在跑）时，底栏「菜谱」直接回到那道菜；
       已经站在它的详情页上，就照常回菜谱列表 */
    $$('#tabbar a[data-tab="recipes"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (!(tm.running && tm.recipeId) || tmOnRecipe()) return;
        e.preventDefault();
        tmBackToRecipe();
      });
    });

    /* 窗口尺寸变了（横竖屏切换、键盘弹出）重新量一次底栏位置，不播动画 */
    window.addEventListener('resize', function () {
      var on = $('#tabbar a.on');
      var ink = $('#tabInk');
      if (on && ink) {
        ink.removeAttribute('data-x');
        moveTabInk(on);
      }
      tmClamp();
    });
    /* 键盘弹起时 visualViewport 先变，配合上面一起把计时器面板拉回可见范围 */
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', tmClamp);
      window.visualViewport.addEventListener('scroll', tmClamp);
    }

    /* 切到后台：走之前把计时器状态存一次；回来按真实时间补算（后台会被节流） */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (state.timer || tm.running) tmSave(); }
      else if (tm.running) tmTick();
    });

    /* 推荐页 */
    $('#btnRec').onclick = rollRec;
    $('#btnAddRecipe').onclick = addRecipeSheet;

    $('#recWant').addEventListener('click', function (e) {
      var b = e.target.closest('[data-want]');
      if (!b) return;
      state.prefs.want = b.dataset.want;
      state.rejected = [];
      persist();
      renderRecConds();
    });
    $('#recTime').addEventListener('click', function (e) {
      var b = e.target.closest('[data-rtime]');
      if (!b) return;
      state.prefs.minutes = Number(b.dataset.rtime);
      state.rejected = [];
      persist();
      renderRecConds();
    });

    /* 道数：可以直接填，也可以点加减 */
    $('#recCount').addEventListener('input', function () {
      var v = Number(this.value);
      if (!isFinite(v) || v < 1) return;
      state.prefs.count = Math.min(6, Math.round(v));
      persist();
    });
    $('#recCount').addEventListener('change', function () {
      var v = Math.max(1, Math.min(6, Math.round(Number(this.value) || 2)));
      this.value = v;
      state.prefs.count = v;
      persist();
    });
    $$('.cnt [data-cnt]').forEach(function (b) {
      b.onclick = function () {
        var d = Number(b.dataset.cnt);
        var v = Math.max(1, Math.min(6, (Number($('#recCount').value) || 2) + d));
        $('#recCount').value = v;
        state.prefs.count = v;
        persist();
        bumpNumber($('#recCount'), d);
      };
    });

    /* 库存搜索 */
    $('#pantryQ').addEventListener('input', function () {
      pantryQ = this.value.trim();
      renderPantry();
    });

    document.addEventListener('keydown', function (e) {
      if (e.code !== 'Space' && e.key !== ' ') return;
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (view !== 'recommend') return;
      e.preventDefault();
      rollRec();
    });
  }

  bind();
  route();
  refreshLow();
  updateMenuDot();
})();
