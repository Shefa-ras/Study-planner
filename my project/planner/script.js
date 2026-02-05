const addBtn = document.getElementById('addBtn');
const tableBody = document.querySelector('#subjectTable tbody');
const generateBtn = document.getElementById('generateBtn');
const dailyHoursInput = document.getElementById('dailyHours');
const planOutput = document.getElementById('planOutput');
const clearBtn = document.getElementById('clearBtn');
const chartCanvas = document.getElementById('chartCanvas');
const showAlgo = document.getElementById('showAlgo');
const algoModal = document.getElementById('algoModal');
const closeModal = document.getElementById('closeModal');
const printBtn = document.getElementById('printBtn');
const themeToggle = document.getElementById('themeToggle');

/* ---------- SOUND ---------- */
const soundLight = new Audio("https://actions.google.com/sounds/v1/ui/click.ogg");
const soundDark  = new Audio("https://actions.google.com/sounds/v1/ui/keyboard_press.ogg");
const soundAlert = new Audio("https://actions.google.com/sounds/v1/alarms/alarm_clock.ogg");

let subjects = [];
let chart = null;

const quotes = [
  "Stay consistent — small steps lead to big results!",
  "Focus on progress, not perfection!",
  "Smart work beats hard work when planned well.",
  "One chapter today keeps failure away!",
  "Every minute you study brings success closer!"
];

/* ---------- LOAD / SAVE ---------- */
function loadData() {
  const raw = localStorage.getItem('ssp_subjects');
  if (!raw) return;

  subjects = JSON.parse(raw).map(s => ({
    ...s,
    startDate: s.startDate || new Date().toISOString(),
    progress: s.progress || 0
  }));
}

function saveData() {
  localStorage.setItem('ssp_subjects', JSON.stringify(subjects));
}

/* ---------- UTIL ---------- */
function escapeHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function daysLeft(iso) {
  const today = new Date(); today.setHours(0,0,0,0);
  const d = new Date(iso); d.setHours(0,0,0,0);
  return Math.ceil((d - today) / (1000*60*60*24));
}

function autoUpdateProgress(subject) {
  if (!subject.startDate || !subject.examDate) return 0;
  const start = new Date(subject.startDate);
  const exam = new Date(subject.examDate);
  const today = new Date();
  if (isNaN(start) || isNaN(exam)) return 0;
  const totalDays = Math.max(1, Math.ceil((exam - start)/(1000*60*60*24)));
  const leftDays = Math.ceil((exam - today)/(1000*60*60*24));
  let progress = Math.round(((totalDays - leftDays)/totalDays)*100);
  if (isNaN(progress)) progress = 0;
  return Math.min(100, Math.max(0, progress));
}

