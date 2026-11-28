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
const HKEY = 'quizmaster-history', SECS = 20;
const $ = id => document.getElementById(id);
let cat = null, len = 5, quiz = [], idx = 0, score = 0, log = [], left = SECS, timer = null;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function getHistory() { try { return JSON.parse(localStorage.getItem(HKEY)) || []; } catch (e) { return []; } }
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.hidden = s.id !== id);
  document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('on', b.dataset.go === (id === 'history' ? 'history' : 'home')));
  if (id === 'history') renderHistory();
  if (id === 'home') renderCats();
}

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
  cat = b.dataset.cat; $('home-err').textContent = ''; renderCats();
});
$('lens').addEventListener('click', e => {
  if (!e.target.dataset.n) return;
  len = +e.target.dataset.n;
  document.querySelectorAll('#lens button').forEach(b => b.classList.toggle('on', b === e.target));
});
$('start').addEventListener('click', () => {
  if (!cat) return $('home-err').textContent = 'Choose a subject first.';
  startQuiz();
});

// ---------- Quiz ----------
function startQuiz() {
  quiz = shuffle(BANK[cat].q).slice(0, len).map(([q, opts, a, ex]) => ({ q, opts: shuffle(opts), correct: opts[a], ex }));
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
  const bar = $('q-timebar'); bar.style.transition = 'none'; bar.style.width = '100%';
  void bar.offsetWidth; bar.style.transition = ''; bar.style.width = '0%';  // restart the bar animation
  clearInterval(timer);
  timer = setInterval(() => { left--; drawTime(); if (left <= 0) answer(null); }, 1000);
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
