/* TraceCalc — PCB trace width calculator (IPC-2221)
 * Plain JS, no dependencies. All math runs in the browser.
 */
(function () {
  'use strict';

  // ======================================================================
  // CONFIG: affiliate links. Entries with an empty url stay hidden.
  // ======================================================================
  const CONFIG = {
    // Paste your affiliate/referral links into `url`. Empty url = not shown.
    affiliates: [
      { name: 'PCBWay', note: { en: 'Prototypes & assembly', zh: '打樣與組裝' }, url: '' }
    ]
  };

  // ---------- Constants ----------
  const UM_PER_OZ = 35;          // 1 oz/ft² copper ≈ 35 µm (1.378 mil)
  const UM_PER_MIL = 25.4;
  const MM_PER_MIL = 0.0254;
  const MM_PER_IN = 25.4;
  const RHO_CU = 1.724e-8;       // Ω·m at 20 °C (annealed copper)
  const ALPHA_CU = 0.00393;      // 1/°C
  // IPC-2221 empirical formula
  const K = { external: 0.048, internal: 0.024 };
  const B = 0.44, C = 0.725;

  // IPC-2152 publishes charts only. We use the closed-form fit to those charts from
  // D. G. Brooks & J. Adam, "Trace Currents and Temperatures Revisited" (2015):
  //   dT = K * I^a * W^b * Th^c   (dT in C, I in A, W and Th in mil)
  // External: Eq. 3-2, one fit for all copper weights. Internal: Table 3-1, per weight;
  // where the paper gives a range for K (0.5 oz: 110-130, 3 oz: 225-300) we use the midpoint.
  const BA_EXTERNAL = { K: 215.3, a: 2.0, b: -1.15, c: -1.0 };
  const BA_INTERNAL = [            // [nominal thickness in mil, coefficients]
    [0.689, { K: 120, a: 2.0, b: -1.10, c: -1.52 }],   // 0.5 oz
    [1.378, { K: 200, a: 1.9, b: -1.10, c: -1.52 }],   // 1 oz
    [2.756, { K: 300, a: 2.0, b: -1.15, c: -1.52 }],   // 2 oz
    [4.134, { K: 262.5, a: 1.9, b: -1.15, c: -1.52 }]  // 3 oz
  ];
  function baCoefficients(layer, tMil) {
    if (layer === 'external') return BA_EXTERNAL;
    // nearest nominal copper weight
    let best = BA_INTERNAL[0];
    BA_INTERNAL.forEach((row) => { if (Math.abs(row[0] - tMil) < Math.abs(best[0] - tMil)) best = row; });
    return best[1];
  }

  const DEFAULTS = {
    std: '2152', mode: 'width', units: 'metric',
    current: 2, widthMm: 0.5, cu: '1', customUm: 35,
    rise: 10, ambient: 25, lengthMm: 50
  };

  // ---------- Physics ----------
  // IPC-2221: I = k · ΔT^0.44 · A^0.725   (I in A, ΔT in °C, A in mil²)
  const areaFromCurrent = (I, k, dT) => Math.pow(I / (k * Math.pow(dT, B)), 1 / C);
  const currentFromArea = (A, k, dT) => k * Math.pow(dT, B) * Math.pow(A, C);
  function resistance(widthMm, thickUm, lengthMm, tempC) {
    const area = (widthMm * 1e-3) * (thickUm * 1e-6);
    return RHO_CU * (lengthMm * 1e-3) / area * (1 + ALPHA_CU * (tempC - 20));
  }

  // IPC-2152 (Brooks & Adam fit), solved for width or for current
  function ba2152Width(I, tMil, dT, layer) {
    const f = baCoefficients(layer, tMil);
    return Math.pow(dT / (f.K * Math.pow(I, f.a) * Math.pow(tMil, f.c)), 1 / f.b);
  }
  function ba2152Current(wMil, tMil, dT, layer) {
    const f = baCoefficients(layer, tMil);
    return Math.pow(dT / (f.K * Math.pow(wMil, f.b) * Math.pow(tMil, f.c)), 1 / f.a);
  }

  function solveLayer(s, layer) {
    const tUm = thicknessUm(s);
    const tMil = tUm / UM_PER_MIL;
    const ipc2152 = s.std !== '2221';
    let I, widthMil;
    if (s.mode === 'width') {
      I = s.current;
      widthMil = ipc2152 ? ba2152Width(I, tMil, s.rise, layer)
                         : areaFromCurrent(I, K[layer], s.rise) / tMil;
    } else {
      widthMil = s.widthMm / MM_PER_MIL;
      I = ipc2152 ? ba2152Current(widthMil, tMil, s.rise, layer)
                  : currentFromArea(widthMil * tMil, K[layer], s.rise);
    }
    const widthMm = widthMil * MM_PER_MIL;
    const R = resistance(widthMm, tUm, s.lengthMm, s.ambient + s.rise);
    return { I, widthMm, widthMil, areaMil2: widthMil * tMil, R, V: I * R, P: I * I * R };
  }

  function thicknessUm(s) {
    return s.cu === 'custom' ? s.customUm : parseFloat(s.cu) * UM_PER_OZ;
  }

  // ---------- i18n ----------
  const I18N = {
    en: {
      title: 'PCB Trace Width Calculator (IPC-2152 & IPC-2221) | TraceCalc',
      metaDesc: 'Free PCB trace width calculator based on IPC-2152, with IPC-2221 for comparison. Get the trace width for a given current, or the maximum current for a given width, on inner and outer layers.',
      navTrace: 'Trace width', navBattery: 'Battery pack',
      h1: 'PCB Trace Width Calculator',
      lede: 'Based on IPC-2152, with the older IPC-2221 for comparison. Get the trace width you need for a given current, or the maximum current a trace can carry, for outer and inner layers.',
      modeWidth: 'Current → Width', modeCurrent: 'Width → Max current',
      metric: 'Metric', imperial: 'Imperial', inputs: 'Inputs',
      current: 'Current', width: 'Trace width', copper: 'Copper thickness', custom: 'Custom…',
      customThickness: 'Custom thickness', rise: 'Temperature rise', ambient: 'Ambient temperature', length: 'Trace length',
      results: 'Results', external: 'Outer layer', internal: 'Inner layer',
      externalTag: 'k = 0.048', internalTag: 'k = 0.024',
      resistance: 'Resistance', vdrop: 'Voltage drop', ploss: 'Power loss',
      widthInMil: 'Width in mil', widthInMm: 'Width in mm', area: 'Cross-section',
      reqWidth: 'Minimum trace width', maxCurrent: 'Maximum current',
      share: 'Copy shareable link', reset: 'Reset', copied: 'Link copied', copyFail: 'Copy failed. Use the address bar link.',
      orderTitle: 'Ready to fab your board?', orderSub: 'Get quotes from these PCB manufacturers.',
      disclosure: 'Affiliate links: TraceCalc may earn a commission at no extra cost to you. It keeps the site free.',
      xsecNote: 'Cross-sections: both layers drawn to the same scale',
      langBtn: '中文', themeSystem: 'Auto', themeLight: 'Light', themeDark: 'Dark',
      wInvalid: 'Enter positive values for all inputs.',
      wCurrent: 'IPC-2221 charts only go up to 35 A. Results above that are extrapolated.',
      wWidth: 'Width is above 400 mil (10.16 mm), outside the IPC-2221 chart range.',
      wRise: 'IPC-2221 data covers a 10–100 °C temperature rise.',
      wCu: 'IPC-2221 data covers 0.5–3 oz copper (17.5–105 µm).',
      wCu2152: 'The IPC-2152 fit covers 0.5–3 oz copper (17.5–105 µm). The coefficients of the nearest copper weight are used.',
      footer: 'Made by Oscar Kuo · Results are estimates. For critical designs, check your fab\'s capabilities and confirm with thermal simulation.',
      explainHtml: `
        <h2>How this calculator works</h2>
        <p>You can switch between two standards. IPC-2152 is the current one and the default here. IPC-2221 is the older rule that many calculators still use, kept for comparison.</p>
        <h3>IPC-2152 (default)</h3>
        <p>IPC-2152 (2009) replaced the 1950s measurements behind IPC-2221 with a far more thorough test program. It publishes its results only as charts, so this calculator uses the closed-form fit to those charts by Douglas Brooks and Johannes Adam, <em>Trace Currents and Temperatures Revisited</em> (2015):</p>
        <div class="formula">ΔT = K · I<sup>a</sup> · W<sup>b</sup> · Th<sup>c</sup></div>
        <table>
          <tr><th>Layer</th><th>K</th><th>a</th><th>b</th><th>c</th></tr>
          <tr><td>Outer, all copper weights</td><td>215.3</td><td>2</td><td>−1.15</td><td>−1.0</td></tr>
          <tr><td>Inner, 0.5 oz</td><td>120*</td><td>2</td><td>−1.10</td><td>−1.52</td></tr>
          <tr><td>Inner, 1 oz</td><td>200</td><td>1.9</td><td>−1.10</td><td>−1.52</td></tr>
          <tr><td>Inner, 2 oz</td><td>300</td><td>2</td><td>−1.15</td><td>−1.52</td></tr>
          <tr><td>Inner, 3 oz</td><td>262.5*</td><td>1.9</td><td>−1.15</td><td>−1.52</td></tr>
        </table>
        <p>ΔT is in °C, I in A, and the width W and copper thickness Th in mil. Inner layers use the coefficients of the nearest copper weight. *The paper gives a range for these two constants (110–130 and 225–300), so the midpoint is used.</p>
        <h3>IPC-2221</h3>
        <p>The older standard uses one empirical formula that relates current to cross-sectional area and allowed temperature rise:</p>
        <div class="formula">I = k · ΔT<sup>0.44</sup> · A<sup>0.725</sup><br>W = A / (t · 1.378)</div>
        <table>
          <tr><th>Symbol</th><th>Meaning</th></tr>
          <tr><td><code>I</code></td><td>Current (A)</td></tr>
          <tr><td><code>ΔT</code></td><td>Temperature rise above ambient (°C)</td></tr>
          <tr><td><code>A</code></td><td>Cross-sectional area (mil²)</td></tr>
          <tr><td><code>k</code></td><td>0.048 for outer layers, 0.024 for inner layers</td></tr>
          <tr><td><code>t</code></td><td>Copper thickness (oz/ft²; 1 oz ≈ 1.378 mil ≈ 35 µm)</td></tr>
          <tr><td><code>W</code></td><td>Trace width (mil)</td></tr>
        </table>
        <h3>Resistance, voltage drop and power loss</h3>
        <p>Resistance is calculated at the trace's operating temperature (ambient + rise), using copper resistivity ρ = 1.724 × 10<sup>−8</sup> Ω·m at 20 °C and a temperature coefficient α = 0.00393 /°C:</p>
        <div class="formula">R = ρ · L / (W · t) · [1 + α (T − 20)]<br>V = I · R &nbsp;&nbsp; P = I² · R</div>
        <h3>Why do the standards disagree on inner layers?</h3>
        <p>IPC-2221 assumed inner traces run hotter because FR-4 surrounds them, so it halves k and inner traces come out about 2.6× wider. The IPC-2152 tests found the opposite: the board material carries heat away better than air does, so inner traces run about as cool as outer ones, and often cooler. Switch between the two standards above to see the difference in the cross-sections.</p>
        <h3>Limits</h3>
        <details><summary>When should I not trust these numbers?</summary>
          <p>Both models describe a single trace with no copper planes or other traces nearby. Planes, neighbouring traces, thicker boards and airflow all lower the real temperature, so the results are usually conservative. The IPC-2152 fit is approximate, and the full standard adds correction charts for board thickness, planes and copper weight that are not applied here. For high-current power paths, such as accumulator or motor-controller boards, confirm with thermal simulation.</p>
        </details>
        <details><summary>What temperature rise should I choose?</summary>
          <p>10 °C is a common conservative default. 20–30 °C is often fine for power traces if neighbouring parts tolerate it. Make sure ambient + rise stays well below your laminate's rated temperature.</p>
        </details>`
    },
    zh: {
      title: 'PCB 線寬計算器（IPC-2152 與 IPC-2221）| TraceCalc',
      metaDesc: '免費 PCB 線寬計算器，依據 IPC-2152，並可與 IPC-2221 比較。可由電流計算所需線寬，或由線寬計算最大電流，同時顯示內層與外層結果。',
      navTrace: '線寬', navBattery: '電池組',
      h1: 'PCB 線寬計算器',
      lede: '依據 IPC-2152 標準，並可與舊版 IPC-2221 比較。輸入電流即可求出所需線寬，或輸入線寬求出可承載的最大電流，同時比較外層與內層。',
      modeWidth: '電流 → 線寬', modeCurrent: '線寬 → 最大電流',
      metric: '公制', imperial: '英制', inputs: '輸入',
      current: '電流', width: '線寬', copper: '銅厚', custom: '自訂…',
      customThickness: '自訂銅厚', rise: '溫升', ambient: '環境溫度', length: '走線長度',
      results: '計算結果', external: '外層', internal: '內層',
      externalTag: 'k = 0.048', internalTag: 'k = 0.024',
      resistance: '電阻', vdrop: '壓降', ploss: '功率損耗',
      widthInMil: '線寬（mil）', widthInMm: '線寬（mm）', area: '截面積',
      reqWidth: '最小線寬', maxCurrent: '最大電流',
      share: '複製分享連結', reset: '重設', copied: '已複製連結', copyFail: '複製失敗，請直接使用網址列的連結。',
      orderTitle: '準備好打板了嗎？', orderSub: '向這些 PCB 廠商取得報價。',
      disclosure: '聯盟行銷連結：透過連結下單，TraceCalc 可能獲得佣金，你不需額外付費。這讓本站得以維持免費。',
      xsecNote: '截面圖：內外層以相同比例繪製',
      langBtn: 'EN', themeSystem: '自動', themeLight: '淺色', themeDark: '深色',
      wInvalid: '請在所有欄位輸入正數。',
      wCurrent: 'IPC-2221 圖表只涵蓋到 35 A，超過此值的結果為外插估算。',
      wWidth: '線寬超過 400 mil（10.16 mm），已超出 IPC-2221 圖表範圍。',
      wRise: 'IPC-2221 數據涵蓋 10–100 °C 的溫升範圍。',
      wCu: 'IPC-2221 數據涵蓋 0.5–3 oz 銅厚（17.5–105 µm）。',
      wCu2152: 'IPC-2152 擬合公式涵蓋 0.5–3 oz 銅厚（17.5–105 µm），超出範圍時使用最接近銅厚的係數。',
      footer: '由 Oscar Kuo（郭柏均）製作 · 計算結果僅供估算，關鍵設計請參考板廠製程能力並以熱模擬確認。',
      explainHtml: `
        <h2>計算原理</h2>
        <p>本計算器可切換兩種標準。IPC-2152 是目前的標準，也是本站預設；IPC-2221 是許多計算器仍在使用的舊規則，保留作為比較。</p>
        <h3>IPC-2152（預設）</h3>
        <p>IPC-2152（2009 年）以更完整的實驗取代了 IPC-2221 所依據的 1950 年代量測數據。由於 IPC-2152 只以圖表發布結果，本計算器採用 Douglas Brooks 與 Johannes Adam 在 <em>Trace Currents and Temperatures Revisited</em>（2015）中對這些圖表的擬合公式：</p>
        <div class="formula">ΔT = K · I<sup>a</sup> · W<sup>b</sup> · Th<sup>c</sup></div>
        <table>
          <tr><th>層</th><th>K</th><th>a</th><th>b</th><th>c</th></tr>
          <tr><td>外層（所有銅厚）</td><td>215.3</td><td>2</td><td>−1.15</td><td>−1.0</td></tr>
          <tr><td>內層 0.5 oz</td><td>120*</td><td>2</td><td>−1.10</td><td>−1.52</td></tr>
          <tr><td>內層 1 oz</td><td>200</td><td>1.9</td><td>−1.10</td><td>−1.52</td></tr>
          <tr><td>內層 2 oz</td><td>300</td><td>2</td><td>−1.15</td><td>−1.52</td></tr>
          <tr><td>內層 3 oz</td><td>262.5*</td><td>1.9</td><td>−1.15</td><td>−1.52</td></tr>
        </table>
        <p>ΔT 單位為 °C，I 為 A，線寬 W 與銅厚 Th 為 mil。內層使用最接近銅厚的係數。*論文對這兩個常數給的是範圍（110–130 與 225–300），本站取中間值。</p>
        <h3>IPC-2221</h3>
        <p>舊版標準使用單一經驗公式，描述電流、截面積與允許溫升之間的關係：</p>
        <div class="formula">I = k · ΔT<sup>0.44</sup> · A<sup>0.725</sup><br>W = A / (t · 1.378)</div>
        <table>
          <tr><th>符號</th><th>意義</th></tr>
          <tr><td><code>I</code></td><td>電流（A）</td></tr>
          <tr><td><code>ΔT</code></td><td>高於環境溫度的溫升（°C）</td></tr>
          <tr><td><code>A</code></td><td>截面積（mil²）</td></tr>
          <tr><td><code>k</code></td><td>外層 0.048，內層 0.024</td></tr>
          <tr><td><code>t</code></td><td>銅厚（oz/ft²；1 oz ≈ 1.378 mil ≈ 35 µm）</td></tr>
          <tr><td><code>W</code></td><td>線寬（mil）</td></tr>
        </table>
        <h3>電阻、壓降與功率損耗</h3>
        <p>電阻以走線的工作溫度（環境溫度 + 溫升）計算，銅在 20 °C 的電阻率 ρ = 1.724 × 10<sup>−8</sup> Ω·m，溫度係數 α = 0.00393 /°C：</p>
        <div class="formula">R = ρ · L / (W · t) · [1 + α (T − 20)]<br>V = I · R &nbsp;&nbsp; P = I² · R</div>
        <h3>為什麼兩種標準對內層的結論不同？</h3>
        <p>IPC-2221 假設內層走線被 FR-4 包覆而較熱，因此將 k 值減半，內層線寬約為外層的 2.6 倍。IPC-2152 的實驗結果正好相反：板材的散熱效果比空氣更好，內層走線的溫度與外層相近，甚至更低。在上方切換兩種標準，即可從截面圖看出差異。</p>
        <h3>適用範圍</h3>
        <details><summary>什麼情況下不該完全相信這些數字？</summary>
          <p>兩種模型描述的都是附近沒有銅箔層或其他走線的單一走線。鄰近的銅箔層、走線、較厚的板材與氣流都會降低實際溫度，因此結果通常偏保守。IPC-2152 擬合公式為近似值，完整標準還有針對板厚、銅箔層與銅厚的修正圖表，本站並未套用。大電流路徑（例如電池箱或馬達控制器電路板）請再以熱模擬確認。</p>
        </details>
        <details><summary>溫升該設多少？</summary>
          <p>10 °C 是常見的保守預設值。若周邊元件可承受，電源走線常用 20–30 °C。請確認環境溫度加上溫升後，仍遠低於板材的額定溫度。</p>
        </details>`
    }
  };

  // ---------- Storage helpers (may throw in some contexts) ----------
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  // ---------- State ----------
  const $ = (id) => document.getElementById(id);
  let lang = 'en';
  let state = Object.assign({}, DEFAULTS);

  function readUrl() {
    const p = new URLSearchParams(location.search);
    const num = (key, fallback) => {
      if (!p.has(key)) return fallback;
      const v = parseFloat(p.get(key));
      return isFinite(v) ? v : fallback;
    };
    const s = Object.assign({}, DEFAULTS);
    if (p.get('std') === '2221') s.std = '2221';
    if (p.get('m') === 'current') s.mode = 'current';
    if (p.get('u') === 'imperial') s.units = 'imperial';
    s.current = num('i', s.current);
    s.widthMm = num('w', s.widthMm);
    const cu = p.get('cu');
    if (cu && ['0.5', '1', '2', '3', 'custom'].includes(cu)) s.cu = cu;
    s.customUm = num('t', s.customUm);
    s.rise = num('dt', s.rise);
    s.ambient = num('ta', s.ambient);
    s.lengthMm = num('l', s.lengthMm);
    const l = p.get('lang');
    return { s, lang: l === 'zh' || l === 'en' ? l : null };
  }

  function writeUrl() {
    const p = new URLSearchParams();
    p.set('std', state.std);
    p.set('m', state.mode);
    p.set('u', state.units);
    if (state.mode === 'width') p.set('i', round(state.current, 6));
    else p.set('w', round(state.widthMm, 6));
    p.set('cu', state.cu);
    if (state.cu === 'custom') p.set('t', round(state.customUm, 4));
    p.set('dt', round(state.rise, 4));
    p.set('ta', round(state.ambient, 4));
    p.set('l', round(state.lengthMm, 6));
    p.set('lang', lang);
    try { history.replaceState(null, '', '?' + p.toString()); } catch (e) {}
  }

  const round = (x, d) => String(+x.toFixed(d));

  // ---------- Formatting ----------
  function fmt(x, digits) {
    if (!isFinite(x)) return '—';
    if (x === 0) return '0';
    const abs = Math.abs(x);
    let d = digits;
    if (abs >= 100) d = Math.max(0, digits - 2);
    else if (abs >= 10) d = Math.max(0, digits - 1);
    return x.toLocaleString(lang === 'zh' ? 'zh-TW' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function withPrefix(x, unit) {
    if (!isFinite(x)) return '—';
    const a = Math.abs(x);
    if (a < 1e-3) return fmt(x * 1e6, 1) + ' µ' + unit;
    if (a < 1) return fmt(x * 1e3, 2) + ' m' + unit;
    return fmt(x, 3) + ' ' + unit;
  }
  const fmtWidthMm = (mm) => fmt(mm, 3) + ' mm';
  const fmtWidthMil = (mil) => fmt(mil, 2) + ' mil';

  // ---------- Icons (lucide) ----------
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
    updateThemeBtn();
    renderMonetization();
  }

  function renderMonetization() {
    const links = CONFIG.affiliates.filter((a) => /^https?:\/\//.test(a.url));
    const box = $('orderLinks');
    box.innerHTML = '';
    links.forEach((a) => {
      const el = document.createElement('a');
      el.className = 'order-link';
      el.href = a.url;
      el.target = '_blank';
      el.rel = 'sponsored noopener';
      const name = document.createElement('strong'); name.textContent = a.name + ' →';
      const note = document.createElement('span'); note.textContent = a.note[lang] || a.note.en;
      el.append(name, note);
      box.appendChild(el);
    });
    $('orderBox').classList.toggle('hidden', links.length === 0);
  }

  function setSeg(segId, value) {
    $(segId).querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-checked', String(b.dataset.value === value));
    });
    placeThumb(segId, true);
  }

  // Sliding thumb. CSS transitions start from the current on-screen position,
  // so a quick second tap redirects the thumb mid-flight instead of jumping.
  function placeThumb(segId, animate) {
    const seg = $(segId);
    let thumb = seg.querySelector('.seg-thumb');
    if (!thumb) {
      thumb = document.createElement('span');
      thumb.className = 'seg-thumb no-anim';
      thumb.setAttribute('aria-hidden', 'true');
      seg.prepend(thumb);
      animate = false; // first placement: appear in place, don't slide in from the edge
    }
    const active = seg.querySelector('button[aria-checked="true"]');
    if (!active || !active.offsetWidth) return;
    thumb.classList.toggle('no-anim', !animate);
    thumb.style.setProperty('--x', active.offsetLeft + 'px');
    thumb.style.setProperty('--w', active.offsetWidth + 'px');
    seg.classList.add('has-thumb');
    if (!animate) { void thumb.offsetWidth; thumb.classList.remove('no-anim'); }
  }
  function placeThumbs(animate) { ['stdSeg', 'modeSeg', 'unitSeg'].forEach((id) => placeThumb(id, animate)); }

  function syncInputs() {
    const imp = state.units === 'imperial';
    setSeg('stdSeg', state.std);
    setSeg('modeSeg', state.mode);
    setSeg('unitSeg', state.units);
    $('fieldCurrent').classList.toggle('hidden', state.mode !== 'width');
    $('fieldWidth').classList.toggle('hidden', state.mode !== 'current');
    $('fieldCustomCu').classList.toggle('hidden', state.cu !== 'custom');
    $('widthUnit').textContent = imp ? 'mil' : 'mm';
    $('lengthUnit').textContent = imp ? 'in' : 'mm';
    $('cuUnit').textContent = imp ? 'mil' : 'µm';

    $('current').value = state.current;
    $('width').value = round(imp ? state.widthMm / MM_PER_MIL : state.widthMm, imp ? 3 : 4);
    $('copper').value = state.cu;
    $('customCu').value = round(imp ? state.customUm / UM_PER_MIL : state.customUm, imp ? 3 : 2);
    $('rise').value = state.rise;
    $('ambient').value = state.ambient;
    $('length').value = round(imp ? state.lengthMm / MM_PER_IN : state.lengthMm, imp ? 4 : 3);

    // Show µm/mil next to each oz preset
    $('copper').querySelectorAll('option').forEach((o) => {
      if (o.value === 'custom') return;
      const um = parseFloat(o.value) * UM_PER_OZ;
      o.textContent = o.value + ' oz (' + (imp ? round(um / UM_PER_MIL, 2) + ' mil' : round(um, 1) + ' µm') + ')';
    });
  }

  function readInputs() {
    const imp = state.units === 'imperial';
    const v = (id) => parseFloat($(id).value);
    state.current = v('current');
    const w = v('width');
    state.widthMm = imp ? w * MM_PER_MIL : w;
    state.cu = $('copper').value;
    const c = v('customCu');
    state.customUm = imp ? c * UM_PER_MIL : c;
    state.rise = v('rise');
    state.ambient = v('ambient');
    const l = v('length');
    state.lengthMm = imp ? l * MM_PER_IN : l;
  }

  function valid(s) {
    const pos = (x) => isFinite(x) && x > 0;
    return (s.mode === 'width' ? pos(s.current) : pos(s.widthMm)) &&
      pos(thicknessUm(s)) && pos(s.rise) && pos(s.lengthMm) && isFinite(s.ambient);
  }

  function markInvalid() {
    const bad = (x) => !(isFinite(x) && x > 0);
    const checks = {
      current: state.mode === 'width' && bad(state.current),
      width: state.mode === 'current' && bad(state.widthMm),
      customCu: state.cu === 'custom' && bad(state.customUm),
      rise: bad(state.rise),
      ambient: !isFinite(state.ambient),
      length: bad(state.lengthMm)
    };
    Object.keys(checks).forEach((id) => {
      const input = $(id);
      input.setAttribute('aria-invalid', String(checks[id]));
      input.closest('.input-unit').classList.toggle('invalid', checks[id]);
    });
  }

  // Cross-section of each trace, like a fab drawing. Widths share one scale across
  // both cards, so the inner trace visibly needs ~2.6x the copper of the outer one.
  // Outer: copper sits on top of the FR-4 with air above. Inner: buried in FR-4.
  function drawSections(results, imp) {
    const VB_W = 320, MAX_W = 220, CX = VB_W / 2;
    const cards = { external: $('resExternal'), internal: $('resInternal') };
    if (!results) {
      Object.values(cards).forEach((c) => { c.querySelector('.xsec').innerHTML = ''; });
      return;
    }
    const maxMm = Math.max(results.external.widthMm, results.internal.widthMm);
    const pxPerMm = MAX_W / maxMm;
    const tMm = thicknessUm(state) / 1000;
    // Thickness on the same scale, but never thinner than 3 units so it stays visible
    const th = Math.min(Math.max(tMm * pxPerMm, 3), 14);

    ['external', 'internal'].forEach((layer) => {
      const r = results[layer];
      const w = Math.max(r.widthMm * pxPerMm, 2);
      const x0 = CX - w / 2, x1 = CX + w / 2;
      const gid = 'cu-' + layer;
      const label = imp ? fmtWidthMil(r.widthMil) : fmtWidthMm(r.widthMm);
      let sub, cuY;
      if (layer === 'external') {
        const top = 60;                       // board surface
        cuY = top - th;                       // copper sits on top
        sub = '<rect class="sub" x="0" y="' + top + '" width="' + VB_W + '" height="28"/>' +
              '<line class="sub-edge" x1="0" y1="' + (top + .5) + '" x2="' + VB_W + '" y2="' + (top + .5) + '"/>';
      } else {
        const top = 36;                       // FR-4 above and below the copper
        cuY = 62 - th / 2;
        sub = '<rect class="sub" x="0" y="' + top + '" width="' + VB_W + '" height="' + (88 - top) + '"/>' +
              '<line class="sub-edge" x1="0" y1="' + (top + .5) + '" x2="' + VB_W + '" y2="' + (top + .5) + '"/>';
      }
      const dimY = 24;
      const tick = (x) => '<line class="dimline" x1="' + x + '" y1="' + (dimY - 4) + '" x2="' + x + '" y2="' + (dimY + 4) + '"/>';
      const svg =
        '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" class="cu-hi"/><stop offset="1" class="cu-lo"/></linearGradient></defs>' +
        sub +
        '<rect x="' + x0.toFixed(2) + '" y="' + cuY.toFixed(2) + '" width="' + w.toFixed(2) + '" height="' + th.toFixed(2) + '" rx="0.75" fill="url(#' + gid + ')"/>' +
        // extension lines from the trace edges up to the dimension line
        '<line class="ext" x1="' + x0.toFixed(2) + '" y1="' + (dimY + 4) + '" x2="' + x0.toFixed(2) + '" y2="' + (cuY - 2).toFixed(2) + '"/>' +
        '<line class="ext" x1="' + x1.toFixed(2) + '" y1="' + (dimY + 4) + '" x2="' + x1.toFixed(2) + '" y2="' + (cuY - 2).toFixed(2) + '"/>' +
        '<line class="dimline" x1="' + x0.toFixed(2) + '" y1="' + dimY + '" x2="' + x1.toFixed(2) + '" y2="' + dimY + '"/>' +
        tick(x0.toFixed(2)) + tick(x1.toFixed(2)) +
        '<text x="' + CX + '" y="' + (dimY - 8) + '" text-anchor="middle">' + label + '</text>';
      const el = cards[layer].querySelector('.xsec');
      el.innerHTML = svg;   // decorative: the same numbers are in the text next to it
    });
  }

  function render() {
    const imp = state.units === 'imperial';
    const ok = valid(state);
    const warnings = [];
    const results = {};

    ['external', 'internal'].forEach((layer) => {
      const card = $(layer === 'external' ? 'resExternal' : 'resInternal');
      const r = ok ? solveLayer(state, layer) : null;
      results[layer] = r;
      const tag = card.querySelector('.tag');
      if (state.std === '2221') tag.textContent = 'k = ' + K[layer];
      else tag.textContent = 'K = ' + baCoefficients(layer, thicknessUm(state) / UM_PER_MIL).K;
      const label = card.querySelector('.primary-label');
      const value = card.querySelector('.primary-value');
      const altDd = card.querySelector('dd[data-k="alt"]');
      const altDt = altDd.previousElementSibling;

      if (state.mode === 'width') {
        label.textContent = t('reqWidth');
        value.textContent = r ? (imp ? fmtWidthMil(r.widthMil) : fmtWidthMm(r.widthMm)) : '—';
        altDt.textContent = imp ? t('widthInMm') : t('widthInMil');
        altDd.textContent = r ? (imp ? fmtWidthMm(r.widthMm) : fmtWidthMil(r.widthMil)) : '—';
      } else {
        label.textContent = t('maxCurrent');
        value.textContent = r ? fmt(r.I, 2) + ' A' : '—';
        altDt.textContent = t('area');
        altDd.textContent = r ? (imp ? fmt(r.areaMil2, 1) + ' mil²' : fmt(r.areaMil2 * MM_PER_MIL * MM_PER_MIL, 4) + ' mm²') : '—';
      }
      card.querySelector('dd[data-k="r"]').textContent = r ? withPrefix(r.R, 'Ω') : '—';
      card.querySelector('dd[data-k="v"]').textContent = r ? withPrefix(r.V, 'V') : '—';
      card.querySelector('dd[data-k="p"]').textContent = r ? withPrefix(r.P, 'W') : '—';
    });

    drawSections(ok ? results : null, imp);

    markInvalid();
    if (!ok) warnings.push(t('wInvalid'));
    else {
      const maxI = Math.max(results.external.I, results.internal.I);
      const maxW = Math.max(results.external.widthMil, results.internal.widthMil);
      const tu = thicknessUm(state);
      if (state.std === '2221') {
        if ((state.mode === 'width' ? state.current : maxI) > 35) warnings.push(t('wCurrent'));
        if (maxW > 400) warnings.push(t('wWidth'));
        if (state.rise < 10 || state.rise > 100) warnings.push(t('wRise'));
        if (tu < 17.4 || tu > 105.1) warnings.push(t('wCu'));
      } else if (tu < 17.4 || tu > 105.1) {
        warnings.push(t('wCu2152'));
      }
    }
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
    if (next === 'system') { delete document.documentElement.dataset.theme; store.set('tc-theme', 'system'); }
    else { document.documentElement.dataset.theme = next; store.set('tc-theme', next); }
    updateThemeBtn();
  }

  // ---------- Toast ----------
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
    placeThumbs(false);
    window.addEventListener('resize', () => placeThumbs(false));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => placeThumbs(false));

    // Scroll edge: show the header divider only when content is underneath it
    const header = document.querySelector('.site-header');
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 4);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    document.querySelectorAll('.inputs input, .inputs select').forEach((el) => {
      el.addEventListener('input', () => {
        readInputs();
        if (el.id === 'copper') syncInputs();
        render();
      });
    });

    $('modeSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      readInputs();
      // Carry over the computed outer-layer value so switching modes stays consistent
      if (valid(state)) {
        const r = solveLayer(state, 'external');
        if (b.dataset.value === 'current' && state.mode === 'width') state.widthMm = +r.widthMm.toFixed(4);
        if (b.dataset.value === 'width' && state.mode === 'current') state.current = +r.I.toFixed(3);
      }
      state.mode = b.dataset.value;
      syncInputs(); render();
    });

    $('stdSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      readInputs();
      state.std = b.dataset.value;
      syncInputs(); render();
    });

    $('unitSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      readInputs();
      state.units = b.dataset.value;
      syncInputs(); render();
    });

    $('langBtn').addEventListener('click', () => {
      lang = lang === 'en' ? 'zh' : 'en';
      store.set('tc-lang', lang);
      applyI18n(); syncInputs(); render();
      placeThumbs(false); // labels changed width; re-measure without sliding
    });

    $('themeBtn').addEventListener('click', cycleTheme);

    $('resetBtn').addEventListener('click', () => {
      state = Object.assign({}, DEFAULTS, { units: state.units, std: state.std });
      syncInputs(); render();
    });

    let shareTimer;
    $('shareBtn').addEventListener('click', () => {
      writeUrl();
      const url = location.href;
      const btn = $('shareBtn');
      const done = () => {
        btn.textContent = t('copied');
        btn.classList.add('done');
        clearTimeout(shareTimer);
        shareTimer = setTimeout(() => { btn.textContent = t('share'); btn.classList.remove('done'); }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, () => toast(t('copyFail')));
      } else {
        toast(t('copyFail'));
      }
    });
  }

  // Expose the math for testing in Node without touching the DOM
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { areaFromCurrent, currentFromArea, ba2152Width, ba2152Current, baCoefficients, resistance, solveLayer, DEFAULTS };
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();
