const $ = id => document.getElementById(id);
const drop = $('drop');
let frame;
const replay = el => { el.style.animation = 'none'; el.offsetWidth; el.style.animation = ''; };

function show(state, title, hint, button) {
  drop.classList.remove('busy', 'done');
  if (state) drop.classList.add(state);
  $('title').textContent = title;
  $('hint').textContent = hint;
  $('hint').hidden = !hint;
  $('progress').hidden = state !== 'busy';
  $('browse').textContent = button;
  $('next').disabled = !state;
  sync(state);
  replay($('title').parentElement);
}

let shown;
function setProgress(p) {
  $('fill').style.transform = `scaleX(${p})`;
  $('cfill').style.transform = `scaleX(${p})`;
  const n = Math.floor(p * 100);
  if (p > 0 && n === shown) return;
  shown = n;
  $('percent').textContent = n + '%';
  $('bar').setAttribute('aria-valuenow', Math.floor(p * 100));
  if (p < 1) $('cstate').textContent = 'Uploading ' + Math.floor(p * 100) + '%';
  $('pstate').textContent = 'Uploading ' + Math.floor(p * 100) + '%. Preview comes next.';
}

// touch screens can't drag and drop, so they get the short prompt
const idleTitle = matchMedia('(pointer: coarse)').matches ? 'Choose a file' : 'Choose a file or drag & drop it here';
$('title').textContent = idleTitle;
function reset(title = idleTitle, hint = 'WAV or MP3, up to 200 MB') {
  cancelAnimationFrame(frame);
  $('file').value = '';
  show('', title, hint, 'Browse file');
}

// Demo upload: nothing is sent anywhere. Replace with a real request when there is a server.
function pick(f) {
  if (!f) return;
  const bad = !/\.(wav|mp3)$/i.test(f.name) || f.size > 200 * 1024 * 1024;
  if (!bad) current = f;
  if (!/\.(wav|mp3)$/i.test(f.name)) return reset("That file type won't work", 'Choose a WAV or MP3');
  if (f.size > 200 * 1024 * 1024) return reset('That file is too large', 'The limit is 200 MB');
  cancelAnimationFrame(frame);
  const mb = (f.size / 1048576).toFixed(1);
  const total = Math.min(8000, 3500 + mb * 40);
  const start = performance.now();
  show('busy', 'Uploading ' + f.name, '', 'Cancel upload');
  setProgress(0);
  const tick = now => {
    const t = Math.min(Math.max((now - start) / total, 0), 1);
    const p = t * t * (3 - 2 * t); // gentle start and finish
    setProgress(p);
    const left = Math.ceil(total * (1 - t) / 1000);
    const text = t < .08 ? 'Preparing file' : t > .92 ? 'Finishing up' : left + ' sec remaining';
    if ($('status').textContent !== text) $('status').textContent = text;
    if (t < 1) frame = requestAnimationFrame(tick);
    else show('done', f.name, `Upload complete \u00b7 ${mb} MB`, 'Replace file');
  };
  frame = requestAnimationFrame(tick);
}
$('browse').onclick = () => drop.classList.contains('busy') ? reset() : $('file').click();
$('file').onchange = e => pick(e.target.files[0]);
addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.toggle('over', $('drop').contains(e.target)); });
addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('over'); if ($('drop').contains(e.target)) pick(e.dataTransfer.files[0]); });

// details step
let current, url, hideTimer, raf, step = 1, flown = false, told = false;
const audio = $('audio'), chip = $('chip'), form = $('form'), wave = $('wave');
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const ease = 'cubic-bezier(.32,.72,0,1)';
const tabs = [...document.querySelectorAll('.steps li')];
const bars = `<span>${'<i></i>'.repeat(64)}</span>`;
wave.innerHTML = bars + bars;
const shape = peaks => wave.querySelectorAll('span').forEach(s => [...s.children].forEach((b, i) => b.style.transform = `scaleY(${Math.max(.12, peaks[i])})`));
const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const uploaded = () => drop.classList.contains('done');
const hasFile = () => uploaded() || drop.classList.contains('busy');
let hideAnim;
const stopChip = () => { clearTimeout(hideTimer); hideAnim?.cancel(); }; // only the fade-out, never the flight

