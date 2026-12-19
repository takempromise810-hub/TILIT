import {
  auth,
  enrollOrVerifySensor,
  watchAuth,
  loginEmail,
  registerEmail,
  logoutUser
} from './firebase-tilit.js';

const $ = id => document.getElementById(id);
let currentUser = null;
let sensorUnlocked = false;
let authBusy = false;

function setScanUI(active, text) {
  $('finger').classList.toggle('on', active);
  $('ring').classList.toggle('on', active);
  $('line').classList.toggle('on', active);
  $('bar').style.width = active ? '100%' : '0%';
  $('status').textContent = text;
}

function unlockApp() {
  sensorUnlocked = true;
  $('status').textContent = '✅ Verified. Welcome back, Champion of TILIT';
  if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
  setTimeout(() => {
    $('login').style.display = 'none';
    $('blof').style.display = 'flex';
    dimBlof();
    showHome();
  }, 600);
}

function lockApp() {
  sensorUnlocked = false;
  hideAll();
  $('blof').style.display = 'none';
  $('bottomNav').style.display = 'none';
  $('login').style.display = 'flex';
  setScanUI(false, '🔒 Locked. Scan your fingerprint sensor to enter.');
}

async function signOutUser() {
  await logoutUser();
  lockApp();
}

watchAuth(user => {
  currentUser = user;
  $('profileUid').textContent = user ? `${user.email} (${user.uid})` : 'Not signed in';
  $('authHint').textContent = user
    ? `Signed in as ${user.email}. Tap the sensor to enroll or verify.`
    : 'Sign in once to link your biometric lock & cloud backup.';
});

$('signInBtn').addEventListener('click', async () => {
  try {
    await loginEmail($('authEmail').value.trim(), $('authPass').value);
    $('status').textContent = 'Signed in. Now scan your sensor.';
  } catch (e) {
    $('status').textContent = `❌ ${e.message}`;
  }
});

$('signUpBtn').addEventListener('click', async () => {
  try {
    await registerEmail($('authEmail').value.trim(), $('authPass').value);
    $('status').textContent = 'Account created. Tap sensor to enroll.';
  } catch (e) {
    $('status').textContent = `❌ ${e.message}`;
  }
});

$('btn').addEventListener('click', async e => {
  e.preventDefault();
  if (authBusy) return;
  if (!currentUser) {
    setScanUI(false, 'Sign in with email/password first.');
    return;
  }
  authBusy = true;
  try {
    setScanUI(true, 'Touch your device fingerprint sensor...');
    const res = await enrollOrVerifySensor(currentUser.uid, 'TILIT Champion');
    if (res.mode === 'enrolled') {
      setScanUI(false, '✅ Fingerprint enrolled! Tap again to verify.');
    } else {
      unlockApp();
    }
  } catch (err) {
    setScanUI(false, `🔒 ${err.message || 'Sensor verification failed.'}`);
    if (navigator.vibrate) navigator.vibrate([200, 80, 200]);
  } finally {
    authBusy = false;
  }
});

function hideAll() {
  $('home').style.display = 'none';
  $('menuPage').style.display = 'none';
  $('biblePage').style.display = 'none';
  $('mentorPage').style.display = 'none';
  $('profilePage').style.display = 'none';
  $('chatInputBar').style.display = 'none';
}

function showHome() {
  if (!sensorUnlocked) return;
  hideAll();
  $('home').style.display = 'block';
  window.scrollTo(0, 0);
}

function showMenu() {
  if (!sensorUnlocked) return;
  hideAll();
  $('menuPage').style.display = 'block';
  window.scrollTo(0, 0);
}

function showBible() {
  if (!sensorUnlocked) return;
  hideAll();
  $('biblePage').style.display = 'block';
  showBooks();
  window.scrollTo(0, 0);
}

function showProfile() {
  if (!sensorUnlocked) return;
  hideAll();
  $('profilePage').style.display = 'block';
  window.scrollTo(0, 0);
}

let mentorStarted = false;
let chatHistory = [];
let mentrolRole = localStorage.getItem('tilit_mentrol_role') || 'mentor';

function setMentrolRole(role) {
  mentrolRole = role;
  localStorage.setItem('tilit_mentrol_role', role);
  document.querySelectorAll('[data-role-btn]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.roleBtn === role);
  });
  addMsg(
    role === 'mentor'
      ? '🧭 MENTROL switched to MENTOR mode for TILIT (2027 DOMINION).'
      : '🎓 MENTROL switched to MENTEE mode: I will ask questions and check your explanation.',
    'mentrol'
  );
}

