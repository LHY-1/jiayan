/* 家宴 Jiayan — 本地数据层与业务逻辑（纯前端，无任何网络请求） */
(function (global) {
  'use strict';

  var KEY = 'jiayan.state.v1';
  var DATA = global.JY_DATA || { recipes: [], pantry: [] };

  /* ---------- 存储 ---------- */
  var memoryFallback = null;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* 生成一个在 pantry / shopping / custom 里都不重复的 id */
  function nextId(state, prefix) {
    var guard = 0, id;
    do {
      id = prefix + (state.seq++);
    } while (guard++ < 500 && (
      (state.pantry || []).some(function (p) { return p.id === id; }) ||
      (state.shopping || []).some(function (s) { return s.id === id; }) ||
      (state.custom || []).some(function (c) { return c.id === id; })
    ));
    return id;
  }

  /* 单位和分类都可自定义，这里只是初始值 */
  var DEFAULT_UNITS = ['g', 'kg', 'ml', 'l', '个', '根', '颗', '片', '瓣', '段', '袋', '瓶', '盒', '团', '把', '碗', '杯', '勺'];
  var DEFAULT_CATEGORIES = ['调料', '主食', '干货', '冷藏', '冷冻', '其他'];

  function seed() {
    return {
      v: 1,
      pantry: clone(DATA.pantry).map(function (p, i) {
        return { id: 'p' + i, name: p.name, qty: p.qty, category: p.category, unit: p.unit, low: p.low, pack: p.pack, packUnit: p.packUnit, boughtAt: null };
      }),
      shopping: [],
      cook: [],
      custom: [],
      prefs: { want: '都行', minutes: 30, count: 2 },
      plan: [],
      units: DEFAULT_UNITS.slice(),
      categories: DEFAULT_CATEGORIES.slice(),
      recipeCats: [],
      rejected: [],
      lowAck: [],
      seq: (DATA.pantry || []).length + 1
    };
  }

  var current = null;

  /* 把老的 "300g" 文本数量拆成 数字 + 单位 */
  function splitQtyText(text) {
    var s = String(text == null ? '' : text).trim();
    if (!s) return { num: null, unit: '' };

    /* 先试分数形式 1/2个，再试普通数字 */
    var f = s.match(/^(\d+)\s*\/\s*(\d+)\s*(.*)$/);
    if (f && Number(f[2])) {
      return { num: Number(f[1]) / Number(f[2]), unit: (f[3] || '').trim() };
    }
    var m = s.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
    if (!m) return { num: null, unit: s };

    var num = Number(m[1]);
    if (!isFinite(num)) return { num: null, unit: s };
    return { num: num, unit: (m[2] || '').trim() };
  }

  function migrate(s) {
    if (!Array.isArray(s.pantry)) s.pantry = [];
    if (!Array.isArray(s.shopping)) s.shopping = [];
    if (!Array.isArray(s.cook)) s.cook = [];
    if (!Array.isArray(s.custom)) s.custom = [];
    if (!s.prefs || typeof s.prefs !== 'object') s.prefs = { want: '都行', minutes: 30, count: 2 };
    if (s.prefs.count == null) s.prefs.count = 2;
    if (!Array.isArray(s.rejected)) s.rejected = [];
    if (!Array.isArray(s.lowAck)) s.lowAck = [];
    if (!Array.isArray(s.units) || !s.units.length) s.units = DEFAULT_UNITS.slice();
    if (!Array.isArray(s.categories) || !s.categories.length) s.categories = DEFAULT_CATEGORIES.slice();
    if (!Array.isArray(s.recipeCats)) s.recipeCats = [];
    if (!Array.isArray(s.plan)) s.plan = [];
    if (!s.cookSteps || typeof s.cookSteps !== 'object' || Array.isArray(s.cookSteps)) s.cookSteps = {};
    if (typeof s.seq !== 'number') s.seq = 1;

    /* 购物清单从「一个字符串」升级为「数量 + 单位」 */
    s.shopping = s.shopping.filter(function (it) { return it && it.name; }).map(function (it) {
      if (it.num === undefined) {
        var q = splitQtyText(it.qty);
        it.num = q.num;
        it.unit = q.unit;
        delete it.qty;
      }
      if (it.done) it.done = 1; else it.done = 0;
      it.added = Number(it.added) || 0;
      return it;
    });

    s.pantry = s.pantry.filter(function (p) { return p && p.name; }).map(function (p) {
      if (!p.id) p.id = 'p' + (s.seq++);
      if (p.boughtAt === undefined) p.boughtAt = null;
      return p;
    });

    /* 计划里已经不存在的菜谱要清掉 */
    var ids = (DATA.recipes || []).concat(s.custom).map(function (r) { return r.id; });
    s.plan = s.plan.filter(function (x) { return x && ids.indexOf(x.id) >= 0; })
      .map(function (x) {
        return {
          id: x.id,
          on: x.on ? 1 : 0,
          /* 旧数据里可能存着「15 分钟就上桌」这类单道时间说法，一桌多道时会自相矛盾，清掉 */
          reasons: (Array.isArray(x.reasons) ? x.reasons : []).filter(function (t) {
            return !/分钟(就上桌|出锅)/.test(t);
          }),
          prep: x.prep || '',
          doneAt: Number(x.doneAt) || 0
        };
      });

    /* 菜谱都没了，它的做菜进度也没必要留着 */
    Object.keys(s.cookSteps).forEach(function (id) {
      var p = s.cookSteps[id];
      if (ids.indexOf(id) < 0 || !p || !Array.isArray(p.steps)) delete s.cookSteps[id];
    });

    return s;
  }

  function load() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) { memoryFallback = seed(); current = memoryFallback; return memoryFallback; }
      var s = migrate(JSON.parse(raw));
      if (!s || !Array.isArray(s.pantry)) throw new Error('bad state');
      memoryFallback = s;
      current = s;
      return s;
    } catch (e) {
      if (!memoryFallback) memoryFallback = seed();
      current = memoryFallback;
      return memoryFallback;
    }
  }

  function save(s) {
    memoryFallback = s;
    current = s;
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

  // 食材名归一：把常见的叫法统一到库存里的那一项
  var NAME_ALIAS = {
    '蛋黄': '鸡蛋', '蛋清': '鸡蛋', '蛋白': '鸡蛋', '鸡蛋液': '鸡蛋', '蛋液': '鸡蛋',
    '小葱': '葱', '葱末': '葱', '葱段': '葱', '葱花': '葱', '葱姜': '葱', '葱姜蒜末': '葱',
    '姜末': '姜', '姜片': '姜', '姜丝': '姜',
    '蒜末': '蒜', '蒜片': '蒜', '蒜瓣': '蒜', '蒜蓉': '蒜',
    '香油': '芝麻油',
    '胡椒粉': '白胡椒粉',
    '花椒粉': '花椒',
    '瘦肉': '猪瘦肉',
    '郫县豆瓣酱': '豆瓣酱',
    '红薯淀粉': '淀粉', '生粉': '淀粉',
    '嫩豆腐': '豆腐', '老豆腐': '豆腐',
    '长茄子': '茄子',
    '鸡翅中': '鸡翅',
    '西红柿': '番茄'
  };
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
  /* 调料类的「适量 / 少许」不值得让用户去核对，直接当作有 */
  function isSeasoning(item) {
    return !!(item && String(item.category || '') === '调料');
  }

  function missingFor(state, recipe) {
    var out = [], unsure = [];
    (recipe.ingredients || []).forEach(function (ing) {
      var item = findPantry(state, ing.name);
      var parsed = parseQty(ing.qty);

      if (!item) {
        /* 没入库也要把「1小把」拆成 1 + 小把，这样加进购物清单时有数量有单位 */
        out.push({
          name: normName(ing.name),
          need: ing.qty,
          have: 0,
          unit: parsed ? (normUnit(parsed.unit) || '') : '',
          num: parsed ? parsed.num : null,
          reason: 'no-stock'
        });
        return;
      }
      if (!parsed) {
        if (!isSeasoning(item)) unsure.push({ name: ing.name, need: ing.qty });
        return;
      }
      var need = toStockUnit(item, parsed);
      if (need == null) {
        if (!isSeasoning(item)) unsure.push({ name: ing.name, need: ing.qty, unit: item.unit });
        return;
      }
      if (need > item.qty + 1e-6) {
        out.push({
          name: item.name, need: trim(need), have: trim(item.qty), unit: item.unit,
          num: trim(need - item.qty), gap: trim(need - item.qty), reason: 'short'
        });
      }
    });
    return { missing: out, unsure: unsure };
  }

  /* 缺的料再分一刀：还没进购物清单的，和已经在购物清单里等着买的 */
  function missingSplitFor(state, recipe) {
    var miss = missingFor(state, recipe).missing;
    var inCart = {};
    (state.shopping || []).forEach(function (s) {
      if (!s.done) inCart[normName(s.name)] = 1;
    });
    var need = [], cart = [];
    miss.forEach(function (m) {
      var k = normName(m.name);
      if (inCart[k]) cart.push(m); else need.push(m);
    });
    return { need: need, cart: cart, all: miss };
  }

  /* 食材齐备情况：和 missingFor 同口径，避免卡片上的数字和缺料清单打架 */
  function pantryCheck(state, recipe) {
    var m = missingFor(state, recipe);
    var missSet = {};
    m.missing.forEach(function (x) { missSet[normName(x.name)] = 1; });

    var have = [], miss = [];
    (recipe.ingredients || []).forEach(function (ing) {
      if (missSet[normName(ing.name)]) miss.push(ing.name);
      else have.push(ing.name);
    });

    var total = have.length + miss.length;
    return {
      have: have,
      miss: miss,
      total: total,
      ratio: total ? have.length / total : 1
    };
  }

  function trim(n) {
    var r = Math.round(n * 1000) / 1000;
    return r;
  }

  /* ---------- 做菜：扣库存 ---------- */
  function cook(state, recipe, opts) {
    opts = opts || {};
    var amts = Array.isArray(opts.amounts) ? opts.amounts : null;
    var deducted = [], low = [], unsure = [];
    (recipe.ingredients || []).forEach(function (ing) {
      var item = findPantry(state, ing.name);
      if (!item) return;
      var parsed = parseQty(ing.qty);
      var need = null;
      /* 用户填了实际用量就照他说的扣，没填才按菜谱量 */
      if (amts) {
        var a = amts.filter(function (x) { return normName(x.name) === normName(ing.name); })[0];
        if (a && a.amount != null && a.amount !== '' && isFinite(Number(a.amount))) need = Number(a.amount);
      }
      if (need == null) {
        if (!parsed) { unsure.push(item.name); return; }
        need = toStockUnit(item, parsed);
      }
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
      note: '',
      servings: String(opts.servings == null ? '' : opts.servings),
      minutes: opts.minutes == null || opts.minutes === '' ? null : Number(opts.minutes),
      actual: amts
    };
    state.cook.unshift(rec);
    if (state.cook.length > 60) state.cook.length = 60;
    return { record: rec, deducted: deducted, low: low, unsure: unsure };
  }

  /* ---------- 做菜记录以外的杂项 ---------- */
  /* 从做法里挑出「煮 3 分钟」「炖 20 分钟」这类明确时间，给倒计时当快捷档 */
  function stepTimers(recipe) {
    var out = [], seen = {};
    (recipe && recipe.steps || []).forEach(function (s) {
      var text = String(s);
      var re = /(\d+(?:\.\d+)?)\s*(?:[-–~至到]\s*(\d+(?:\.\d+)?)\s*)?(小时|分钟|分|秒)/g;
      var m;
      while ((m = re.exec(text))) {
        var n = m[2] ? Number(m[2]) : Number(m[1]);
        var u = m[3];
        var sec = u === '小时' ? n * 3600 : (u === '秒' ? n : n * 60);
        sec = Math.round(sec);
        if (!isFinite(sec) || sec < 30 || sec > 7200) continue;
        if (seen[sec]) continue;
        seen[sec] = 1;
        out.push({
          sec: sec,
          label: (m[2] ? m[1] + '-' + m[2] : String(m[1])) + u,
          step: text
        });
      }
    });
    out.sort(function (a, b) { return a.sec - b.sec; });
    return out.slice(0, 6);
  }

  /* 上次做这道菜的实际记录，下次做的时候拿来做默认值 */
  function lastCookFor(state, recipeId) {
    var list = state.cook || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].recipeId === recipeId) return list[i];
    }
    return null;
  }

  /* ---------- 做菜进度：做到第几步 ---------- */
  /* 存 { recipeId: { steps:[已划掉的步骤序号], at:时间 } }。
     中途去看别的菜、刷新、关掉浏览器再回来，都能接着做，不用从头。 */
  function cookProgress(state, recipeId) {
    var p = state.cookSteps && state.cookSteps[recipeId];
    if (!p || !Array.isArray(p.steps)) return [];
    return p.steps.filter(function (i) { return typeof i === 'number' && i >= 0; });
  }

  function setCookProgress(state, recipeId, steps) {
    if (!state.cookSteps) state.cookSteps = {};
    var clean = (steps || []).filter(function (i) { return typeof i === 'number' && i >= 0; });
    if (!clean.length) { delete state.cookSteps[recipeId]; return; }
    state.cookSteps[recipeId] = { steps: clean, at: Date.now() };
  }

  function clearCookProgress(state, recipeId) {
    if (!state.cookSteps) return;
    delete state.cookSteps[recipeId];
  }

  /* 还有几道菜停在半截，按最近动过的排在前面 */
  function cookingNow(state) {
    var map = state.cookSteps || {};
    return Object.keys(map).map(function (id) {
      var p = map[id];
      return { id: id, done: (p && Array.isArray(p.steps)) ? p.steps.length : 0, at: Number(p && p.at) || 0 };
    }).filter(function (x) { return x.done > 0; })
      .sort(function (a, b) { return b.at - a.at; });
  }

  /* ---------- 购物清单 ---------- */
  /* 数量用「数字 + 单位」两段存，才能快速改、也能正确入库换算 */
  function addShopping(state, name, num, unit) {
    var n = String(name || '').trim();
    if (!n) return null;
    var exist = state.shopping.find(function (s) {
      return normName(s.name) === normName(n) && !s.done;
    });
    if (exist) return exist;
    var it = {
      id: nextId(state, 's'),
      name: n,
      num: (num === '' || num == null || !isFinite(Number(num))) ? null : Number(num),
      unit: String(unit || ''),
      done: 0,
      added: 0
    };
    state.shopping.push(it);
    return it;
  }

  /* 把「还缺的」按选择批量加进清单，单位跟着缺料算出来的走 */
  function addShoppingMany(state, items) {
    var out = [];
    (items || []).forEach(function (x) {
      var it = addShopping(state, x.name, x.num, x.unit);
      if (it) out.push(it);
    });
    return out;
  }

  /* 入库时把「买多少」换算成库存单位 */
  function shoppingToStock(item, it) {
    if (!item) return 1;
    var num = (it.num == null ? null : Number(it.num));
    var unit = it.unit || item.unit;
    if (num == null || !isFinite(num) || num <= 0) return stepOf(item);
    var parsed = { num: num, unit: unit };
    var conv = toStockUnit(item, parsed);
    if (conv != null) return conv;
    if (normUnit(unit) === normUnit(item.unit)) return num;
    return stepOf(item);
  }

  // 勾选=已买入，同时入库；取消=从库存扣回（不扣成负数）
  function toggleShopping(state, id, done) {
    var it = findShopping(state, id);
    if (!it) return null;

    var item = findPantry(state, it.name);
    if (!item && done) {
      item = {
        id: nextId(state, 'p'), name: it.name, qty: 0,
        category: '其他', unit: it.unit || '个', low: 0,
        pack: 0, packUnit: '', boughtAt: null
      };
      state.pantry.push(item);
    }

    if (done) {
      var add = shoppingToStock(item, it);
      item.qty = trim(item.qty + add);
      if (!it.unit) it.unit = item.unit;
      it.added = add;
      it.done = 1;
    } else {
      if (item && it.added) item.qty = trim(Math.max(0, item.qty - it.added));
      it.added = 0;
      it.done = 0;
    }
    return it;
  }

  /* 删做菜记录：只删历史，库存不动（菜已经吃了，账不能倒回去） */
  function removeCook(state, ids) {
    var set = {};
    (ids || []).forEach(function (id) { set[id] = 1; });
    var before = (state.cook || []).length;
    state.cook = (state.cook || []).filter(function (c) { return !set[c.id]; });
    return before - state.cook.length;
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

  /* 还没被「知道了」过的低量项：顶栏红点只数这些，看过的就不再挂着烦人。
     库存页仍然按 lowList 显示全部，随时能回看 */
  function lowPending(state) {
    var low = lowList(state);
    if (!low.length) return [];
    var ack = state.lowAck || [];
    return low.filter(function (p) { return ack.indexOf(normName(p.name)) < 0; });
  }

  function ackLow(state) {
    state.lowAck = lowList(state).map(function (p) { return normName(p.name); });
    return state.lowAck.length;
  }

  /* ---------- 菜谱库：内置 + 收进来的 ---------- */
  function recipes(state) {
    var s = state || current;
    var base = DATA.recipes || [];
    return base.concat((s && s.custom) || []);
  }

  function findRecipe(id) {
    return recipes().find(function (r) { return r.id === id; }) || null;
  }

  /* 菜谱分类：内置六类 + 你自己加过的 + 现有菜谱里用到的 */
  var BASE_RECIPE_CATS = ['家常菜', '炸物', '硬菜', '素菜', '主食', '汤'];

  function recipeCatsOf(state) {
    var out = BASE_RECIPE_CATS.slice();
    function add(c) {
      c = String(c || '').trim();
      if (c && out.indexOf(c) < 0) out.push(c);
    }
    ((state && state.recipeCats) || []).forEach(add);
    recipes(state).forEach(function (r) { add(r.category); });
    return out;
  }

  function addRecipeCat(state, name) {
    var n = String(name || '').trim();
    if (!n) return null;
    if (!Array.isArray(state.recipeCats)) state.recipeCats = [];
    if (recipeCatsOf(state).indexOf(n) < 0) state.recipeCats.push(n);
    return n;
  }

  function isImported(r) {
    return !!(r && r.source && r.source.imported);
  }

  function isManual(r) {
    return !!(r && r.source && r.source.manual);
  }

  /* ---------- 推荐引擎 ---------- */
  var DAY = 86400000;

  function parseMinutes(text) {
    var s = String(text == null ? '' : text);
    var h = s.match(/(\d+(?:\.\d+)?)\s*小时/);
    var m = s.match(/(\d+(?:\.\d+)?)\s*分钟/);
    if (h && m) return Math.round(parseFloat(h[1]) * 60 + parseFloat(m[1]));
    if (h) return Math.round(parseFloat(h[1]) * 60);
    if (m) return Math.round(parseFloat(m[1]));
    return null;
  }

  /* 腌制、冷冻等环节没法省，得提前告诉用户。只看 time 字段，
     因为步骤里「静置 5 秒」这类细节会被误判成需要长时间等待 */
  function prepWarning(r) {
    var t = String(r.time || '');
    if (/隔夜|腌制|腌渍|冷藏|冷冻|发酵|泡发/.test(t)) {
      return '这道菜还有腌制或冷冻环节，实际要提前动手';
    }
    return '';
  }

  function lastCooked(state, recipeId) {
    var t = null;
    (state.cook || []).forEach(function (c) {
      if (c.recipeId !== recipeId) return;
      var v = new Date(c.at).getTime();
      if (isNaN(v)) return;
      if (t == null || v > t) t = v;
    });
    return t;
  }

  function cookCount(state, recipeId) {
    var n = 0;
    (state.cook || []).forEach(function (c) { if (c.recipeId === recipeId) n++; });
    return n;
  }

  function favCategory(state) {
    var tally = {};
    (state.cook || []).forEach(function (c) {
      var r = findRecipe(c.recipeId);
      if (!r || !r.category) return;
      tally[r.category] = (tally[r.category] || 0) + 1;
    });
    var k = null, v = 0;
    for (var key in tally) { if (tally[key] > v) { v = tally[key]; k = key; } }
    return v >= 2 ? k : null;
  }

  /* 临期食材优先：买了有阵子的冷藏食材，能用的菜往前排 */
  function agingBonus(state, r) {
    var best = null;
    (r.ingredients || []).forEach(function (ing) {
      var it = findPantry(state, ing.name);
      if (!it || !it.boughtAt) return;
      if (it.category !== '冷藏') return;
      var days = Math.floor((Date.now() - new Date(it.boughtAt).getTime()) / DAY);
      if (isNaN(days) || days < 4) return;
      if (!best || days > best.days) best = { name: it.name, days: days };
    });
    if (!best) return { score: 0, why: null };
    return {
      score: Math.min(8, (best.days - 3) * 2),
      why: '冰箱里的' + best.name + '买了 ' + best.days + ' 天，这道正好用掉',
      pin: true        /* 这条一定要出现在理由里，别被别的维度挤掉 */
    };
  }

  function scoreRecipe(state, r, opts) {
    var miss = missingFor(state, r);
    var ingN = (r.ingredients || []).length || 1;
    var missN = miss.missing.length;
    var ratio = Math.max(0, (ingN - missN) / ingN);
    var minutes = parseMinutes(r.time);
    var parts = [];
    var score = 0;

    /* 1 食材齐备度：最重的一项，决定要不要出门 */
    var ps = ratio * 40;
    score += ps;
    var few = miss.missing.slice(0, 2).map(function (m) { return m.name; }).join('、');
    if (missN === 0) {
      parts.push({ w: 40, t: '食材全齐，现在就能开火' });
    } else if (ratio >= 0.7) {
      parts.push({ w: ps, t: '冰箱里有 ' + (ingN - missN) + '/' + ingN + '，补上' + few + '就齐了' });
    } else if (ratio >= 0.4) {
      parts.push({ w: ps * 0.7, t: '食材有一半多，还缺 ' + missN + ' 样：' + few });
    } else {
      parts.push({ w: ps * 0.5, t: '家里食材不够，得先买 ' + missN + ' 样（' + few + '…）' });
    }

    /* 1b 临期食材优先 */
    var aging = agingBonus(state, r);
    if (aging.score > 0) {
      score += aging.score;
      if (aging.why) parts.push({ w: aging.score, t: aging.why, pin: aging.pin });
    }

    /* 2 时间够不够 */
    if (minutes && opts.minutes) {
      if (minutes <= opts.minutes) {
        var slack = 1 - minutes / opts.minutes;
        var ts = 9 + slack * 11;
        score += ts;
        if (slack >= 0.45) {
          parts.push({ w: ts, kind: 'time', t: minutes + ' 分钟就上桌，比你能等的 ' + opts.minutes + ' 分钟宽裕' });
        } else {
          parts.push({ w: ts * 0.6, kind: 'time', t: minutes + ' 分钟出锅，正好卡在你给的 ' + opts.minutes + ' 分钟里' });
        }
      } else {
        score -= 20;
      }
    } else if (minutes) {
      parts.push({ w: 5, kind: 'time', t: '这道要 ' + minutes + ' 分钟，今天不赶时间正好慢慢做' });
    }

    /* 3 类别 */
    if (opts.want && opts.want !== '都行' && r.category === opts.want) {
      score += 16;
      parts.push({ w: 16, t: '正好是你想吃的「' + opts.want + '」', pin: true });
    }

    /* 4 新鲜度：最近做过的压分，很久没做的抬分 */
    var last = lastCooked(state, r.id);
    if (last != null) {
      var d = Math.floor((Date.now() - last) / DAY);
      if (d <= 3) {
        score -= 55;
      } else if (d <= 7) {
        score -= 40;
      } else if (d >= 14) {
        score += 11;
        parts.push({ w: 11, t: '上次做它已经是 ' + d + ' 天前，换换口味' });
      }
    } else if (cookCount(state, r.id) === 0) {
      score += 6;
      parts.push({ w: 6, t: '你还没做过这道，正好试试新的' });
    }

    /* 5 品类偏好 */
    var fav = favCategory(state);
    if (fav && r.category === fav) {
      score += 9;
      parts.push({ w: 9, t: '你平时最常做的就是' + fav + '，做着顺手' });
    }

    /* 6 刚被换掉的，这次别再出现 */
    if ((state.rejected || []).indexOf(r.id) >= 0) score -= 32;

    /* 7 随机扰动：每次都有变化，但不至于压过明显更好的选择 */
    score += Math.random() * 12;

    return { recipe: r, score: score, parts: parts, miss: miss, ratio: ratio, minutes: minutes, missN: missN };
  }

  /* 返回一组推荐（数量由 opts.count 决定），每项都带得分与理由 */
  function recommend(state, opts) {
    opts = opts || {};
    var want = opts.want || '都行';
    var budget = opts.minutes || 0;
    var exclude = opts.exclude || [];
    var count = Math.max(1, Math.min(6, opts.count || 1));
    /* 桌上已有的菜（换一道时用）：时间要连它们一起算，不能只看新挑的这道 */
    var baseMin = (opts.baseMinutes || []).filter(function (x) { return x > 0; });
    var tableCount = baseMin.length + count;

    var pool = recipes(state).filter(function (r) { return exclude.indexOf(r.id) < 0; });
    if (!pool.length) return [];

    var scored = pool.map(function (r) {
      return scoreRecipe(state, r, { want: want, minutes: budget });
    });
    scored.sort(function (a, b) { return b.score - a.score; });

    /* 把一条打分结果变成对外的推荐条目 */
    function mk(s) {
      var parts = s.parts.slice().sort(function (a, b) { return b.w - a.w; });
      /* 单道的时间说法在整桌里会自相矛盾（3 道共 45 分钟却说「比 30 分钟宽裕」），
         时间一律不进理由，改由界面按整桌现有菜品实时算 */
      var usable = parts.filter(function (p) { return p.kind !== 'time'; });
      var pinned = usable.filter(function (p) { return p.pin; });
      var rest = usable.filter(function (p) { return !p.pin; });
      var chosen = pinned.concat(rest).slice(0, tableCount > 1 ? 2 : 3);
      return {
        recipe: s.recipe,
        score: Math.round(s.score),
        reasons: chosen.map(function (p) { return p.t; }),
        missing: s.miss.missing,
        unsure: s.miss.unsure,
        ratio: s.ratio,
        minutes: s.minutes,
        missN: s.missN,
        prep: prepWarning(s.recipe),
        poolSize: pool.length
      };
    }

    var out = [], used = {}, pickedMin = [];

    for (var n = 0; n < count; n++) {
      var cands = scored.filter(function (s) { return !used[s.recipe.id]; });
      if (!cands.length) break;

      /* 说了想要某类，第一道就必须是那一类——只加分不够，
         缺料、超时这些因素能把这类菜整个挤出前五 */
      if (n === 0 && want && want !== '都行') {
        var sameCat = cands.filter(function (s) { return s.recipe.category === want; });
        if (sameCat.length) {
          var fitCat = sameCat.filter(function (s) { return !budget || !s.minutes || s.minutes <= budget; });
          var seed = (fitCat.length ? fitCat : sameCat)[0];
          used[seed.recipe.id] = 1;
          pickedMin.push(seed.minutes || 0);
          var forced = mk(seed);
          forced.locked = true;   /* 用户点名要的类别，后面的换菜不能把它换走 */
          out.push(forced);
          continue;
        }
      }

      /* 按「加上这道之后一桌要多久」重新加权：超预算的明显压分 */
      var ranked = cands.map(function (s) {
        var dm = s.minutes || 0;
        var proj = mealMinutes(baseMin.concat(pickedMin, [dm]));
        var adj = s.score;
        if (budget && dm) {
          if (proj > budget) adj -= (proj - budget) * 3.2;
          else adj += Math.min(10, (budget - proj) * 0.35);
        }
        return { s: s, proj: proj, adj: adj };
      }).sort(function (a, b) { return b.adj - a.adj; });

      var top = ranked.slice(0, Math.min(5, ranked.length));
      var minS = top[top.length - 1].adj;
      var weights = top.map(function (x) { return Math.pow(Math.max(1, x.adj - minS + 4), 1.7); });
      var sum = weights.reduce(function (a, b) { return a + b; }, 0);
      var rnd = Math.random() * sum, pick = top[0].s;
      for (var i = 0; i < top.length; i++) {
        rnd -= weights[i];
        if (rnd <= 0) { pick = top[i].s; break; }
      }
      used[pick.recipe.id] = 1;
      pickedMin.push(pick.minutes || 0);
      out.push(mk(pick));
    }

    /* 挑完仍超预算：把最长的一道换成更短的，尽量装进预算（最多修 3 次） */
    if (budget) {
      for (var t = 0; t < 3; t++) {
        var mealNow = mealMinutes(baseMin.concat(pickedMin));
        if (mealNow <= budget) break;

        var worstIdx = -1, worstM = -1;
        for (var wi = 0; wi < out.length; wi++) {
          if (out[wi].locked) continue;   /* 点名要的类别不参与「换短」 */
          var wm = out[wi].minutes || 0;
          if (wm > worstM) { worstM = wm; worstIdx = wi; }
        }
        if (worstIdx < 0) break;

        var others = pickedMin.slice();
        others.splice(worstIdx, 1);
        var usedIds = out.map(function (o) { return o.recipe.id; });

        var repl = scored.filter(function (s2) {
          return usedIds.indexOf(s2.recipe.id) < 0 && (s2.minutes || 0) < worstM;
        }).map(function (s2) {
          return { s: s2, meal: mealMinutes(baseMin.concat(others, [s2.minutes || 0])) };
        }).filter(function (x) {
          return x.meal < mealNow;
        }).sort(function (a, b) {
          return a.meal - b.meal || b.s.score - a.s.score;
        });

        if (!repl.length) break;
        pickedMin.splice(worstIdx, 1, repl[0].s.minutes || 0);
        out[worstIdx] = mk(repl[0].s);
        if (repl[0].meal > budget) break;   /* 换一次没救回来就别再折腾 */
      }
    }

    /* 一桌到底要多久：多道菜必须说整桌时间，否则「15分钟就上桌」是误导。
       具体文案由界面按当前整桌菜品实时生成，这里只给数 */
    var meal = mealMinutes(baseMin.concat(pickedMin));
    out.forEach(function (item) {
      item.meal = meal;
      item.overBudget = !!(budget && meal > budget);
    });

    return out;
  }

  function reject(state, id) {
    if (state.rejected.indexOf(id) < 0) state.rejected.unshift(id);
    state.rejected = state.rejected.slice(0, 8);
  }

  /* ---------- 导入菜谱 ---------- */
  function guessCategory(name) {
    var n = String(name || '');
    if (/炸|酥|薯条|鸡米花|天妇罗/.test(n)) return '炸物';
    if (/汤|羹|粥/.test(n)) return '汤';
    if (/饭|面|饺|包|馒头|饼|粉/.test(n)) return '主食';
    if (/肉|排骨|鱼|虾|鸡|鸭|牛|肘/.test(n)) return '硬菜';
    if (/菜|瓜|豆腐|茄|笋|菌/.test(n)) return '素菜';
    return '家常菜';
  }

  function isQtyLike(t) {
    var s = String(t || '').trim();
    if (!s) return false;
    if (/^[\d０-９]/.test(s)) return true;
    return /^(半|一|两|几|适量|少许|少量|若干|随意|按需|喜欢|视情况)/.test(s);
  }

  /* 把「大虾 400g」「黑胡椒 适量」「盐2g」拆成名字与用量 */
  function splitIngredient(raw) {
    var s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (!s) return null;

    var m = s.match(/^(.+?)\s*[:：]\s*(.+)$/);
    if (m && isQtyLike(m[2])) return { name: m[1].trim(), qty: m[2].trim() };

    var parts = s.split(' ');
    if (parts.length > 1) {
      var tail = parts.slice(1).join(' ');
      if (isQtyLike(tail)) return { name: parts[0].trim(), qty: tail };
      return { name: s, qty: '' };
    }

    m = s.match(/^(.+?)(\d[\d./]*\s*(?:g|ml|kg|l|个|只|片|根|颗|勺|克|毫升|斤|两|瓣|段|把|团|碗|杯|盒|袋|瓶|张|条).*)$/i);
    if (m) return { name: m[1].trim(), qty: m[2].trim() };

    return { name: s, qty: '' };
  }

  function normalizeRecipe(obj) {
    if (!obj || typeof obj !== 'object') return null;
    var name = String(obj.name || obj.title || '').trim();
    if (!name) return null;
    var isManual = !!(obj.manual || (obj.source && obj.source.manual));

    var ings = Array.isArray(obj.ingredients) ? obj.ingredients : [];
    ings = ings.map(function (it) {
      if (typeof it === 'string') return splitIngredient(it);
      if (!it || typeof it !== 'object') return null;
      return {
        name: String(it.name || it.n || it.ingredient || '').trim(),
        qty: String(it.qty || it.q || it.amount || '').trim()
      };
    }).filter(function (x) { return x && x.name; });

    var steps = Array.isArray(obj.steps) ? obj.steps : [];
    steps = steps.map(function (s) {
      if (typeof s === 'string') return s.replace(/\s+/g, ' ').trim();
      if (s && typeof s === 'object') return String(s.text || s.name || s['@text'] || '').trim();
      return '';
    }).filter(Boolean);

    if (!ings.length && !steps.length) return null;

    return {
      name: name,
      category: obj.category || guessCategory(name),
      serving: String(obj.serving || obj.recipeYield || '').trim(),
      time: String(obj.time || obj.totalTime || '').trim(),
      ingredients: ings,
      steps: steps,
      tips: String(obj.tips || obj.description || '').trim(),
      source: {
        imported: true,
        manual: isManual,
        site: (obj.source && obj.source.site) || obj.site || (isManual ? '自己写的' : '网页收录'),
        title: (obj.source && obj.source.title) || name,
        url: (obj.source && obj.source.url) || obj.url || '',
        at: new Date().toISOString()
      }
    };
  }

  function importRecipes(state, list) {
    var arr = Array.isArray(list) ? list : (list && Array.isArray(list.recipes) ? list.recipes : [list]);
    var added = [], skipped = [];
    arr.forEach(function (raw) {
      var r = normalizeRecipe(raw);
      if (!r) { skipped.push({ reason: '格式不对' }); return; }
      var dup = recipes(state).some(function (x) {
        return String(x.name).trim() === r.name;
      });
      if (dup) { skipped.push({ name: r.name, reason: '同名菜谱已在书里' }); return; }
      r.id = nextId(state, 'im');
      state.custom.push(r);
      added.push(r);
    });
    return { added: added, skipped: skipped };
  }

  function removeRecipe(state, id) {
    var before = state.custom.length;
    state.custom = state.custom.filter(function (r) { return r.id !== id; });
    return state.custom.length !== before;
  }

  /* ---------- 汇总给界面用 ---------- */
  function stats(state) {
    var all = recipes(state);
    return {
      total: all.length,
      imported: (state.custom || []).length,
      cooked: (state.cook || []).length
    };
  }

  /* ---------- 库存编辑 ---------- */
  var PACK_UNITS = ['袋', '瓶', '盒'];

  function findPantryById(state, id) {
    return (state.pantry || []).find(function (p) { return p.id === id; }) || null;
  }

  function updatePantry(state, id, patch) {
    var p = findPantryById(state, id);
    if (!p || !patch) return null;

    if (patch.name != null) {
      var nm = String(patch.name).trim();
      if (nm) p.name = nm;
    }
    if (patch.qty != null) p.qty = trim(Math.max(0, Number(patch.qty) || 0));
    if (patch.low != null) p.low = trim(Math.max(0, Number(patch.low) || 0));
    if (patch.category) p.category = patch.category;

    if (patch.unit) {
      var nu = String(patch.unit);
      if (nu !== p.unit) {
        p.unit = nu;
        /* 换成非包装单位后，包装规格没有意义了 */
        var keepPack = PACK_UNITS.indexOf(nu) >= 0 && /^(g|ml)$/.test(String(p.packUnit || ''));
        if (!keepPack) { p.pack = 0; p.packUnit = ''; }
      }
    }

    if (patch.boughtAt !== undefined) p.boughtAt = patch.boughtAt || null;
    return p;
  }

  function addPantryItem(state, data) {
    data = data || {};
    var name = String(data.name == null ? '' : data.name).trim();
    if (!name) return null;
    if (findPantry(state, name)) return { dup: true, item: findPantry(state, name) };

    var it = {
      id: nextId(state, 'p'),
      name: name,
      qty: trim(Math.max(0, Number(data.qty) || 0)),
      category: String(data.category || '').trim() || '其他',
      unit: String(data.unit || '').trim() || '个',
      low: trim(Math.max(0, Number(data.low) || 0)),
      pack: 0,
      packUnit: '',
      boughtAt: data.boughtAt || null
    };
    state.pantry.push(it);
    return it;
  }

  function removePantry(state, id) {
    var before = state.pantry.length;
    state.pantry = state.pantry.filter(function (p) { return p.id !== id; });
    return state.pantry.length !== before;
  }

  function ageDays(p) {
    if (!p || !p.boughtAt) return null;
    var t = new Date(p.boughtAt).getTime();
    if (isNaN(t)) return null;
    return Math.max(0, Math.floor((Date.now() - t) / DAY));
  }

  /* ---------- 购物清单编辑 ---------- */
  function findShopping(state, id) {
    return (state.shopping || []).find(function (s) { return s.id === id; }) || null;
  }

  /* 改数量与单位：已勾选的条目要顺带把已入库的量重算，不能和库存对不上 */
  function setShoppingQty(state, id, num, unit) {
    var it = findShopping(state, id);
    if (!it) return null;

    if (num === '' || num == null || !isFinite(Number(num))) it.num = null;
    else it.num = trim(Math.max(0, Number(num)));
    if (unit !== undefined) it.unit = String(unit || '');

    if (it.done) {
      var item = findPantry(state, it.name);
      if (item) {
        if (it.added) item.qty = trim(Math.max(0, item.qty - it.added));
        var add = shoppingToStock(item, it);
        item.qty = trim(item.qty + add);
        it.added = add;
      }
    }
    return it;
  }

  /* 一键把清单上剩下的全标成已购：买完东西回来不用一条条勾 */
  function markAllBought(state) {
    var n = 0;
    (state.shopping || []).forEach(function (s) {
      if (!s.done) {
        toggleShopping(state, s.id, true);
        n++;
      }
    });
    return n;
  }

  /* 清空已买的条目：库存保留（东西确实买回来了），只是把清单上的勾清掉。
     想撤销某次购买就点那一行的 ×，那条会把库存也退回去 */
  function clearDoneShopping(state) {
    var before = (state.shopping || []).length;
    state.shopping = (state.shopping || []).filter(function (s) { return !s.done; });
    return before - state.shopping.length;
  }

  function removeShopping(state, id) {
    var it = findShopping(state, id);
    if (!it) return false;
    if (it.done && it.added) {
      var p = findPantry(state, it.name);
      if (p) p.qty = trim(Math.max(0, p.qty - it.added));
    }
    state.shopping = state.shopping.filter(function (x) { return x.id !== id; });
    return true;
  }

  /* ---------- 自定义单位 / 分类 ---------- */
  function addUnit(state, name) {
    var u = String(name == null ? '' : name).trim();
    if (!u) return false;
    if (!Array.isArray(state.units)) state.units = DEFAULT_UNITS.slice();
    if (state.units.indexOf(u) >= 0) return false;
    state.units.push(u);
    return true;
  }

  function addCategory(state, name) {
    var c = String(name == null ? '' : name).trim();
    if (!c) return false;
    if (!Array.isArray(state.categories)) state.categories = DEFAULT_CATEGORIES.slice();
    if (state.categories.indexOf(c) >= 0) return false;
    state.categories.push(c);
    return true;
  }

  function unitsOf(state) {
    return (state && Array.isArray(state.units) && state.units.length) ? state.units : DEFAULT_UNITS;
  }

  function categoriesOf(state) {
    return (state && Array.isArray(state.categories) && state.categories.length) ? state.categories : DEFAULT_CATEGORIES;
  }

  function removeUnit(state, name) {
    if (!Array.isArray(state.units)) return false;
    var before = state.units.length;
    state.units = state.units.filter(function (u) { return u !== name; });
    return state.units.length !== before;
  }

  function removeCategory(state, name) {
    if (!Array.isArray(state.categories)) return false;
    var before = state.categories.length;
    state.categories = state.categories.filter(function (c) { return c !== name; });
    return state.categories.length !== before;
  }

  /* ---------- 今晚这一桌（plan） ---------- */
  function findPlanIdx(state, id) {
    return (state.plan || []).findIndex(function (x) { return x.id === id; });
  }

  function setPlan(state, items) {
    state.plan = (items || []).slice(0, 8).map(function (x) {
      if (typeof x === 'string') return { id: x, on: 1, reasons: [], prep: '', doneAt: 0 };
      return { id: x.id, on: 1, reasons: x.reasons || [], prep: x.prep || '', doneAt: 0 };
    });
    return state.plan;
  }

  function togglePlan(state, id) {
    if (!Array.isArray(state.plan)) state.plan = [];
    var i = findPlanIdx(state, id);
    if (i < 0) return null;
    state.plan[i].on = state.plan[i].on ? 0 : 1;
    return state.plan[i];
  }

  function addToPlan(state, id) {
    if (!Array.isArray(state.plan)) state.plan = [];
    if (findPlanIdx(state, id) >= 0) return false;
    if (state.plan.length >= 8) return false;
    state.plan.push({ id: id, on: 1 });
    return true;
  }

  /* 只换这一道：保持位置不变 */
  function replacePlanDish(state, oldId, newId) {
    var i = findPlanIdx(state, oldId);
    if (i < 0) return false;
    state.plan[i] = { id: newId, on: state.plan[i].on };
    return true;
  }

  function removePlanDish(state, id) {
    var before = (state.plan || []).length;
    state.plan = (state.plan || []).filter(function (x) { return x.id !== id; });
    return state.plan.length !== before;
  }

  /* 这一顿还要做的菜（已做好的不再算：它们的料不用再买，时间也不用再算） */
  function planOn(state) {
    return (state.plan || []).filter(function (x) { return x.on && !x.doneAt; })
      .map(function (x) { return findRecipe(x.id); })
      .filter(Boolean);
  }

  /* 这一桌的全部菜（含已做好的），只看这一顿勾了哪些 */
  function planAllOn(state) {
    return (state.plan || []).filter(function (x) { return x.on; })
      .map(function (x) { return findRecipe(x.id); })
      .filter(Boolean);
  }

  /* 做完这道之后该做哪道：按菜单顺序往下找，到末尾再绕回开头 */
  function planNextAfter(state, id) {
    var plan = state.plan || [];
    if (!plan.length) return null;
    var i = findPlanIdx(state, id);
    var from = i < 0 ? -1 : i;
    for (var k = 1; k <= plan.length; k++) {
      var x = plan[(from + k + plan.length) % plan.length];
      if (x && x.on && !x.doneAt && x.id !== id) return findRecipe(x.id);
    }
    return null;
  }

  function planDoneCount(state) {
    return (state.plan || []).filter(function (x) { return x.on && x.doneAt; }).length;
  }

  /* 做完一道就在菜单上打勾，下一道接着来 */
  function markPlanDone(state, id) {
    var i = findPlanIdx(state, id);
    if (i < 0) return false;
    state.plan[i].doneAt = Date.now();
    state.plan[i].on = 1;
    return true;
  }

  /* 一桌菜的合计：总耗时按并行做算最慢那道，花费累加 */
  /* 一桌菜大概要多久：最长那道占满灶，其余按 55% 叠着做 */
  function mealMinutes(list) {
    var m = (list || []).filter(function (x) { return x > 0; });
    if (!m.length) return 0;
    if (m.length === 1) return m[0];
    var max = Math.max.apply(null, m);
    var sum = m.reduce(function (a, b) { return a + b; }, 0);
    return Math.round(max + (sum - max) * 0.55);
  }

  function planSummary(state) {
    var list = planOn(state);
    var cost = 0, maxMin = 0, sumMin = 0, mins = [];
    list.forEach(function (r) {
      var m = parseMinutes(r.time);
      if (m) {
        mins.push(m);
        sumMin += m;
        if (m > maxMin) maxMin = m;
      }
      cost += priceOf(state, r);
    });
    return {
      dishes: list,
      count: list.length,
      cost: Math.round(cost),
      slowest: maxMin,
      total: sumMin,
      meal: mealMinutes(mins)
    };
  }

  /* 一桌菜需要补的食材：按名字合并，单位一致时缺口相加 */
  function planMissing(state) {
    var map = {}, order = [];
    planOn(state).forEach(function (r) {
      var miss = missingFor(state, r);
      miss.missing.forEach(function (m) {
        var k = normName(m.name);
        if (!map[k]) {
          map[k] = {
            name: m.name,
            num: m.num == null ? null : m.num,
            unit: m.unit || '',
            need: m.need,
            noStock: m.reason === 'no-stock',
            from: [r.name]
          };
          order.push(k);
        } else {
          var e = map[k];
          e.from.push(r.name);
          if (m.num != null) {
            if (e.num == null) { e.num = m.num; e.unit = m.unit || ''; }
            else if (e.unit === (m.unit || '')) e.num = trim(e.num + m.num);
          }
        }
      });
    });
    return order.map(function (k) { return map[k]; });
  }

  /* ---------- 买东西用的量：按整包/可购买单位算 ---------- */
  var COUNT_UNITS = ['个', '只', '根', '颗', '片', '瓣', '段', '团', '把', '碗', '杯', '盒', '包'];

  var PURCHASE_HINTS = [
    { re: /柠檬汁|可乐|醋|酱油|生抽|老抽|蚝油|料酒|食用油|香油|芝麻油|蜂蜜|牛奶|啤酒/, unit: '瓶' },
    { re: /紫菜|木耳|香菇|粉丝|粉条|淀粉|面粉|白糖|冰糖|盐|花椒|辣椒|八角|香叶|桂皮|五香粉|孜然|胡椒|鸡精/, unit: '袋' },
    { re: /藕|萝卜|葱|蒜苗|芹菜|韭菜|生菜|白菜|青菜|黄瓜|茄子|丝瓜/, unit: '根' },
    { re: /虾|鱼|牛肉|猪肉|羊肉|排骨|鸡翅|鸡腿|五花|里脊|肉末|鸭/, unit: '斤' }
  ];

  function guessPurchaseUnit(name) {
    var n = String(name || '');
    for (var i = 0; i < PURCHASE_HINTS.length; i++) {
      if (PURCHASE_HINTS[i].re.test(n)) return PURCHASE_HINTS[i].unit;
    }
    return '个';
  }

  /* 手动加东西时该用什么单位：先看冰箱里同名项，再按名字猜 */
  function defaultUnitFor(state, name) {
    var it = findPantry(state, name);
    if (it && it.unit) return it.unit;
    return guessPurchaseUnit(name);
  }

  /* 返回「该买多少、按什么单位买」——不是菜谱里的精确用量 */
  function purchaseFor(state, m) {
    var item = findPantry(state, m.name);
    var need = (m.num == null ? null : Number(m.num));
    var needUnit = m.unit || '';

    /* 1) 库存项有包装规格：按整包向上取整（5ml 柠檬汁 → 1 瓶） */
    if (item && item.pack > 0 && item.packUnit) {
      var p = toStockUnit(item, { num: need == null ? 1 : need, unit: needUnit || item.unit });
      if (p != null && isFinite(p)) {
        return { num: Math.max(1, Math.ceil(p - 1e-9)), unit: item.unit };
      }
    }

    /* 2) 库存里有这项但没包装：按它的单位，散装取整到好买的档位 */
    if (item && item.unit) {
      var u = item.unit;
      if (u === 'g' || u === 'ml') {
        var base = need == null ? 100 : need;
        var step = base <= 100 ? 100 : base <= 250 ? 250 : base <= 500 ? 500 : 1000;
        return { num: Math.max(step, Math.ceil(base / step) * step), unit: u };
      }
      return { num: Math.max(1, Math.ceil(need == null ? 1 : need)), unit: u };
    }

    /* 3) 冰箱里没有：给一个能买的单位，买 1 份 */
    if (need != null && (needUnit === 'g' || needUnit === 'ml')) {
      return { num: 1, unit: guessPurchaseUnit(m.name) };
    }
    if (need != null && COUNT_UNITS.indexOf(needUnit) >= 0) {
      return { num: Math.max(1, Math.ceil(need)), unit: needUnit };
    }
    return { num: 1, unit: guessPurchaseUnit(m.name) };
  }

  /* 这一桌的食材里，已经有几样在购物清单中但还没买 */
  function cartPendingFor(state, recipe) {
    var n = 0;
    (recipe.ingredients || []).forEach(function (i) {
      var k = normName(i.name);
      if ((state.shopping || []).some(function (s) { return !s.done && normName(s.name) === k; })) n++;
    });
    return n;
  }

  function planCartPending(state) {
    var names = {};
    planOn(state).forEach(function (r) {
      (r.ingredients || []).forEach(function (i) { names[normName(i.name)] = 1; });
    });
    return (state.shopping || []).filter(function (s) {
      return !s.done && names[normName(s.name)];
    });
  }

  /* 整桌缺的料，按「还没加进购物清单 / 已在购物清单待买」分开 */
  function planMissingSplit(state) {
    var miss = planMissing(state);
    var inCart = {};
    (state.shopping || []).forEach(function (s) {
      if (!s.done) inCart[normName(s.name)] = 1;
    });
    var need = [], cart = [];
    miss.forEach(function (m) {
      var k = normName(m.name);
      if (inCart[k]) cart.push(m); else need.push(m);
    });
    return { need: need, cart: cart, all: miss };
  }

  function priceOf(state, recipe) {
    var base = 8;
    var n = (recipe.ingredients || []).length;
    var minutes = parseMinutes(recipe.time) || 20;
    var cost = base + n * 2.2 + minutes * 0.12;
    if ((recipe.ingredients || []).some(function (i) { return /牛|虾|鱼|排骨|鸭|猪里脊/.test(i.name); })) cost += 12;
    return Math.round(cost);
  }

  global.JY = {
    load: load, save: save, reset: reset, seed: seed,
    recipes: recipes, findRecipe: findRecipe, isImported: isImported, isManual: isManual,
    recipeCatsOf: recipeCatsOf, addRecipeCat: addRecipeCat,
    pantryCheck: pantryCheck,
    missingFor: missingFor, cook: cook, removeCook: removeCook, lowList: lowList,
    lastCookFor: lastCookFor, stepTimers: stepTimers,
    cookProgress: cookProgress, setCookProgress: setCookProgress,
    clearCookProgress: clearCookProgress, cookingNow: cookingNow,
    lowPending: lowPending, ackLow: ackLow,
    addShopping: addShopping, addShoppingMany: addShoppingMany,
    toggleShopping: toggleShopping, removeShopping: removeShopping,
    clearDoneShopping: clearDoneShopping, markAllBought: markAllBought,
    parseQty: parseQty, toStockUnit: toStockUnit, normUnit: normUnit, normName: normName,
    stepOf: stepOf, trim: trim, priceOf: priceOf,
    recommend: recommend, reject: reject, parseMinutes: parseMinutes,
    mealMinutes: mealMinutes,
    importRecipes: importRecipes, removeRecipe: removeRecipe, normalizeRecipe: normalizeRecipe,
    lastCooked: lastCooked, cookCount: cookCount, stats: stats,
    findPantryById: findPantryById, updatePantry: updatePantry,
    addPantryItem: addPantryItem, removePantry: removePantry, ageDays: ageDays,
    findShopping: findShopping, setShoppingQty: setShoppingQty,
    unitsOf: unitsOf, categoriesOf: categoriesOf,
    addUnit: addUnit, removeUnit: removeUnit,
    addCategory: addCategory, removeCategory: removeCategory,
    setPlan: setPlan, togglePlan: togglePlan, addToPlan: addToPlan,
    replacePlanDish: replacePlanDish, removePlanDish: removePlanDish,
    planOn: planOn, planSummary: planSummary, planMissing: planMissing,
    planAllOn: planAllOn, planDoneCount: planDoneCount, markPlanDone: markPlanDone,
    planNextAfter: planNextAfter,
    purchaseFor: purchaseFor, defaultUnitFor: defaultUnitFor,
    cartPendingFor: cartPendingFor, planCartPending: planCartPending,
    missingSplitFor: missingSplitFor, planMissingSplit: planMissingSplit,
    findPlanIdx: findPlanIdx,
    UNITS: DEFAULT_UNITS, CATEGORIES: DEFAULT_CATEGORIES
  };
})(typeof window !== 'undefined' ? window : this);