/* ---------- DISPLAY SUBJECTS ---------- */
function displaySubjects() {
  tableBody.innerHTML = '';
  subjects.forEach((s,i)=>{
    const dl = daysLeft(s.examDate);
    s.progress = autoUpdateProgress(s);
    if(dl <= 3 && dl >= 0) soundAlert.play();

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(s.name)}</td>
      <td class="center">${s.credit}</td>
      <td class="center">${s.difficulty}</td>
      <td class="center">${s.Segment}</td>
      <td class="center">${new Date(s.examDate).toLocaleDateString()}</td>
      <td class="center">${dl >= 0 ? dl+' days' : 'Passed'}</td>
      <td class="center">
        <input type="range" min="0" max="100" value="${s.progress}" disabled>
        <div style="font-size:0.85rem">${s.progress}%</div>
      </td>
      <td class="center">
        <button class="delete-btn" onclick="deleteSubject(${i})">Delete</button>
      </td>
    `;
    tableBody.appendChild(tr);
  });
  saveData();
}

/* ---------- ADD SUBJECT ---------- */
addBtn.addEventListener('click', ()=>{
  const name = document.getElementById('subjectName').value.trim();
  const credit = parseInt(document.getElementById('creditHour').value);
  const difficulty = parseInt(document.getElementById('difficulty').value);
  const Segment = parseInt(document.getElementById('Segment').value);
  const examDate = document.getElementById('examDate').value;
  if(!name || !credit || !difficulty || !Segment || !examDate){ alert('Fill all fields'); return; }
  if(subjects.some(s => s.difficulty===difficulty && s.Segment===Segment)){ alert('Difficulty & Segment must be unique'); return; }

  subjects.push({
    name, credit, difficulty, Segment, examDate,
    startDate: new Date().toISOString(),
    progress: 0
  });
  saveData(); displaySubjects();
  document.getElementById('subjectForm').reset();
});

/* ---------- DELETE ---------- */
window.deleteSubject = function(i){
  subjects.splice(i,1);
  saveData(); displaySubjects();
}

/* ---------- GENERATE PLAN WITH DP ALLOCATION ---------- */
generateBtn.addEventListener('click', ()=>{
  const isDark = document.body.classList.contains('dark');
  (isDark ? soundDark : soundLight).play();

  const daily = Number(dailyHoursInput.value);
  if(!daily || daily<=0){ alert('Enter daily hours'); return; }
  if(subjects.length===0){ alert('Add subjects'); return; }

  // Sort by credit desc, difficulty asc, Segment desc, exam date asc
  subjects.sort((a,b)=>{
    if(b.credit !== a.credit) return b.credit-a.credit;
    if(a.difficulty !== b.difficulty) return a.difficulty-b.difficulty;
    if(b.Segment !== a.Segment) return b.Segment-a.Segment;
    return new Date(a.examDate)-new Date(b.examDate);
  });

  // Weighted values for DP
  const values = subjects.map(s => s.credit/s.difficulty * s.Segment);
  const totalValue = values.reduce((a,b)=>a+b,0);

  // Allocate hours proportional to DP value (dynamic programming concept)
  const allocations = subjects.map((s,i)=>{
    const hours = Math.round((values[i]/totalValue)*daily*10)/10;
    return {...s, hours};
  });

  // Display table
  let html = `<h3>📘 Smart Plan — ${daily} hrs/day</h3>
  <table class="plan-table"><thead>
  <tr><th>Subject</th><th>Credit</th><th>Diff</th><th>Segment</th><th>Hours</th></tr>
  </thead><tbody>`;

  allocations.forEach(a=>{
    html += `<tr>
      <td>${escapeHtml(a.name)}</td>
      <td>${a.credit}</td>
      <td>${a.difficulty}</td>
      <td>${a.Segment}</td>
      <td>${a.hours.toFixed(1)}</td>
    </tr>`;
  });
  html += `</tbody></table><div class="quote">${quotes[Math.floor(Math.random()*quotes.length)]}</div>`;

  planOutput.innerHTML = html;
  drawChart(allocations.map(a=>a.hours), allocations.map(a=>a.name));
  generateTimeline(allocations);
});

/* ---------- CHART ---------- */
function drawChart(data, labels){
  if(chart) chart.destroy();
  const remaining = data.map((h,i)=>Math.round(h*(100-subjects[i].progress)/100*10)/10);
  chart = new Chart(chartCanvas.getContext('2d'),{
    type:'pie',
    data:{labels,datasets:[{data:remaining}]},
    options:{responsive:true, plugins:{legend:{position:'bottom'}}}
  });
}

/* ---------- TIMELINE ---------- */
function generateTimeline(allocations){
  const container = document.querySelector('.timeline-container');
  container.innerHTML='';
  allocations.forEach((a,i)=>{
    const p = subjects[i].progress;
    const card = document.createElement('div');
    card.className='timeline-card';
    card.style.background = p<=50?'#f87171':p<=80?'#facc15':'#34d399';
    card.innerHTML = `<span>${escapeHtml(a.name)}</span><span>${a.hours.toFixed(1)} hrs (${p}%)</span>`;
    container.appendChild(card);
  });
}

/* ---------- CLEAR ---------- */
clearBtn.addEventListener('click', ()=>{
  if(confirm('Clear all?')){
    subjects=[]; saveData(); displaySubjects();
    planOutput.innerHTML=''; document.querySelector('.timeline-container').innerHTML='';
    if(chart) chart.destroy();
  }
});

/* ---------- MODAL / PRINT / THEME ---------- */
showAlgo.onclick = ()=>algoModal.style.display='flex';
closeModal.onclick = ()=>algoModal.style.display='none';
window.onclick = e=>{ if(e.target===algoModal) algoModal.style.display='none'; };
printBtn.onclick = ()=>window.print();
themeToggle.onclick = ()=>{
  document.body.classList.toggle('dark');
  themeToggle.textContent = document.body.classList.contains('dark')?'☀️ Light':'🌙 Dark';
};

/* ---------- AUTO REFRESH ---------- */
setInterval(displaySubjects, 60*60*1000);

/* ---------- INIT ---------- */
loadData(); displaySubjects();