function showMentor() {
  if (!sensorUnlocked) return;
  hideAll();
  $('mentorPage').style.display = 'block';
  $('chatInputBar').style.display = 'flex';
  if (!mentorStarted) {
    mentorStarted = true;
    addMsg("TILIT Champion 💚\n\nI am MENTROL, your AI mentor & mentee.\n2027 is your Year for DOMINION 👑", 'mentrol');
  }
  window.scrollTo(0, document.body.scrollHeight);
}

function addMsg(text, who) {
  const d = document.createElement('div');
  d.className = 'msg ' + who;
  d.textContent = text;
  $('chatBox').appendChild(d);
  window.scrollTo(0, document.body.scrollHeight);
  return d;
}

async function mentorAI(userText) {
  const typing = addMsg('MENTROL is thinking... 🧠', 'mentrol');
  const persona = mentrolRole === 'mentor'
    ? 'Act as MENTROL (Mentor) inside TILIT. Motto: RESISTANCE - DELIGHT - PEACE. Short firm Christian coaching for Champion.'
    : 'Act as MENTROL (Mentee) inside TILIT. Restate what Champion taught, ask 1-2 sharp questions, spot gaps.';
  const fullPrompt = `${persona}\n\nHistory:\n${chatHistory.slice(-12).join('\n')}\nUser: ${userText}\nMENTROL:`;

  try {
    const r = await fetch('https://text.pollinations.ai/' + encodeURIComponent(fullPrompt) + '?model=openai');
    if (!r.ok) throw new Error('failed');
    const answer = (await r.text()).trim();
    typing.textContent = answer;
    chatHistory.push('User: ' + userText, 'MENTROL: ' + answer);
    if (chatHistory.length > 20) chatHistory = chatHistory.slice(-20);
  } catch {
    typing.textContent = mentorReply(userText) + '\n\n(Offline mode: turn internet ON for real AI MENTROL)';
  }
}

function mentorReply(q) {
  q = q.toLowerCase();
  if (q.includes('tired')) return 'Champion, rest is part of TILIT, not laziness. Pray 2 minutes, do ONE task. 💚';
  if (q.includes('pray')) return 'Father, grant Takem Promise Delight Ekonja DOMINION in 2027. Amen 🙏';
  if (q.includes('study')) return '25 min study, phone away, 5 min rest. 📚';
  if (q.includes('forex') || q.includes('money')) return 'Learn first, demo second, real capital last. 💰';
  return 'RESISTANCE - DELIGHT - PEACE. Keep going, Champion.';
}

function sendMsg() {
  const txt = $('chatText').value.trim();
  if (!txt) return;
  $('chatText').value = '';
  addMsg(txt, 'me');
  mentorAI(txt);
}

function quickSend(txt) {
  addMsg(txt, 'me');
  mentorAI(txt);
}

const books = [
  ["Genesis", 50], ["Exodus", 40], ["Leviticus", 27], ["Numbers", 36], ["Deuteronomy", 34],
  ["Joshua", 24], ["Judges", 21], ["Ruth", 4], ["1 Samuel", 31], ["2 Samuel", 24],
  ["1 Kings", 22], ["2 Kings", 25], ["1 Chronicles", 29], ["2 Chronicles", 36], ["Ezra", 10],
  ["Nehemiah", 13], ["Esther", 10], ["Job", 42], ["Psalms", 150], ["Proverbs", 31],
  ["Ecclesiastes", 12], ["Song of Solomon", 8], ["Isaiah", 66], ["Jeremiah", 52], ["Lamentations", 5],
  ["Ezekiel", 48], ["Daniel", 12], ["Hosea", 14], ["Joel", 3], ["Amos", 9],
  ["Obadiah", 1], ["Jonah", 4], ["Micah", 7], ["Nahum", 3], ["Habakkuk", 3],
  ["Zephaniah", 3], ["Haggai", 2], ["Zechariah", 14], ["Malachi", 4],
  ["Matthew", 28], ["Mark", 16], ["Luke", 24], ["John", 21], ["Acts", 28],
  ["Romans", 16], ["1 Corinthians", 16], ["2 Corinthians", 13], ["Galatians", 6], ["Ephesians", 6],
  ["Philippians", 4], ["Colossians", 4], ["1 Thessalonians", 5], ["2 Thessalonians", 3], ["1 Timothy", 6],
  ["2 Timothy", 4], ["Titus", 3], ["Philemon", 1], ["Hebrews", 13], ["James", 5],
  ["1 Peter", 5], ["2 Peter", 3], ["1 John", 5], ["2 John", 1], ["3 John", 1],
  ["Jude", 1], ["Revelation", 22]
];

