/* StudyDesk - all data is saved in LocalStorage */
const KEY = 'studydesk-v1';
const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const $ = id => document.getElementById(id);

// ---------- State ----------
let state = { tasks: [], classes: [], deadlines: [], subjects: [], sessions: { date: '', count: 0 } };
try { Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* ignore bad data */ }
let taskFilter = 'all';
const save = () => localStorage.setItem(KEY, JSON.stringify(state));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const todayStr = () => new Date().toISOString().slice(0, 10);

// Escape user text before putting it in innerHTML (prevents HTML injection)
// Pick a consistent color for each subject name
const col = s => 'hsl(' + ([...String(s || 'x')].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 360) + ' 60% 42%)';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), 2000);
}
function showError(id, msg) { $(id).textContent = msg; }

// ---------- Navigation ----------
document.querySelectorAll('.nav-btn').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.nav-btn, .view').forEach(el => el.classList.remove('active'));
  btn.classList.add('active'); $(btn.dataset.view).classList.add('active');
  renderAll();
}));

// ---------- Collapsible sidebar ----------
(() => {
  const SKEY = 'studenthub-sidebar', btn = $('side-toggle');
  function apply(collapsed) {
    document.body.classList.toggle('side-collapsed', collapsed);
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
    // icon-only buttons need an accessible name while their text label is hidden
    document.querySelectorAll('.nav-btn').forEach(b => {
      if (collapsed) b.setAttribute('aria-label', b.querySelector('.lbl').textContent); else b.removeAttribute('aria-label');
    });
  }
  let start = false; try { start = localStorage.getItem(SKEY) === '1'; } catch (e) { /* ignore */ }
  apply(start);
  btn.addEventListener('click', () => {
    const c = !document.body.classList.contains('side-collapsed');
    apply(c); try { localStorage.setItem(SKEY, c ? '1' : '0'); } catch (e) { /* ignore */ }
  });
  // enable the width animation only after the first paint so the saved state does not animate on load
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('side-anim')));

  // Hover / focus tooltip with a short description (fixed position so the sidebar cannot clip it)
  const TIPS = {
    overview: ['Overview', 'Your day at a glance: progress, deadlines and today\'s classes.'],
    tasks: ['To-do list', 'Add tasks and tick them off when done.'],
    schedule: ['Class schedule', 'Plan your weekly classes by day and time.'],
    deadlines: ['Deadlines', 'Keep track of assignment due dates.'],
    timer: ['Study timer', 'Focus and break sessions with a Pomodoro timer.'],
    progress: ['Progress', 'See how many lessons you finished in each subject.'],
    'quiz-app': ['Quiz', 'Take timed quizzes or make one from your notes.'],
    portfolio: ['Portfolio', 'Your student profile, skills and projects.']
  };
  const tip = document.createElement('div');
  tip.className = 'side-tip'; tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  const sidebar = document.querySelector('.sidebar');
  function showTip(el) {
    let t;
    if (el.classList.contains('nav-btn')) t = TIPS[el.dataset.view];
    else if (el.classList.contains('side-toggle')) t = [btn.getAttribute('aria-label'), 'Show or hide the sidebar labels.'];
    else if (document.body.classList.contains('side-collapsed')) t = ['StudentHub', 'All your study tools in one place.'];
    if (!t) return hideTip();
    tip.innerHTML = '<strong>' + esc(t[0]) + '</strong><span>' + esc(t[1]) + '</span>';
    const r = el.getBoundingClientRect();
    tip.style.left = (r.right + 12) + 'px';
    tip.style.top = Math.max(8, r.top + r.height / 2 - tip.offsetHeight / 2) + 'px';
    tip.classList.add('show');
  }
  const hideTip = () => tip.classList.remove('show');
  const target = e => e.target.closest('.nav-btn, .side-toggle, .brand');
  sidebar.addEventListener('mouseover', e => { const el = target(e); if (el) showTip(el); });
  sidebar.addEventListener('mouseout', hideTip);
  sidebar.addEventListener('focusin', e => { const el = target(e); if (el) showTip(el); });
  sidebar.addEventListener('focusout', hideTip);
  sidebar.addEventListener('scroll', hideTip);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
})();

// ---------- To-do list ----------
$('task-form').addEventListener('submit', e => {
  e.preventDefault();
  const text = $('task-input').value.trim();
  if (!text) return showError('task-error', 'Type a task before adding it.');
  showError('task-error', '');
  state.tasks.unshift({ id: uid(), text, done: false });
  $('task-input').value = ''; save(); renderAll(); toast('Task added');
});
$('task-filters').addEventListener('click', e => {
  if (!e.target.dataset.f) return;
  taskFilter = e.target.dataset.f;
  document.querySelectorAll('#task-filters .chip').forEach(c => c.classList.toggle('active', c === e.target));
  renderTasks();
});
function renderTasks() {
  const list = state.tasks.filter(t => taskFilter === 'all' || (taskFilter === 'done') === t.done);
  $('task-list').innerHTML = list.length ? list.map(t => `
    <li class="item ${t.done ? 'done' : ''}">
      <input type="checkbox" ${t.done ? 'checked' : ''} onchange="toggleTask('${t.id}')" aria-label="Mark complete">
      <span class="grow"><strong>${esc(t.text)}</strong></span>
      <button class="icon-btn" onclick="editTask('${t.id}')">Edit</button>
      <button class="icon-btn del" onclick="deleteTask('${t.id}')">Delete</button>
    </li>`).join('') : '<li class="empty">No tasks here. Add one above to get started.</li>';
}
function toggleTask(id) { const t = state.tasks.find(x => x.id === id); t.done = !t.done; save(); renderAll(); if (t.done) toast('Task done. Nice work!'); }
function editTask(id) {
  const t = state.tasks.find(x => x.id === id);
  const text = prompt('Edit task:', t.text);
  if (text === null) return;
  if (!text.trim()) return toast('Task cannot be empty');
  t.text = text.trim(); save(); renderAll(); toast('Task updated');
}
function deleteTask(id) { state.tasks = state.tasks.filter(t => t.id !== id); save(); renderAll(); toast('Task deleted'); }