async function drawWave(file) {
  shape(Array.from({length: 64}, (_, i) => .2 + Math.abs(Math.sin(i * 1.7) * Math.cos(i * .45)) * .8));
  if (file.size > 60 * 1048576) return;
  try {
    const ctx = new OfflineAudioContext(1, 1, 44100); // decodes without opening the sound device
    const data = (await ctx.decodeAudioData(await file.arrayBuffer())).getChannelData(0);
    if (file !== current) return;
    const size = Math.floor(data.length / 64);
    const peaks = Array.from({length: 64}, (_, i) => { let m = 0; for (let k = i * size; k < (i + 1) * size; k += 50) m = Math.max(m, Math.abs(data[k])); return m; });
    const top = Math.max(...peaks) || 1;
    shape(peaks.map(p => p / top));
  } catch {}
}
function sync(state) {
  unsure();
  stopChip();
  $('stepUpload').classList.remove('still');
  chip.classList.toggle('ok', state === 'done');
  $('play').disabled = state !== 'done';
  tabs[1].setAttribute('aria-disabled', !state);
  tabs[2].setAttribute('aria-disabled', state !== 'done');
  if (url) { audio.pause(); URL.revokeObjectURL(url); url = null; audio.removeAttribute('src'); audio.load(); }
  if (state !== 'done') { flown = told = false; }
  if (!state) { chip.hidden = true; return; }
  $('cname').textContent = $('pname').textContent = current.name;
  $('time').textContent = '0:00';
  wave.style.setProperty('--p', '0%');
  if (state !== 'done') return drawWave(current);
  audio.src = url = URL.createObjectURL(current);
  $('cstate').textContent = 'Upload complete';
  $('pstate').innerHTML = '<svg class="tick" viewBox="0 0 24 24" role="img" aria-label="Uploaded"><circle cx="12" cy="12" r="12" fill="currentColor"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#1c1330" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  if (step > 1) announce();
}
function announce() {
  told = true;
  chip.hidden = false;
  hideTimer = setTimeout(() => {
    hideAnim = chip.animate({opacity: [1, 0], transform: ['none', 'translateY(12px)']}, {duration: calm.matches ? 0 : 400, easing: ease, fill: 'forwards'});
    hideAnim.onfinish = () => chip.hidden = true;
  }, 2600);
}
// plays once per file: the upload card settles into the corner
function fly(from) {
  if (calm.matches) return;
  const to = chip.getBoundingClientRect();
  const start = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
  chip.animate({transformOrigin: ['0 0', '0 0'], transform: [start, 'none']}, {duration: 800, easing: ease});
  [...chip.children].forEach(el => el.animate({opacity: [0, 0, 1]}, {duration: 800}));
  $('details').animate({opacity: [0, 1], transform: ['translateY(12px)', 'none']}, {duration: 600, delay: 150, easing: ease, fill: 'backwards'});
}
// ---- review step ----
let sent = false;
const NA = 'Not available';
const el = (tag, text, cls) => Object.assign(document.createElement(tag), {textContent: text ?? '', className: cls || ''});
const bytes = async (f, at, n) => new DataView(await f.slice(at, at + n).arrayBuffer());
const tag4 = (v, o) => String.fromCharCode(...[0, 1, 2, 3].map(i => v.getUint8(o + i)));

async function readWav(f) {
  const head = await bytes(f, 0, 12);
  if (tag4(head, 0) !== 'RIFF' || tag4(head, 8) !== 'WAVE') return {};
  let fmt, data, samples;
  for (let at = 12; at + 8 <= f.size;) {
    const c = await bytes(f, at, 8), id = tag4(c, 0), size = c.getUint32(4, true);
    if (id === 'fmt ' && size >= 16) {
      const v = await bytes(f, at + 8, Math.min(size, 40));
      let type = v.getUint16(0, true), bits = v.getUint16(14, true);
      if (type === 0xfffe && v.byteLength >= 26) { bits = v.getUint16(18, true) || bits; type = v.getUint16(24, true); }
      fmt = {type, bits, channels: v.getUint16(2, true), rate: v.getUint32(4, true), byteRate: v.getUint32(8, true)};
    }
    if (id === 'fact' && size >= 4) samples = (await bytes(f, at + 8, 4)).getUint32(0, true);
    if (id === 'data') data = Math.min(size, f.size - at - 8);
    at += 8 + size + (size & 1);
  }
  if (!fmt) return {};
  const pcm = fmt.type === 1 || fmt.type === 3;
  return {
    format: 'WAV' + ({1: ' (PCM)', 3: ' (32/64-bit float)'}[fmt.type] || ''),
    duration: data == null ? 0 : !pcm && samples ? samples / fmt.rate : data / fmt.byteRate,
    bitrate: fmt.byteRate * 8 / 1000, rate: fmt.rate, channels: fmt.channels, bits: fmt.bits
  };
}

// MP3: skip ID3v2, then walk every frame, so VBR average and duration are exact
async function readMp3(f) {
  const d = new Uint8Array(await f.arrayBuffer());
  let at = 0;
  while (d[at] === 73 && d[at + 1] === 68 && d[at + 2] === 51)
    at += 10 + (d[at + 6] << 21 | d[at + 7] << 14 | d[at + 8] << 7 | d[at + 9]) + (d[at + 5] & 16 ? 10 : 0);
  const frame = i => {
    if (d[i] !== 255 || (d[i + 1] & 0xe0) !== 0xe0) return;
    const ver = d[i + 1] >> 3 & 3, layer = d[i + 1] >> 1 & 3, br = d[i + 2] >> 4, sr = d[i + 2] >> 2 & 3;
    if (ver === 1 || layer !== 1 || !br || br === 15 || sr === 3) return; // Layer III only
    const one = ver === 3, kbps = (one ? [32,40,48,56,64,80,96,112,128,160,192,224,256,320] : [8,16,24,32,40,48,56,64,80,96,112,128,144,160])[br - 1];
    const rate = [44100, 48000, 32000][sr] / (one ? 1 : ver === 2 ? 2 : 4), mono = d[i + 3] >> 6 === 3;
    return {ver, kbps, rate, mono, one, samples: one ? 1152 : 576, len: Math.floor((one ? 144000 : 72000) * kbps / rate) + (d[i + 2] >> 1 & 1)};
  };
  const same = (a, b) => b && a.ver === b.ver && a.rate === b.rate;
  let first;
  for (const end = Math.min(d.length, at + 131072); at < end; at++) {
    const x = frame(at);
    if (x && same(x, frame(at + x.len))) { first = x; break; }
  }
  if (!first) return {};
  let n = 0, size = 0, vbr = false, kbps, i = at;
  const side = at + 4 + (first.one ? (first.mono ? 17 : 32) : (first.mono ? 9 : 17));
  if (/Xing|Info/.test(String.fromCharCode(...d.subarray(side, side + 4)))) i += first.len; // header frame holds no audio
  while (i + 4 <= d.length) {
    const x = frame(i);
    if (!same(first, x)) { i++; continue; }
    kbps ??= x.kbps;
    if (x.kbps !== kbps) vbr = true;
    n++; size += Math.min(x.len, d.length - i); i += x.len;
  }
  const duration = n * first.samples / first.rate;
  return {
    format: `MP3 (MPEG-${first.one ? 1 : first.ver === 2 ? 2 : 2.5} Layer III)`,
    duration, vbr, bitrate: vbr ? size * 8 / duration / 1000 : kbps, rate: first.rate, channels: first.mono ? 1 : 2
  };
}

