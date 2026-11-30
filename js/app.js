/* 家宴 Jiayan — 界面与交互（纯前端，无网络请求） */
(function () {
  'use strict';

  var state = JY.load();
  var view = 'recipes';
  var filter = { cat: '全部', q: '' };
  var CATE_ICON = { '炸物': '🍗', '家常菜': '🥘', '硬菜': '🍖', '素菜': '🥦', '主食': '🍚', '汤': '🍲' };
  var ALL = '全部';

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
    var h = (location.hash || '#/recipes').replace(/^#\/?/, '');
    var parts = h.split('/');
    if (parts[0] === 'recipe' && parts[1]) { renderDetail(decodeURIComponent(parts[1])); show('detail'); }
    else if (parts[0] === 'pantry') { renderPantry(); show('pantry'); }
    else if (parts[0] === 'shopping') { renderShopping(); show('shopping'); }
    else if (parts[0] === 'logs') { renderLogs(); show('logs'); }
    else { renderRecipes(); show('recipes'); }
  }

  function show(v) {
    view = v;
    $$('.view').forEach(function (el) { el.classList.remove('on'); });
    var map = { recipes: '#v-recipes', detail: '#v-detail', pantry: '#v-pantry', shopping: '#v-shopping', logs: '#v-logs' };
    var el = $(map[v]); if (el) el.classList.add('on');
    var tab = v === 'detail' ? 'recipes' : v;
    $$('#tabbar a').forEach(function (a) { a.classList.toggle('on', a.dataset.tab === tab); });
    window.scrollTo(0, 0);
    refreshLow();
  }

  /* ---------- 低量提醒 ---------- */
  function refreshLow() {
    var low = JY.lowList(state);
    var b = $('#lowBadge');
    b.hidden = low.length === 0;
    b.textContent = low.length;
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
      $('#recipeList').innerHTML = '<div class="empty"><div class="em">🍳</div><p>没找到这道菜，换个关键词试试</p></div>';
      return;
    }
    $('#recipeList').innerHTML = list.map(function (r) {
      var af = r.airfryer && r.airfryer.usable;
      return '<div class="rcard" data-id="' + esc(r.id) + '">' +
        '<div class="rthumb">' + (CATE_ICON[r.category] || '🍽') + '</div>' +
        '<div class="rb"><h3>' + esc(r.name) + (af ? '<span class="tag af">空气炸锅</span>' : '') + '</h3>' +
        '<div class="rmeta"><span>' + esc(r.serving || '') + '</span><span>' + esc(r.time || '') + '</span>' +
        '<span class="tag">' + esc(r.category || '') + '</span></div></div></div>';
    }).join('');
  }

  /* ---------- 详情 ---------- */
  function renderDetail(id) {
    var r = JY.findRecipe(id);
    if (!r) { $('#v-detail').innerHTML = '<div class="empty"><div class="em">🍽</div><p>菜谱不存在</p></div>'; return; }

    var miss = JY.missingFor(state, r);
    var missMap = {};
    miss.missing.forEach(function (m) { missMap[m.name] = m; });

    var ings = (r.ingredients || []).map(function (i) {
      var item = null, n = JY.normName(i.name);
      for (var k = 0; k < state.pantry.length; k++) {
        if (JY.normName(state.pantry[k].name) === n) { item = state.pantry[k]; break; }
      }
      var bad = missMap[item ? item.name : n];
      return '<div class="ing' + (bad ? ' short' : '') + '">' +
        '<span class="n">' + esc(i.name) +
        (item ? '<span class="have' + (bad ? ' no' : '') + '">库存 ' + fmt(item.qty) + esc(item.unit) + '</span>' : '<span class="have no">未入库</span>') +
        '</span><span class="q">' + esc(i.qty) + '</span></div>';
    }).join('');

    var steps = (r.steps || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');

    var af = r.airfryer;
    var afHtml = '';
    if (af && af.usable) {
      afHtml = '<div class="block"><h3><span class="dot"></span>空气炸锅</h3>' +
        '<div class="afbox"><span class="af-k">' + esc(af.temp || '') + '</span><span class="af-k">' + esc(af.time || '') + '</span></div>' +
        (af.note ? '<div class="note" style="margin-top:10px">' + esc(af.note) + '</div>' : '') + '</div>';
    } else {
      afHtml = '<div class="block"><h3><span class="dot"></span>空气炸锅</h3>' +
        '<div class="note warn">这道菜需要油炸或炖煮，空气炸锅不适用。</div></div>';
    }

    $('#v-detail').innerHTML =
      '<div class="detail-hero">' +
      '<div class="kicker">' + esc(r.category || '') + '</div>' +
      '<h1>' + esc(r.name) + '</h1>' +
      '<div class="rmeta"><span>👥 ' + esc(r.serving || '') + '</span><span>⏱ ' + esc(r.time || '') + '</span>' +
      '<span>🧂 ' + (r.ingredients || []).length + ' 种食材</span></div></div>' +

      '<div class="block"><h3><span class="dot"></span>食材</h3>' + ings + '</div>' +
      (r.induction ? '<div class="block"><h3><span class="dot"></span>火候</h3><div class="note">' + esc(r.induction) + '</div></div>' : '') +
      '<div class="block"><h3><span class="dot"></span>做法</h3><ol class="steps">' + steps + '</ol></div>' +
      afHtml +
      (r.tips ? '<div class="block"><h3><span class="dot"></span>小贴士</h3><div class="note">' + esc(r.tips) + '</div></div>' : '') +

      '<div class="actions"><button class="btn" id="btnMiss">看看缺什么</button>' +
      '<button class="btn primary" id="btnCook">做好了</button></div>' +
      '<p style="text-align:center;font-size:11.5px;color:#a99e91;margin:10px 0 4px">' +
      '库存已按这份菜谱实时核对' + (miss.missing.length ? '，缺 ' + miss.missing.length + ' 项' : '') + '</p>';

    $('#btnMiss').onclick = function () { missSheet(r, miss); };
    $('#btnCook').onclick = function () { cookSheet(r); };
  }

  /* ---------- 缺料弹层 ---------- */
  function missSheet(r, miss) {
    var rows = miss.missing.map(function (m) {
      var need = m.reason === 'no-stock' ? '未入库' : ('缺 ' + fmt(m.gap) + (m.unit || ''));
      return '<div class="rowline"><span>' + esc(m.name) + '<br><small style="color:#a99e91">需要 ' + esc(m.need) + (m.reason === 'no-stock' ? '' : '，现有 ' + fmt(m.have) + (m.unit || '')) + '</small></span><b>' + esc(need) + '</b></div>';
    }).join('');
    var unsure = (miss.unsure || []).length
      ? '<p class="sub" style="margin-top:10px">这些用量是「' + esc(miss.unsure.map(function (u) { return u.name; }).slice(0, 6).join('、')) + '」等模糊描述，无法精确核对，请自己看一眼。</p>' : '';

    if (!miss.missing.length) {
      openSheet('<h2>食材齐全</h2><p class="sub">这道菜的食材库存都够，直接开火吧。</p>' +
        unsure + '<div class="actions"><button class="btn ghost" data-close>知道了</button></div>');
      bindClose();
      return;
    }

    openSheet('<h2>还缺 ' + miss.missing.length + ' 项</h2><p class="sub">' + esc(r.name) + ' · 一键加入购物清单</p>' +
      rows + unsure +
      '<div class="actions"><button class="btn ghost" data-close>先看看</button>' +
      '<button class="btn primary" id="addAll">全部加入购物</button></div>');

    bindClose();
    $('#addAll').onclick = function () {
      var n = 0;
      miss.missing.forEach(function (m) {
        var qty = m.reason === 'no-stock' ? '' : (fmt(m.gap) + (m.unit || ''));
        if (JY.addShopping(state, m.name, qty)) n++;
      });
      persist();
      closeSheet();
      toast('已加入购物清单');
      if (view === 'shopping') renderShopping();
    };
  }

  /* ---------- 做菜 ---------- */
  var pendingPhoto = null;

  function cookSheet(r) {
    var miss = JY.missingFor(state, r);
    var willDeduct = [];
    (r.ingredients || []).forEach(function (ing) {
      var n = JY.normName(ing.name);
      for (var i = 0; i < state.pantry.length; i++) {
        var p = state.pantry[i];
        if (JY.normName(p.name) === n) {
          var pq = JY.parseQty(ing.qty);
          var need = pq ? JY.toStockUnit(p, pq) : null;
          if (need != null) willDeduct.push({ name: p.name, need: need, unit: p.unit, qty: p.qty });
          break;
        }
      }
    });

    var lines = willDeduct.map(function (d) {
      var after = Math.max(0, d.qty - d.need);
      var short = d.need > d.qty;
      return '<div class="rowline"><span>' + esc(d.name) + '</span><span style="color:' + (short ? '#d2453c' : '#6b6259') + '">' +
        fmt(d.qty) + ' → ' + fmt(after) + ' ' + esc(d.unit) + '</span></div>';
    }).join('');

    pendingPhoto = null;
    openSheet('<h2>做好了：' + esc(r.name) + '</h2>' +
      '<p class="sub">确认后会按这份菜谱扣减库存</p>' +
      (lines || '<p class="sub">这份菜谱的食材都还没入库，不会扣任何库存。</p>') +
      (miss.missing.length ? '<div class="note warn" style="margin:10px 0">注意：有 ' + miss.missing.length + ' 项食材库存不足，扣减会停到 0。</div>' : '') +
      '<div class="photobox"><div class="pv" id="pv">拍照</div>' +
      '<button class="btn sm" id="btnPhoto">添加照片</button>' +
      '<span style="font-size:12px;color:#a99e91">可选，存在本机</span></div>' +
      '<textarea id="cookNote" placeholder="备注：咸淡、火候、下次改进…"></textarea>' +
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
      var res = JY.cook(state, r);
      res.record.note = note;
      persist();
      if (pendingPhoto) putPhoto(res.record.id, pendingPhoto);
      pendingPhoto = null;
      closeSheet();

      var msg = '已记录，库存已更新';
      if (res.low.length) msg = '已记录 · ' + res.low.map(function (x) { return x.name + ' 快没了'; }).join('，');
      toast(msg);

      if (res.low.length) {
        openSheet('<h2>这几样快用完了</h2><p class="sub">要不要加进购物清单？</p>' +
          res.low.map(function (x) { return '<div class="rowline"><span>' + esc(x.name) + '</span><b>' + fmt(x.qty) + ' ' + esc(x.unit) + '</b></div>'; }).join('') +
          '<div class="actions"><button class="btn ghost" data-close>不用</button>' +
          '<button class="btn primary" id="lowAdd">加入购物</button></div>');
        bindClose();
        $('#lowAdd').onclick = function () {
          res.low.forEach(function (x) { JY.addShopping(state, x.name, ''); });
          persist(); closeSheet(); toast('已加入购物清单');
        };
      }
      renderDetail(r.id);
      refreshLow();
    };
  }

  /* ---------- 库存 ---------- */
  function renderPantry() {
    var groups = {};
    state.pantry.forEach(function (p) { (groups[p.category] = groups[p.category] || []).push(p); });
    var order = ['调料', '主食', '干货', '其他'];
    var keys = Object.keys(groups).sort(function (a, b) {
      var ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });

    var lowN = JY.lowList(state).length;
    $('#pantryStat').textContent = state.pantry.length + ' 项' + (lowN ? ' · ' + lowN + ' 项偏低' : '');

    $('#pantryList').innerHTML = keys.map(function (k) {
      return '<div class="pgroup"><div class="gt">' + esc(k) + '</div>' + groups[k].map(function (p) {
        var isLow = p.low > 0 && p.qty <= p.low;
        var step = JY.stepOf(p);
        return '<div class="pitem' + (isLow ? ' low' : '') + '" data-id="' + esc(p.id) + '">' +
          '<div class="pn"><b>' + esc(p.name) + '</b><span>' + (isLow ? '⚠ 低于提醒线 ' + fmt(p.low) : (p.low > 0 ? '提醒线 ' + fmt(p.low) : '未设提醒')) + esc(p.unit) + '</span></div>' +
          '<div class="stepper"><button data-act="minus" aria-label="减少">−</button>' +
          '<span class="val">' + fmt(p.qty) + ' ' + esc(p.unit) + '</span>' +
          '<button data-act="plus" aria-label="增加">+</button></div></div>';
      }).join('') + '</div>';
    }).join('');
  }

  function bindPantry() {
    $('#pantryList').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var row = btn.closest('.pitem');
      var p = state.pantry.find(function (x) { return x.id === row.dataset.id; });
      if (!p) return;
      var step = JY.stepOf(p);
      p.qty = JY.trim(Math.max(0, p.qty + (btn.dataset.act === 'plus' ? step : -step)));
      persist();
      renderPantry();
    });
  }

  /* ---------- 购物 ---------- */
  function renderShopping() {
    var left = state.shopping.filter(function (s) { return !s.done; }).length;
    $('#shopStat').textContent = left ? left + ' 项待买' : '都买齐了';
    if (!state.shopping.length) {
      $('#shopList').innerHTML = '<div class="empty"><div class="em">🧺</div><p>清单还是空的<br>从菜谱的「看看缺什么」一键加入最快</p></div>';
      return;
    }
    var sorted = state.shopping.slice().sort(function (a, b) { return a.done - b.done; });
    $('#shopList').innerHTML = sorted.map(function (s) {
      return '<div class="sitem' + (s.done ? ' done' : '') + '" data-id="' + esc(s.id) + '">' +
        '<div class="ck' + (s.done ? ' on' : '') + '" role="checkbox" aria-checked="' + (!!s.done) + '">' +
        '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 5 5L19 7"/></svg></div>' +
        '<div class="sn">' + esc(s.name) + (s.qty ? '<div class="sq">' + esc(s.qty) + '</div>' : '') + '</div>' +
        '<button class="del" data-del="1" aria-label="删除">×</button></div>';
    }).join('');
  }

  function bindShopping() {
    $('#shopAdd').onclick = function () {
      var n = $('#shopName').value.trim();
      if (!n) { toast('先写个名字'); return; }
      JY.addShopping(state, n, $('#shopQty').value.trim());
      $('#shopName').value = ''; $('#shopQty').value = '';
      persist(); renderShopping(); toast('已加入');
    };
    $('#shopName').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#shopAdd').click(); });
    $('#shopList').addEventListener('click', function (e) {
      var del = e.target.closest('[data-del]');
      var row = e.target.closest('.sitem');
      if (!row) return;
      var s = state.shopping.find(function (x) { return x.id === row.dataset.id; });
      if (!s) return;
      if (del) {
        if (s.done && s.added) {
          var p = state.pantry.find(function (x) { return JY.normName(x.name) === JY.normName(s.name); });
          if (p) p.qty = JY.trim(Math.max(0, p.qty - s.added));
        }
        state.shopping = state.shopping.filter(function (x) { return x.id !== s.id; });
        persist(); renderShopping(); return;
      }
      if (e.target.closest('.ck')) {
        var was = s.done;
        JY.toggleShopping(state, s.id, !s.done);
        persist(); renderShopping(); refreshLow();
        toast(was ? '已取消，库存已扣回' : '已入库：' + s.name);
      }
    });
  }

  /* ---------- 记录 ---------- */
  function renderLogs() {
    $('#logStat').textContent = state.cook.length ? state.cook.length + ' 次' : '';
    if (!state.cook.length) {
      $('#logList').innerHTML = '<div class="empty"><div class="em">📖</div><p>还没有做菜记录<br>在菜谱页点「做好了」就会记一笔</p></div>';
      return;
    }
    $('#logList').innerHTML = state.cook.map(function (c) {
      var d = new Date(c.at);
      var t = isNaN(d) ? '' : (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
      return '<div class="citem" data-id="' + esc(c.id) + '">' +
        '<div class="ph" data-ph="' + esc(c.id) + '">🍲</div>' +
        '<div class="cb"><b>' + esc(c.name) + '</b><div class="t">' + esc(t) + '</div>' +
        (c.note ? '<div class="nt">' + esc(c.note) + '</div>' : '') + '</div></div>';
    }).join('');

    state.cook.forEach(function (c) {
      getPhoto(c.id).then(function (blob) {
        if (!blob) return;
        var box = $('[data-ph="' + c.id + '"]');
        if (!box) return;
        var url = URL.createObjectURL(blob);
        box.innerHTML = '<img src="' + url + '">';
      });
    });
  }

  /* ---------- 弹层基础 ---------- */
  function openSheet(html) {
    $('#sheet').innerHTML = '<div class="grab"></div>' + html;
    $('#mask').classList.add('on');
  }
  function closeSheet() { $('#mask').classList.remove('on'); }
  function bindClose() {
    $$('[data-close]', $('#sheet')).forEach(function (b) { b.onclick = closeSheet; });
  }

  /* ---------- 更多 ---------- */
  function moreMenu() {
    openSheet('<h2>家宴</h2><p class="sub">数据全部保存在这台设备上，不上传任何服务器。</p>' +
      '<button class="btn" style="width:100%;margin-bottom:8px" id="mExport">导出数据（JSON 备份）</button>' +
      '<button class="btn" style="width:100%;margin-bottom:8px" id="mImport">导入备份</button>' +
      '<button class="btn" style="width:100%;margin-bottom:8px" id="mReset">恢复演示数据</button>' +
      '<button class="btn ghost" style="width:100%" data-close>关闭</button>' +
      '<p style="font-size:11.5px;color:#a99e91;margin-top:14px;text-align:center">家宴 Jiayan · 纯前端演示版<br>菜谱内容整理自公开菜谱，仅作本地演示</p>');
    bindClose();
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
    $('#mReset').onclick = function () {
      state = JY.reset(); closeSheet(); route(); toast('已恢复演示数据');
    };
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
      var card = e.target.closest('.rcard'); if (!card) return;
      location.hash = '#/recipe/' + encodeURIComponent(card.dataset.id);
    });
    $('#btnLow').onclick = function () {
      var low = JY.lowList(state);
      if (!low.length) { toast('库存都还够用'); return; }
      openSheet('<h2>库存偏低</h2><p class="sub">这 ' + low.length + ' 项已经到提醒线了</p>' +
        low.map(function (p) {
          return '<div class="rowline"><span>' + esc(p.name) + '<br><small style="color:#a99e91">提醒线 ' + fmt(p.low) + esc(p.unit) + '</small></span><b>' + fmt(p.qty) + ' ' + esc(p.unit) + '</b></div>';
        }).join('') +
        '<div class="actions"><button class="btn ghost" data-close>知道了</button>' +
        '<button class="btn primary" id="lowToShop">全部加入购物</button></div>');
      bindClose();
      $('#lowToShop').onclick = function () {
        low.forEach(function (p) { JY.addShopping(state, p.name, ''); });
        persist(); closeSheet(); toast('已加入购物清单');
      };
    };
    $('#btnMore').onclick = moreMenu;
    $('#mask').addEventListener('click', function (e) { if (e.target.id === 'mask') closeSheet(); });
    bindPantry(); bindShopping();
  }

  bind();
  route();
  refreshLow();
})();