// ---------- Class schedule ----------
$('class-day').innerHTML = DAYS.map((d, i) => `<option value="${i}">${d}</option>`).join('');
$('class-form').addEventListener('submit', e => {
  e.preventDefault();
  const subject = $('class-subject').value.trim(), start = $('class-start').value, end = $('class-end').value;
  if (!subject || !start || !end) return showError('class-error', 'Enter a subject, start time and end time.');
  if (end <= start) return showError('class-error', 'End time must be after the start time.');
  showError('class-error', '');
  state.classes.push({ id: uid(), subject, day: +$('class-day').value, start, end, room: $('class-room').value.trim() });
  e.target.reset(); save(); renderAll(); toast('Class added');
});
function deleteClass(id) { state.classes = state.classes.filter(c => c.id !== id); save(); renderAll(); }
const classRow = c => `<li class="item" style="--c:${col(c.subject)}"><span class="grow"><strong>${esc(c.subject)}</strong>
  <small>${c.start} to ${c.end}${c.room ? ' in ' + esc(c.room) : ''}</small></span>
  <button class="icon-btn del" onclick="deleteClass('${c.id}')">Delete</button></li>`;
function renderSchedule() {
  let html = '';
  DAYS.forEach((d, i) => {
    const items = state.classes.filter(c => c.day === i).sort((a, b) => a.start.localeCompare(b.start));
    if (items.length) html += `<h3 class="day-h">${d}</h3><ul class="list">${items.map(classRow).join('')}</ul>`;
  });
  $('schedule-list').innerHTML = html || '<p class="empty">No classes yet. Add your first class above.</p>';
}

// ---------- Deadlines ----------
$('dl-form').addEventListener('submit', e => {
  e.preventDefault();
  const title = $('dl-title').value.trim(), date = $('dl-date').value;
  if (!title || !date) return showError('dl-error', 'Enter a title and a due date.');
  showError('dl-error', '');
  state.deadlines.push({ id: uid(), title, subject: $('dl-subject').value.trim(), date, done: false });
  e.target.reset(); save(); renderAll(); toast('Deadline added');
});
function daysLeft(date) { return Math.round((new Date(date + 'T00:00:00') - new Date(todayStr() + 'T00:00:00')) / 864e5); }
function dueTag(d) {
  const n = daysLeft(d.date);
  if (d.done) return '<span class="tag">Submitted</span>';
  if (n < 0) return `<span class="tag late">${-n} day${n === -1 ? '' : 's'} overdue</span>`;
  if (n === 0) return '<span class="tag soon">Due today</span>';
  return `<span class="tag ${n <= 3 ? 'soon' : ''}">${n} day${n === 1 ? '' : 's'} left</span>`;
}
function toggleDl(id) { const d = state.deadlines.find(x => x.id === id); d.done = !d.done; save(); renderAll(); }
function deleteDl(id) { state.deadlines = state.deadlines.filter(d => d.id !== id); save(); renderAll(); }
function renderDeadlines() {
  const sorted = [...state.deadlines].sort((a, b) => a.done - b.done || a.date.localeCompare(b.date));
  $('dl-list').innerHTML = sorted.length ? sorted.map(d => `
    <li class="item ${d.done ? 'done' : ''}" style="--c:${col(d.subject || d.title)}">
      <input type="checkbox" ${d.done ? 'checked' : ''} onchange="toggleDl('${d.id}')" aria-label="Mark submitted">
      <span class="grow"><strong>${esc(d.title)}</strong><small>${esc(d.subject || 'No subject')} - ${d.date}</small></span>
      ${dueTag(d)}<button class="icon-btn del" onclick="deleteDl('${d.id}')">Delete</button>
    </li>`).join('') : '<li class="empty">No deadlines yet. Add an assignment above.</li>';
}

// ---------- Pomodoro timer ----------
let secs = 1500, total = 1500, interval = null, mode = 'Focus';
function drawClock() {
  const m = String(Math.floor(secs / 60)).padStart(2, '0'), s = String(secs % 60).padStart(2, '0');
  $('clock').textContent = `${m}:${s}`; $('dial').style.setProperty('--p', secs / total * 100); document.title = interval ? `${m}:${s} | StudentHub` : 'StudentHub | All your tools in one place';
}
function stopTimer() { clearInterval(interval); interval = null; $('t-start').textContent = 'Start'; }
function setMode(min, name) { $('dial').dataset.mode = name; stopTimer(); secs = total = min * 60; mode = name; $('mode-label').textContent = name; drawClock(); }
$('mode-btns').addEventListener('click', e => {
  if (!e.target.dataset.min) return;
  document.querySelectorAll('#mode-btns .chip').forEach(c => c.classList.toggle('active', c === e.target));
  setMode(+e.target.dataset.min, e.target.dataset.mode);
});
$('t-start').addEventListener('click', () => {
  if (interval) { stopTimer(); return drawClock(); }
  $('t-start').textContent = 'Pause';
  interval = setInterval(() => {
    secs--; drawClock();
    if (secs <= 0) {
      stopTimer();
      if (mode === 'Focus') {
        if (state.sessions.date !== todayStr()) state.sessions = { date: todayStr(), count: 0 };
        state.sessions.count++; save(); renderAll();
      }
      secs = total; drawClock(); toast(mode + ' finished!');
    }
  }, 1000);
});
$('t-reset').addEventListener('click', () => { stopTimer(); secs = total; drawClock(); });

// ---------- Academic progress ----------
$('pg-form').addEventListener('submit', e => {
  e.preventDefault();
  const subject = $('pg-subject').value.trim(), total = parseInt($('pg-total').value, 10);
  if (!subject || !(total >= 1)) return showError('pg-error', 'Enter a subject and a total of at least 1 lesson.');
  showError('pg-error', '');
  state.subjects.push({ id: uid(), subject, total, done: 0 });
  e.target.reset(); save(); renderAll(); toast('Subject added');
});
function bump(id, n) { const s = state.subjects.find(x => x.id === id); s.done = Math.max(0, Math.min(s.total, s.done + n)); save(); renderAll(); }
function deleteSubject(id) { state.subjects = state.subjects.filter(s => s.id !== id); save(); renderAll(); }
function renderProgress() {
  $('pg-list').innerHTML = state.subjects.length ? state.subjects.map(s => {
    const pct = Math.round(s.done / s.total * 100);
    return `<div class="panel pg" style="--c:${col(s.subject)}">
      <div class="row" style="align-items:center"><strong style="flex:1">${esc(s.subject)}</strong>
        <span class="muted">${s.done} of ${s.total} lessons (${pct}%)</span>
        <button class="icon-btn" onclick="bump('${s.id}',-1)" aria-label="Remove one lesson">-1</button>
        <button class="icon-btn" onclick="bump('${s.id}',1)" aria-label="Add one lesson">+1</button>
        <button class="icon-btn del" onclick="deleteSubject('${s.id}')">Delete</button></div>
      <div class="bar"><i style="width:${pct}%"></i></div></div>`;
  }).join('') : '<p class="empty">No subjects tracked yet. Add one to see your progress.</p>';
}