let read = {};
async function fileDetails(f) {
  const wav = /\.wav$/i.test(f.name);
  if (read.file !== f) read = {file: f, info: (wav ? readWav : readMp3)(f).catch(() => ({}))};
  $('src').textContent = 'Reading your file…';
  const x = await read.info;
  if (f !== current) return;
  // Server-side confirmation goes here: once uploads are real, show what the server
  // received and verified. Until then these values come from the local file only.
  $('src').textContent = x.format ? 'Read from your original file' : "We couldn't read the audio header in this file.";
  const rows = [
    ['File name', f.name], ['Format', x.format], ['Size', (f.size / 1048576).toFixed(2) + ' MB'],
    ['Duration', x.duration > 0 && clock(x.duration)],
    ['Bitrate', x.bitrate > 0 && Math.round(x.bitrate) + ' kbps' + (x.vbr ? ' average (VBR)' : ''), 'How much audio data each second holds. Higher usually keeps more detail.'],
    ['Sample rate', x.rate && x.rate / 1000 + ' kHz'],
    ['Channels', x.channels && ({1: 'Mono', 2: 'Stereo'}[x.channels] || x.channels + ' channels')],
    ...(wav ? [['Bit depth', x.bits && x.bits + '-bit']] : [])
  ];
  $('info').replaceChildren(...rows.map(([k, v, tip]) => {
    const row = el('div'), dt = el('dt', k);
    if (tip) { dt.dataset.tip = tip; dt.tabIndex = 0; }
    row.append(dt, el('dd', v || NA));
    return row;
  }));
  $('rate').hidden = wav || !(x.bitrate > 0 && x.bitrate < 319.5);
}

