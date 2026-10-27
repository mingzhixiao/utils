// coord-tool.js — 坐标系转换工具：GCJ-02 (火星) / WGS-84 (地球) / BD-09 (百度) 单点与批量互转
// 经典脚本模式，与项目中其他工具一致。

(function () {
  'use strict';

  /* =========================================================
   *  一、核心算法 (常数与椭球参数)
   * ========================================================= */

  const PI    = Math.PI;
  const AXIS  = 6378245.0;                 // 克拉索夫斯基椭球长半轴
  const EE    = 0.00669342162296594323;    // 第一偏心率平方
  const X_PI  = PI * 3000.0 / 180.0;       // BD-09 专用常数

  /** 是否在中国境外（境外不做 GCJ-02 偏移） */
  function outOfChina(lng, lat) {
    return lng < 73.66 || lng > 135.05 || lat < 3.86 || lat > 53.55;
  }

  function transformLat(x, y) {
    let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y
            + 0.2 * Math.sqrt(Math.abs(x));
    ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0;
    ret += (20.0 * Math.sin(y * PI) + 40.0 * Math.sin(y / 3.0 * PI)) * 2.0 / 3.0;
    ret += (160.0 * Math.sin(y / 12.0 * PI) + 320 * Math.sin(y * PI / 30.0)) * 2.0 / 3.0;
    return ret;
  }

  function transformLng(x, y) {
    let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y
            + 0.1 * Math.sqrt(Math.abs(x));
    ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0;
    ret += (20.0 * Math.sin(x * PI) + 40.0 * Math.sin(x / 3.0 * PI)) * 2.0 / 3.0;
    ret += (150.0 * Math.sin(x / 12.0 * PI) + 300.0 * Math.sin(x / 30.0 * PI)) * 2.0 / 3.0;
    return ret;
  }

  /** WGS-84 → GCJ-02（正向偏移） */
  function wgs84ToGcj02(lng, lat) {
    if (outOfChina(lng, lat)) return [lng, lat];

    let dLat = transformLat(lng - 105.0, lat - 35.0);
    let dLng = transformLng(lng - 105.0, lat - 35.0);

    const radLat = lat / 180.0 * PI;
    let magic = Math.sin(radLat);
    magic = 1 - EE * magic * magic;
    const sqrtMagic = Math.sqrt(magic);

    dLat = (dLat * 180.0) / ((AXIS * (1 - EE)) / (magic * sqrtMagic) * PI);
    dLng = (dLng * 180.0) / (AXIS / sqrtMagic * Math.cos(radLat) * PI);

    return [lng + dLng, lat + dLat];
  }

  /** GCJ-02 → WGS-84（高精度迭代反解，误差 < 1e-10 度） */
  function gcj02ToWgs84(lng, lat) {
    if (outOfChina(lng, lat)) return [lng, lat];

    let wLng = lng, wLat = lat;
    for (let i = 0; i < 25; i++) {
      const g = wgs84ToGcj02(wLng, wLat);
      const dLng = g[0] - lng;
      const dLat = g[1] - lat;
      if (Math.abs(dLng) < 1e-11 && Math.abs(dLat) < 1e-11) break;
      wLng -= dLng;
      wLat -= dLat;
    }
    return [wLng, wLat];
  }

  /** GCJ-02 → BD-09 */
  function gcj02ToBd09(lng, lat) {
    const z = Math.sqrt(lng * lng + lat * lat) + 0.00002 * Math.sin(lat * X_PI);
    const theta = Math.atan2(lat, lng) + 0.000003 * Math.cos(lng * X_PI);
    return [z * Math.cos(theta) + 0.0065, z * Math.sin(theta) + 0.006];
  }

  /** BD-09 → GCJ-02 */
  function bd09ToGcj02(lng, lat) {
    const x = lng - 0.0065, y = lat - 0.006;
    const z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * X_PI);
    const theta = Math.atan2(y, x) - 0.000003 * Math.cos(x * X_PI);
    return [z * Math.cos(theta), z * Math.sin(theta)];
  }

  /* ---------- 统一入口 ---------- */

  function toWgs84(lng, lat, from) {
    if (from === 'wgs84') return [lng, lat];
    if (from === 'gcj02') return gcj02ToWgs84(lng, lat);
    const g = bd09ToGcj02(lng, lat);
    return gcj02ToWgs84(g[0], g[1]);
  }

  function fromWgs84(lng, lat, to) {
    if (to === 'wgs84') return [lng, lat];
    const g = wgs84ToGcj02(lng, lat);
    if (to === 'gcj02') return g;
    return gcj02ToBd09(g[0], g[1]);
  }

  function convertCoord(lng, lat, from, to) {
    if (from === to) return [lng, lat];
    const w = toWgs84(lng, lat, from);
    return fromWgs84(w[0], w[1], to);
  }

  /** 两点球面距离（米） */
  function haversine(p1, p2) {
    const R = 6371008.8;
    const rad = PI / 180;
    const dLat = (p2[1] - p1[1]) * rad;
    const dLng = (p2[0] - p1[0]) * rad;
    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(p1[1] * rad) * Math.cos(p2[1] * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  /* =========================================================
   *  二、UI 配置与交互实现
   * ========================================================= */

  const SYS_INFO = {
    wgs84: { label: 'WGS-84', desc: 'GPS 国际坐标 / OSM / 天地图' },
    gcj02: { label: 'GCJ-02', desc: '国测局火星坐标 / 高德 / 腾讯' },
    bd09:  { label: 'BD-09',  desc: '百度坐标' }
  };
  const SYS_ORDER = ['wgs84', 'gcj02', 'bd09'];

  let currentSourceSys = 'wgs84';

  function renderSingleCoord() {
    const lngInput = document.getElementById('coordSingleLng');
    const latInput = document.getElementById('coordSingleLat');
    const resultsEl = document.getElementById('coordSingleResults');
    const offsetEl = document.getElementById('coordOffsetNotice');
    if (!lngInput || !latInput || !resultsEl) return;

    const rawLng = lngInput.value.trim();
    const rawLat = latInput.value.trim();

    if (!rawLng && !rawLat) {
      resultsEl.innerHTML = '<div class="coord-empty-state">请输入经纬度后自动实时计算</div>';
      if (offsetEl) offsetEl.textContent = '等待输入坐标...';
      return;
    }
    if (!rawLng || !rawLat) {
      resultsEl.innerHTML = '<div class="coord-empty-state">请同时填写经度与纬度</div>';
      if (offsetEl) offsetEl.textContent = '请完整输入经度与纬度';
      return;
    }

    const lng = Number(rawLng);
    const lat = Number(rawLat);

    if (!Number.isFinite(lng) || !Number.isFinite(lat) ||
        Math.abs(lng) > 180 || Math.abs(lat) > 90) {
      resultsEl.innerHTML = '<div class="coord-empty-state coord-error-state">经纬度格式有误（经度范围 ±180°，纬度范围 ±90°）</div>';
      if (offsetEl) offsetEl.textContent = '坐标超出有效范围';
      return;
    }

    // 计算三套坐标
    const coords = {};
    coords[currentSourceSys] = [lng, lat];
    const wgs = toWgs84(lng, lat, currentSourceSys);
    coords.wgs84 = wgs;
    if (currentSourceSys !== 'gcj02') coords.gcj02 = fromWgs84(wgs[0], wgs[1], 'gcj02');
    if (currentSourceSys !== 'bd09')  coords.bd09  = fromWgs84(wgs[0], wgs[1], 'bd09');

    const [mLng, mLat] = coords.wgs84;

    const rows = SYS_ORDER.map((sys) => {
      const [l, a] = coords[sys];
      const isSrc = sys === currentSourceSys;
      const text = `${l.toFixed(6)}, ${a.toFixed(6)}`;
      return `
        <div class="coord-res-card${isSrc ? ' is-source' : ''}">
          <div class="coord-res-meta">
            <div class="coord-res-title-row">
              <strong class="coord-res-sys">${SYS_INFO[sys].label}</strong>
              ${isSrc ? '<span class="coord-tag source-tag">当前输入</span>' : ''}
            </div>
            <span class="coord-res-desc">${SYS_INFO[sys].desc}</span>
          </div>
          <div class="coord-res-values">
            <span class="coord-val-pill"><code>${l.toFixed(6)}</code></span>
            <span class="coord-val-pill"><code>${a.toFixed(6)}</code></span>
          </div>
          <div class="coord-res-actions">
            <button type="button" class="copy-btn mini coord-action-btn" data-copy-val="${text}">复制</button>
            <a class="coord-action-link" target="_blank" rel="noopener"
               title="在 OpenStreetMap 查看此位置"
               href="https://www.openstreetmap.org/?mlat=${mLat.toFixed(6)}&mlon=${mLng.toFixed(6)}#map=17/${mLat.toFixed(6)}/${mLng.toFixed(6)}">
              查看地图
            </a>
          </div>
        </div>`;
    }).join('');

    resultsEl.innerHTML = rows;

    if (offsetEl) {
      if (outOfChina(lng, lat)) {
        offsetEl.innerHTML = '该坐标位于中国境外，不施加 GCJ-02 火星偏移，WGS-84 与 GCJ-02 保持完全一致。';
      } else {
        const offset = haversine(coords.wgs84, coords.gcj02);
        offsetEl.innerHTML = `火星坐标 (GCJ-02) 相对原始地球坐标 (WGS-84) 偏移量约为 <strong>${offset.toFixed(2)} 米</strong>。`;
      }
    }
  }

  function parsePasteText(text) {
    if (!text) return null;
    const parts = String(text).trim().split(/[,;，；\s]+/).filter(Boolean);
    if (parts.length >= 2) {
      const p0 = parseFloat(parts[0]);
      const p1 = parseFloat(parts[1]);
      if (Number.isFinite(p0) && Number.isFinite(p1)) {
        return [parts[0], parts[1]];
      }
    }
    return null;
  }

  /* ---------------- 批量转换 ---------------- */

  function runBatchConvert() {
    const batchInput = document.getElementById('coordBatchInput');
    const batchOutput = document.getElementById('coordBatchOutput');
    const batchFrom = document.getElementById('coordBatchFrom');
    const batchTo = document.getElementById('coordBatchTo');
    const batchOrder = document.getElementById('coordBatchOrder');

    if (!batchInput || !batchOutput || !batchFrom || !batchTo || !batchOrder) return;

    const fromSys = batchFrom.value;
    const toSys = batchTo.value;
    const order = batchOrder.value;

    const raw = batchInput.value.trim();
    if (!raw) {
      batchOutput.innerHTML = '<div class="coord-empty-state">请先在上方粘贴需要转换的经纬度数据</div>';
      showToast('请输入要转换的坐标数据', true);
      return;
    }

    const lines = batchInput.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (!lines.length) {
      batchOutput.innerHTML = '<div class="coord-empty-state">没有解析到有效行</div>';
      return;
    }

    const outputs = [];
    let errCount = 0;

    const rowsHtml = lines.map((line, idx) => {
      const nums = line.match(/-?\d+(?:\.\d+)?/g);
      if (!nums || nums.length < 2) {
        errCount++;
        return `
          <tr class="coord-row-err">
            <td class="coord-td-idx">${idx + 1}</td>
            <td class="coord-td-mono">${escapeHtml(line)}</td>
            <td colspan="2" class="coord-td-err">无法识别经纬度数字</td>
          </tr>`;
      }

      let lng = parseFloat(nums[0]);
      let lat = parseFloat(nums[1]);
      if (order === 'latlng') {
        const tmp = lng;
        lng = lat;
        lat = tmp;
      }

      if (!Number.isFinite(lng) || !Number.isFinite(lat) ||
          Math.abs(lng) > 180 || Math.abs(lat) > 90) {
        errCount++;
        return `
          <tr class="coord-row-err">
            <td class="coord-td-idx">${idx + 1}</td>
            <td class="coord-td-mono">${escapeHtml(line)}</td>
            <td colspan="2" class="coord-td-err">坐标超出合法范围</td>
          </tr>`;
      }

      const res = convertCoord(lng, lat, fromSys, toSys);
      const resText = `${res[0].toFixed(6)}, ${res[1].toFixed(6)}`;
      outputs.push(resText);

      return `
        <tr>
          <td class="coord-td-idx">${idx + 1}</td>
          <td class="coord-td-mono">${escapeHtml(line)}</td>
          <td class="coord-td-mono coord-td-res">${resText}</td>
          <td class="coord-td-action">
            <button type="button" class="copy-btn mini" data-copy-val="${resText}">复制</button>
          </td>
        </tr>`;
    }).join('');

    const targetLabel = SYS_INFO[toSys]?.label || toSys;
    const summaryText = `共 ${lines.length} 行，转换成功 ${outputs.length} 条${errCount > 0 ? `，失败 ${errCount} 条` : ''}`;

    batchOutput.innerHTML = `
      <div class="coord-batch-header">
        <span class="coord-batch-stat">${summaryText}</span>
        <button type="button" id="coordCopyAllBatchBtn" class="copy-btn">复制全部输出结果</button>
      </div>
      <div class="coord-table-scroll">
        <table class="coord-table">
          <thead>
            <tr>
              <th style="width: 50px">#</th>
              <th>原始输入</th>
              <th>输出 (${targetLabel})</th>
              <th style="width: 80px">操作</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>`;

    const copyAllBtn = document.getElementById('coordCopyAllBatchBtn');
    if (copyAllBtn) {
      copyAllBtn.addEventListener('click', async () => {
        if (!outputs.length) {
          showToast('没有可复制的转换结果', true);
          return;
        }
        await copyText(outputs.join('\n'));
        showToast(`已复制 ${outputs.length} 条结果`);
        copyAllBtn.classList.add('copied');
        copyAllBtn.textContent = '已复制全部';
        setTimeout(() => {
          copyAllBtn.classList.remove('copied');
          copyAllBtn.textContent = '复制全部输出结果';
        }, 1500);
      });
    }

    showToast(`批量转换完成（成功 ${outputs.length} 条）`);
  }

  /* =========================================================
   *  三、注册与初始化
   * ========================================================= */

  function bindCoordActions() {
    const lngInput = document.getElementById('coordSingleLng');
    const latInput = document.getElementById('coordSingleLat');
    const singleResults = document.getElementById('coordSingleResults');
    const batchOutput = document.getElementById('coordBatchOutput');

    // 1. 单点源坐标系切换
    document.querySelectorAll('[data-coord-sys]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-coord-sys]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentSourceSys = btn.dataset.coordSys;
        const hint = document.getElementById('coordCurrentSysHint');
        if (hint) hint.textContent = SYS_INFO[currentSourceSys]?.label || currentSourceSys;
        renderSingleCoord();
      });
    });

    // 2. 单点输入监听
    if (lngInput && latInput) {
      [lngInput, latInput].forEach(inp => {
        inp.addEventListener('input', () => {
          // 若在经度输入框中输入了带分隔符的完整经纬度，自动拆分
          if (inp === lngInput) {
            const parsed = parsePasteText(lngInput.value);
            if (parsed) {
              lngInput.value = parsed[0];
              latInput.value = parsed[1];
            }
          }
          renderSingleCoord();
        });
      });

      // 粘贴智能拆分
      lngInput.addEventListener('paste', (e) => {
        const text = (e.clipboardData || window.clipboardData)?.getData('text');
        const parsed = parsePasteText(text);
        if (parsed) {
          e.preventDefault();
          lngInput.value = parsed[0];
          latInput.value = parsed[1];
          renderSingleCoord();
          showToast('已自动识别并拆分经纬度');
        }
      });
    }

    // 3. 复制按钮委托（支持单点结果和批量表格中的复制）
    const handleCopyClick = async (e) => {
      const btn = e.target.closest('[data-copy-val]');
      if (!btn) return;
      const val = btn.dataset.copyVal;
      if (!val) return;
      try {
        await copyText(val);
        showToast('已复制: ' + val);
        const originalText = btn.textContent;
        btn.classList.add('copied');
        btn.textContent = '已复制';
        setTimeout(() => {
          btn.classList.remove('copied');
          btn.textContent = originalText;
        }, 1200);
      } catch (err) {
        showToast('复制失败: ' + err.message, true);
      }
    };

    if (singleResults) singleResults.addEventListener('click', handleCopyClick);
    if (batchOutput) batchOutput.addEventListener('click', handleCopyClick);

    // 4. 操作按钮集
    const actions = {
      // 快捷填入典型城市
      fillCoordBeijing: () => {
        if (lngInput && latInput) {
          lngInput.value = '116.391200';
          latInput.value = '39.907300';
          renderSingleCoord();
          showToast('已填入：北京天安门');
        }
      },
      fillCoordShanghai: () => {
        if (lngInput && latInput) {
          lngInput.value = '121.473701';
          latInput.value = '31.230416';
          renderSingleCoord();
          showToast('已填入：上海人民广场');
        }
      },
      fillCoordGuangzhou: () => {
        if (lngInput && latInput) {
          lngInput.value = '113.324520';
          latInput.value = '23.106470';
          renderSingleCoord();
          showToast('已填入：广州塔');
        }
      },
      fillCoordShenzhen: () => {
        if (lngInput && latInput) {
          lngInput.value = '114.057868';
          latInput.value = '22.543099';
          renderSingleCoord();
          showToast('已填入：深圳市民中心');
        }
      },
      swapCoordLatLng: () => {
        if (lngInput && latInput) {
          const t = lngInput.value;
          lngInput.value = latInput.value;
          latInput.value = t;
          renderSingleCoord();
          showToast('已交换经纬度');
        }
      },
      clearSingleCoord: () => {
        if (lngInput && latInput) {
          lngInput.value = '';
          latInput.value = '';
          renderSingleCoord();
        }
      },

      // 批量转换操作
      runBatchCoord: () => {
        runBatchConvert();
      },
      fillBatchCoordSample: () => {
        const batchInput = document.getElementById('coordBatchInput');
        if (batchInput) {
          batchInput.value = [
            '116.391200, 39.907300',
            '121.473701, 31.230416',
            '113.324520, 23.106470',
            '114.057868, 22.543099',
            '104.065735, 30.659462'
          ].join('\n');
          showToast('已填入示例数据');
        }
      },
      clearBatchCoord: () => {
        const batchInput = document.getElementById('coordBatchInput');
        const out = document.getElementById('coordBatchOutput');
        if (batchInput) batchInput.value = '';
        if (out) out.innerHTML = '';
        showToast('已清空批量数据');
      }
    };

    bindActions(actions);

    // 初始渲染单点转换
    renderSingleCoord();
  }

  // 暴露给全局与 core.js
  window.bindCoordActions = bindCoordActions;
  window.CoordConv = {
    wgs84ToGcj02,
    gcj02ToWgs84,
    gcj02ToBd09,
    bd09ToGcj02,
    convertCoord,
    toWgs84,
    fromWgs84,
    outOfChina,
    haversine
  };

})();