function showBooks() {
  let h = '<h3 style="color:#ffe45e;margin-top:10px">OLD TESTAMENT</h3><div class="bookGrid">';
  books.slice(0, 39).forEach((b, i) => {
    h += `<button class="bookBtn" onclick="showChapters(${i})">${b[0]}<br><small>${b[1]} chapters</small></button>`;
  });
  h += '</div><h3 style="color:#ffe45e">NEW TESTAMENT</h3><div class="bookGrid">';
  books.slice(39).forEach((b, j) => {
    const i = j + 39;
    h += `<button class="bookBtn" onclick="showChapters(${i})">${b[0]}<br><small>${b[1]} chapters</small></button>`;
  });
  $('bibleContent').innerHTML = h + '</div>';
}

function showChapters(i) {
  const book = books[i][0];
  const total = books[i][1];
  let h = `<button class="back" onclick="showBooks()"><span class="arrow">‹</span> All Books</button>
           <h3 style="color:#3dff73">${book}</h3><div class="chapGrid">`;
  for (let c = 1; c <= total; c++) {
    h += `<button class="chapBtn" onclick="loadChapter(${i}, ${c})">${c}</button>`;
  }
  $('bibleContent').innerHTML = h + '</div>';
}

async function loadChapter(i, chap) {
  const book = books[i][0];
  const total = books[i][1];
  const bookNo = i + 1;
  const head = `<button class="back" onclick="showChapters(${i})"><span class="arrow">‹</span> ${book} Chapters</button>
                <h3 style="color:#3dff73;margin-bottom:10px">${book} ${chap} (KJV)</h3>`;
  $('bibleContent').innerHTML = head + '<p>Loading verses...</p>';
  try {
    const r = await fetch(`https://api.getbible.net/v2/kjv/${bookNo}/${chap}.json`);
    if (!r.ok) throw new Error('failed');
    const d = await r.json();
    let h = head + d.verses.map(v => `<div class="verse"><b>${v.verse}</b> ${v.text}</div>`).join('');
    if (chap < total) {
      h += `<button class="back" onclick="loadChapter(${i}, ${chap + 1})">Next Chapter ${chap + 1} <span class="arrow">›</span></button>`;
    }
    $('bibleContent').innerHTML = h;
  } catch {
    $('bibleContent').innerHTML = head + '<div class="verse">❌ Verses did not load. Check internet.</div>';
  }
}

function updateDayOfYear() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayNumber = Math.floor((now - start) / 86400000);
  const totalDays = ((now.getFullYear() % 4 === 0 && now.getFullYear() % 100 !== 0) || now.getFullYear() % 400 === 0) ? 366 : 365;
  $('dayOfYear').textContent = 'Day ' + dayNumber;
  $('dayLeft').textContent = `of ${totalDays} in ${now.getFullYear()} • ${totalDays - dayNumber} days left`;
}
updateDayOfYear();

const todayKey = new Date().toDateString();
$('date').textContent = todayKey;
const day = new Date().getDay();
let special = '💪 Normal Day of TILIT - Work and make complete';
if (day === 3) special = '🙏 TODAY: Prayer of the Righteous';
if (day === 6) special = '🎵 TODAY: Evening of Praise & Worship (my songs)';
if (day === 0) special = '🔥 TODAY: Fasting Sunday';
$('todayCard').innerHTML = `<small>TODAY'S ASSIGNMENT</small><br><b>${special}</b><br><small>Offline 6:30pm - 6:30am</small>`;

const data = {
  spiritual: ["Morning prayer", "Follow TeeVo of today", "Bible reading today", "Attend church program (3/week)"],
  study: ["Study after morning prayer", "Draw daily calendar before leaving house", "Don't eat from classmates", "No staying after school", "Study before sleeping", "Dress well & talk well", "Sleep max 5hrs"],
  money: ["Forex class from scratch", "Learn money management", "Invest in physical company", "Open bank account in my name"],
  goals: ["2 memory verses this week", "Fast 3x this month", "Last Sunday: All Night", "Read 12+ books in 2027", "Have a piano", "Post max 2x/week, unlimited if edifying"]
};

