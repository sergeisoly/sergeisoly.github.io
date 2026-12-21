(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MINUS = '\u2212';

  const root = document.getElementById('explorer');
  const svg = document.getElementById('traj-svg');
  const slider = document.getElementById('h-slider');
  const sliderRow = document.getElementById('slider-row');
  const hValEl = document.getElementById('h-val');
  const driftEl = document.getElementById('drift-readout');
  const modeBtns = Array.from(root.querySelectorAll('.mode-btn'));
  const roundBtns = Array.from(root.querySelectorAll('.round-btn'));
  const snapBtn = document.getElementById('snap-threshold');

  const COLORS = {
    A: '#12665c',
    B: '#b35224',
    C: '#58758a',
    D: '#8b7c69'
  };

  let state = {
    mode: 'four', // 'four' | 'three'
    h: 0,         // 0.00 .. 0.30
    round: 2      // 0 .. 4
  };

  function r4(x) {
    return Math.round(x * 10000) / 10000;
  }

  function fmtSigned(x, digits = 2) {
    const rounded = Number(x.toFixed(digits));
    if (Math.abs(rounded) < 1e-9) return (0).toFixed(digits);
    const body = Math.abs(rounded).toFixed(digits);
    return (rounded < 0 ? MINUS : '+') + body;
  }

  function fmtAxis(x) {
    if (x === 0) return '0';
    return (x < 0 ? MINUS : '+') + Math.abs(x);
  }

  function fmtPct(p) {
    if (p < 0.05 && p > 0) return '<0.1%';
    return p.toFixed(1) + '%';
  }

  function fmtPctCompact(p) {
    if (p < 10) return p.toFixed(1) + '%';
    return Math.round(p) + '%';
  }

  function getTrajectory(mode, h) {
    const out = [];
    if (mode === 'three') {
      for (let r = 0; r <= 4; r++) {
        out.push({
          r,
          event: r === 0 ? 'Start' : 'B beats C',
          scores: {
            A: r4(-0.4 * r),
            B: r4(0.5 * r),
            C: r4(-0.5 * r),
            D: null
          }
        });
      }
      return out;
    }

    let A = 0, B = 0, C = 0, D = 0;
    out.push({ r: 0, event: 'Start', scores: { A, B, C, D } });
    for (let r = 1; r <= 4; r++) {
      if (r % 2 === 1) {
        A += -0.4; B += 0.5; C += -0.5 - h; D += -h;
        out.push({ r, event: 'B beats C', scores: { A: r4(A), B: r4(B), C: r4(C), D: r4(D) } });
      } else {
        A += 0.1; B += 1.0; C += 0.5 - h; D += -h;
        out.push({ r, event: 'B beats D', scores: { A: r4(A), B: r4(B), C: r4(C), D: r4(D) } });
      }
    }
    return out;
  }

  function softmax(scores, mode) {
    const keys = mode === 'three' ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
    const exps = {};
    let sum = 0;
    for (const k of keys) {
      exps[k] = Math.exp(scores[k]);
      sum += exps[k];
    }
    const probs = {};
    for (const k of keys) probs[k] = (100 * exps[k]) / sum;
    return { probs, exps };
  }

  function nonBShareAtRound(mode, h, r) {
    if (mode === 'three') {
      // r wins of B over C: theta_A - theta_C = +0.1 * r
      return 100 / (1 + Math.exp(-0.1 * r));
    }
    // For even round r = 2k: theta_A - theta_C = theta_A - theta_D = (2h - 0.3) * k
    const k = r / 2;
    return 100 / (1 + 2 * Math.exp((0.3 - 2 * h) * k));
  }

  function el(tag, attrs = {}, text = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    if (text !== null) node.textContent = text;
    return node;
  }

  // Geometry of trajectory SVG (viewBox 0 0 500 238)
  const PAD_LEFT = 42;
  const PAD_TOP = 20;
  const PLOT_H = 206;
  const Y_MAX = 3.2;
  const Y_MIN = -2.2;
  const X_START = 56;
  const X_STEP = 88; // 56, 144, 232, 320, 408 -> right label column 418..500

  function xOf(r) { return X_START + r * X_STEP; }
  function yOf(val) { return PAD_TOP + ((Y_MAX - val) / (Y_MAX - Y_MIN)) * PLOT_H; }

  function renderChart(traj) {
    svg.innerHTML = '';

    // 1. Horizontal gridlines & y-axis labels
    const yTicks = [3, 2, 1, 0, -1, -2];
    const gridG = el('g');
    for (const t of yTicks) {
      const y = yOf(t);
      gridG.appendChild(el('line', {
        x1: PAD_LEFT,
        y1: y,
        x2: xOf(4) + 6,
        y2: y,
        stroke: t === 0 ? '#bdb8aa' : '#e6e3da',
        'stroke-width': t === 0 ? 1.25 : 1,
        'stroke-dasharray': t === 0 ? '4 3' : ''
      }));
      gridG.appendChild(el('text', {
        x: PAD_LEFT - 7,
        y: y + 4,
        'text-anchor': 'end',
        'font-size': 11.5,
        fill: t === 0 ? '#1c292e' : '#7b868a',
        'font-weight': t === 0 ? 600 : 400
      }, fmtAxis(t)));
    }
    // Y-axis caption
    gridG.appendChild(el('text', {
      x: PAD_LEFT - 7,
      y: 11,
      'text-anchor': 'end',
      'font-size': 10.5,
      fill: '#7b868a'
    }, 'Score'));
    svg.appendChild(gridG);

    // 2. Selected round vertical column highlight
    const selX = xOf(state.round);
    svg.appendChild(el('line', {
      x1: selX,
      y1: PAD_TOP - 4,
      x2: selX,
      y2: PAD_TOP + PLOT_H + 6,
      stroke: '#1c292e',
      'stroke-width': 1.2,
      'stroke-opacity': 0.28
    }));

    // 3. Shaded drift wedge between A and the C–D average (or A and C in 3-method mode)
    const wedgeTop = [];
    const wedgeBot = [];
    let isDanger = false;
    for (const pt of traj) {
      const rx = xOf(pt.r);
      const yA = yOf(pt.scores.A);
      const refScore = state.mode === 'three'
        ? pt.scores.C
        : (pt.scores.C + pt.scores.D) / 2;
      const yRef = yOf(refScore);
      wedgeTop.push(`${rx.toFixed(1)},${yA.toFixed(1)}`);
      wedgeBot.unshift(`${rx.toFixed(1)},${yRef.toFixed(1)}`);
      if (pt.r === 4) {
        isDanger = pt.scores.A < refScore - 1e-6;
      }
    }
    const diffAt4 = state.mode === 'three'
      ? Math.abs(traj[4].scores.A - traj[4].scores.C)
      : Math.abs(traj[4].scores.A - (traj[4].scores.C + traj[4].scores.D) / 2);

    if (diffAt4 > 1e-4) {
      svg.appendChild(el('polygon', {
        points: wedgeTop.concat(wedgeBot).join(' '),
        fill: isDanger ? '#b35224' : '#12665c',
        'fill-opacity': 0.11
      }));
    }

    // 4. Ghost baseline for C & D at h = 0 when user turns on h > 0 in 4-method mode
    if (state.mode === 'four' && state.h > 0.001) {
      const base = getTrajectory('four', 0);
      const ghostD = base.map(p => `${xOf(p.r).toFixed(1)},${yOf(p.scores.D).toFixed(1)}`).join(' ');
      const ghostC = base.map(p => `${xOf(p.r).toFixed(1)},${yOf(p.scores.C).toFixed(1)}`).join(' ');
      svg.appendChild(el('polyline', {
        points: ghostC, fill: 'none', stroke: '#58758a', 'stroke-width': 1, 'stroke-opacity': 0.24, 'stroke-dasharray': '3 3'
      }));
      svg.appendChild(el('polyline', {
        points: ghostD, fill: 'none', stroke: '#8b7c69', 'stroke-width': 1, 'stroke-opacity': 0.24, 'stroke-dasharray': '2 3'
      }));
    }

    // 5. Method paths
    const series = state.mode === 'three'
      ? [
          { key: 'C', width: 1.8, dash: '5 3' },
          { key: 'B', width: 2.0, dash: '' },
          { key: 'A', width: 2.6, dash: '' }
        ]
      : [
          { key: 'D', width: 1.8, dash: '2 3' },
          { key: 'C', width: 1.8, dash: '5 3' },
          { key: 'B', width: 2.0, dash: '' },
          { key: 'A', width: 2.6, dash: '' }
        ];

    for (const s of series) {
      const pts = traj.map(p => `${xOf(p.r).toFixed(1)},${yOf(p.scores[s.key]).toFixed(1)}`).join(' ');
      svg.appendChild(el('polyline', {
        points: pts,
        fill: 'none',
        stroke: COLORS[s.key],
        'stroke-width': s.width,
        'stroke-dasharray': s.dash,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      }));
    }

    // 6. Data dots at each round
    for (const pt of traj) {
      const rx = xOf(pt.r);
      const active = pt.r === state.round;
      for (const s of series) {
        const ry = yOf(pt.scores[s.key]);
        const rad = active ? (s.key === 'A' ? 5.2 : 4.6) : (s.key === 'A' ? 3.4 : 3.0);
        if (active) {
          svg.appendChild(el('circle', {
            cx: rx, cy: ry, r: rad + 2.2,
            fill: '#faf9f5'
          }));
        }
        const isD = s.key === 'D';
        svg.appendChild(el('circle', {
          cx: rx, cy: ry, r: rad,
          fill: isD ? '#faf9f5' : COLORS[s.key],
          stroke: COLORS[s.key],
          'stroke-width': isD ? 2 : 0
        }));
      }
    }

    // 7. Direct right-hand end-labels with overlap resolution
    const end = traj[4].scores;
    let labels = [];
    if (state.mode === 'three') {
      labels = [
        { text: `B  ${fmtSigned(end.B, 1)}`, color: COLORS.B, y: yOf(end.B), bold: true },
        { text: `A  ${fmtSigned(end.A, 1)}`, color: COLORS.A, y: yOf(end.A), bold: true },
        { text: `C  ${fmtSigned(end.C, 1)}`, color: COLORS.C, y: yOf(end.C), bold: false }
      ];
    } else {
      const cdVal = end.C; // at round 4, C and D are always equal (-4h)
      const tiedAll = Math.abs(end.A - cdVal) < 0.005;
      if (tiedAll) {
        labels = [
          { text: `B  ${fmtSigned(end.B, 1)}`, color: COLORS.B, y: yOf(end.B), bold: true },
          { text: `A, C, D  ${fmtSigned(end.A, 1)}`, color: COLORS.A, y: yOf(end.A), bold: true }
        ];
      } else {
        labels = [
          { text: `B  ${fmtSigned(end.B, 1)}`, color: COLORS.B, y: yOf(end.B), bold: true },
          { text: `A  ${fmtSigned(end.A, 1)}`, color: COLORS.A, y: yOf(end.A), bold: true },
          { text: `C, D  ${fmtSigned(cdVal, Number.isInteger(Math.round(100*cdVal)/10) ? 1 : 2)}`, color: COLORS.C, y: yOf(cdVal), bold: false }
        ];
      }
    }

    // Sort top-to-bottom and enforce minimum 16px separation
    labels.sort((a, b) => a.y - b.y);
    for (const l of labels) l.drawY = l.y;
    const MIN_GAP = 16;
    for (let i = 1; i < labels.length; i++) {
      if (labels[i].drawY - labels[i - 1].drawY < MIN_GAP) {
        const mid = (labels[i].drawY + labels[i - 1].drawY) / 2;
        labels[i - 1].drawY = mid - MIN_GAP / 2;
        labels[i].drawY = mid + MIN_GAP / 2;
      }
    }
    // Second forward pass in case 3 labels clustered
    for (let i = 1; i < labels.length; i++) {
      if (labels[i].drawY - labels[i - 1].drawY < MIN_GAP) {
        labels[i].drawY = labels[i - 1].drawY + MIN_GAP;
      }
    }

    const labelX = xOf(4) + 12;
    for (const l of labels) {
      if (Math.abs(l.drawY - l.y) > 2.5) {
        svg.appendChild(el('line', {
          x1: xOf(4) + 5,
          y1: l.y,
          x2: labelX - 3,
          y2: l.drawY,
          stroke: l.color,
          'stroke-width': 0.9,
          'stroke-opacity': 0.5
        }));
      }
      svg.appendChild(el('text', {
        x: labelX,
        y: l.drawY + 4,
        'font-size': 12.2,
        'font-weight': l.bold ? 700 : 600,
        fill: l.color
      }, l.text));
    }

    // The round buttons below the plot already label its columns.
    for (const pt of traj) {
      const rx = xOf(pt.r);
      const hit = el('rect', {
        class: 'traj-hit',
        x: rx - X_STEP / 2,
        y: PAD_TOP - 8,
        width: X_STEP,
        height: PLOT_H + 16
      });
      hit.addEventListener('click', () => {
        state.round = pt.r;
        render();
      });
      svg.appendChild(hit);
    }
  }

  function renderReadouts(traj) {
    const pt = traj[state.round];
    const { probs, exps } = softmax(pt.scores, state.mode);
    svg.setAttribute('aria-label', traj.map(p => 'Round '+p.r+'. '+Object.entries(p.scores).filter(([,v])=>v!==null).map(([key,v])=>key+' '+v).join(', ')).join('. '));
    const isThree = state.mode === 'three';

    // Show/hide row D
    root.querySelectorAll('[data-row-d]').forEach(node => {
      node.classList.toggle('prob-row-hidden', isThree);
    });

    // Update round-strip event labels for 3-method vs 4-method
    root.querySelectorAll('[data-ev-even]').forEach(node => {
      node.textContent = isThree ? 'B beats C' : 'B beats D';
    });

    // Heading
    const heading = document.getElementById('prob-heading');
    heading.textContent = pt.r === 0
      ? 'Next attempt'
      : `Next attempt after round ${pt.r}`;

    // Roles for the selected round
    const roles = { A: 'skipped', B: 'won', C: 'skipped', D: 'skipped' };
    if (pt.r === 0) {
      roles.A = roles.B = roles.C = roles.D = 'start';
    } else if (isThree || pt.r % 2 === 1) {
      roles.C = 'lost';
    } else {
      roles.D = 'lost';
    }

    const startPct = isThree ? 100 / 3 : 25;
    const keys = isThree ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
    for (const k of keys) {
      document.getElementById(`role-${k}`).textContent = `\u00b7 ${roles[k]}`;
      document.getElementById(`bar-${k}`).style.width = probs[k].toFixed(2) + '%';
      document.getElementById(`pct-${k}`).textContent = fmtPct(probs[k]);
      document.getElementById(`tick-${k}`).style.left = startPct.toFixed(2) + '%';
    }

    // Left note: honest, exact odds comparisons
    const probNote = document.getElementById('prob-note');
    if (pt.r === 0) {
      probNote.innerHTML = isThree
        ? 'All three methods start equally likely at <strong>33.3%</strong>.'
        : 'All four methods start equally likely at <strong>25.0%</strong>.';
    } else if (!isThree && pt.r === 1) {
      const ratioAD = Math.round((100 * exps.A) / exps.D);
      const ratioAC = Math.round((100 * exps.A) / exps.C);
      if (Math.abs(state.h - 0.15) < 1e-6) {
        probNote.innerHTML = `A is <strong>${ratioAD}%</strong> as likely as D and <strong>${ratioAC}%</strong> as likely as C because A’s score is halfway between theirs.`;
      } else {
        probNote.innerHTML = `A is now <strong>${ratioAD}%</strong> as likely as D.`;
      }
    } else {
      const ratioBA = exps.B / exps.A;
      const ratioStr = ratioBA >= 10 ? ratioBA.toFixed(0) : ratioBA.toFixed(1);
      if (isThree) {
        const ratioAC = exps.A / exps.C;
        probNote.innerHTML = `B is <strong>${ratioStr}&times;</strong> as likely as A, while A is <strong>${ratioAC.toFixed(2)}&times;</strong> as likely as C.`;
      } else {
        probNote.innerHTML = `B is <strong>${ratioStr}&times;</strong> as likely as A.`;
      }
    }

    // Right panel: conditional share beyond B
    const nonBSum = isThree ? (exps.A + exps.C) : (exps.A + exps.C + exps.D);
    const sA = (100 * exps.A) / nonBSum;
    const sC = (100 * exps.C) / nonBSum;
    const sD = isThree ? 0 : (100 * exps.D) / nonBSum;
    const baseNonB = isThree ? 50 : 100 / 3;

    const nonbBig = document.getElementById('nonb-big');
    nonbBig.textContent = fmtPct(sA);
    const falling = !isThree && state.h < 0.1499 && pt.r > 0;
    nonbBig.classList.toggle('is-falling', falling);

    const nonbLabel = document.getElementById('nonb-label');
    if (pt.r === 0) {
      nonbLabel.innerHTML = `of these attempts use A<br>(initially ${baseNonB.toFixed(1)}%)`;
    } else if (isThree) {
      nonbLabel.innerHTML = `of these attempts use A<br>(up from 50.0% at start)`;
    } else if (Math.abs(state.h - 0.15) < 1e-6) {
      nonbLabel.innerHTML = pt.r % 2 === 0
        ? `of these attempts use A<br>(level with C and D at 1/3)`
        : `of these attempts use A<br>(near 1/3, tied after even rounds)`;
    } else if (state.h < 0.15) {
      nonbLabel.innerHTML = `of these attempts use A<br>(down from 33.3% at start)`;
    } else {
      nonbLabel.innerHTML = `of these attempts use A<br>(initially 33.3%)`;
    }

    document.getElementById('stacked-ref-label').style.left = baseNonB.toFixed(2) + '%';
    document.getElementById('stacked-ref-label').textContent = isThree ? 'start 50%' : 'start 33%';
    document.getElementById('stacked-ref-line').style.left = baseNonB.toFixed(2) + '%';

    document.getElementById('seg-A').style.width = sA.toFixed(2) + '%';
    document.getElementById('seg-C').style.width = sC.toFixed(2) + '%';
    document.getElementById('seg-D').style.width = sD.toFixed(2) + '%';

    document.getElementById('stacked-bar').setAttribute(
      'aria-label',
      isThree
        ? `Share of non-B attempts: A ${fmtPct(sA)}, C ${fmtPct(sC)}`
        : `Share of non-B attempts: A ${fmtPct(sA)}, C ${fmtPct(sC)}, D ${fmtPct(sD)}`
    );

    document.getElementById('key-A').textContent = fmtPct(sA);
    document.getElementById('key-C').textContent = fmtPct(sC);
    if (!isThree) document.getElementById('key-D').textContent = fmtPct(sD);

    // Long-run exact deterministic sequence (rounds 0 -> 2 -> 4 -> 10 -> 20)
    const milestones = [0, 2, 4, 10, 20].map(r => nonBShareAtRound(state.mode, state.h, r));
    const endVal = milestones[4];
    const endClass = (!isThree && state.h < 0.1499) ? 'lr-end-warn' : 'lr-end-ok';

    const lrBox = document.getElementById('longrun-box');
    const lrLead = isThree
      ? 'A’s share as B beats C (rounds 0 \u2192 2 \u2192 4 \u2192 10 \u2192 20)'
      : 'A’s share as B beats C and D in turn (rounds 0 \u2192 2 \u2192 4 \u2192 10 \u2192 20)';

    const seqHtml = milestones.slice(0, 4).map(fmtPctCompact).join(' \u2192 ') +
      ` \u2192 <span class="${endClass}">${fmtPctCompact(endVal)}</span>`;

    lrBox.innerHTML = `${lrLead}<span class="longrun-seq">${seqHtml}</span>`;
  }

  function renderControls() {
    const isThree = state.mode === 'three';
    slider.disabled = isThree;
    snapBtn.disabled = isThree;
    sliderRow.classList.toggle('is-disabled', isThree);
    slider.value = isThree ? '0' : state.h.toFixed(2);
    hValEl.textContent = isThree ? '—' : state.h.toFixed(2);

    if (isThree) {
      driftEl.innerHTML = 'A gains <strong class="is-ok">0.10</strong> on C per round';
    } else {
      const drift = r4(state.h - 0.15);
      if (Math.abs(drift) < 1e-6) {
        driftEl.innerHTML = 'A stays <strong class="is-ok">level</strong> with the average of C and D';
      } else if (drift < 0) {
        driftEl.innerHTML = `A loses <strong class="is-neg">${(-drift).toFixed(2)}</strong> per round against the average of C and D`;
      } else {
        driftEl.innerHTML = `A gains <strong class="is-ok">${drift.toFixed(2)}</strong> per round against the average of C and D`;
      }
    }

    modeBtns.forEach(btn => {
      const pressed = btn.dataset.mode === 'three'
        ? isThree
        : !isThree && Math.abs(state.h - Number(btn.dataset.h)) < 1e-6;
      btn.setAttribute('aria-pressed', String(pressed));
    });

    roundBtns.forEach(btn => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.round) === state.round));
    });
  }

  function render() {
    const traj = getTrajectory(state.mode, state.h);
    renderControls();
    renderChart(traj);
    renderReadouts(traj);
  }

  // Event wiring
  modeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      if (state.mode === 'four' && btn.dataset.h !== undefined) {
        state.h = Number(btn.dataset.h);
      }
      render();
    });
  });

  slider.addEventListener('input', () => {
    state.mode = 'four';
    state.h = Number(slider.value);
    render();
  });

  snapBtn.addEventListener('click', () => {
    state.mode = 'four';
    state.h = 0.15;
    render();
  });

  roundBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      state.round = Number(btn.dataset.round);
      render();
    });
  });

  render();
})();
