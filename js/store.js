/* 家宴 Jiayan — 本地数据层与业务逻辑（纯前端，无任何网络请求） */
(function (global) {
  'use strict';

  var KEY = 'jiayan.state.v1';
  var DATA = global.JY_DATA || { recipes: [], pantry: [] };

  /* ---------- 存储 ---------- */
  var memoryFallback = null;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function seed() {
    return {
      v: 1,
      pantry: clone(DATA.pantry).map(function (p, i) {
        return { id: 'p' + i, name: p.name, qty: p.qty, category: p.category, unit: p.unit, low: p.low, pack: p.pack, packUnit: p.packUnit };
      }),
      shopping: [],
      cook: [],
      seq: 1
    };
  }

  function load() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) { memoryFallback = seed(); return memoryFallback; }
      var s = JSON.parse(raw);
      if (!s || !Array.isArray(s.pantry)) throw new Error('bad state');
      return s;
    } catch (e) {
      if (!memoryFallback) memoryFallback = seed();
      return memoryFallback;
    }
  }

  function save(s) {
    memoryFallback = s;
    try { global.localStorage.setItem(KEY, JSON.stringify(s)); return true; }
    catch (e) { return false; }
  }

  function reset() {
    var s = seed();
    save(s);
    return s;
  }

  /* ---------- 单位处理 ---------- */
  var ALIAS = {
    '克': 'g', 'g': 'g', 'gram': 'g',
    '千克': 'kg', '公斤': 'kg', 'kg': 'kg',
    '毫升': 'ml', 'ml': 'ml',
    '升': 'l', 'l': 'l',
    '个': '个', '只': '个', '枚': '个', '颗': '个',
    '袋': '袋', '包': '袋',
    '瓶': '瓶', '罐': '瓶',
    '团': '团', '把': '团',
    '片': '片', '根': '根', '瓣': '瓣', '段': '段',
    '勺': '勺', '汤匙': '勺', '茶匙': '茶匙'
  };

  function normUnit(u) {
    if (!u) return '';
    var k = String(u).trim().toLowerCase();
    return ALIAS[k] || ALIAS[String(u).trim()] || k;
  }

  var MASS = { g: 1, kg: 1000 };
  var VOL = { ml: 1, l: 1000 };

  function family(u) {
    u = normUnit(u);
    if (MASS[u]) return 'mass';
    if (VOL[u]) return 'vol';
    return u;
  }

  // 食材名归一：蛋黄/蛋清 -> 鸡蛋
  var NAME_ALIAS = { '蛋黄': '鸡蛋', '蛋清': '鸡蛋', '蛋白': '鸡蛋', '鸡蛋液': '鸡蛋', '蛋液': '鸡蛋' };
  function normName(n) {
    var s = String(n || '').trim();
    return NAME_ALIAS[s] || s;
  }

  // 解析 "8个（约400g）" / "500ml（炸用）" / "适量" / "1/2个"
  function parseQty(text) {
    if (text == null) return null;
    var s = String(text).trim();
    if (!s) return null;
    s = s.replace(/（.*?）/g, '').replace(/\(.*?\)/g, '').trim();
    var m = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*(.*)$/);
    if (m) return { num: parseFloat(m[1]) / parseFloat(m[2]), unit: normUnit(m[3]) || '个' };
    m = s.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z\u4e00-\u9fa5]*)\s*(?:[-~至]\s*\d+(?:\.\d+)?\s*([a-zA-Z\u4e00-\u9fa5]*))?$/);
    if (m) return { num: parseFloat(m[1]), unit: normUnit(m[3] || m[2]) || '个' };
    return null; // 适量、少许等
  }

  /* 把“需要量”折算成“库存单位”的数量；无法折算返回 null */
  function toStockUnit(item, parsed) {
    if (!parsed) return null;
    var needU = parsed.unit, needN = parsed.num;
    var stockU = normUnit(item.unit);
    if (needU === stockU) return needN;

    var f1 = family(needU), f2 = family(stockU);

    // 同族质量/体积
    if (f1 === f2 && MASS[needU] && MASS[stockU]) return needN * MASS[needU] / MASS[stockU];
    if (f1 === f2 && VOL[needU] && VOL[stockU]) return needN * VOL[needU] / VOL[stockU];
    // ml 与 g 近似 1:1
    if ((f1 === 'mass' && f2 === 'vol') || (f1 === 'vol' && f2 === 'mass')) {
      var base = f1 === 'mass' ? needN * MASS[needU] : needN * VOL[needU];
      var target = f2 === 'mass' ? MASS : VOL;
      var unitKey = f2 === 'mass' ? (MASS[stockU] ? stockU : 'g') : (VOL[stockU] ? stockU : 'ml');
      return base / target[unitKey];
    }
    // 库存按包装计（袋/瓶/听），需要量是质量或体积
    if (item.pack > 0 && item.packUnit) {
      var pf = family(item.packUnit);
      if (f1 === 'mass' && (pf === 'mass' || pf === 'vol')) return needN * MASS[needU] / item.pack;
      if (f1 === 'vol' && (pf === 'vol' || pf === 'mass')) return needN * VOL[needU] / item.pack;
    }
    return null;
  }

  function findPantry(state, name) {
    var n = normName(name);
    for (var i = 0; i < state.pantry.length; i++) {
      if (normName(state.pantry[i].name) === n) return state.pantry[i];
    }
    return null;
  }

  /* ---------- 缺料计算 ---------- */
  function missingFor(state, recipe) {
    var out = [], unsure = [];
    (recipe.ingredients || []).forEach(function (ing) {
      var item = findPantry(state, ing.name);
      var parsed = parseQty(ing.qty);
      if (!item) {
        out.push({ name: normName(ing.name), need: ing.qty, have: 0, unit: '', reason: 'no-stock' });
        return;
      }
      if (!parsed) { unsure.push({ name: ing.name, need: ing.qty }); return; }
      var need = toStockUnit(item, parsed);
      if (need == null) { unsure.push({ name: ing.name, need: ing.qty, unit: item.unit }); return; }
      if (need > item.qty + 1e-6) {
        out.push({
          name: item.name, need: trim(need), have: trim(item.qty), unit: item.unit,
          gap: trim(need - item.qty), reason: 'short'
        });
      }
    });
    return { missing: out, unsure: unsure };
  }

  function trim(n) {
    var r = Math.round(n * 1000) / 1000;
    return r;
  }

  /* ---------- 做菜：扣库存 ---------- */
  function cook(state, recipe) {
    var deducted = [], low = [], unsure = [];
    (recipe.ingredients || []).forEach(function (ing) {
      var item = findPantry(state, ing.name);
      if (!item) return;
      var parsed = parseQty(ing.qty);
      if (!parsed) { unsure.push(item.name); return; }
      var need = toStockUnit(item, parsed);
      if (need == null || !isFinite(need)) { unsure.push(item.name); return; }
      var before = item.qty;
      item.qty = trim(Math.max(0, before - need));
      deducted.push({ name: item.name, amount: trim(need), unit: item.unit });
      if (item.low > 0 && item.qty <= item.low) {
        low.push({ name: item.name, qty: item.qty, unit: item.unit });
      }
    });
    var rec = {
      id: 'c' + (state.seq++),
      recipeId: recipe.id,
      name: recipe.name,
      at: new Date().toISOString(),
      photo: null,
      note: ''
    };
    state.cook.unshift(rec);
    if (state.cook.length > 60) state.cook.length = 60;
    return { record: rec, deducted: deducted, low: low, unsure: unsure };
  }

  /* ---------- 购物清单 ---------- */
  function addShopping(state, name, qtyText) {
    var n = String(name || '').trim();
    if (!n) return null;
    var exist = state.shopping.find(function (s) { return s.name === n && !s.done; });
    if (exist) return exist;
    var it = { id: 's' + (state.seq++), name: n, qty: qtyText || '', done: 0, added: 0 };
    state.shopping.push(it);
    return it;
  }

  // 勾选=已买入，同时入库；取消=从库存扣回（不扣成负数）
  function toggleShopping(state, id, done) {
    var it = state.shopping.find(function (s) { return s.id === id; });
    if (!it) return null;
    var item = findPantry(state, it.name);
    if (!item && done) {
      item = { id: 'p' + (state.seq++), name: it.name, qty: 0, category: '其他', unit: '个', low: 0, pack: 0, packUnit: '' };
      state.pantry.push(item);
    }
    if (done) {
      var step = stepOf(item);
      var parsed = parseQty(it.qty);
      var add = 1;
      if (parsed && toStockUnit(item, parsed) != null) add = toStockUnit(item, parsed);
      else if (parsed && normUnit(parsed.unit) === normUnit(item.unit)) add = parsed.num;
      item.qty = trim(item.qty + add);
      it.added = add;
      it.done = 1;
    } else {
      if (item && it.added) item.qty = trim(Math.max(0, item.qty - it.added));
      it.added = 0;
      it.done = 0;
    }
    return it;
  }

  function stepOf(item) {
    var u = normUnit(item && item.unit);
    if (u === '瓶' || u === '袋') return 0.25;
    return 1;
  }

  /* ---------- 账号无关的统计 ---------- */
  function lowList(state) {
    return state.pantry.filter(function (p) { return p.low > 0 && p.qty <= p.low; });
  }

  function recipes() { return DATA.recipes || []; }

  function findRecipe(id) {
    return recipes().find(function (r) { return r.id === id; }) || null;
  }

  global.JY = {
    load: load, save: save, reset: reset, seed: seed,
    recipes: recipes, findRecipe: findRecipe,
    missingFor: missingFor, cook: cook, lowList: lowList,
    addShopping: addShopping, toggleShopping: toggleShopping,
    parseQty: parseQty, toStockUnit: toStockUnit, normUnit: normUnit, normName: normName,
    stepOf: stepOf, trim: trim
  };
})(typeof window !== 'undefined' ? window : this);