// brief wash over the section being edited, from its heading to the next one
function flash(head, next) {
  const box = $('scroll');
  box.querySelector('.flash')?.remove();
  const top = head.offsetTop + parseFloat(getComputedStyle(head).paddingTop) - 12;
  const end = next ? next.offsetTop : box.lastElementChild.offsetTop + box.lastElementChild.offsetHeight + 12;
  const mark = el('i', '', 'flash');
  mark.style.cssText = `top:${top}px;height:${end - top}px`;
  box.append(mark);
  mark.animate({opacity: [0, 1, 1, 0], offset: [0, .15, .55, 1]}, {duration: 1400, easing: 'ease-out'}).onfinish = () => mark.remove();
}
function review() {
  preparePress();
  const data = new FormData(form), val = k => { const v = data.get(k); return String(v?.name ?? v ?? '').trim(); };
  const yes = k => val(k) === 'yes' ? 'Yes' : 'No';
  const people = data.getAll('person').map((p, i) => `${p}, ${data.getAll('role')[i]}`).join('\n');
  const groups = [
    [['Artist name', val('artist')], ['Email', val('email')], ['Track title', val('track_title')], ['Genre', val('genre')], ['AI used', val('ai')], val('ai') !== 'None' && ['Where AI was used', val('ai_where')]],
    [['Anyone else involved', yes('others')], people && ['People', people], ['Sample or someone else’s beat', yes('sample')], val('sample') === 'yes' && ['Permission file', val('permission')], ['Ownership', val('own') ? 'Confirmed' : '']],
    [['Cover art', val('cover')], ['About this track', val('about')], ['Link to your work', val('link')], ['Stems', val('stems')]]
  ];
  const heads = [...$('scroll').querySelectorAll('h2')];
  $('summary').replaceChildren(...groups.map((rows, i) => {
    const box = el('div', '', 'group'), top = el('div', '', 'gh'), edit = el('button', '', 'link'), list = el('dl');
    const name = heads[i].textContent.replace(' (optional)', '');
    edit.type = 'button'; edit.innerHTML = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L18.5 9.500a2.828 2.828 0 0 0-4-4L4 16v4M13.500 6.500l4 4"/></svg>'; edit.setAttribute('aria-label', 'Edit ' + name.toLowerCase());
    edit.onclick = () => { go(2); $('scroll').scrollTo({top: heads[i].getBoundingClientRect().top - $('scroll').getBoundingClientRect().top + $('scroll').scrollTop, behavior: calm.matches ? 'auto' : 'smooth'}); flash(heads[i], heads[i + 1]); };
    top.append(el('h2', name), edit);
    rows.filter(Boolean).forEach(([k, v]) => { const row = el('div'); row.append(el('dt', k), el('dd', v || 'Not added')); list.append(row); });
    box.append(top, list);
    return box;
  }));
  $('pvtitle').textContent = val('track_title'); $('pvartist').textContent = val('artist');
  $('pvimg').hidden = !coverUrl;
  if (coverUrl) $('pvimg').src = coverUrl; else $('pvimg').removeAttribute('src');
  fileDetails(current);
}
const unsure = () => { $('sure').checked = false; $('send').disabled = true; };
['input', 'change'].forEach(t => $('form').addEventListener(t, e => {
  if (e.target === $('sure')) $('send').disabled = !e.target.checked; else unsure();
  if (e.target === $('train')) document.querySelector('.onoff').textContent = e.target.checked ? 'On' : 'Off';
}));
$('send').onclick = () => {
  if (!$('sure').checked || !uploaded() || !form.checkValidity()) return;
  // Demo: no request is made. Send new FormData(form) here and wait for the server.
  sent = true;
  showCard(new FormData(form));
  pauseFade(); hideTip();
  chip.hidden = true;
  $('rscroll').hidden = $('send').parentElement.hidden = true;
  $('sent').hidden = false;
  tabs.forEach(li => li.setAttribute('aria-disabled', true));
  $('sent').querySelector('h1').focus({preventScroll: true});
};
function go(n) {
  if (sent || n === step || (n > 1 && !hasFile())) return;
  if (n === 3 && !(uploaded() && form.checkValidity())) {
    go(2);
    if (uploaded()) form.reportValidity(); else $('msg').textContent = 'Your track is still uploading.';
    return;
  }
  const from = drop.getBoundingClientRect(), first = n === 2 && step === 1 && !flown && !uploaded();
  const keepPlaying = step === 2 && n === 3;
  step = n;
  hideTip();
  stopChip();
  if (!keepPlaying) pauseFade();
  if (n === 1) $('stepUpload').classList.toggle('still', uploaded());
  if (n === 3) { $('slot').append($('player')); review(); }
  if (n === 2) $('scroll').querySelector('.intro').after($('player'));
  form.classList.toggle('two-step', n > 1);
  $('stepUpload').hidden = n !== 1;
  $('details').hidden = n !== 2;
  $('review').hidden = n !== 3;
  tabs.forEach((li, i) => { li.classList.toggle('active', i === n - 1); li.toggleAttribute('aria-current', i === n - 1); });
  // every step opens at its top (only once it is visible can it be scrolled)
  ['stepUpload', 'scroll', 'rscroll'].forEach(id => { $(id).scrollTop = 0; });
  scrollTo(0, 0);
  document.querySelector('.header').classList.remove('away');
  chip.hidden = n === 1 || (uploaded() && (told || !first));
  if (first) { flown = true; chip.hidden = false; fly(from); if (uploaded()) announce(); }
}
tabs.forEach((li, i) => {
  li.tabIndex = 0; li.setAttribute('role', 'button'); li.setAttribute('aria-disabled', i > 0);
  li.onclick = () => go(i + 1);
  li.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(i + 1); } };
});
// fades run through Web Audio, because iPhones ignore audio.volume
let actx, gain, stopTimer, stopping = false;
function ramp(to, seconds) {
  if (!actx) return;
  const g = gain.gain, t = actx.currentTime, from = g.value;
  g.cancelScheduledValues(t);
  g.setValueAtTime(from, t);
  g.linearRampToValueAtTime(to, t + seconds);
}
function playFade() {
  if (!actx) {
    actx = new AudioContext();
    gain = actx.createGain();
    gain.gain.value = 0;
    actx.createMediaElementSource(audio).connect(gain).connect(actx.destination);
  }
  actx.resume();
  clearTimeout(stopTimer);
  const wasStopping = stopping;
  stopping = false;
  if (wasStopping) { ramp(1, .35); showState(); } // changed their mind mid-fade
  else audio.play().catch(() => $('pstate').textContent = "This file can't be played");
}
function pauseFade() {
  if (audio.paused || stopping) return;
  stopping = true;
  showState();
  ramp(0, .7);
  stopTimer = setTimeout(() => audio.pause(), 720);
}
$('play').onclick = () => audio.paused || stopping ? playFade() : pauseFade();
function paint() {
  const p = audio.duration ? audio.currentTime / audio.duration : 0;
  wave.style.setProperty('--p', p * 100 + '%');
  wave.setAttribute('aria-valuenow', Math.round(p * 100));
  $('time').textContent = clock(audio.currentTime) + ' / ' + clock(audio.duration || 0);
}
const frameLoop = () => { paint(); if (!audio.paused) raf = requestAnimationFrame(frameLoop); };
function showState() {
  const on = !audio.paused && !stopping;
  $('player').classList.toggle('playing', on);
  $('play').setAttribute('aria-label', on ? 'Pause preview' : 'Play preview');
}
audio.onplay = audio.onpause = () => {
  clearTimeout(stopTimer);
  stopping = false;
  if (!audio.paused) ramp(1, .35);
  else if (actx) { gain.gain.cancelScheduledValues(0); gain.gain.value = 0; }
  showState();
  cancelAnimationFrame(raf); frameLoop();
};
audio.onloadedmetadata = audio.onseeked = paint;
const seek = p => { if (url && audio.duration) { audio.currentTime = Math.min(Math.max(p, 0), 1) * audio.duration; paint(); } };
const at = e => { const r = wave.getBoundingClientRect(); seek((e.clientX - r.left) / r.width); };
wave.onpointerdown = e => { wave.setPointerCapture(e.pointerId); at(e); };
wave.onpointermove = e => { if (wave.hasPointerCapture(e.pointerId)) at(e); };
wave.onkeydown = e => { const d = {ArrowLeft: -5, ArrowRight: 5}[e.key]; if (d) { e.preventDefault(); seek((audio.currentTime + d) / audio.duration); } };
$('back').onclick = () => go(1);
form.addEventListener('change', e => {
  const t = e.target, open = (id, on) => { $(id).disabled = !on; slide($(id), on); };
  if (t.name === 'ai') open('aiw', t.value !== 'None');
  if (t.name === 'others') open('ppl', t.value === 'yes');
  if (t.name === 'sample') open('perm', t.value === 'yes');
  const em = t.closest('.up')?.querySelector('em');
  if (em) em.textContent = t.files[0]?.name || em.dataset.empty;
});
form.addEventListener('input', e => { if (e.target.name === 'about') $('count').textContent = e.target.value.length + ' / 500'; $('msg').textContent = ''; });
// a different example on each row, so the hints show the range of roles
const examples = [['Eli Park','Producer'],['Maya Chen','Singer'],['Arjun Rao','Composer'],['Noor Ali','Lyricist'],['Sam Okafor','Featured artist'],['Lena Vogt','Instrumentalist'],['Theo Grant','Mixing engineer'],['Ines Duarte','Mastering engineer'],['Ravi Sethi','Arranger'],['Zoe Lin','Backing vocalist']];
const hints = () => document.querySelectorAll('.person').forEach((row, i) => row.querySelectorAll('input').forEach((x, k) => x.placeholder = examples[i % 10][k]));
$('add').onclick = () => { const row = document.querySelector('.person').cloneNode(true); row.querySelectorAll('.error').forEach(x => x.remove()); row.querySelectorAll('.err').forEach(x => x.classList.remove('err')); row.querySelectorAll('input').forEach(i => i.value = ''); const del = document.createElement('button'); del.type = 'button'; del.className = 'del'; del.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'; del.setAttribute('aria-label', 'Remove this person'); del.onclick = () => { row.remove(); hints(); $('add').focus({preventScroll: true}); moveCaret(true); }; row.append(del); $('add').before(row); hints(); row.hidden = true; slide(row, true, () => { $('add').scrollIntoView({block: 'nearest'}); moveCaret(true); }); row.querySelector('input').focus({preventScroll: true}); };
$('back2').onclick = () => go(2);
form.onsubmit = e => { e.preventDefault(); if (step < 3) go(step + 1); };

// genre icons (Tabler, MIT licence)
const genreIcons = {
  'Ambient': 'M3 7c3 -2 6 -2 9 0s6 2 9 0M3 17c3 -2 6 -2 9 0s6 2 9 0M3 12c3 -2 6 -2 9 0s6 2 9 0',
  'Electronic': 'M3 12h5v8h4v-16h4v8h5',
  'Film score': 'M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12M8 4l0 16M16 4l0 16M4 8l4 0M4 16l4 0M4 12l16 0M16 8l4 0M16 16l4 0',
  'Hip hop': 'M15 12.9a5 5 0 1 0 -3.902 -3.9M15 12.9l-3.902 -3.899l-7.513 8.584a2 2 0 1 0 2.827 2.83l8.588 -7.515',
  'Pop': 'M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2m0 -12a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2m-7 12a6 6 0 0 1 6 -6a6 6 0 0 1 -6 -6a6 6 0 0 1 -6 6a6 6 0 0 1 6 6',
  'Other': 'M3 17a3 3 0 1 0 6 0a3 3 0 0 0 -6 0M13 17a3 3 0 1 0 6 0a3 3 0 0 0 -6 0M9 17v-13h10v13M9 8h10',
};
const genreIcon = g => `<svg class="gi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${genreIcons[g]}"/></svg>`;

// custom dropdown (the hidden select still holds the value)
const sel = form.elements.genre, field = sel.parentElement;
field.insertAdjacentHTML('beforeend', `<button type="button" class="dd" aria-haspopup="listbox" aria-expanded="false" aria-label="Genre"><span></span><svg aria-hidden="true" data-i="chev" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-tabler icons-tabler-outline icon-tabler-chevron-down" > <path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M6 9l6 6l6 -6" /> </svg></button><ul class="menu-list" role="listbox">${[...sel.options].slice(1).map(o => `<li role="option" tabindex="-1">${genreIcon(o.text)}${o.text}<svg aria-hidden="true" data-i="tick" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-tabler icons-tabler-outline icon-tabler-check" > <path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M5 12l5 5l10 -10" /> </svg></li>`).join('')}</ul>`);
const dd = field.querySelector('.dd'), opts = [...field.querySelectorAll('[role=option]')];
const label = () => { dd.firstChild.innerHTML = sel.value ? genreIcon(sel.value) + sel.value : 'Choose a genre'; dd.classList.toggle('empty', !sel.value); opts.forEach(o => o.setAttribute('aria-selected', o.textContent.trim() === sel.value)); };
const openMenu = (on, focus = true) => {
  hideTip();
  field.classList.toggle('open', on); dd.setAttribute('aria-expanded', on);
  if (on) {
    (opts.find(o => o.textContent.trim() === sel.value) || opts[0]).focus({preventScroll: true});
    revealMenu();
  }
  else if (focus) dd.focus({preventScroll: true});
};
// scroll just far enough for the whole list to be on screen
function revealMenu() {
  const box = $('scroll'), end = field.getBoundingClientRect().bottom + field.querySelector('.menu-list').offsetHeight + 20;
  const inner = Math.min(Math.max(0, end - box.getBoundingClientRect().bottom), box.scrollHeight - box.clientHeight - box.scrollTop);
  const behavior = calm.matches ? 'auto' : 'smooth';
  if (inner > 0) box.scrollBy({top: inner, behavior});
  if (end - inner > innerHeight) scrollBy({top: end - inner - innerHeight, behavior});
}
const choose = o => { sel.value = o.textContent.trim(); sel.dispatchEvent(new Event('change', {bubbles: true})); clearError(field); label(); openMenu(false); };
dd.onclick = () => openMenu(!field.classList.contains('open'));
dd.onkeydown = e => { if (e.key === 'ArrowDown') { e.preventDefault(); openMenu(true); } };
opts.forEach((o, i) => {
  o.onclick = () => choose(o);
  o.onpointerenter = () => o.focus({preventScroll: true}); // one highlight at a time
  o.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(o); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); opts[(i + (e.key === 'ArrowDown' ? 1 : opts.length - 1)) % opts.length].focus(); }
    if (e.key === 'Escape') openMenu(false);
  };
});
field.addEventListener('focusout', e => { if (!field.contains(e.relatedTarget)) openMenu(false, false); });
label();