// ---------- Overview ----------
function quizCount() { try { return JSON.parse(localStorage.getItem('quizmaster-history') || '[]').length; } catch (e) { return 0; } }
function renderOverview() {
  const open = state.tasks.filter(t => !t.done).length;
  const pending = state.deadlines.filter(d => !d.done);
  const overdue = pending.filter(d => daysLeft(d.date) < 0).length;
  const lessons = state.subjects.reduce((a, s) => a + s.total, 0), doneL = state.subjects.reduce((a, s) => a + s.done, 0);
  const avg = lessons ? Math.round(doneL / lessons * 100) : 0;
  const hr = new Date().getHours();
  $('greet').textContent = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  $('ov-ring').style.setProperty('--p', avg); $('ov-ring').querySelector('b').textContent = avg + '%';
  $('nudge').textContent = overdue ? `You have ${overdue} overdue assignment${overdue > 1 ? 's' : ''}. Start with the oldest one.` : open ? `${open} task${open > 1 ? 's' : ''} left on your list.` : 'Your list is clear. Add a task or start a focus session.';
  const sess = state.sessions.date === todayStr() ? state.sessions.count : 0;
  $('stats').innerHTML = [
    [open, 'Open tasks', ''], [pending.length, 'Pending deadlines', ''],
    [overdue, 'Overdue', overdue ? 'hot' : ''], [avg + '%', 'Overall progress', ''], [sess, 'Focus sessions today', ''], [quizCount(), 'Quizzes taken', '']
  ].map(([n, l, c]) => `<div class="stat ${c}"><b>${n}</b><span>${l}</span></div>`).join('');
  const next = pending.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  $('ov-deadlines').innerHTML = next.length ? next.map(d => `<li class="item"><span class="grow"><strong>${esc(d.title)}</strong></span>${dueTag(d)}</li>`).join('') : '<li class="empty">Nothing due. Nice work.</li>';
  const day = (new Date().getDay() + 6) % 7;  // convert so Monday = 0
  const todays = state.classes.filter(c => c.day === day).sort((a, b) => a.start.localeCompare(b.start));
  $('ov-classes').innerHTML = todays.length ? todays.map(classRow.bind(null)).join('').replace(/<button.*?<\/button>/g, '') : '<li class="empty">No classes today.</li>';
}

function renderAll() { renderTasks(); renderSchedule(); renderDeadlines(); renderProgress(); renderOverview(); $('sessions').textContent = state.sessions.date === todayStr() ? state.sessions.count : 0; }
$('today').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
renderAll(); drawClock();


/* ================= QUIZ TOOL ================= */
(() => {
/* QuizMaster - question bank + game logic */
// Each question: [text, [4 options], index of correct option, explanation]
const BANK = {
  'Web Development': { icon: '💻', color: '#ff7a1a', q: [
    ['Which HTML tag creates the largest heading?', ['<h6>', '<h1>', '<head>', '<title>'], 1, '<h1> is the top-level heading. <h6> is the smallest.'],
    ['Which CSS property changes the color of text?', ['font-color', 'text-style', 'color', 'foreground'], 2, 'The color property sets the text color.'],
    ['Which keyword declares a variable that cannot be reassigned?', ['var', 'let', 'const', 'static'], 2, 'const creates a binding that cannot be reassigned.'],
    ['What does DOM stand for?', ['Document Object Model', 'Data Order Method', 'Display Output Mode', 'Digital Object Map'], 0, 'The DOM is the tree of objects that JavaScript uses to read and change a page.'],
    ['Which attribute describes an image for screen readers?', ['title', 'alt', 'src', 'name'], 1, 'The alt attribute gives text for screen readers and for broken images.'],
    ['Which array method adds an item to the end?', ['push()', 'pop()', 'shift()', 'slice()'], 0, 'push() adds to the end. pop() removes from the end.']] },
  'Science': { icon: '🔬', color: '#12a36e', q: [
    ['What is the chemical formula of water?', ['CO2', 'H2O', 'O2', 'NaCl'], 1, 'Water has two hydrogen atoms and one oxygen atom.'],
    ['Which planet is closest to the Sun?', ['Venus', 'Earth', 'Mercury', 'Mars'], 2, 'Mercury orbits closest to the Sun.'],
    ['Which gas do plants absorb for photosynthesis?', ['Oxygen', 'Nitrogen', 'Hydrogen', 'Carbon dioxide'], 3, 'Plants use carbon dioxide, water and light to make sugar and oxygen.'],
    ['Which part of the cell produces most of its energy?', ['Nucleus', 'Mitochondria', 'Ribosome', 'Membrane'], 1, 'Mitochondria produce ATP, the cell\'s energy currency.'],
    ['Which force pulls objects toward Earth?', ['Magnetism', 'Friction', 'Gravity', 'Tension'], 2, 'Gravity attracts objects with mass toward each other.'],
    ['What is the hardest natural substance?', ['Gold', 'Diamond', 'Iron', 'Quartz'], 1, 'Diamond is the hardest known natural material.']] },
  'Geography': { icon: '🌍', color: '#2f7de1', q: [
    ['What is the capital city of the Philippines?', ['Cebu', 'Davao', 'Manila', 'Baguio'], 2, 'Manila is the capital. Metro Manila also includes Quezon City and Makati.'],
    ['Which is the largest ocean?', ['Atlantic', 'Pacific', 'Indian', 'Arctic'], 1, 'The Pacific covers about one third of Earth\'s surface.'],
    ['Which river is traditionally considered the longest in Africa?', ['Congo', 'Niger', 'Zambezi', 'Nile'], 3, 'The Nile flows north into the Mediterranean Sea.'],
    ['On which continent is Egypt?', ['Asia', 'Europe', 'Africa', 'Oceania'], 2, 'Egypt is in northeast Africa, with the Sinai Peninsula in Asia.'],
    ['How many continents are there?', ['5', '6', '7', '8'], 2, 'The usual count is seven: Africa, Antarctica, Asia, Australia, Europe, North America, South America.'],
    ['Mount Everest belongs to which mountain range?', ['Andes', 'Alps', 'Rockies', 'Himalayas'], 3, 'Everest sits in the Himalayas on the Nepal and China border.']] },
  'Math': { icon: '➗', color: '#8a4fe0', q: [
    ['What is 12 × 8?', ['86', '96', '108', '88'], 1, '12 × 8 = 96.'],
    ['What is the square root of 144?', ['10', '11', '12', '14'], 2, '12 × 12 = 144.'],
    ['What do the angles of a triangle add up to?', ['90°', '180°', '270°', '360°'], 1, 'The interior angles of any triangle sum to 180°.'],
    ['What is 15% of 200?', ['20', '25', '30', '35'], 2, '10% is 20 and 5% is 10, so 15% is 30.'],
    ['Which of these is a prime number?', ['21', '27', '29', '33'], 2, '29 can only be divided by 1 and itself.'],
    ['What is pi rounded to two decimal places?', ['3.12', '3.14', '3.16', '3.41'], 1, 'Pi is about 3.14159.']] }
};
const HKEY = 'quizmaster-history';
let SECS = 20;   // seconds per question (0 means no timer)
const $ = id => document.getElementById(id);
let cat = null, custom = null, len = 5, quiz = [], idx = 0, score = 0, log = [], left = SECS, timer = null;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function getHistory() { try { return JSON.parse(localStorage.getItem(HKEY)) || []; } catch (e) { return []; } }
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.hidden = s.id !== id);
  document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('on', b.dataset.go === (id === 'history' ? 'history' : 'home')));
  if (id === 'history') renderHistory();
  if (id === 'home') renderCats();
}