function render(id, list) {
  list.forEach((txt, i) => {
    const key = `tilit_${id}_${i}_${todayKey}`;
    const checked = localStorage.getItem(key) === '1';
    $(id).innerHTML += `<label class="${checked ? 'done' : ''}"><input type="checkbox" ${checked ? 'checked' : ''} onchange="save('${key}', this)"><span>${txt}</span></label>`;
  });
}

function save(k, el) {
  localStorage.setItem(k, el.checked ? '1' : '0');
  el.parentElement.classList.toggle('done', el.checked);
  update();
}

function update() {
  const all = document.querySelectorAll('#menuPage input');
  const done = [...all].filter(x => x.checked).length;
  const pct = all.length ? Math.round(done / all.length * 100) : 0;
  $('pct').textContent = pct + '%';
  $('scoreText').textContent = pct === 100 ? '✅ TILIT COMPLETE TODAY!' : `${done} / ${all.length} done - keep working 💪`;
}

Object.keys(data).forEach(k => render(k, data[k]));
update();

function tickClock() {
  const n = new Date();
  $('clockTime').textContent = String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0');
  $('clockSec').textContent = String(n.getSeconds()).padStart(2, '0') + ' sec';
}
tickClock();
setInterval(tickClock, 1000);

const blof = $('blof');
let dragging = false, moved = false, offsetX, offsetY, idleTimer, timer1, timer2, startX, startY, pressStart;
const brightBlof = () => { blof.style.opacity = '1'; clearTimeout(idleTimer); idleTimer = setTimeout(dimBlof, 2000); };
const dimBlof = () => { blof.style.opacity = '0.25'; };
const msg = txt => { const m = $('pressMsg'); m.textContent = txt; m.style.display = 'block'; setTimeout(() => (m.style.display = 'none'), 2000); };

function startDrag(e) {
  dragging = true; moved = false; pressStart = Date.now(); brightBlof(); blof.classList.add('pressing');
  const touch = e.touches ? e.touches[0] : e;
  startX = touch.clientX; startY = touch.clientY;
  const rect = blof.getBoundingClientRect();
  offsetX = touch.clientX - rect.left; offsetY = touch.clientY - rect.top;
  const navVisible = $('bottomNav').style.display === 'flex';
  timer1 = setTimeout(() => { if (!moved) { showMenu(); msg('📋 BLOF: Menu opened'); } }, 1000);
  timer2 = setTimeout(() => {
    if (moved) return;
    $('bottomNav').style.display = navVisible ? 'none' : 'flex';
    msg(navVisible ? '❌ BLOF: Nav hidden' : '🏠 BLOF: Nav shown');
  }, 2000);
}

function moveDrag(e) {
  if (!dragging) return;
  const touch = e.touches ? e.touches[0] : e;
  if (Math.abs(touch.clientX - startX) > 8 || Math.abs(touch.clientY - startY) > 8) {
    moved = true; clearTimeout(timer1); clearTimeout(timer2);
  }
  if (!moved) return;
  e.preventDefault(); brightBlof();
  const x = Math.max(0, Math.min(touch.clientX - offsetX, window.innerWidth - blof.offsetWidth));
  const y = Math.max(0, Math.min(touch.clientY - offsetY, window.innerHeight - blof.offsetHeight));
  blof.style.left = x + 'px'; blof.style.top = y + 'px'; blof.style.right = 'auto'; blof.style.bottom = 'auto';
}

function endDrag() {
  const pressTime = Date.now() - pressStart;
  dragging = false; blof.classList.remove('pressing'); clearTimeout(timer1); clearTimeout(timer2); brightBlof();
  if (!moved && pressTime < 350) { showMentor(); msg('🧠 MENTROL AI DM'); }
}

blof.addEventListener('touchstart', startDrag, { passive: false });
blof.addEventListener('touchmove', moveDrag, { passive: false });
blof.addEventListener('touchend', endDrag);
blof.addEventListener('mousedown', startDrag);
document.addEventListener('mousemove', moveDrag);
document.addEventListener('mouseup', endDrag);

Object.assign(window, {
  showHome, showMenu, showBible, showProfile, showMentor,
  setMentrolRole, sendMsg, quickSend, save, showBooks, showChapters, loadChapter,
  lockApp, signOutUser
});