// tooltips
const tip = document.body.appendChild(Object.assign(document.createElement('div'), {className: 'tip'}));
tip.setAttribute('role', 'tooltip');
let tipFor, tipTimer;
const hideTip = () => { clearTimeout(tipTimer); tip.classList.remove('on'); tipFor = null; };
// pt is the cursor position; without it (keyboard focus) the tip sits on the element
function showTip(el, text, pt) {
  const r = ((el.classList.contains('up') && el.querySelector(':scope > span')) || el).getBoundingClientRect();
  tip.textContent = text;
  const w = tip.offsetWidth, h = tip.offsetHeight, x = pt ? pt.x : r.left + r.width / 2;
  const left = Math.min(Math.max(x, w / 2 + 8), document.documentElement.clientWidth - w / 2 - 8);
  const below = (pt ? pt.y : r.top) < h + 20;
  const top = pt ? (below ? pt.y + 24 : pt.y - h - 14) : (below ? r.bottom + 8 : r.top - h - 8);
  const fresh = !tip.classList.contains('on');
  if (fresh) tip.style.transition = 'none';
  tip.classList.toggle('below', below);
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
  tip.style.setProperty('--ax', Math.min(Math.max(x - left + w / 2, 10), w - 10) + 'px');
  if (fresh) { tip.offsetWidth; tip.style.transition = ''; }
  tip.classList.add('on');
}
let cursor;
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  cursor = {x: e.clientX, y: e.clientY};
  if (tipFor && tip.classList.contains('on')) showTip(tipFor, tipFor.dataset.tip, cursor);
});
const over = e => {
  if (e.type === 'pointerover') cursor = {x: e.clientX, y: e.clientY};
  const el = e.target.closest?.('[data-tip]');
  if (el === tipFor || e.pointerType === 'touch') return;
  hideTip();
  if (el) { tipFor = el; tipTimer = setTimeout(() => showTip(el, el.dataset.tip, e.type === 'pointerover' ? cursor : null), 350); }
};
addEventListener('pointerover', over);
addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) over(e); });
addEventListener('pointerdown', () => { clearTimeout(tipTimer); tip.classList.remove('on'); });
addEventListener('scroll', hideTip, true);
addEventListener('focusout', hideTip);
addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
addEventListener('resize', hideTip);
wave.addEventListener('pointerup', e => { if (e.pointerType === 'touch') hideTip(); });
wave.addEventListener('pointermove', e => { if (url && audio.duration) { const r = wave.getBoundingClientRect(); showTip(wave, clock(Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1) * audio.duration), {x: e.clientX, y: e.clientY}); } });
wave.addEventListener('pointerleave', hideTip);