// ---------- Make a quiz from the student's own notes ----------
// Words that make poor answers (too common)
const STOP = new Set(('about above after again also because been before being between both could does doing during each from have having here into just like made make many more most much must only other over same should since some such than that their them then there these they this those through under until very were what when where which while will with would your the and are for not but can was has had its you our any all out who how why one two may use used using').split(' '));

// Nearby numbers to use as wrong answers (years change by small steps)
function numberOptions(ans) {
  const n = parseInt(ans, 10), isYear = /^(1[5-9]|20)\d\d$/.test(ans);
  const steps = isYear ? [1, 2, 5, 10, 20, 50] : [1, 2, 5, 10, n > 20 ? Math.round(n / 2) : 3];
  const c = new Set();
  steps.forEach(s => { c.add(String(n + s)); if (n - s >= 0) c.add(String(n - s)); });
  c.delete(String(ans));
  return shuffle([...c]).slice(0, 3);
}

// Turn a block of text into [question, options, correctIndex, explanation] items
function makeQuestions(text, want) {
  const clean = text.replace(/\r/g, '').replace(/[ \t]+/g, ' '), seen = new Set();
  // 1. Split into sentences and keep the ones long enough to be facts
  const sents = clean.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim().replace(/^[-*#>•\s]+/, ''))
    .filter(s => s.length >= 35 && s.length <= 240 && s.split(' ').length >= 6 && !seen.has(s) && seen.add(s));
  // 2. Count how often each word appears (frequent words are likely key terms)
  const freq = {}, caps = new Set();
  (clean.toLowerCase().match(/[a-z][a-z'-]{3,}/g) || []).forEach(w => { if (!STOP.has(w)) freq[w] = (freq[w] || 0) + 1; });
  const wordPool = Object.keys(freq).sort((a, b) => freq[b] - freq[a]).slice(0, 300);
  sents.forEach(s => (s.match(/[A-Za-z0-9][\w'-]*/g) || []).forEach((w, i) => {
    if (i > 0 && /^[A-Z][a-z]{3,}/.test(w) && !STOP.has(w.toLowerCase())) caps.add(w);   // names and proper terms
  }));
  // 3. For each sentence, hide its best key term and build wrong answers
  const out = [];
  sents.forEach(s => {
    const toks = s.match(/[A-Za-z0-9][\w'-]*/g) || [], inS = new Set(toks.map(t => t.toLowerCase()));
    let best = null;
    toks.forEach((w, i) => {
      const lw = w.toLowerCase(), num = /^\d+$/.test(w), cap = /^[A-Z]/.test(w);
      if (i === 0 || STOP.has(lw) || (!num && w.length < 4)) return;
      const sc = (freq[lw] || 0) + (w.length > 6 ? 1 : 0) + (num ? 2 : 0) + (cap ? 2 : 0);
      if (!best || sc > best.sc) best = { w, num, cap, sc };
    });
    if (!best) return;
    let d;
    if (best.num) d = numberOptions(best.w);
    else if (best.cap) d = shuffle([...caps].filter(c => !inS.has(c.toLowerCase()))).slice(0, 3);
    else d = shuffle(wordPool.filter(x => !inS.has(x) && Math.abs(x.length - best.w.length) <= 3).slice(0, 40)).slice(0, 3);
    if (d.length < 3) return;
    const blank = s.replace(new RegExp('\\b' + best.w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g'), '_____');
    if (blank === s) return;
    const opts = shuffle([best.w, ...d]);
    out.push({ sc: best.sc, item: ['Fill in the blank: ' + blank, opts, opts.indexOf(best.w), 'From your notes: "' + s + '"'] });
  });
  // 4. Prefer strong questions, but mix them so each quiz differs
  out.sort((a, b) => b.sc - a.sc);
  return shuffle(out.slice(0, Math.max(want * 2, want + 5))).slice(0, want).map(o => o.item);
}

// Read a .docx (a zip file): find word/document.xml and unzip it with the browser's built-in tools
async function readDocx(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer);
  let e = buf.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip');
  let p = dv.getUint32(e + 16, true);
  for (let n = dv.getUint16(e + 10, true); n > 0; n--) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true),
      xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    if (new TextDecoder().decode(buf.slice(p + 46, p + 46 + nl)) === 'word/document.xml') {
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = buf.slice(start, start + csize);
      const xml = method === 0 ? new TextDecoder().decode(data)
        : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, ' ').replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
    }
    p += 46 + nl + xl + cl;
  }
  throw new Error('no text');
}
async function readFileText(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (ext === 'docx') return readDocx(file);
  const t = await file.text();
  return ext === 'html' ? t.replace(/<[^>]+>/g, ' ') : t;
}
$('f-go').addEventListener('click', async () => {
  const msg = $('f-msg'); msg.textContent = '';
  const want = parseInt($('f-count').value, 10), file = $('f-file').files[0];
  if (!(want >= 1 && want <= 50)) return msg.textContent = 'Enter a number of questions from 1 to 50.';
  let text = $('f-text').value, name = 'Pasted notes';
  try { if (file) { text = await readFileText(file); name = file.name; } }
  catch (e) { return msg.textContent = 'Could not read that file. Try a .txt or .docx file, or paste your notes.'; }
  if (text.trim().length < 200) return msg.textContent = 'Add more text. A few full sentences with facts, names or numbers work best.';
  const qs = makeQuestions(text, want);
  if (!qs.length) return msg.textContent = 'No questions could be made. Use full sentences that contain facts, names or numbers.';
  if (qs.length < want && !confirm(`Only ${qs.length} question${qs.length > 1 ? 's' : ''} could be made from this text. Start with ${qs.length}?`)) return;
  custom = qs; cat = 'Notes: ' + name; startQuiz();
});
$('secs').addEventListener('change', e => { SECS = +e.target.value; });

// ---------- Home ----------
function renderCats() {
  const hist = getHistory();
  $('cats').innerHTML = Object.entries(BANK).map(([name, c]) => {
    const best = hist.filter(h => h.cat === name).reduce((m, h) => Math.max(m, h.pct), -1);
    return `<button class="cat ${cat === name ? 'on' : ''}" style="--c:${c.color}" data-cat="${name}">
      <span class="ic">${c.icon}</span><strong>${name}</strong>
      <small>${c.q.length} questions${best >= 0 ? ' - best ' + best + '%' : ''}</small></button>`;
  }).join('');
}
$('cats').addEventListener('click', e => {
  const b = e.target.closest('.cat'); if (!b) return;
  cat = b.dataset.cat; custom = null; $('home-err').textContent = ''; renderCats();
});
$('lens').addEventListener('click', e => {
  if (!e.target.dataset.n) return;
  len = +e.target.dataset.n;
  document.querySelectorAll('#lens button').forEach(b => b.classList.toggle('on', b === e.target));
});
$('start').addEventListener('click', () => {
  if (!cat || custom) return $('home-err').textContent = 'Choose a subject first.';
  startQuiz();
});

// ---------- Quiz ----------
function startQuiz() {
  const pool = custom || BANK[cat].q;
  quiz = shuffle(pool).slice(0, custom ? custom.length : len).map(([q, opts, a, ex]) => ({ q, opts: shuffle(opts), correct: opts[a], ex }));
  idx = 0; score = 0; log = [];
  show('quiz'); showQuestion();
}
function showQuestion() {
  const q = quiz[idx];
  $('q-count').textContent = `Question ${idx + 1} of ${quiz.length}`;
  $('q-cat').textContent = cat;
  $('q-progress').style.width = (idx / quiz.length * 100) + '%';
  $('q-text').textContent = q.q;
  $('opts').innerHTML = q.opts.map((o, i) => `<button class="opt" data-i="${i}"><b>${'ABCD'[i]}</b><span>${esc(o)}</span></button>`).join('');
  $('fb').hidden = true; $('next').hidden = true;
  left = SECS; drawTime();
  $('q-time').hidden = $('q-timebar').parentElement.hidden = !SECS;
  const bar = $('q-timebar'); bar.style.transition = 'none'; bar.style.width = '100%';
  void bar.offsetWidth; bar.style.transition = 'width ' + SECS + 's linear'; bar.style.width = '0%';   // bar empties over the full time  // restart the bar animation
  clearInterval(timer);
  if (SECS) timer = setInterval(() => { left--; drawTime(); if (left <= 0) answer(null); }, 1000);
}
function drawTime() { $('q-time').textContent = left; $('q-time').classList.toggle('low', left <= 5); }
$('opts').addEventListener('click', e => { const b = e.target.closest('.opt'); if (b) answer(quiz[idx].opts[+b.dataset.i]); });
function answer(choice) {
  clearInterval(timer);
  const q = quiz[idx], ok = choice === q.correct;
  if (ok) score++;
  log.push({ q: q.q, picked: choice, correct: q.correct, ex: q.ex });
  document.querySelectorAll('.opt').forEach(b => {
    const text = q.opts[+b.dataset.i]; b.disabled = true;
    if (text === q.correct) b.classList.add('right'); else if (text === choice) b.classList.add('wrong');
  });
  $('q-timebar').style.width = $('q-timebar').getBoundingClientRect().width / $('q-timebar').parentElement.getBoundingClientRect().width * 100 + '%';
  $('fb').hidden = false; $('fb').classList.toggle('bad', !ok);
  $('fb-title').textContent = ok ? 'Correct!' : choice === null ? 'Time is up.' : 'Not quite.';
  $('fb-text').textContent = (ok ? '' : `The answer is ${q.correct}. `) + q.ex;
  $('next').textContent = idx === quiz.length - 1 ? 'See results' : 'Next question';
  $('next').hidden = false; $('next').focus();
}
$('next').addEventListener('click', () => { idx++; idx < quiz.length ? showQuestion() : finish(); });

// ---------- Results ----------
function finish() {
  const pct = Math.round(score / quiz.length * 100);
  const hist = getHistory();
  hist.unshift({ cat, score, total: quiz.length, pct, date: new Date().toISOString() });
  localStorage.setItem(HKEY, JSON.stringify(hist.slice(0, 50)));
  $('r-score').textContent = score; $('r-total').textContent = ' / ' + quiz.length; $('r-pct').textContent = pct + '% correct';
  $('r-msg').textContent = pct === 100 ? 'Perfect score!' : pct >= 70 ? 'Great job!' : pct >= 40 ? 'Good effort. Review and try again.' : 'Keep practicing. You will get there.';
  $('review').innerHTML = log.map((l, i) => `<div class="rev ${l.picked === l.correct ? '' : 'bad'}">
    <strong>${i + 1}. ${esc(l.q)}</strong>
    <p>Your answer: ${l.picked === null ? 'No answer (time ran out)' : esc(l.picked)}${l.picked === l.correct ? '' : ' | Correct: ' + esc(l.correct)}</p>
    <p>${esc(l.ex)}</p></div>`).join('');
  show('results');
}
$('again').addEventListener('click', startQuiz);
$('to-home').addEventListener('click', () => show('home'));

// ---------- History ----------
function renderHistory() {
  const h = getHistory();
  $('hist-list').innerHTML = h.length ? h.map(x => `<div class="hrow"><div><strong>${esc(x.cat)}</strong>
    <small>${new Date(x.date).toLocaleString()}</small></div><div><span class="pct">${+x.pct}%</span> <small>${+x.score}/${+x.total}</small></div></div>`).join('')
    : '<p class="empty">No quizzes yet. Finish a quiz and your score will appear here.</p>';
  $('clear').hidden = !h.length;
}
$('clear').addEventListener('click', () => { if (confirm('Delete all quiz history?')) { localStorage.removeItem(HKEY); renderHistory(); } });
document.querySelector('.nav').addEventListener('click', e => {
  if (!e.target.dataset.go) return;
  clearInterval(timer); show(e.target.dataset.go);
});
renderCats();

// Stop the quiz if the user opens another tool from the sidebar
document.querySelector('.sidebar').addEventListener('click', e => {
  const b = e.target.closest('.nav-btn');
  if (b && b.dataset.view !== 'quiz-app' && !$('quiz').hidden) { clearInterval(timer); show('home'); }
});
})();


/* ================= PORTFOLIO TOOL ================= */
(() => {
  /* ---------- EDIT YOUR DETAILS HERE ---------- */
  const PROFILE = {
    name: 'Your Name',
    role: 'BSIT Student | Web Systems and Technologies',
    tagline: 'I build responsive, user-friendly websites with HTML, CSS and JavaScript.',
    email: 'you@email.com',
    github: 'https://github.com/yourname',
    about: ['I am a Bachelor of Science in Information Technology student specializing in Web Systems and Technologies. I enjoy turning ideas into clean, working interfaces.',
            'Right now I am building a collection of front-end projects, such as dashboards, quiz tools and business systems, to practice real-world UI/UX and programming skills.'],
    education: [
      { school: 'Your University', course: 'BS Information Technology, Web Systems and Technologies', years: 'Year - Present', note: 'Relevant courses: Web Development, Database Systems, Human-Computer Interaction' },
      { school: 'Your Senior High School', course: 'Strand or Track (for example ICT)', years: 'Year - Year', note: 'Honors or awards' }],
    skills: [['HTML5', 90], ['CSS3 and Responsive Design', 85], ['JavaScript (Vanilla)', 75], ['Git and GitHub', 70], ['UI/UX Design Basics', 65], ['MySQL', 60]],
    languages: [['JavaScript', 4], ['HTML and CSS', 5], ['Python', 3], ['PHP', 3], ['Java', 3], ['SQL', 3]],
    projects: [
      { title: 'StudentHub: Study Tools', cat: 'Productivity', color: '#2a2f8f', view: 'overview', tags: ['HTML', 'CSS', 'JavaScript', 'LocalStorage'], text: 'To-do list, class schedule, deadline tracker, Pomodoro timer and progress tracking in one dashboard.' },
      { title: 'QuizMaster', cat: 'Education', color: '#ff7a1a', view: 'quiz-app', tags: ['JavaScript', 'File upload', 'Timers'], text: 'Timed quizzes with history, plus a generator that turns uploaded notes into questions.' }],
    certs: [{ title: 'Responsive Web Design', org: 'Issuer name', year: 'Year' }, { title: 'JavaScript Fundamentals', org: 'Issuer name', year: 'Year' }, { title: "Dean's Lister", org: 'Your University', year: 'Year' }]
  };
  const SECTIONS = [['pf-top', 'Home'], ['pf-about', 'About'], ['pf-edu', 'Education'], ['pf-skills', 'Skills'], ['pf-projects', 'Projects'], ['pf-certs', 'Certificates'], ['pf-contact', 'Contact']];
  const DEFAULT = PROFILE, $ = id => document.getElementById(id);
  const PKEY = 'portfolio-profile';
  const toObj = a => a.map(x => Array.isArray(x) ? { n: x[0], v: x[1] } : x);
  function loadProfile() {
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (x) { /* ignore bad data */ }
    const p = { ...DEFAULT, ...saved };
    if (!Array.isArray(p.projects)) p.projects = DEFAULT.projects;
    if (typeof p.photo !== 'string' || !p.photo.startsWith('data:image/')) p.photo = '';
    p.skills = toObj(p.skills); p.languages = toObj(p.languages);
    return p;
  }
  let P = loadProfile();
  const initialsOf = n => n.split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MKEY = 'portfolio-messages';
  let filter = 'All';

  function renderProjects() {
    if (filter !== 'All' && !P.projects.some(p => p.cat === filter)) filter = 'All';
    const cats = ['All', ...new Set(P.projects.map(p => p.cat))];
    $('pf-filters').innerHTML = cats.map(c => `<button class="chip ${c === filter ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
    $('pf-projects-list').innerHTML = P.projects.filter(p => filter === 'All' || p.cat === filter).map(p => `
      <article class="pf-card"><div class="pf-thumb" style="--c:${p.color}">${esc(p.title[0])}</div>
        <div class="in"><strong>${esc(p.title)}</strong><small>${esc(p.cat)}</small><p>${esc(p.text)}</p>
          <div class="pf-tags">${p.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
          ${p.view ? `<button class="btn" data-open="${esc(p.view)}">Open project</button>` : ''}</div></article>`).join('') || '<p class="muted">No projects yet. Use Edit profile to add one.</p>';
  }

  function render() {
    $('pf-nav').innerHTML = SECTIONS.map(([id, l]) => `<button class="chip" data-go="${id}">${l}</button>`).join('');
    const initials = initialsOf(P.name);
    $('pf-body').innerHTML = `
    <header class="pf-hero" id="pf-top"><div><h2>${esc(P.name)}</h2><p class="pf-role">${esc(P.role)}</p><p>${esc(P.tagline)}</p>
      <div class="row"><button class="btn" style="background:var(--hi);color:var(--ink)" data-go="pf-projects">View my projects</button>
      <button class="btn ghost" data-go="pf-contact">Contact me</button>
      <button class="btn ghost" data-edit>&#9998; Edit profile</button></div></div><div class="pf-avatar${P.photo ? ' has-photo' : ''}" aria-hidden="true">${P.photo ? `<img src="${esc(P.photo)}" alt="">` : esc(initials)}</div></header>
    <section class="pf-sec" id="pf-about"><h3>About me</h3>${P.about.map(t => `<p style="max-width:70ch;margin-bottom:.7rem">${esc(t)}</p>`).join('')}</section>
    <section class="pf-sec" id="pf-edu"><h3>Education</h3><div class="pf-tl">${P.education.map(e => `<div><strong>${esc(e.school)}</strong><br>${esc(e.course)}<br><small>${esc(e.years)} - ${esc(e.note)}</small></div>`).join('')}</div></section>
    <section class="pf-sec" id="pf-skills"><h3>Skills</h3><div class="pf-two">
      <div class="panel"><h3 style="font-size:1.05rem">Technical skills</h3>${P.skills.map(({ n, v }) => `<div class="pf-skill"><div><span>${esc(n)}</span><span>${v}%</span></div><div class="bar"><i style="width:${v}%"></i></div></div>`).join('')}</div>
      <div class="panel"><h3 style="font-size:1.05rem">Programming languages</h3>${P.languages.map(({ n, v }) => `<div class="pf-lang"><span>${esc(n)}</span><span class="pf-dots" role="img" aria-label="${v} out of 5">${'●'.repeat(v)}${'○'.repeat(5 - v)}</span></div>`).join('')}</div></div></section>
    <section class="pf-sec" id="pf-projects"><h3>Projects</h3><div class="filters" id="pf-filters"></div><div class="pf-projects" id="pf-projects-list"></div></section>
    <section class="pf-sec" id="pf-certs"><h3>Certificates and achievements</h3><div class="pf-certs">${P.certs.map(c => `<div class="panel"><strong>${esc(c.title)}</strong><br><small>${esc(c.org)} - ${esc(c.year)}</small></div>`).join('')}</div></section>
    <section class="pf-sec" id="pf-contact"><h3>Contact</h3>
      <p class="muted" style="margin-bottom:.8rem">Email: ${esc(P.email)} | GitHub: <a href="${esc(P.github)}" target="_blank" rel="noopener">${esc(P.github)}</a></p>
      <form class="pf-form" id="pf-form" novalidate>
        <input id="pf-n" placeholder="Your name" maxlength="60" aria-label="Your name"><input id="pf-e" type="email" placeholder="Your email" maxlength="80" aria-label="Your email">
        <textarea id="pf-m" rows="5" placeholder="Your message" maxlength="1000" aria-label="Your message"></textarea>
        <button class="btn" style="justify-self:start">Send message</button><p class="error" id="pf-msg" role="status"></p></form></section>`;
    renderProjects();
  }

  // Navigation, filters and "open project" buttons (event delegation)
  $('portfolio').addEventListener('click', e => {
    const go = e.target.closest('[data-go]'), cat = e.target.closest('[data-cat]'), open = e.target.closest('[data-open]');
    if (e.target.closest('[data-edit]')) openEditor();
    if (go) $(go.dataset.go).scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (cat) { filter = cat.dataset.cat; renderProjects(); }
    if (open) document.querySelector(`.nav-btn[data-view="${open.dataset.open}"]`)?.click();
  });
  // Contact form: validate, then save to LocalStorage
  $('portfolio').addEventListener('submit', e => {
    e.preventDefault();
    const n = $('pf-n').value.trim(), em = $('pf-e').value.trim(), m = $('pf-m').value.trim(), msg = $('pf-msg');
    msg.className = 'error';
    if (!n) return msg.textContent = 'Enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return msg.textContent = 'Enter a valid email address, like name@example.com.';
    if (m.length < 10) return msg.textContent = 'Write a message of at least 10 characters.';
    let all = []; try { all = JSON.parse(localStorage.getItem(MKEY)) || []; } catch (x) { /* ignore */ }
    all.push({ n, em, m, date: new Date().toISOString() }); localStorage.setItem(MKEY, JSON.stringify(all));
    e.target.reset(); msg.className = 'pf-ok'; msg.textContent = 'Message sent. Thank you, ' + n + '!';
  });

  /* ---------- Profile editor ---------- */
  const LISTS = {
    education: { title: 'Education', f: [['school', 'School'], ['course', 'Course'], ['years', 'Years'], ['note', 'Notes']] },
    skills: { title: 'Technical skills (level 0-100)', f: [['n', 'Skill'], ['v', 'Level', 0, 100]] },
    languages: { title: 'Programming languages (level 1-5)', f: [['n', 'Language'], ['v', 'Level', 1, 5]] },
    certs: { title: 'Certificates and achievements', f: [['title', 'Title'], ['org', 'Issuer'], ['year', 'Year']] }
  };
  const dlg = document.createElement('dialog');
  dlg.className = 'pe-dialog'; dlg.setAttribute('aria-label', 'Edit profile');
  document.body.appendChild(dlg);

  const rowHTML = (key, item = {}) => `<div class="pe-row" data-list="${key}">${LISTS[key].f.map(([k, label, min, max]) =>
    min === undefined
      ? `<input data-k="${k}" placeholder="${label}" aria-label="${label}" maxlength="120" value="${esc(item[k] ?? '')}">`
      : `<input data-k="${k}" type="number" min="${min}" max="${max}" placeholder="${label}" aria-label="${label}" value="${esc(item[k] ?? '')}">`).join('')}
    <button type="button" class="btn ghost pe-del" aria-label="Remove row">&times;</button></div>`;
  const listHTML = key => `<fieldset class="pe-group"><legend>${LISTS[key].title}</legend>
    <div class="pe-rows" id="pe-${key}">${P[key].map(i => rowHTML(key, i)).join('')}</div>
    <button type="button" class="btn ghost pe-add" data-add="${key}">+ Add</button></fieldset>`;

  const viewOptions = sel => [['', 'No link (hide button)'], ...[...document.querySelectorAll('.nav-btn')].map(b => [b.dataset.view, b.lastChild.textContent.trim()])]
    .map(([v, l]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const projHTML = (p = {}) => `<div class="pe-proj">
    <div class="pe-proj-top">
      <input data-k="title" placeholder="Project title" aria-label="Project title" maxlength="60" value="${esc(p.title ?? '')}">
      <input data-k="cat" placeholder="Category" aria-label="Category" maxlength="30" value="${esc(p.cat ?? '')}">
      <input data-k="color" type="color" aria-label="Card color" value="${/^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#2a2f8f'}">
      <button type="button" class="btn ghost pe-del-proj" aria-label="Remove project">&times;</button>
    </div>
    <textarea data-k="text" rows="2" placeholder="Short description" aria-label="Description" maxlength="300">${esc(p.text ?? '')}</textarea>
    <div class="pe-proj-bot">
      <input data-k="tags" placeholder="Tags, separated by commas" aria-label="Tags" maxlength="120" value="${esc((p.tags || []).join(', '))}">
      <select data-k="view" aria-label="Opens which tool">${viewOptions(p.view ?? '')}</select>
    </div></div>`;
  const projectsHTML = () => `<fieldset class="pe-group"><legend>Projects</legend>
    <div class="pe-rows" id="pe-projects">${P.projects.map(projHTML).join('')}</div>
    <button type="button" class="btn ghost pe-add" data-add="projects">+ Add project</button></fieldset>`;
  function collectProjects() {
    return [...dlg.querySelectorAll('.pe-proj')].map(r => {
      const g = k => r.querySelector(`[data-k="${k}"]`).value.trim();
      return { title: g('title'), cat: g('cat') || 'General', color: g('color') || '#2a2f8f', view: g('view'), text: g('text'),
               tags: g('tags').split(',').map(t => t.trim()).filter(Boolean) };
    }).filter(p => p.title);   // skip projects without a title
  }

  let pendingPhoto = '';
  const setPreview = () => {
    $('pe-prev').innerHTML = pendingPhoto ? `<img src="${esc(pendingPhoto)}" alt="Profile picture preview">` : esc(initialsOf($('pe-name').value) || '?');
    $('pe-photo-rm').hidden = !pendingPhoto;
  };
  // Crop to a centered square and shrink, so the saved picture stays small in LocalStorage
  const readPhoto = file => new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const S = 400, s = Math.min(img.width, img.height), c = document.createElement('canvas');
      c.width = c.height = S;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, S, S);
      x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, S, S);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    img.src = url;
  });

  function openEditor() {
    pendingPhoto = P.photo || '';
    dlg.innerHTML = `<form id="pe-form" novalidate>
      <h3>Edit profile</h3>
      <div class="pe-photo">
        <div class="pe-photo-prev" id="pe-prev"></div>
        <div class="pe-photo-ctl">
          <strong>Profile picture</strong>
          <small>JPG, PNG or WebP. It is cropped to a square.</small>
          <div class="row"><button type="button" class="btn ghost" id="pe-choose">Choose photo</button>
            <button type="button" class="btn ghost" id="pe-photo-rm">Remove photo</button></div>
          <input type="file" id="pe-file" accept="image/*" hidden>
          <p class="error" id="pe-photo-err" role="alert"></p>
        </div>
      </div>
      <div class="pe-grid">
        <label>Full name<input id="pe-name" maxlength="60" value="${esc(P.name)}"></label>
        <label>Role / course<input id="pe-role" maxlength="100" value="${esc(P.role)}"></label>
        <label class="wide">Tagline<input id="pe-tagline" maxlength="160" value="${esc(P.tagline)}"></label>
        <label>Email<input id="pe-email" type="email" maxlength="80" value="${esc(P.email)}"></label>
        <label>GitHub link<input id="pe-github" maxlength="120" value="${esc(P.github)}"></label>
        <label class="wide">About me <small>(separate paragraphs with a blank line)</small>
          <textarea id="pe-about" rows="6" maxlength="2000">${esc(P.about.join('\n\n'))}</textarea></label>
      </div>
      ${['education', 'skills', 'languages', 'projects', 'certs'].map(k => k === 'projects' ? projectsHTML() : listHTML(k)).join('')}
      <p class="error" id="pe-err" role="alert"></p>
      <div class="pe-actions">
        <button type="button" class="btn ghost" id="pe-reset">Reset to defaults</button>
        <span class="pe-spacer"></span>
        <button type="button" class="btn ghost" id="pe-cancel">Cancel</button>
        <button class="btn">Save profile</button>
      </div></form>`;
    setPreview();
    dlg.showModal();
  }

  function collect(key) {
    return [...dlg.querySelectorAll(`.pe-row[data-list="${key}"]`)].map(r => {
      const o = {}; r.querySelectorAll('[data-k]').forEach(i => o[i.dataset.k] = i.value.trim());
      return o;
    }).filter(o => Object.values(o)[0]);   // skip rows whose first field is empty
  }

  dlg.addEventListener('click', e => {
    const add = e.target.closest('[data-add]'), del = e.target.closest('.pe-del');
    if (add && add.dataset.add === 'projects') {
      $('pe-projects').insertAdjacentHTML('beforeend', projHTML()); $('pe-projects').lastElementChild.querySelector('input').focus(); return;
    }
    const dp = e.target.closest('.pe-del-proj'); if (dp) dp.closest('.pe-proj').remove();
    if (add) { $('pe-' + add.dataset.add).insertAdjacentHTML('beforeend', rowHTML(add.dataset.add)); $('pe-' + add.dataset.add).lastElementChild.querySelector('input').focus(); }
    if (del) del.closest('.pe-row').remove();
    if (e.target.id === 'pe-cancel') dlg.close();
    if (e.target.id === 'pe-reset' && confirm('Reset your profile to the default details?')) {
      localStorage.removeItem(PKEY); P = loadProfile(); render(); dlg.close(); toast('Profile reset');
    }
    if (e.target.id === 'pe-choose') $('pe-file').click();
    if (e.target.id === 'pe-photo-rm') { pendingPhoto = ''; setPreview(); }
    if (e.target === dlg) dlg.close();   // click on backdrop
  });

  dlg.addEventListener('input', e => { if (e.target.id === 'pe-name' && !pendingPhoto) setPreview(); });
  dlg.addEventListener('change', async e => {
    if (e.target.id !== 'pe-file') return;
    const f = e.target.files[0], err = $('pe-photo-err'); e.target.value = ''; err.textContent = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) { err.textContent = 'Please choose an image file (JPG, PNG or WebP).'; return; }
    if (f.size > 15 * 1024 * 1024) { err.textContent = 'That image is too large. Choose one under 15 MB.'; return; }
    try { pendingPhoto = await readPhoto(f); setPreview(); } catch (x) { err.textContent = 'That image could not be read. Try another file.'; }
  });

  dlg.addEventListener('submit', e => {
    e.preventDefault();
    const err = $('pe-err'), v = id => $(id).value.trim();
    const name = v('pe-name'), email = v('pe-email'), github = v('pe-github');
    if (!name) return err.textContent = 'Enter your name.';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err.textContent = 'Enter a valid email address, like name@example.com.';
    if (github && !/^https?:\/\//i.test(github)) return err.textContent = 'GitHub link must start with http:// or https://';
    const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(x)) || lo));
    const next = {
      name, role: v('pe-role'), tagline: v('pe-tagline'), email, github,
      about: v('pe-about').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean),
      education: collect('education'),
      skills: collect('skills').map(s => ({ n: s.n, v: clamp(s.v, 0, 100) })),
      languages: collect('languages').map(s => ({ n: s.n, v: clamp(s.v, 1, 5) })),
      certs: collect('certs'),
      projects: collectProjects(),
      photo: pendingPhoto
    };
    const toStore = next;
    try { localStorage.setItem(PKEY, JSON.stringify(toStore)); } catch (x) { return err.textContent = 'Could not save (storage is full or blocked).'; }
    P = loadProfile(); render(); dlg.close(); toast('Profile saved');
  });
  render();
})();