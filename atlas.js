// The gallery uses the same basis, spectrum integrator and colour ramp as free focus.
function createZlpAtlas({root, modes, start, sim, val, palette, loadExample, showDialog, notify}) {
  const groups = [
    {order: '一阶', wash: '#e6effb', ink: '#305b92'},
    {order: '二阶', wash: '#e9efdf', ink: '#496435'},
    {order: '三阶', wash: '#fbe9d9', ink: '#914d25'},
    {order: '四阶', wash: '#efe6f4', ink: '#735185'}
  ];
  const observations = [
    '中段横向展宽。正负同形，等色图中左右互换。',
    '看上下两端的峰心。反号后，亮带向另一侧倾斜。',
    '亮脊弯成弧线，另一侧有拖尾。反号后弧线开口换向。',
    '中间收腰，上下展开。反号后投影同形。',
    '对称侧翼在不同谱高处分层。正负两幅同形。',
    '上半部和下半部反向弯折。反号后，两侧拖尾换向。',
    '沿谱高追踪亮脊，可见多次弯折。反号后亮脊左右翻转。',
    '上下出现多处收束和对称侧翼。正负两幅同形。'
  ];
  const mapNotes = [
    '左右两侧偏差相反。沿水平方向叠加后，正负投影同形。',
    '偏差从下到上线性变化，对应二维谱中倾斜的亮带。',
    '横轴与纵轴上的偏差相反，两条对角线上偏差为零。',
    '相邻象限的符号相反，横纵两轴上偏差为零。',
    '六个扇区正负交替。沿横轴向右，偏差随 u 的三次方变化。',
    '与 OC 的扇区相差 30°。沿纵轴，偏差随 −v³ 变化。',
    '八个扇区正负交替。横纵轴上的偏差同号，对角线上反号。',
    '与 DC 的扇区相差 22.5°。横纵轴和对角线上偏差为零。'
  ];
  const theme = {
    paper: '#faf8f4', card: '#fffefc', line: '#dedad4', ink: '#282623',
    muted: '#5e5953', blue: '#2e547e', tile: '#f6f4ef', edge: '#d6d1c8'
  };
  const span = 1.35;
  const dispersion = .025;
  let amplitude = .9;
  let view = 'zlp';
  let rendered = false;
  const cards = [];
  const number = value => (value < 0 ? '−' : value > 0 ? '+' : '') + Math.abs(value).toFixed(2);
  // A real superscript keeps the fourth power in the same typeface on iOS.
  const typeset = formula => formula.replace(/[²³⁴]/g, char =>
    '<sup>' + ({'²': 2, '³': 3, '⁴': 4})[char] + '</sup>');
  const spectrumClues = ['反号同形', '倾斜反向', '弧口换向', '反号同形', '反号同形', '拖尾换向', '亮脊翻转', '反号同形'];
  const mapClues = ['左右分区', '上下分区', '对角线为零', '两轴为零', '六区交替', '六区交替', '八区交替', '八区交替'];
  const query = selector => root.querySelector(selector);
  const isMap = () => view === 'map';
  const makeExample = (index, coefficient) => {
    const state = start();
    state.d = dispersion;
    state.c[index] = coefficient;
    return state;
  };
  root.innerHTML = `
    <div class="atlas-top">
      <div>
        <h2>八项像差图谱</h2>
        <div class="atlas-intro">
          <p>点小图，进入自由调焦试调对应项。</p>
          <button class="atlas-copy" aria-label="复制图谱链接" hidden>复制<span>图谱</span>链接</button>
        </div>
      </div>
    </div>
    <div class="atlas-controls">
        <div class="atlas-toggle" role="group" aria-label="图谱视图">
          <button data-atlas-view="zlp" aria-pressed="true">二维 ZLP</button>
          <button data-atlas-view="map" aria-pressed="false">等色图</button>
        </div>
        <label>残差<span>幅度</span><select aria-label="图谱残差幅度">
          <option value="0.30">±0.30</option>
          <option value="0.60">±0.60</option>
          <option value="0.90" selected>±0.90</option>
        </select></label>
    </div>
    <div class="atlas-columns" aria-hidden="true">
      ${[0, 1].map(() => `<div class="atlas-head">
        <span>像差 / 基函数</span><div><b></b><span>归零</span><b></b></div>
      </div>`).join('')}
    </div>
    <div class="atlas-meta">
      <div class="atlas-key">
        <span class="atlas-axes">能量损失 →　谱高 ↑　·　±1.35 eV</span>
        <span class="atlas-scale" hidden>ΔE <span>−0.90</span>
          <canvas width="240" height="12" aria-hidden="true"></canvas>
          <span>+0.90</span> eV</span>
      </div>
      <span class="atlas-hint">点名称看大图，点图试调。<span>三、四阶为候选模型。</span></span>
      <button class="atlas-how" aria-haspopup="dialog">公式与读图说明 ↗</button>
    </div>
    <div class="atlas-grid"></div>
    <div class="atlas-foot">
      <p>几何投影模拟 · 正负号表示模型系数。三、四阶采用候选基函数，实机按键方向需另行标定。</p>
      <button class="atlas-back">回到顶部 ↑</button>
    </div>`;
  const ramp = query('.atlas-scale canvas');
  // The mobile edition runs inside a same-origin, phone-sized frame.
  let entry = window;
  try {
    if (parent !== window && parent.location.origin === location.origin &&
        /\/mobile\/(index\.html)?$/.test(parent.location.pathname)) entry = parent;
  } catch (_) { /* Third-party embedding can restrict access to the parent. */ }
  const web = /^https?:$/.test(location.protocol);
  const params = new URLSearchParams(entry.location.search);
  const requested = ['zlp', 'map'].includes(params.get('atlas'));
  if (requested) {
    view = params.get('atlas');
    const select = query('select');
    if (Array.from(select.options).some(o => o.value === params.get('c'))) {
      select.value = params.get('c');
      amplitude = Number(select.value);
    }
  }
  const versionLinks = Array.from(document.querySelectorAll('.versionMenu a'), a => [a, a.getAttribute('href')]);
  function updateLinks(open) {
    const state = new URLSearchParams({atlas: view, c: amplitude.toFixed(2)});
    for (const [link, base] of versionLinks) link.href = open ? base + '&' + state : base;
    if (!web) return;
    const url = new URL(entry.location.href);
    if (open) state.forEach((value, name) => url.searchParams.set(name, value));
    else {
      url.searchParams.delete('atlas');
      url.searchParams.delete('c');
    }
    try { entry.history.replaceState(entry.history.state, '', url.href); } catch (_) {}
  }
  const copyButton = query('.atlas-copy');
  copyButton.hidden = !web;
  copyButton.onclick = async () => {
    // Use the automatic entry point and share only the public viewing options.
    const link = new URL('../', location.href);
    link.searchParams.set('atlas', view);
    link.searchParams.set('c', amplitude.toFixed(2));
    try {
      await navigator.clipboard.writeText(link.href);
      notify('图谱链接已复制，打开即可查看当前视图和幅度。', 1800);
    } catch (_) {
      showDialog('复制图谱链接', '<p>复制下面的链接，朋友就能看到当前视图和幅度。</p><input type="text" class="atlas-url" aria-label="图谱链接" readonly>');
      const field = document.querySelector('.atlas-url');
      field.value = link.href;
      field.focus();
      field.select();
    }
  };
  const rampContext = ramp.getContext('2d');
  for (let x = 0; x < ramp.width; x++) {
    const index = Math.round(x * (palette.length - 1) / (ramp.width - 1));
    rampContext.fillStyle = 'rgb(' + palette[index].join(',') + ')';
    rampContext.fillRect(x, 0, 1, ramp.height);
  }

  function showMethod() {
    showDialog('公式与读图说明', `
      <h3>从入口光阑到二维 ZLP</h3>
      <p>把均匀照亮的圆形光阑归一化到半径 1。横向入射角记作 <i>u</i>，纵向入射角记作 <i>v</i>。每项名称旁的公式是该项的基函数 <i>f</i>。</p>
      <div class="atlas-method">ΔE(u,v) = c · f(u,v)　(eV)</div>
      <p>例如 SX 取 <i>u² − v²</i>。系数为 +0.90 时，光阑左右两端偏移 +0.90 eV，上下两端偏移 −0.90 eV，中心为零。等色图用雾蓝、奶白、杏橙表示负、零、正偏差。</p>
      <p>在同一谱高 <i>v</i> 上，把不同 <i>u</i> 的电子按能量位置叠加，就得到二维 ZLP 的一行。横轴向右能量损失增加，纵轴向上谱高增加。</p>
      <h3>为什么有些图反号后相同？</h3>
      <p>对 FX、SY、OC、DS，单项反号等效于把光阑左右对调。对称照明下，沿 <i>u</i> 叠加后得到相同的投影。切换到等色图就能看到两侧能量偏差的差别。实机调节可结合已知方向的小步试探。</p>
      <h3>计算条件</h3>
      <p>入口光阑 5 mm，色散 0.025 eV/ch，源宽 FWHM 0.30 eV，探测器 σ 为 0.7 ch。二维图统一以归零峰的强度为基准，亮度取平方根，横轴范围 ±1.35 eV。等色图共用当前残差幅度对应的色标。</p>
      <p>三、四阶采用 (u + iv)³ 和 (u + iv)⁴ 的实部与虚部。图谱用于比较几何特征，模型系数与实机电流、步长及极性的对应关系需要标定。</p>
      <button class="atlas-more">查看完整模型与参考资料</button>`);
    document.querySelector('.atlas-more').onclick = () => {
      document.getElementById('dlg').close();
      document.getElementById('principle').click();
    };
  }

  function buildCards() {
    for (const [index, [key, title, formula]] of modes.slice(0, 8).entries()) {
      const group = groups[Math.floor(index / 2)];
      const card = document.createElement('article');
      card.className = 'atlas-card';
      card.style.setProperty('--wash', group.wash);
      card.style.setProperty('--tone', group.ink);
      card.innerHTML = `
        <div class="atlas-title">
          <b>${key}</b><h3>${title}</h3>
          <span class="order">${group.order}${index >= 4 ? ' · 候选' : ''}</span>
          <span class="equation" aria-label="${formula}">${typeset(formula)}</span>
          <span class="atlas-brief"></span>
          <button class="atlas-zoom" aria-haspopup="dialog" aria-label="放大查看 ${key} ${title} 的二维 ZLP 和等色图">
            <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m6 3 5 5-5 5"/></svg>
          </button>
        </div>
        <div class="atlas-strips"></div>
        <p class="atlas-note">${observations[index]}</p>`;
      card.querySelector('.atlas-zoom').onclick = () => showPair(index);
      const samples = [-1, 0, 1].map(sign => {
        const button = document.createElement('button');
        const name = sign === 0 ? '归零' : sign < 0 ? '负残差' : '正残差';
        button.className = 'atlas-sample';
        button.innerHTML = `<canvas width="400" height="300" aria-hidden="true"></canvas>
          <span>${name}<strong></strong></span>`;
        button.onclick = () => loadExample(index, makeExample(index, sign * amplitude), span);
        card.querySelector('.atlas-strips').append(button);
        return {button, sign, name, canvas: button.querySelector('canvas')};
      });
      query('.atlas-grid').append(card);
      cards.push({index, key, samples, note: card.querySelector('.atlas-note'), brief: card.querySelector('.atlas-brief')});
    }
  }

  // Bilinear sampling uses the same energy span, detector height and intensity scale for all 24 panels.
  function paintSpectrum(canvas, spectrum, peak) {
    const {width, height} = canvas;
    const context = canvas.getContext('2d');
    const image = context.createImageData(width, height);
    const {pix, w, h, mid, d} = spectrum;
    for (let y = 0; y < height; y++) {
      const row = Math.max(0, Math.min(h - 1.00001, (y + .5) * h / height - .5));
      const baseRow = Math.floor(row);
      const fy = row - baseRow;
      for (let x = 0; x < width; x++) {
        const channel = mid + ((x + .5) * 2 / width - 1) * span / d;
        let signal = 0;
        if (channel >= 0 && channel < w - 1) {
          const left = Math.floor(channel);
          const fx = channel - left;
          const k = baseRow * w + left;
          const upper = pix[k] * (1 - fx) + pix[k + 1] * fx;
          const lower = pix[k + w] * (1 - fx) + pix[k + w + 1] * fx;
          signal = Math.sqrt(Math.min(1, (upper * (1 - fy) + lower * fy) / peak));
        }
        const offset = (y * width + x) * 4;
        image.data[offset] = 5 + 250 * signal;
        image.data[offset + 1] = 8 + 247 * signal;
        image.data[offset + 2] = 11 + 244 * signal;
        image.data[offset + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
  }

  function paintMap(canvas, coefficients) {
    const ctx = canvas.getContext('2d');
    const {width, height} = canvas;
    const radius = height * .445;
    const last = palette.length - 1;
    ctx.fillStyle = theme.tile;
    ctx.fillRect(0, 0, width, height);
    const image = ctx.getImageData(0, 0, width, height);
    for (let y = 0; y < height; y++) {
      const v = (height / 2 - y - .5) / radius;
      for (let x = 0; x < width; x++) {
        const u = (x + .5 - width / 2) / radius;
        if (u * u + v * v > 1) continue;
        const normalized = val(coefficients, u, v) / amplitude;
        const colour = palette[Math.round((normalized + 1) * last / 2)];
        const offset = (y * width + x) * 4;
        image.data[offset] = colour[0];
        image.data[offset + 1] = colour[1];
        image.data[offset + 2] = colour[2];
      }
    }
    ctx.putImageData(image, 0, 0);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = theme.edge;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.globalAlpha = .32;
    ctx.strokeStyle = theme.muted;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.moveTo(-radius, 0);
    ctx.lineTo(radius, 0);
    ctx.moveTo(0, -radius);
    ctx.lineTo(0, radius);
    ctx.stroke();
    ctx.restore();
  }

  // Two evenly spaced ray rows per output row avoid banding in small thumbnails.
  const project = state => sim(state, 300, 180);
  // A tap on the row label shows both views, without changing the active atlas or focus state.
  function showPair(index) {
    const [key, title, formula] = modes[index];
    const {ink, wash, order} = groups[Math.floor(index / 2)];
    showDialog(key + '　' + title, `
      <div class="atlas-pair" style="--tone:${ink};--wash:${wash}">
        <div class="pair-formula"><b>${order}${index >= 4 ? ' · 候选' : ''}</b>
          <i>ΔE = c · ${index < 2 ? formula : '(' + typeset(formula) + ')'}</i>
        </div>
        <div>
          <h3>二维 ZLP <small>能量损失 →　谱高 ↑　±${span} eV</small></h3>
          <div class="pair-pics"></div>
          <p>${observations[index]}</p>
        </div>
        <div>
          <h3>等色图 <small>ΔE　${number(-amplitude)} <canvas width="240" height="12" aria-hidden="true"></canvas> ${number(amplitude)} eV</small></h3>
          <div class="pair-pics"></div>
          <p>${mapNotes[index]}</p>
        </div>
        <div class="pair-tip">点任意图片进入自由调焦。正负号表示模型系数，实机方向需另行标定。</div>
      </div>`);
    const pair = document.querySelector('.atlas-pair');
    const rows = pair.querySelectorAll('.pair-pics');
    pair.querySelector('small canvas').getContext('2d').drawImage(ramp, 0, 0);
    const ideal = isMap() ? project(makeExample(0, 0)) : null;
    for (const {sign, name, button, canvas} of cards[index].samples) {
      const coefficient = sign * amplitude;
      const state = makeExample(index, coefficient);
      for (const [row, map] of [[rows[0], false], [rows[1], true]]) {
        const tile = document.createElement('button');
        const preview = canvas.cloneNode();
        const label = document.createElement('span');
        label.textContent = sign === 0 ? name : number(coefficient);
        tile.setAttribute('aria-label', button.getAttribute('aria-label'));
        tile.onclick = () => {
          document.getElementById('dlg').close();
          button.click();
        };
        if (map === isMap()) preview.getContext('2d').drawImage(canvas, 0, 0);
        else if (map) paintMap(preview, state.c);
        else paintSpectrum(preview, sign ? project(state) : ideal, ideal.pk);
        tile.append(preview, label);
        row.append(tile);
      }
    }
  }

  function render() {
    const map = isMap();
    toggles.forEach(item => item.setAttribute('aria-pressed', String(item.dataset.atlasView === view)));
    updateLinks(true);
    query('.atlas-axes').hidden = map;
    query('.atlas-scale').hidden = !map;
    const ends = root.querySelectorAll('.atlas-scale span');
    ends[0].textContent = number(-amplitude);
    ends[1].textContent = number(amplitude);
    for (const heading of root.querySelectorAll('.atlas-head')) {
      const [negative, positive] = heading.querySelectorAll('b');
      negative.textContent = number(-amplitude);
      positive.textContent = number(amplitude);
    }
    const zero = makeExample(0, 0);
    const reference = cards[0].samples[1].canvas;
    let peak;
    if (map) paintMap(reference, zero.c);
    else {
      const ideal = project(zero);
      peak = ideal.pk;
      paintSpectrum(reference, ideal, peak);
    }
    root.classList.toggle('map-view', map);
    for (const {index, key, samples, note, brief} of cards) {
      note.textContent = map ? mapNotes[index] : observations[index];
      brief.textContent = groups[index >> 1].order + ' · ' + (map ? mapClues : spectrumClues)[index];
      for (const {button, sign, name, canvas} of samples) {
        const value = sign * amplitude;
        const example = makeExample(index, value);
        const label = number(value);
        button.querySelector('strong').textContent = label;
        button.setAttribute('aria-label', `载入 ${key} ${name} ${label}，进入自由调焦`);
        button.title = `试调 ${key} ${label}`;
        if (sign === 0) {
          if (canvas !== reference) canvas.getContext('2d').drawImage(reference, 0, 0);
        } else if (map) paintMap(canvas, example.c);
        else paintSpectrum(canvas, project(example), peak);
      }
    }
    rendered = true;
  }

  function open() {
    if (!cards.length) buildCards();
    if (!rendered) render();
    else updateLinks(true);
  }
  query('.atlas-how').onclick = showMethod;
  query('.atlas-back').onclick = () => {
    window.scrollTo(0, 0);
    document.querySelector('[data-go="atlas"]').focus({preventScroll:true});
  };
  query('select').onchange = event => {
    amplitude = Number(event.target.value);
    render();
  };
  const toggles = root.querySelectorAll('[data-atlas-view]');
  for (const button of toggles) {
    button.onclick = () => {
      if (view === button.dataset.atlasView) return;
      view = button.dataset.atlasView;
      render();
    };
  }

  // Compose a standalone 2× reference sheet from the exact tiles currently on screen.
  function exportSheet() {
    open();
    const output = document.createElement('canvas');
    output.width = 2240;
    output.height = 2512;
    const ctx = output.getContext('2d');
    ctx.scale(2, 2);
    const sans = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    const serif = '"Noto Serif CJK SC", "Songti SC", serif';
    function box(x, y, width, height, radius, colour) {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, radius);
      ctx.fillStyle = colour;
      ctx.fill();
    }
    function write(text, x, y, font, colour = theme.ink, align = 'left') {
      ctx.font = font;
      ctx.fillStyle = colour;
      ctx.textAlign = align;
      ctx.fillText(text, x, y);
    }
    const title = isMap() ? '等色图' : '二维 ZLP';
    box(0, 0, 1120, 1256, 0, theme.paper);
    write('ZLP Focus   /   八项像差图谱', 34, 38, '600 18px ' + sans, theme.blue);
    write(title + '单项残差对照', 32, 88, '700 38px ' + serif);
    if (isMap()) {
      write('横向 u →　纵向 v ↑　·　圆内颜色表示能量偏差 ΔE', 34, 123, '17px ' + sans, theme.muted);
      ctx.drawImage(ramp, 815, 69, 184, 12);
      write(number(-amplitude), 804, 82, '600 18px ' + sans, theme.ink, 'right');
      write(number(amplitude) + ' eV', 1010, 82, '600 18px ' + sans);
    } else {
      write('能量损失 →　谱高 ↑　·　横轴 ±1.35 eV　·　全图使用相同灰度标尺', 34, 123, '17px ' + sans, theme.muted);
      write('5 mm　·　0.025 eV/ch　·　源宽 0.30 eV', 1085, 82, '500 18px ' + sans, theme.muted, 'right');
    }
    for (const {index, key, samples} of cards) {
      const x = 32 + 536 * (index % 2);
      const y = 147 + 251 * Math.floor(index / 2);
      const group = groups[Math.floor(index / 2)];
      box(x, y, 520, 237, 18, theme.card);
      ctx.strokeStyle = theme.line;
      ctx.lineWidth = 1;
      ctx.stroke();
      box(x + 15, y + 12, 56, 32, 9, group.wash);
      write(key, x + 43, y + 36, '700 21px ' + sans, group.ink, 'center');
      write(modes[index][1], x + 81, y + 35, '600 19px ' + sans);
      write(group.order + (index >= 4 ? ' · 候选' : ''), x + 180, y + 34, '14px ' + sans, group.ink);
      write(modes[index][2], x + 503, y + 36, 'italic 23px "Times New Roman",serif', group.ink, 'right');
      samples.forEach(({sign, canvas, name}, position) => {
        const left = x + 15 + position * 166;
        ctx.save();
        box(left, y + 54, 158, 118.5, 8, theme.tile);
        ctx.clip();
        ctx.drawImage(canvas, left, y + 54, 158, 118.5);
        ctx.restore();
        write(name + '  ' + number(sign * amplitude), left + 79, y + 193, '600 15px ' + sans,
          sign === 0 ? group.ink : theme.muted, 'center');
      });
      write(isMap() ? mapNotes[index] : observations[index], x + 16, y + 220, '15px ' + sans, theme.muted);
    }
    write('ΔE = c · f(u, v)   ·   u、v 为归一化入射角，c 为单项系数，卡片右上方给出基函数 f。', 34, 1174, '17px ' + sans);
    write('几何投影模拟。三、四阶采用候选基函数，正负号与实机调节方向的对应关系需另行标定。', 34, 1208, '16px ' + sans, theme.muted);
    const link = document.createElement('a');
    link.download = 'ZLP-Focus_' + title + '_八项对照_' + amplitude.toFixed(2) + '.png';
    link.href = output.toDataURL('image/png');
    link.click();
  }
  return {open, requested, leave: () => updateLinks(false), exportSheet};
}