// inline errors instead of browser bubbles
const holder = el => el.closest('.q, .own, .field') || el.closest('label'); // a radio group gets one message
function clearError(box) { box?.classList.remove('err'); box?.querySelector(':scope > .error')?.remove(); }
let firstBad;
form.addEventListener('invalid', e => {
  e.preventDefault();
  const box = holder(e.target);
  clearError(box); box.classList.add('err');
  box.appendChild(Object.assign(document.createElement('span'), {className: 'error', textContent: e.target.validationMessage}));
  if (!firstBad) { firstBad = box; requestAnimationFrame(() => { box.scrollIntoView({block: 'center', behavior: calm.matches ? 'auto' : 'smooth'}); (box.querySelector('.dd') || e.target).focus({preventScroll: true}); firstBad = null; }); }
}, true);
['input', 'change'].forEach(t => form.addEventListener(t, e => clearError(holder(e.target))));


// email stays a text field so the cursor position can be read. Strict check: name@domain.ending,
// no doubled or stray dots, no hyphen at the edge of a domain part, ending of 2+ letters
const mail = form.elements.email;
const atom = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+";
const strict = new RegExp(`^${atom}(\\.${atom})*@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,}$`);
const checkMail = () => mail.setCustomValidity(!mail.value || strict.test(mail.value.trim()) ? '' : 'Enter a full email, like name@example.com');
mail.addEventListener('input', checkMail);
mail.addEventListener('change', () => { mail.value = mail.value.trim(); checkMail(); });
// say so as soon as they leave the field, without pulling focus back
mail.addEventListener('blur', () => {
  checkMail();
  if (!mail.value || mail.validity.valid) return;
  const box = holder(mail);
  clearError(box);
  box.classList.add('err');
  box.appendChild(Object.assign(document.createElement('span'), {className: 'error', textContent: mail.validationMessage}));
});

