/* TraceCalc — battery pack sizing calculator
 * Plain JS, no dependencies. All math runs in the browser.
 */
(function () {
  'use strict';

  // ---------- Cell presets (typical values for each class, not a specific product) ----------
  const PRESETS = {
    nmc21700: { shape: 'cyl',  vNom: 3.6, vMax: 4.2,  vMin: 2.5, ah: 4.5, iCont: 45,  ir: 10,  mass: 70,
                label: { en: '21700 NMC, high power (4.5 Ah, 45 A)', zh: '21700 NMC 高功率型（4.5 Ah，45 A）' } },
    nmc18650: { shape: 'cyl',  vNom: 3.6, vMax: 4.2,  vMin: 2.5, ah: 3.5, iCont: 10,  ir: 30,  mass: 48,
                label: { en: '18650 NMC, high energy (3.5 Ah, 10 A)', zh: '18650 NMC 高能量型（3.5 Ah，10 A）' } },
    lfp32700: { shape: 'cyl',  vNom: 3.2, vMax: 3.65, vMin: 2.5, ah: 6,   iCont: 18,  ir: 8,   mass: 145,
                label: { en: '32700 LFP (6 Ah, 3C)', zh: '32700 LFP 磷酸鋰鐵（6 Ah，3C）' } },
    lfpPrism: { shape: 'rect', vNom: 3.2, vMax: 3.65, vMin: 2.5, ah: 100, iCont: 100, ir: 0.5, mass: 1980,
                label: { en: 'LFP prismatic (100 Ah, 1C)', zh: 'LFP 方形電芯（100 Ah，1C）' } },
    lipo:     { shape: 'rect', vNom: 3.7, vMax: 4.2,  vMin: 3.0, ah: 5,   iCont: 50,  ir: 3,   mass: 110,
                label: { en: 'LiPo pouch, high rate (5 Ah, 10C)', zh: 'LiPo 軟包高倍率（5 Ah，10C）' } }
  };
  const CELL_KEYS = ['vNom', 'vMax', 'vMin', 'ah', 'iCont', 'ir', 'mass'];

  const DEFAULTS = Object.assign({
    mode: 'target', vTarget: 48, vBasis: 'nom', eTarget: 1, s: 14, p: 5,
    pPeak: 2, pAvg: 0.75, dod: 90, preset: 'nmc21700'
  }, pick(PRESETS.nmc21700, CELL_KEYS));

  function pick(o, keys) { const r = {}; keys.forEach((k) => { r[k] = o[k]; }); return r; }

  // ---------- Math ----------
  const EPS = 1e-9;

  // Returns the pack for state s, or { error } when the inputs can't form a pack.
  function solve(s) {
    let S, P, pE = null, pI = null;
    if (s.mode === 'target') {
      S = s.vBasis === 'max' ? Math.floor(s.vTarget / s.vMax + EPS) : Math.ceil(s.vTarget / s.vNom - EPS);
      if (S < 1) return { error: 'S0' };
      // parallel count needed for energy, and for peak current at the cutoff voltage
      pE = Math.max(1, Math.ceil(s.eTarget * 1000 / (S * s.vNom * s.ah) - EPS));
      pI = s.pPeak > 0 ? Math.max(1, Math.ceil(s.pPeak * 1000 / (S * s.vMin) / s.iCont - EPS)) : 1;
      P = Math.max(pE, pI);
    } else {
      S = Math.round(s.s); P = Math.round(s.p);
    }
    const cells = S * P;
    const vNom = S * s.vNom, vMax = S * s.vMax, vMin = S * s.vMin;
    const ah = P * s.ah;
    const eWh = vNom * ah;
    const eUse = eWh * s.dod / 100;
    const massKg = cells * s.mass / 1000;
    const R = S * (s.ir / 1000) / P;                      // cells only, no busbars or wiring
    const iPeak = s.pPeak * 1000 / vMin;                  // worst case: pack sitting at cutoff
    const iCont = P * s.iCont;
    // Can the pack deliver peak power from nominal voltage through its own resistance?
    // P = (Voc - I·R)·I  ->  I = (Voc - sqrt(Voc² - 4·R·P)) / 2R
    const disc = vNom * vNom - 4 * R * s.pPeak * 1000;
    const iNomPeak = disc >= 0 ? (R > 0 ? (vNom - Math.sqrt(disc)) / (2 * R) : s.pPeak * 1000 / vNom) : NaN;
    return {
      S, P, pE, pI, cells, vNom, vMax, vMin, ah, eWh, eUse, massKg,
      whPerKg: eWh / massKg,
      R, iPeak, cRate: iPeak / ah, iCont, pCont: iCont * vNom,
      sag: iPeak * R, heat: iPeak * iPeak * R,
      vTermNom: isFinite(iNomPeak) ? vNom - iNomPeak * R : NaN,
      pMaxDeliverable: R > 0 ? vNom * vNom / (4 * R) : Infinity,
      runtimeH: s.pAvg > 0 ? eUse / (s.pAvg * 1000) : NaN
    };
  }

  // ---------- i18n ----------
  const I18N = {
    en: {
      title: 'Battery Pack Calculator: Series/Parallel, Energy & Current | TraceCalc',
      metaDesc: 'Free battery pack sizing calculator. Find the series and parallel cell count for a target voltage, energy and peak power, or enter an S×P layout to get pack voltage, capacity, energy, current, voltage sag, heat, mass and runtime.',
      navTrace: 'Trace width', navBattery: 'Battery pack',
      h1: 'Battery Pack Calculator',
      lede: 'Find how many cells to put in series and parallel for a target voltage, energy and peak power, or check an existing S×P layout. Shows the voltage range, energy, current, voltage sag, heat, mass and runtime.',
      modeTarget: 'Targets → S×P', modeConfig: 'S×P → Pack specs', inputs: 'Inputs',
      groupPack: 'Pack', groupCell: 'Cell',
      vTarget: 'Target voltage', vBasis: 'Voltage means', basisNom: 'Nominal (at least)', basisMax: 'Maximum (do not exceed)',
      eTarget: 'Target energy (nominal)', sCount: 'Cells in series (S)', pCount: 'Cells in parallel (P)',
      pPeak: 'Peak load power', pAvg: 'Average load power', dod: 'Usable depth of discharge',
      preset: 'Cell preset', custom: 'Custom (your datasheet)',
      vNom: 'Nominal voltage', vMax: 'Maximum (full) voltage', vMin: 'Cutoff voltage', ah: 'Capacity',
      iCont: 'Max continuous discharge', ir: 'Internal resistance (DC)', mass: 'Cell mass',
      presetNote: 'Presets are typical values for that cell class. Replace them with your cell\'s datasheet.',
      results: 'Results', cardConfig: 'Configuration', cardLoad: 'At peak load', layout: 'Layout',
      cells: (n) => n.toLocaleString('en-US') + ' cells',
      rVnom: 'Nominal voltage', rVrange: 'Voltage range', rAh: 'Capacity', rE: 'Energy (nominal)',
      rEuse: 'Usable energy', rMass: 'Cell mass',
      iPeak: 'Peak current (at cutoff voltage)',
      rIcont: 'Max continuous current', rPcont: 'Max continuous power', rR: 'Pack resistance (cells)',
      rSag: 'Voltage sag at peak', rHeat: 'Heat in cells at peak', rRun: 'Runtime at average power',
      limEnergy: (e, i) => 'Set by energy: ' + e + 'P for energy, ' + i + 'P for peak current.',
      limPower: (e, i) => 'Set by peak current: ' + i + 'P for current, ' + e + 'P for energy.',
      limBoth: (e) => 'Energy and peak current both need ' + e + 'P.',
      vNote: (v, s) => s + 'S gives ' + v + ' nominal.',
      packCap: (s, p, n) => n.toLocaleString('en-US') + ' cells: ' + s + ' groups in series, each with ' + p + ' cell' + (p > 1 ? 's' : '') + ' in parallel.',
      packElided: ' Some cells are left out of the drawing to fit.',
      share: 'Copy shareable link', reset: 'Reset', copied: 'Link copied', copyFail: 'Copy failed. Use the address bar link.',
      langBtn: '中文', themeSystem: 'Auto', themeLight: 'Light', themeDark: 'Dark',
      h: 'h', min: 'min',
      wInvalid: 'Enter positive values for all inputs (depth of discharge up to 100 %).',
      wOrder: 'Cell voltages must be in order: cutoff < nominal < maximum.',
      wS0: 'The target voltage is below one cell\'s maximum voltage, so no series count fits.',
      wOverCurrent: (i, c) => 'Peak current (' + i + ') is above the pack\'s continuous rating (' + c + '). Check the cell\'s pulse rating or add parallel cells.',
      wPower: (p) => 'From nominal voltage, the cells\' internal resistance limits the pack to about ' + p + '. It can\'t deliver the peak power.',
      wCutoff: (v, c) => 'At nominal charge, peak load pulls the terminal voltage down to ' + v + ', below the pack cutoff (' + c + ').',
      wHV: 'The fully charged pack is above 60 V DC, which most safety standards treat as high voltage. Plan for insulation monitoring, isolation and touch protection.',
      wFS: 'The fully charged pack is above 600 V DC, the maximum allowed in Formula SAE and Formula Student.',
      footer: 'Made by Oscar Kuo · Results are estimates. Confirm with your cell\'s datasheet and test data before building a pack.',
      explainHtml: `
        <h2>How this calculator works</h2>
        <p>A pack is S groups wired in series. Each group is P cells wired in parallel. Series cells add voltage, parallel cells add capacity and current.</p>
        <div class="formula">V<sub>pack</sub> = S · V<sub>cell</sub> &nbsp;&nbsp; Ah<sub>pack</sub> = P · Ah<sub>cell</sub><br>E = S · P · V<sub>nom</sub> · Ah<sub>cell</sub> &nbsp;&nbsp; R<sub>pack</sub> = S · R<sub>cell</sub> / P</div>
        <h3>Targets → S×P</h3>
        <p>The series count comes from the target voltage. If the target is a nominal voltage, S is rounded up so the pack reaches it. If it is a maximum, such as a 60 V or 600 V limit, S is rounded down so the fully charged pack stays under it.</p>
        <p>The parallel count is the larger of two numbers: the cells needed for the target energy, and the cells needed so the peak current stays within each cell's continuous rating. The result card says which one set it. Small, light packs are often limited by current, not energy.</p>
        <div class="formula">P<sub>energy</sub> = ⌈ E<sub>target</sub> / (S · V<sub>nom</sub> · Ah<sub>cell</sub>) ⌉<br>P<sub>current</sub> = ⌈ P<sub>peak</sub> / (S · V<sub>cutoff</sub> · I<sub>cell,max</sub>) ⌉</div>
        <h3>Why peak current uses the cutoff voltage</h3>
        <p>For a fixed power, current rises as the pack voltage falls. A nearly empty pack draws the most current for the same power, so the calculator uses the cutoff voltage as the worst case. Voltage sag and heat use that current too.</p>
        <h3>Sag, heat and runtime</h3>
        <div class="formula">ΔV = I · R<sub>pack</sub> &nbsp;&nbsp; P<sub>heat</sub> = I² · R<sub>pack</sub><br>t = E · DoD / P<sub>avg</sub></div>
        <p>The calculator also checks the pack at nominal voltage. It solves P = (V − I·R)·I for the current. If the terminal voltage would fall below the cutoff, or no current can deliver the power, it warns you. The most power a source can deliver through its internal resistance is V²/4R.</p>
        <h3>Limits</h3>
        <details><summary>What isn't included?</summary>
          <p>Resistance counts the cells only. Busbars, welds, fuses, contactors and wiring add more, often as much as the cells in a high-current pack. Internal resistance rises in the cold and as cells age. Capacity falls at high C-rates and low temperatures. Mass is the cells only. The enclosure, busbars, BMS and cooling add a large share on top.</p>
        </details>
        <details><summary>Where do I find good cell data?</summary>
          <p>Use the datasheet's continuous discharge rating (not the pulse rating) and its DC internal resistance. AC impedance at 1 kHz reads lower than the resistance that sets voltage sag. Independent cell tests are often more conservative than datasheets, and are worth checking for high-power packs.</p>
        </details>`
    },
    zh: {
      title: '電池組計算器：串並聯、能量與電流 | TraceCalc',
      metaDesc: '免費電池組規劃計算器。依目標電壓、能量與峰值功率求出串聯與並聯電芯數，或輸入 S×P 配置，計算電池組電壓、容量、能量、電流、壓降、發熱、重量與續航時間。',
      navTrace: '線寬', navBattery: '電池組',
      h1: '電池組計算器',
      lede: '依目標電壓、能量與峰值功率，算出要幾串幾並；或輸入現有的 S×P 配置進行驗算。同時顯示電壓範圍、能量、電流、壓降、發熱、重量與續航時間。',
      modeTarget: '目標 → S×P', modeConfig: 'S×P → 電池組規格', inputs: '輸入',
      groupPack: '電池組', groupCell: '電芯',
      vTarget: '目標電壓', vBasis: '電壓定義', basisNom: '標稱電壓（至少達到）', basisMax: '最高電壓（不可超過）',
      eTarget: '目標能量（標稱）', sCount: '串聯數（S）', pCount: '並聯數（P）',
      pPeak: '峰值負載功率', pAvg: '平均負載功率', dod: '可用放電深度',
      preset: '電芯預設', custom: '自訂（依規格書）',
      vNom: '標稱電壓', vMax: '滿電電壓', vMin: '截止電壓', ah: '容量',
      iCont: '最大持續放電電流', ir: '內阻（DC）', mass: '電芯重量',
      presetNote: '預設值為該類電芯的典型數據，請改用你所選電芯的規格書數值。',
      results: '計算結果', cardConfig: '配置', cardLoad: '峰值負載', layout: '配置',
      cells: (n) => '共 ' + n.toLocaleString('zh-TW') + ' 顆電芯',
      rVnom: '標稱電壓', rVrange: '電壓範圍', rAh: '容量', rE: '能量（標稱）',
      rEuse: '可用能量', rMass: '電芯重量',
      iPeak: '峰值電流（以截止電壓計）',
      rIcont: '最大持續電流', rPcont: '最大持續功率', rR: '電池組內阻（僅電芯）',
      rSag: '峰值時壓降', rHeat: '峰值時電芯發熱', rRun: '平均功率下續航',
      limEnergy: (e, i) => '由能量決定：能量需 ' + e + 'P，峰值電流需 ' + i + 'P。',
      limPower: (e, i) => '由峰值電流決定：電流需 ' + i + 'P，能量需 ' + e + 'P。',
      limBoth: (e) => '能量與峰值電流都需要 ' + e + 'P。',
      vNote: (v, s) => s + 'S 的標稱電壓為 ' + v + '。',
      packCap: (s, p, n) => '共 ' + n.toLocaleString('zh-TW') + ' 顆電芯：' + s + ' 組串聯，每組 ' + p + ' 顆並聯。',
      packElided: '為了容納圖面，部分電芯未畫出。',
      share: '複製分享連結', reset: '重設', copied: '已複製連結', copyFail: '複製失敗，請直接使用網址列的連結。',
      langBtn: 'EN', themeSystem: '自動', themeLight: '淺色', themeDark: '深色',
      h: '小時', min: '分',
      wInvalid: '請在所有欄位輸入正數（放電深度最高 100%）。',
      wOrder: '電芯電壓須符合：截止電壓 < 標稱電壓 < 滿電電壓。',
      wS0: '目標電壓低於單顆電芯的滿電電壓，無法求出串聯數。',
      wOverCurrent: (i, c) => '峰值電流（' + i + '）超過電池組的持續放電額定（' + c + '）。請確認電芯的脈衝放電規格，或增加並聯數。',
      wPower: (p) => '在標稱電壓下，電芯內阻將電池組可輸出功率限制在約 ' + p + '，無法提供峰值功率。',
      wCutoff: (v, c) => '在標稱電量下，峰值負載會讓端電壓降到 ' + v + '，低於電池組截止電壓（' + c + '）。',
      wHV: '滿電電壓超過 60 V DC，多數安全標準將其視為高壓，需規劃絕緣監測、隔離與防觸電保護。',
      wFS: '滿電電壓超過 600 V DC，高於 Formula SAE 與 Formula Student 規則的上限。',
      footer: '由 Oscar Kuo（郭柏均）製作 · 計算結果僅供估算，製作電池組前請以電芯規格書與實測數據確認。',
      explainHtml: `
        <h2>計算原理</h2>
        <p>電池組由 S 組串聯而成，每組內有 P 顆電芯並聯。串聯增加電壓，並聯增加容量與電流。</p>
        <div class="formula">V<sub>pack</sub> = S · V<sub>cell</sub> &nbsp;&nbsp; Ah<sub>pack</sub> = P · Ah<sub>cell</sub><br>E = S · P · V<sub>nom</sub> · Ah<sub>cell</sub> &nbsp;&nbsp; R<sub>pack</sub> = S · R<sub>cell</sub> / P</div>
        <h3>目標 → S×P</h3>
        <p>串聯數由目標電壓決定。若目標是標稱電壓，S 無條件進位，確保電池組達到該電壓；若目標是上限（例如 60 V 或 600 V），S 無條件捨去，確保滿電時不超過。</p>
        <p>並聯數取兩者中較大的值：達到目標能量所需的電芯數，以及讓峰值電流不超過單顆電芯持續放電額定所需的電芯數。結果卡片會標示由哪一項決定。小而輕的電池組常常是被電流、而非能量所限制。</p>
        <div class="formula">P<sub>energy</sub> = ⌈ E<sub>target</sub> / (S · V<sub>nom</sub> · Ah<sub>cell</sub>) ⌉<br>P<sub>current</sub> = ⌈ P<sub>peak</sub> / (S · V<sub>cutoff</sub> · I<sub>cell,max</sub>) ⌉</div>
        <h3>為什麼峰值電流以截止電壓計算？</h3>
        <p>功率固定時，電壓越低電流越大。電池組接近沒電時，同樣功率需要最大的電流，因此本計算器以截止電壓作為最壞情況，壓降與發熱也使用此電流。</p>
        <h3>壓降、發熱與續航</h3>
        <div class="formula">ΔV = I · R<sub>pack</sub> &nbsp;&nbsp; P<sub>heat</sub> = I² · R<sub>pack</sub><br>t = E · DoD / P<sub>avg</sub></div>
        <p>本計算器也會檢查電池組在標稱電壓下的狀況：由 P = (V − I·R)·I 解出電流。若端電壓會低於截止電壓，或無論多大電流都無法提供該功率，就會顯示警告。電源經過內阻所能輸出的最大功率為 V²/4R。</p>
        <h3>適用範圍</h3>
        <details><summary>哪些因素沒有納入？</summary>
          <p>內阻只計算電芯本身。匯流排、焊點、保險絲、接觸器與線材也會增加電阻，在大電流電池組中常與電芯內阻相當。低溫與老化會使內阻上升；高倍率與低溫會使可用容量下降。重量只計算電芯，外殼、匯流排、BMS 與冷卻系統會再增加相當比例。</p>
        </details>
        <details><summary>電芯數據要去哪裡找？</summary>
          <p>請使用規格書中的持續放電額定（而非脈衝額定）與 DC 內阻。1 kHz 的 AC 阻抗會比實際決定壓降的電阻低。第三方電芯測試通常比規格書保守，製作高功率電池組時值得參考。</p>
        </details>`
    }
  };

  // ---------- Storage ----------
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  // ---------- State ----------
  const $ = (id) => document.getElementById(id);
  let lang = 'en';
  let state = Object.assign({}, DEFAULTS);
  const round = (x, d) => String(+(+x).toFixed(d));

  const URL_KEYS = { vTarget: 'v', eTarget: 'e', s: 's', p: 'p', pPeak: 'pk', pAvg: 'pa', dod: 'dod',
    vNom: 'cn', vMax: 'cx', vMin: 'cm', ah: 'ah', iCont: 'ic', ir: 'ir', mass: 'g' };

  function readUrl() {
    const q = new URLSearchParams(location.search);
    const s = Object.assign({}, DEFAULTS);
    if (q.get('m') === 'config') s.mode = 'config';
    if (q.get('vb') === 'max') s.vBasis = 'max';
    const pr = q.get('cell');
    if (pr && (PRESETS[pr] || pr === 'custom')) {
      s.preset = pr;
      if (PRESETS[pr]) Object.assign(s, pick(PRESETS[pr], CELL_KEYS));
    }
    Object.keys(URL_KEYS).forEach((k) => {
      if (!q.has(URL_KEYS[k])) return;
      const v = parseFloat(q.get(URL_KEYS[k]));
      if (isFinite(v)) s[k] = v;
    });
    const l = q.get('lang');
    return { s, lang: l === 'zh' || l === 'en' ? l : null };
  }

  function writeUrl() {
    const q = new URLSearchParams();
    q.set('m', state.mode);
    if (state.mode === 'target') {
      q.set('v', round(state.vTarget, 4)); q.set('vb', state.vBasis); q.set('e', round(state.eTarget, 4));
    } else {
      q.set('s', round(state.s, 0)); q.set('p', round(state.p, 0));
    }
    q.set('pk', round(state.pPeak, 4)); q.set('pa', round(state.pAvg, 4)); q.set('dod', round(state.dod, 2));
    q.set('cell', state.preset);
    if (state.preset === 'custom') CELL_KEYS.forEach((k) => q.set(URL_KEYS[k], round(state[k], 4)));
    q.set('lang', lang);
    try { history.replaceState(null, '', '?' + q.toString()); } catch (e) {}
  }

  // ---------- Formatting ----------
  const loc = () => (lang === 'zh' ? 'zh-TW' : 'en-US');
  function fmt(x, digits) {
    if (!isFinite(x)) return '—';
    if (x === 0) return '0';
    const a = Math.abs(x);
    let d = digits;
    if (a >= 100) d = Math.max(0, digits - 2);
    else if (a >= 10) d = Math.max(0, digits - 1);
    return x.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function withPrefix(x, unit) {
    if (!isFinite(x)) return '—';
    const a = Math.abs(x);
    if (a === 0) return '0 ' + unit;
    if (a < 1e-3) return fmt(x * 1e6, 1) + ' µ' + unit;
    if (a < 1) return fmt(x * 1e3, 2) + ' m' + unit;
    if (a >= 1e3) return fmt(x / 1e3, 3) + ' k' + unit;
    return fmt(x, 3) + ' ' + unit;
  }
  const fmtV = (v) => fmt(v, 2) + ' V';
  const fmtA = (a) => fmt(a, 2) + ' A';
  const fmtWh = (wh) => (Math.abs(wh) >= 1000 ? fmt(wh / 1000, 3) + ' kWh' : fmt(wh, 2) + ' Wh');
  const fmtKg = (kg) => (kg < 1 ? fmt(kg * 1000, 1) + ' g' : fmt(kg, 2) + ' kg');
  function fmtTime(h) {
    if (!isFinite(h)) return '—';
    const totalMin = Math.round(h * 60);
    const hh = Math.floor(totalMin / 60), mm = totalMin % 60;
    if (hh === 0) return mm + ' ' + t('min');
    return hh.toLocaleString(loc()) + ' ' + t('h') + ' ' + mm + ' ' + t('min');
  }

  const ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>'
  };
  const icon = (name) => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>';

  // ---------- UI ----------
  const t = (key) => (I18N[lang][key] !== undefined ? I18N[lang][key] : I18N.en[key]);

  function applyI18n() {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant-TW' : 'en';
    document.title = t('title');
    const md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', t('metaDesc'));
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    $('langBtn').textContent = t('langBtn');
    // preset list
    const sel = $('preset');
    sel.innerHTML = '';
    Object.keys(PRESETS).concat('custom').forEach((k) => {
      const o = document.createElement('option');
      o.value = k;
      o.textContent = k === 'custom' ? t('custom') : PRESETS[k].label[lang];
      sel.appendChild(o);
    });
    sel.value = state.preset;
    updateThemeBtn();
  }

  function setSeg(segId, value) {
    $(segId).querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.value === value)));
    placeThumb(segId, true);
  }
  function placeThumb(segId, animate) {
    const seg = $(segId);
    let thumb = seg.querySelector('.seg-thumb');
    if (!thumb) {
      thumb = document.createElement('span');
      thumb.className = 'seg-thumb no-anim';
      thumb.setAttribute('aria-hidden', 'true');
      seg.prepend(thumb);
      animate = false;
    }
    const active = seg.querySelector('button[aria-checked="true"]');
    if (!active || !active.offsetWidth) return;
    thumb.classList.toggle('no-anim', !animate);
    thumb.style.setProperty('--x', active.offsetLeft + 'px');
    thumb.style.setProperty('--w', active.offsetWidth + 'px');
    seg.classList.add('has-thumb');
    if (!animate) { void thumb.offsetWidth; thumb.classList.remove('no-anim'); }
  }

  const NUM_INPUTS = ['vTarget', 'eTarget', 'sCount', 'pCount', 'pPeak', 'pAvg', 'dod'].concat(CELL_KEYS);
  const stateKey = (id) => (id === 'sCount' ? 's' : id === 'pCount' ? 'p' : id);

  function syncInputs() {
    setSeg('modeSeg', state.mode);
    document.querySelectorAll('[data-mode]').forEach((el) => el.classList.toggle('hidden', el.dataset.mode !== state.mode));
    NUM_INPUTS.forEach((id) => { $(id).value = round(state[stateKey(id)], 4); });
    $('vBasis').value = state.vBasis;
    $('preset').value = state.preset;
  }

  function readInputs() {
    NUM_INPUTS.forEach((id) => { state[stateKey(id)] = parseFloat($(id).value); });
    state.vBasis = $('vBasis').value;
  }

  function badFields(s) {
    const bad = (x) => !(isFinite(x) && x > 0);
    const f = {
      vTarget: s.mode === 'target' && bad(s.vTarget),
      eTarget: s.mode === 'target' && bad(s.eTarget),
      sCount: s.mode === 'config' && !(s.s >= 1),
      pCount: s.mode === 'config' && !(s.p >= 1),
      pPeak: !(isFinite(s.pPeak) && s.pPeak >= 0),
      pAvg: !(isFinite(s.pAvg) && s.pAvg >= 0),
      dod: bad(s.dod) || s.dod > 100,
      ah: bad(s.ah), iCont: bad(s.iCont), ir: !(isFinite(s.ir) && s.ir >= 0), mass: bad(s.mass),
      vNom: bad(s.vNom), vMax: bad(s.vMax), vMin: bad(s.vMin)
    };
    return f;
  }

  function markInvalid(f) {
    Object.keys(f).forEach((id) => {
      const input = $(id);
      input.setAttribute('aria-invalid', String(f[id]));
      input.closest('.input-unit').classList.toggle('invalid', f[id]);
    });
  }

  // ---------- Pack drawing: S groups left to right, P cells top to bottom ----------
  function drawPack(r) {
    const svg = $('packSvg');
    if (!r) { svg.innerHTML = ''; svg.setAttribute('viewBox', '0 0 860 60'); $('packCap').textContent = ''; return; }
    const MAX_COLS = 24, MAX_ROWS = 8;
    const idx = (n, max, head, tail) => {
      if (n <= max) return Array.from({ length: n }, (_, i) => i);
      return Array.from({ length: head }, (_, i) => i).concat([-1], Array.from({ length: tail }, (_, i) => n - tail + i));
    };
    const cols = idx(r.S, MAX_COLS, 10, 10);
    const rows = idx(r.P, MAX_ROWS, 3, 3);
    const elided = cols.includes(-1) || rows.includes(-1);
    const LEFT = 64, RIGHT = 24, TOP = 44;
    const pitch = Math.min(40, (860 - LEFT - RIGHT) / cols.length);
    // fit the drawing to the pack, but leave room for the top label
    const W = Math.max(LEFT + RIGHT + pitch * cols.length, 300);
    const d = pitch * 0.74;
    const gridW = pitch * cols.length;
    const x0 = LEFT + (W - LEFT - RIGHT - gridW) / 2;
    const gridH = pitch * rows.length;
    const H = TOP + gridH + 30;
    const cyl = (PRESETS[state.preset] || {}).shape !== 'rect';
    let out = '';

    cols.forEach((c, i) => {
      const cx = x0 + i * pitch + pitch / 2;
      if (c === -1) {
        out += '<text class="ellipsis" x="' + cx.toFixed(1) + '" y="' + (TOP + gridH / 2 + 5).toFixed(1) + '" text-anchor="middle">⋯</text>';
        return;
      }
      // parallel group outline
      out += '<rect class="grp" x="' + (cx - pitch / 2 + 2).toFixed(1) + '" y="' + (TOP - 6) + '" width="' + (pitch - 4).toFixed(1) + '" height="' + (gridH + 12) + '" rx="6"/>';
      rows.forEach((rw, j) => {
        const cy = TOP + j * pitch + pitch / 2;
        if (rw === -1) {
          out += '<text class="ellipsis" x="' + cx.toFixed(1) + '" y="' + (cy + 5).toFixed(1) + '" text-anchor="middle">⋮</text>';
          return;
        }
        if (cyl) {
          out += '<circle class="cell" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (d / 2).toFixed(1) + '"/>' +
                 '<circle class="cap" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (d / 5).toFixed(1) + '"/>';
        } else {
          out += '<rect class="cell" x="' + (cx - d / 2).toFixed(1) + '" y="' + (cy - d / 2.6).toFixed(1) + '" width="' + d.toFixed(1) + '" height="' + (d / 1.3).toFixed(1) + '" rx="2"/>';
        }
      });
    });

    // series links between neighbouring groups, alternating top and bottom like a real busbar layout
    cols.forEach((c, i) => {
      if (i === cols.length - 1) return;
      const xa = x0 + i * pitch + pitch / 2, xb = xa + pitch;
      const nextIsGap = cols[i + 1] === -1 || c === -1;
      const atTop = (c === -1 ? cols[i + 1] - 1 : c) % 2 === 0;
      const y = atTop ? TOP - 6 : TOP + gridH + 6;
      out += '<line class="bus' + (nextIsGap ? ' bus-gap' : '') + '" x1="' + xa.toFixed(1) + '" y1="' + y + '" x2="' + xb.toFixed(1) + '" y2="' + y + '"/>';
    });

    // terminals
    out += '<text class="term" x="' + (x0 - 10).toFixed(1) + '" y="' + (TOP + gridH / 2 + 5).toFixed(1) + '" text-anchor="end">−</text>';
    out += '<text class="term" x="' + (x0 + gridW + 10).toFixed(1) + '" y="' + (TOP + gridH / 2 + 5).toFixed(1) + '" text-anchor="start">+</text>';
    // dimension: series across the top
    const dy = 16;
    out += '<line class="dimline" x1="' + x0.toFixed(1) + '" y1="' + dy + '" x2="' + (x0 + gridW).toFixed(1) + '" y2="' + dy + '"/>' +
           '<line class="dimline" x1="' + x0.toFixed(1) + '" y1="' + (dy - 4) + '" x2="' + x0.toFixed(1) + '" y2="' + (dy + 4) + '"/>' +
           '<line class="dimline" x1="' + (x0 + gridW).toFixed(1) + '" y1="' + (dy - 4) + '" x2="' + (x0 + gridW).toFixed(1) + '" y2="' + (dy + 4) + '"/>';
    const topLabel = r.S + 'S · ' + fmtV(r.vNom);
    out += '<rect class="dimbg" x="' + (x0 + gridW / 2 - topLabel.length * 4.2 - 8).toFixed(1) + '" y="' + (dy - 9) + '" width="' + (topLabel.length * 8.4 + 16).toFixed(1) + '" height="18"/>';
    out += '<text class="dim" x="' + (x0 + gridW / 2).toFixed(1) + '" y="' + (dy + 4.5) + '" text-anchor="middle">' + topLabel + '</text>';
    // dimension: parallel down the left side
    const lx = Math.max(16, x0 - 34);
    out += '<line class="dimline" x1="' + lx.toFixed(1) + '" y1="' + TOP + '" x2="' + lx.toFixed(1) + '" y2="' + (TOP + gridH) + '"/>' +
           '<line class="dimline" x1="' + (lx - 4).toFixed(1) + '" y1="' + TOP + '" x2="' + (lx + 4).toFixed(1) + '" y2="' + TOP + '"/>' +
           '<line class="dimline" x1="' + (lx - 4).toFixed(1) + '" y1="' + (TOP + gridH) + '" x2="' + (lx + 4).toFixed(1) + '" y2="' + (TOP + gridH) + '"/>';
    const sideLabel = r.P + 'P · ' + fmt(r.ah, 2) + ' Ah';
    const ly = TOP + gridH / 2;
    out += '<text class="dim" transform="translate(' + (lx - 8).toFixed(1) + ' ' + ly.toFixed(1) + ') rotate(-90)" text-anchor="middle">' + sideLabel + '</text>';

    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H.toFixed(0));
    svg.innerHTML = out;
    $('packCap').textContent = t('packCap')(r.S, r.P, r.cells) + (elided ? t('packElided') : '');
  }

  function render() {
    const f = badFields(state);
    let ok = !Object.values(f).some(Boolean);
    const warnings = [];
    let r = null;
    markInvalid(f);
    if (!ok) warnings.push(t('wInvalid'));
    else if (!(state.vMin < state.vNom && state.vNom < state.vMax)) { ok = false; warnings.push(t('wOrder')); }
    if (ok) {
      r = solve(state);
      if (r.error) { warnings.push(t('w' + r.error)); r = null; }
    }

    const set = (id, v) => { $(id).textContent = v; };
    if (r) {
      set('tagCells', t('cells')(r.cells));
      set('resLayout', r.S + 'S' + r.P + 'P');
      let note = '';
      if (state.mode === 'target') {
        if (r.pE === r.pI) note = t('limBoth')(r.pE);
        else note = (r.pE > r.pI ? t('limEnergy') : t('limPower'))(r.pE, r.pI);
        if (state.vBasis === 'nom' && Math.abs(r.vNom - state.vTarget) > 1e-6) note = t('vNote')(fmtV(r.vNom), r.S) + ' ' + note;
      }
      set('limitNote', note);
      $('limitNote').classList.toggle('hidden', !note);
      set('rVnom', fmtV(r.vNom));
      set('rVrange', fmt(r.vMin, 1) + ' – ' + fmt(r.vMax, 1) + ' V');
      set('rAh', fmt(r.ah, 2) + ' Ah');
      set('rE', fmtWh(r.eWh));
      set('rEuse', fmtWh(r.eUse));
      set('rMass', fmtKg(r.massKg) + ' · ' + fmt(r.whPerKg, 0) + ' Wh/kg');
      set('resIpeak', fmtA(r.iPeak));
      set('tagC', fmt(r.cRate, 2) + 'C');
      set('rIcont', fmtA(r.iCont));
      set('rPcont', withPrefix(r.pCont, 'W'));
      set('rR', withPrefix(r.R, 'Ω'));
      set('rSag', withPrefix(r.sag, 'V'));
      set('rHeat', withPrefix(r.heat, 'W'));
      set('rRun', fmtTime(r.runtimeH));
      const frac = r.iCont > 0 ? r.iPeak / r.iCont : 0;
      const bar = $('meter').firstElementChild;
      bar.style.width = Math.min(frac, 1) * 100 + '%';
      $('meter').classList.toggle('over', frac > 1 + 1e-9);

      if (r.iPeak > r.iCont * (1 + 1e-9)) warnings.push(t('wOverCurrent')(fmtA(r.iPeak), fmtA(r.iCont)));
      if (state.pPeak * 1000 > r.pMaxDeliverable) warnings.push(t('wPower')(withPrefix(r.pMaxDeliverable, 'W')));
      else if (isFinite(r.vTermNom) && r.vTermNom < r.vMin) warnings.push(t('wCutoff')(fmtV(r.vTermNom), fmtV(r.vMin)));
      if (r.vMax > 600) warnings.push(t('wFS'));
      else if (r.vMax > 60) warnings.push(t('wHV'));
    } else {
      ['tagCells', 'resLayout', 'rVnom', 'rVrange', 'rAh', 'rE', 'rEuse', 'rMass', 'resIpeak', 'tagC',
       'rIcont', 'rPcont', 'rR', 'rSag', 'rHeat', 'rRun'].forEach((id) => set(id, '—'));
      $('limitNote').classList.add('hidden');
      $('meter').firstElementChild.style.width = '0';
      $('meter').classList.remove('over');
    }
    drawPack(r);

    $('warnings').innerHTML = '';
    warnings.forEach((w) => {
      const li = document.createElement('li');
      li.innerHTML = icon('alert');
      const span = document.createElement('span'); span.textContent = w;
      li.appendChild(span);
      $('warnings').appendChild(li);
    });
    writeUrl();
  }

  // ---------- Theme ----------
  function currentTheme() {
    const v = document.documentElement.dataset.theme;
    return v === 'light' || v === 'dark' ? v : 'system';
  }
  function updateThemeBtn() {
    const th = currentTheme();
    const name = th === 'light' ? 'sun' : th === 'dark' ? 'moon' : 'monitor';
    const label = th === 'light' ? t('themeLight') : th === 'dark' ? t('themeDark') : t('themeSystem');
    $('themeBtn').innerHTML = icon(name) + '<span>' + label + '</span>';
  }
  let themeTimer;
  function cycleTheme() {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    clearTimeout(themeTimer);
    themeTimer = setTimeout(() => root.classList.remove('theme-switching'), 350);
    const next = { system: 'light', light: 'dark', dark: 'system' }[currentTheme()];
    if (next === 'system') { delete root.dataset.theme; store.set('tc-theme', 'system'); }
    else { root.dataset.theme = next; store.set('tc-theme', next); }
    updateThemeBtn();
  }

  let toastTimer;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ---------- Init ----------
  function init() {
    const fromUrl = readUrl();
    state = fromUrl.s;
    const savedLang = store.get('tc-lang');
    const browserZh = (navigator.language || '').toLowerCase().startsWith('zh');
    lang = fromUrl.lang || (savedLang === 'zh' || savedLang === 'en' ? savedLang : (browserZh ? 'zh' : 'en'));

    applyI18n();
    syncInputs();
    render();
    placeThumb('modeSeg', false);
    window.addEventListener('resize', () => placeThumb('modeSeg', false));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => placeThumb('modeSeg', false));

    const header = document.querySelector('.site-header');
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 4);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    document.querySelectorAll('.inputs input, #vBasis').forEach((el) => {
      el.addEventListener('input', () => {
        readInputs();
        if (el.classList.contains('cell-in') && state.preset !== 'custom') {
          const p = PRESETS[state.preset];
          if (CELL_KEYS.some((k) => p[k] !== state[k])) { state.preset = 'custom'; $('preset').value = 'custom'; }
        }
        render();
      });
    });

    $('preset').addEventListener('input', () => {
      readInputs();
      state.preset = $('preset').value;
      if (PRESETS[state.preset]) Object.assign(state, pick(PRESETS[state.preset], CELL_KEYS));
      syncInputs(); render();
    });

    $('modeSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.dataset.value === state.mode) return;
      readInputs();
      // carry the current pack over so switching modes keeps the same design
      const ok = !Object.values(badFields(state)).some(Boolean) && state.vMin < state.vNom && state.vNom < state.vMax;
      const r = ok ? solve(state) : null;
      if (r && !r.error) {
        if (b.dataset.value === 'config') { state.s = r.S; state.p = r.P; }
        else { state.vTarget = +r.vNom.toFixed(2); state.vBasis = 'nom'; state.eTarget = +(r.eWh / 1000).toFixed(3); }
      }
      state.mode = b.dataset.value;
      syncInputs(); render();
    });

    $('langBtn').addEventListener('click', () => {
      lang = lang === 'en' ? 'zh' : 'en';
      store.set('tc-lang', lang);
      applyI18n(); syncInputs(); render();
      placeThumb('modeSeg', false);
    });

    $('themeBtn').addEventListener('click', cycleTheme);

    $('resetBtn').addEventListener('click', () => {
      state = Object.assign({}, DEFAULTS, { mode: state.mode });
      syncInputs(); render();
    });

    let shareTimer;
    $('shareBtn').addEventListener('click', () => {
      writeUrl();
      const btn = $('shareBtn');
      const done = () => {
        btn.textContent = t('copied');
        btn.classList.add('done');
        clearTimeout(shareTimer);
        shareTimer = setTimeout(() => { btn.textContent = t('share'); btn.classList.remove('done'); }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(done, () => toast(t('copyFail')));
      else toast(t('copyFail'));
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { solve, PRESETS, DEFAULTS };
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();
