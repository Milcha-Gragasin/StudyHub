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