// gliding text cursor
const caret = document.body.appendChild(Object.assign(document.createElement('i'), {className: 'caret'}));
const mirror = document.body.appendChild(document.createElement('div'));
caret.setAttribute('aria-hidden', 'true');
mirror.setAttribute('aria-hidden', 'true');
mirror.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none';
let typing, caretFrame, snap = true;
const typable = el => el.matches?.('.scroll input[type=text], .scroll input[type=url], .scroll textarea');
const hideCaret = () => { caret.classList.remove('on'); snap = true; };
function drawCaret() {
  const el = typing;
  if (!el || document.activeElement !== el || !el.offsetParent || el.selectionStart !== el.selectionEnd) return hideCaret();
  const cs = getComputedStyle(el), multi = el.tagName === 'TEXTAREA', px = k => parseFloat(cs[k]) || 0;
  ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'textTransform', 'textIndent', 'tabSize'].forEach(k => mirror.style[k] = cs[k]);
  const line = px('lineHeight') || px('fontSize') * 1.25;
  mirror.style.lineHeight = line + 'px';
  mirror.style.whiteSpace = multi ? 'pre-wrap' : 'pre';
  mirror.style.overflowWrap = multi ? 'break-word' : 'normal';
  mirror.style.width = multi ? el.clientWidth - px('paddingLeft') - px('paddingRight') + 'px' : 'max-content';
  const mark = document.createElement('span');
  mark.textContent = '\u200b';
  mirror.replaceChildren(el.value.slice(0, el.selectionStart), mark);
  const r = el.getBoundingClientRect(), view = el.closest('.scroll').getBoundingClientRect();
  const h = px('fontSize') * 1.3;
  const x = r.left + px('borderLeftWidth') + px('paddingLeft') + mark.offsetLeft - el.scrollLeft;
  const y = multi ? r.top + px('borderTopWidth') + px('paddingTop') + mark.offsetTop - el.scrollTop + (line - h) / 2 : r.top + (r.height - h) / 2;
  if (y < Math.max(view.top, r.top) || y + h > Math.min(view.bottom, r.bottom)) return hideCaret();
  caret.classList.toggle('snap', snap);
  caret.style.height = h + 'px';
  caret.style.transform = `translate(${Math.min(x, r.right - px('paddingRight'))}px, ${y}px)`;
  replay(caret);
  caret.classList.add('on');
  snap = false;
}
const moveCaret = jump => { if (jump === true) snap = true; cancelAnimationFrame(caretFrame); caretFrame = requestAnimationFrame(drawCaret); };
form.addEventListener('focusin', e => {
  if (!typable(e.target)) return;
  typing = e.target;
  typing.classList.add('smooth-caret');
  moveCaret(true);
});
form.addEventListener('focusout', e => {
  if (e.target !== typing) return;
  typing.classList.remove('smooth-caret');
  typing = null;
  hideCaret();
});
['input', 'keyup', 'pointerup'].forEach(t => form.addEventListener(t, () => typing && moveCaret()));
document.addEventListener('selectionchange', () => typing && moveCaret());
addEventListener('scroll', () => typing && moveCaret(true), true);
addEventListener('resize', () => typing && moveCaret(true));
// follow the field while it is still moving or resizing (entrance animation, textarea drag)
addEventListener('animationend', () => typing && moveCaret(true));
new ResizeObserver(() => typing && moveCaret(true)).observe(document.querySelector('textarea'));
document.fonts?.ready.then(() => typing && moveCaret(true));
// cover art card with preview
const coverInput = form.elements.cover, coverBox = $('cover'), coverImg = $('coverImg');
let coverUrl;
function setCover(file, problem) {
  unsure();
  if (coverUrl) URL.revokeObjectURL(coverUrl);
  coverUrl = file ? URL.createObjectURL(file) : null;
  coverBox.classList.remove('has');
  if (file) coverImg.src = coverUrl; // the class is added once the picture has loaded
  else coverInput.value = '';
  $('coverName').textContent = file ? file.name : problem || 'Choose an image';
  $('coverX').disabled = !file;
}
coverImg.onload = () => coverBox.classList.add('has');
coverImg.onerror = () => { if (coverUrl) setCover(null, "Can't preview that file. Try JPG or PNG"); };
coverInput.addEventListener('change', () => {
  const f = coverInput.files[0];
  if (f && !f.type.startsWith('image/')) return setCover(null, 'Choose an image file');
  setCover(f);
});
$('coverX').onclick = () => { setCover(null); coverInput.focus({preventScroll: true}); };
$('coverX').disabled = true;

// phones: the navbar slides away on the way down and returns on the way up
const header = document.querySelector('.header'), phone = matchMedia('(max-width:800px)');
let lastY = scrollY;
addEventListener('scroll', () => {
  const y = Math.min(Math.max(scrollY, 0), document.documentElement.scrollHeight - innerHeight); // ignore rubber-banding
  if (Math.abs(y - lastY) < 8 && y > 8) return;
  header.classList.toggle('away', phone.matches && y > lastY && y > 80);
  lastY = y;
}, {passive: true});
phone.addEventListener('change', () => header.classList.remove('away'));
header.addEventListener('focusin', () => header.classList.remove('away'));

