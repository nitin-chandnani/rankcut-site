// Landing page: a sample ranked video drawn live on a canvas, kept in step with the chart rows.
// One clock drives everything: the frame in the phone, the lit row and the row's progress fill.
(() => {
  'use strict';
  document.documentElement.classList.add('js');

  const $ = selector => document.querySelector(selector);
  const FONT = '"Segoe UI Variable", "Segoe UI", Arial, sans-serif'; // same text the editor draws
  const PALETTE = ['#FFFFFF', '#FFD21F', '#4DE1FF', '#FF5FA2', '#8CFF6B'];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Sample entries. Lengths are the trimmed clip lengths, and the player uses them too.
  const ENTRIES = [
    {name: 'Big Sur', place: 'California', start: 4.2, end: 7.4, scene: 'cliffs', sky: ['#1d1446', '#6b2a74', '#ff6f4a', '#ffd38a'], sun: '#fff1c2', land: ['#3b1f4a', '#22122f', '#120a1c'], sea: '#2a1d4f'},
    {name: 'Uluru', place: 'Australia', start: 1.0, end: 3.8, scene: 'dome', sky: ['#2b0f2e', '#8a2d3b', '#ff8a3d', '#ffc56b'], sun: '#ffe2a3', land: ['#c2522a', '#7a2c1c', '#3a140e'], sea: null},
    {name: 'Lofoten', place: 'Norway', start: 12.5, end: 15.5, scene: 'peaks', sky: ['#0d1b3d', '#3a4f8f', '#f08fa0', '#ffd6b8'], sun: '#fff4e0', land: ['#2c3561', '#1a2045', '#0c1029'], sea: '#18224a'},
    {name: 'Santorini', place: 'Greece', start: 0.6, end: 4.0, scene: 'islands', sky: ['#132a5e', '#5a6fc0', '#ff9e7a', '#ffe4b0'], sun: '#fff7dc', land: ['#3d3a6e', '#26244f', '#141233'], sea: '#22336e'},
    {name: 'Namib', place: 'Namibia', start: 8.0, end: 10.6, scene: 'dunes', sky: ['#1a0f33', '#5c2a6e', '#ff7b54', '#ffcf7d'], sun: '#ffe9b5', land: ['#e0692e', '#a53f1f', '#561d12'], sea: null},
  ];
  const lengths = ENTRIES.map(e => e.end - e.start);
  const total = lengths.reduce((a, b) => a + b, 0);

  const canvas = $('#demo');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  // ---------- chart date + year ----------
  const now = new Date();
  const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  $('#chartDate').textContent = 'Week of ' + monday.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
  $('#year').textContent = now.getFullYear();

  // ---------- title + word colours ----------
  const titleInput = $('#demoTitle');
  const wordBox = $('#demoWords');
  let words = [];
  let wordColors = {1: '#FFD21F', 2: '#FFD21F'}; // "5 sunsets" starts yellow
  const splitWords = text => text.trim().split(/\s+/).filter(Boolean);

  function renderWords() {
    const next = splitWords(titleInput.value);
    // Keep a word's colour while it stays the same word in the same place.
    const kept = {};
    next.forEach((word, i) => { if (words[i] === word && wordColors[i]) kept[i] = wordColors[i]; });
    if (words.length) wordColors = kept;
    words = next;
    wordBox.replaceChildren(...words.map((word, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'word';
      const swatch = document.createElement('i');
      swatch.style.background = wordColors[i] || PALETTE[0];
      button.append(swatch, document.createTextNode(word));
      button.setAttribute('aria-label', `${word}: colour ${colorName(wordColors[i] || PALETTE[0])}. Click to change.`);
      button.addEventListener('click', () => {
        const current = PALETTE.indexOf(wordColors[i] || PALETTE[0]);
        wordColors[i] = PALETTE[(current + 1) % PALETTE.length];
        renderWords();
        wordBox.children[i]?.focus();
        if (paused) draw();
      });
      return button;
    }));
    if (paused) draw();
  }
  const colorName = c => ({'#FFFFFF': 'white', '#FFD21F': 'yellow', '#4DE1FF': 'cyan', '#FF5FA2': 'pink', '#8CFF6B': 'green'}[c] || c);
  titleInput.addEventListener('input', renderWords);

  // ---------- chart rows ----------
  const fmt = s => `0:${s.toFixed(1).padStart(4, '0')}`;
  const tbody = $('#demoRows');
  const rows = ENTRIES.map((entry, i) => {
    const tr = document.createElement('tr');
    tr.style.setProperty('--i', i);
    tr.innerHTML = `
      <td><button class="row-button" type="button" aria-label="Play rank ${i + 1}, ${entry.name}"><span class="rank-n">${i + 1}</span></button></td>
      <td class="mark-cell"><svg viewBox="0 0 22 22" aria-hidden="true"><path class="idle" d="M6 4l12 7-12 7z"/></svg></td>
      <td><span class="entry"><b>${entry.name}</b><small>${entry.place}</small></span></td>
      <td class="c-num hide-sm">${fmt(entry.start)}</td>
      <td class="c-num hide-sm">${fmt(entry.end)}</td>
      <td class="c-num">${(entry.end - entry.start).toFixed(1)}s</td>`;
    tr.addEventListener('click', () => jumpTo(i));
    tbody.append(tr);
    return tr;
  });
  let litIndex = -1;
  function lightRow(index, progress) {
    if (index !== litIndex) {
      rows.forEach((tr, i) => {
        const on = i === index;
        tr.classList.toggle('on', on);
        tr.querySelector('path').setAttribute('class', on ? 'playing' : 'idle');
        if (!on) tr.style.backgroundSize = '0% 100%';
      });
      litIndex = index;
    }
    rows[index].style.backgroundSize = `${(progress * 100).toFixed(2)}% 6px`;
    rows[index].style.backgroundPosition = 'left bottom';
  }

  // ---------- scene painting (illustrated sample clips) ----------
  const wave = (x, seed, parts) => parts.reduce((sum, [freq, amp, phase]) => sum + Math.sin(x * freq + seed * phase) * amp, 0);

  function ridge(scene, layer, x, drift) {
    const u = x / W + drift;
    switch (scene) {
      case 'cliffs': return layer === 0 ? .62 + wave(u, 1, [[7, .03, 1], [19, .012, 2]]) : .7 + Math.max(0, .14 - u * .35) + wave(u, 3, [[11, .02, 1], [31, .006, 3]]);
      case 'dome': return layer === 0 ? .7 + wave(u, 2, [[5, .01, 1]]) : .72 - Math.max(0, .17 - Math.pow((u - .52) * 3.2, 2) * .17) + wave(u, 4, [[40, .002, 2]]);
      case 'peaks': return layer === 0 ? .58 + Math.abs(wave(u, 5, [[9, .09, 1], [23, .035, 2]])) * -1 + .06 : .66 + Math.abs(wave(u, 6, [[13, .06, 1], [37, .02, 2]])) * -1 + .05;
      case 'islands': return layer === 0 ? .66 - Math.max(0, .08 - Math.pow((u - .25) * 4, 2) * .08) : .69 - Math.max(0, .12 - Math.pow((u - .78) * 3, 2) * .12) + wave(u, 7, [[50, .003, 1]]);
      case 'dunes': return layer === 0 ? .62 + wave(u, 8, [[6, .045, 1], [14, .015, 2]]) : .74 + wave(u, 9, [[4, .05, 1], [11, .02, 3]]);
      default: return .7;
    }
  }

  function paintScene(entry, p, t) {
    const sky = ctx.createLinearGradient(0, 0, 0, H * .75);
    entry.sky.forEach((color, i) => sky.addColorStop(i / (entry.sky.length - 1), color));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // stars fade in as the sun sets
    ctx.fillStyle = `rgba(255,255,255,${(.15 + p * .35).toFixed(3)})`;
    for (let i = 0; i < 40; i++) {
      const x = (i * 137.5) % W, y = (i * 71.3) % (H * .32);
      ctx.fillRect(x, y, 2, 2);
    }

    // the sun sinks during the clip
    const horizon = entry.sea ? H * .7 : H * .66;
    const sunY = horizon - H * .1 + p * H * .07;
    const sunX = W * (entry.scene === 'dome' ? .3 : .56);
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, W * .75);
    glow.addColorStop(0, 'rgba(255,230,170,.55)');
    glow.addColorStop(1, 'rgba(255,230,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = entry.sun;
    ctx.beginPath(); ctx.arc(sunX, sunY, W * .085, 0, Math.PI * 2); ctx.fill();

    // sea with a shimmering sun path
    if (entry.sea) {
      ctx.fillStyle = entry.sea;
      ctx.fillRect(0, horizon, W, H - horizon);
      for (let i = 0; i < 22; i++) {
        const y = horizon + 6 + i * i * 1.15;
        const width = (W * .18) * (1 - i / 30) * (.7 + .3 * Math.sin(t * 3 + i * 1.7));
        ctx.fillStyle = `rgba(255,214,150,${(.55 - i * .02).toFixed(3)})`;
        ctx.fillRect(sunX - width / 2 + Math.sin(t * 2 + i) * 6, y, width, 3);
      }
    }

    // two layers of land, the nearer one drifting faster (a slow pan)
    entry.land.slice(0, 2).forEach((color, layer) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 6) ctx.lineTo(x, H * ridge(entry.scene, layer, x, p * (.04 + layer * .05)));
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    });
    ctx.fillStyle = entry.land[2];
    ctx.fillRect(0, H * .9, W, H * .1);
  }

  // ---------- overlay, laid out like the editor's export ----------
  function drawWords(list, x, y, maxWidth, colorsByIndex, base, stroke) {
    const space = ctx.measureText(' ').width;
    const widths = list.map(w => ctx.measureText(w.text).width);
    const totalWidth = widths.reduce((a, b) => a + b, 0) + space * Math.max(0, list.length - 1);
    const squeeze = totalWidth > maxWidth ? maxWidth / totalWidth : 1;
    ctx.save();
    ctx.translate(x - totalWidth * squeeze / 2, 0);
    ctx.scale(squeeze, 1);
    let cursor = 0;
    list.forEach((word, i) => {
      if (stroke) ctx.strokeText(word.text, cursor, y);
      ctx.fillStyle = colorsByIndex[word.idx] || base;
      ctx.fillText(word.text, cursor, y);
      cursor += widths[i] + space;
    });
    ctx.restore();
  }

  function paintOverlay(current) {
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.fillRect(0, 0, W, H * .19);
    ctx.fillRect(0, H * .76, W, H * .24);

    let titleBottom = H * .075;
    const size = 52 * H / 1080;
    if (words.length) {
      ctx.save();
      ctx.font = `700 ${size}px ${FONT}`;
      ctx.textBaseline = 'top';
      const lines = [];
      let line = [];
      words.forEach((text, idx) => {
        const next = [...line, {text, idx}];
        if (line.length && ctx.measureText(next.map(w => w.text).join(' ')).width > W * .84) { lines.push(line); line = [{text, idx}]; } else line = next;
      });
      if (line.length) lines.push(line);
      ctx.shadowColor = '#000'; ctx.shadowBlur = size * .17; ctx.shadowOffsetY = size * .06;
      lines.slice(0, 3).forEach((l, i) => drawWords(l, W / 2, H * .075 + i * size * 1.13, W * .92, wordColors, '#FFFFFF', false));
      ctx.restore();
      titleBottom = H * .075 + Math.min(3, lines.length) * size * 1.13;
    }

    const baseY = Math.max(H * .2, titleBottom + H * .035);
    const rowH = H * .059;
    const numberSize = Math.round(H * .047);
    const nameSize = H * .022;
    const x = W * .08;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ENTRIES.forEach((entry, i) => {
      const y = baseY + rowH * (i + .5);
      ctx.shadowColor = '#000'; ctx.shadowBlur = 9 * H / 1920; ctx.shadowOffsetY = 2 * H / 1920;
      ctx.font = `800 ${numberSize}px ${FONT}`;
      ctx.lineWidth = Math.max(2, numberSize * .08); ctx.strokeStyle = '#111';
      const label = `${i + 1}.`;
      ctx.textAlign = 'left';
      ctx.strokeText(label, x, y);
      ctx.fillStyle = i === current ? '#FFD21F' : '#FFFFFF';
      ctx.fillText(label, x, y);
      const labelX = x + ctx.measureText(label).width + 14;
      ctx.font = `700 ${nameSize}px ${FONT}`;
      ctx.lineWidth = Math.max(2, nameSize * .1);
      ctx.strokeText(entry.name, labelX, y);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(entry.name, labelX, y);
    });
    ctx.restore();
  }

  // ---------- the one clock ----------
  let clock = 0;          // seconds into the sample video
  let last = 0;
  let paused = reduceMotion;
  let visible = true;
  let frame = 0;

  function locate(time) {
    let t = time % total, i = 0;
    while (t >= lengths[i]) { t -= lengths[i]; i++; }
    return {index: i, progress: t / lengths[i], local: t};
  }

  function draw() {
    const {index, progress, local} = locate(clock);
    paintScene(ENTRIES[index], progress, local + index * 10);
    paintOverlay(index);
    lightRow(index, progress);
  }

  function tick(stamp) {
    frame = 0;
    if (!paused && visible) {
      if (last) clock += Math.min(.1, (stamp - last) / 1000);
      last = stamp;
      draw();
      frame = requestAnimationFrame(tick);
    } else last = 0;
  }
  function run() { if (!frame && !paused && visible) frame = requestAnimationFrame(tick); }

  function jumpTo(index) {
    clock = lengths.slice(0, index).reduce((a, b) => a + b, 0) + .001;
    draw();
  }

  const toggle = $('#demoToggle');
  function setPaused(value) {
    paused = value;
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.querySelector('span').textContent = paused ? 'Play' : 'Pause';
    if (!paused) run();
  }
  toggle.addEventListener('click', () => setPaused(!paused));

  // Only run while the phone is on screen and the tab is visible.
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting && !document.hidden; run(); }, {threshold: .05}).observe(canvas);
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; run(); });

  const start = () => { renderWords(); draw(); setPaused(paused); };
  if (document.fonts?.ready) document.fonts.ready.then(start); else start();
})();