// opens or closes a block by growing its height, so what is below glides instead of jumping.
// follow() runs on every frame, so scrolling and the cursor move with it rather than after it.
function slide(el, on, follow) {
  if (el.hidden && !on) return;
  const now = el.hidden ? null : getComputedStyle(el);
  const start = now && {height: el.getBoundingClientRect().height + 'px', marginTop: now.marginTop, opacity: now.opacity, minHeight: 0, clipPath: now.clipPath === 'none' ? 'inset(-8px)' : now.clipPath};
  el.getAnimations().forEach(a => a.cancel());
  el.hidden = false;
  if (calm.matches) { el.hidden = !on; follow?.(); return; }
  // clip-path, not overflow, so the focus ring is never cut off and then popped back at the end
  const closed = {height: '0px', marginTop: -(parseFloat(getComputedStyle(el.parentElement).rowGap) || 0) + 'px', opacity: 0, minHeight: 0, clipPath: 'inset(-8px -8px 0px -8px)'};
  const open = {height: el.getBoundingClientRect().height + 'px', marginTop: '0px', opacity: 1, minHeight: 0, clipPath: 'inset(-8px -8px -8px -8px)'};
  const anim = el.animate([start || closed, on ? open : closed], {duration: 380, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards'});
  const step = () => { if (anim.playState === 'running') { follow?.(); requestAnimationFrame(step); } };
  requestAnimationFrame(step);
  anim.onfinish = () => { el.hidden = !on; anim.cancel(); follow?.(); };
}

// gentle easing for mouse wheel scrolling; touch and the scrollbar stay native
document.querySelectorAll('.scroll').forEach(box => {
  let target = 0, pos = 0, written = 0, id = 0, then = 0;
  const stop = () => { cancelAnimationFrame(id); id = 0; };
  const step = now => {
    if (Math.abs(box.scrollTop - written) > 2) return stop(); // something else moved it
    target = Math.min(target, box.scrollHeight - box.clientHeight);
    pos += (target - pos) * (1 - Math.exp(-Math.max(now - then, 0) / 90));
    then = now;
    const near = Math.abs(target - pos) < .5;
    box.scrollTop = near ? target : pos;
    written = box.scrollTop;
    id = near ? 0 : requestAnimationFrame(step);
  };
  box.addEventListener('wheel', e => {
    if (calm.matches || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const area = e.target.closest('textarea');
    if (area && (e.deltaY < 0 ? area.scrollTop > 0 : area.scrollTop + area.clientHeight < area.scrollHeight - 1)) return;
    const max = box.scrollHeight - box.clientHeight;
    const from = id ? target : box.scrollTop;
    const next = Math.min(Math.max(from + e.deltaY * [1, 16, box.clientHeight][e.deltaMode], 0), max);
    if (max <= 0 || (!id && Math.abs(next - from) < 1)) return; // at an end: let the page scroll
    e.preventDefault();
    target = next;
    if (!id) { pos = written = box.scrollTop; then = performance.now(); id = requestAnimationFrame(step); }
  }, {passive: false});
  ['pointerdown', 'keydown'].forEach(t => box.addEventListener(t, stop));
});

// phones: the page itself no longer scrolls, so the header follows the panel that does
const scrolled = new WeakMap();
let settled = 0;
document.addEventListener('scroll', e => {
  const t = e.target;
  if (t === document || !t.matches('.scroll, .sent, #stepUpload') || !matchMedia('(max-width:600px)').matches) return;
  const y = t.scrollTop, was = scrolled.get(t) ?? 0;
  if (Math.abs(y - was) < 12 && y > 8) return;
  scrolled.set(t, y);
  const tall = header.offsetHeight, room = t.scrollHeight - t.clientHeight;
  // hiding the header makes this panel taller, so near the end the browser pulls it back up: not a real scroll
  if (performance.now() < settled || (y > 8 && room - y < tall + 8)) return;
  const away = y > was && y > 40 && room > tall * 2 + 40;
  if (away === header.classList.contains('away')) return;
  header.style.setProperty('--hh', tall + 'px');
  header.classList.toggle('away', away);
  settled = performance.now() + 450;
}, true);
document.addEventListener('click', e => { if (e.target.closest('.btn, .steps li, .gh .link')) header.classList.remove('away'); });

// plain-words message for the link field
form.elements.link.addEventListener('input', ({target}) => target.setCustomValidity(target.validity.patternMismatch ? 'Enter a web address, like www.yoursite.com' : ''));

// navigation menu: the icon toggles it; a choice, an outside click, Escape or page scroll closes it
const navBar = document.querySelector('.nav');
function setSub(open) { $('sub').classList.toggle('on', open); $('sub').inert = !open; $('more').setAttribute('aria-expanded', open); }
function setMenu(open) { navBar.classList.toggle('open', open); $('navmenu').inert = !open; $('burger').setAttribute('aria-expanded', open); if (!open) setSub(false); }
$('burger').onclick = () => setMenu(!navBar.classList.contains('open'));
$('more').onclick = () => setSub(!$('sub').classList.contains('on'));
$('navmenu').addEventListener('click', e => {
  const link = e.target.closest('a');
  if (!link) return;
  e.preventDefault(); setMenu(false);
  if ('submit' in link.dataset && !sent) go(1);
});
document.addEventListener('pointerdown', e => { if (!navBar.contains(e.target)) setMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && navBar.classList.contains('open')) { setMenu(false); $('burger').focus(); } });
document.addEventListener('scroll', e => { if (!navBar.contains(e.target)) setMenu(false); }, true);

// after "No", choosing "Yes" starts with one empty person again
document.querySelector('[name=others][value=yes]').addEventListener('change', () => {
  document.querySelectorAll('.person ~ .person').forEach(row => row.remove());
  document.querySelectorAll('.person input').forEach(i => i.value = '');
  document.querySelectorAll('.person .error').forEach(x => x.remove());
  document.querySelectorAll('.person .err').forEach(x => x.classList.remove('err'));
});

// the shared tooltip explains why Submit is greyed out, depending on whether the checkbox is in view
function sendText() {
  const box = $('sure').closest('label'), r = box.getBoundingClientRect(), view = (box.closest('.scroll') || document.documentElement).getBoundingClientRect();
  const mid = r.top + r.height / 2, seen = r.height && mid >= view.top && mid <= view.bottom; // at least half showing
  return seen ? 'Tick the checkbox to submit your track' : 'Scroll down and tick the confirmation box first';
}
const sendTip = () => { const b = $('send'); if (b.disabled) b.dataset.tip = sendText(); else { delete b.dataset.tip; if (tipFor === b) hideTip(); } };
new MutationObserver(sendTip).observe($('send'), {attributeFilter: ['disabled']});
sendTip();
// disabled buttons don't send these events up the page, so watch the footer around it
const sendBar = $('send').parentElement;
sendBar.addEventListener('pointermove', e => {
  const b = $('send'), r = b.getBoundingClientRect(), on = b.disabled && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  if (e.pointerType === 'touch') return;
  if (on && tipFor !== b) { hideTip(); tipFor = b; cursor = {x: e.clientX, y: e.clientY}; b.dataset.tip = sendText(); tipTimer = setTimeout(() => showTip(b, b.dataset.tip, cursor), 60); }
  else if (!on && tipFor === b) hideTip();
});
sendBar.addEventListener('pointerleave', hideTip);
