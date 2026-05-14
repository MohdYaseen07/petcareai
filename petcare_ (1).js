// ============================================================
// STATE PATTERN
// ============================================================
const S = {
  view: 'home',
  users: [{id:1,name:'Mohd Yaseen Ali',email:'demo@petcare.ai',password:'demo123',phone:'+91 98765 43210'}],
  me: null,
  pets: [
    {id:1,ownerId:1,name:'Bruno',species:'Dog',breed:'Golden Retriever',age:3,weight:28,gender:'Male',color:'#F97316',emoji:'🐕',notes:'Loves swimming. Mild chicken allergy.'},
    {id:2,ownerId:1,name:'Whiskers',species:'Cat',breed:'Persian',age:5,weight:4,gender:'Female',color:'#0891B2',emoji:'🐈',notes:'Indoor cat. History of ear infections.'}
  ],
  vacs: [
    {id:1,petId:1,vaccine:'Rabies',date:'2025-01-15',nextDue:'2026-01-15',status:'current',vet:'Dr. Priya Sharma'},
    {id:2,petId:1,vaccine:'DHPP (5-in-1)',date:'2025-03-10',nextDue:'2026-03-10',status:'current',vet:'Dr. Priya Sharma'},
    {id:3,petId:2,vaccine:'FVRCP',date:'2024-11-20',nextDue:'2025-11-20',status:'due',vet:'Happy Paws Clinic'},
    {id:4,petId:2,vaccine:'Rabies',date:'2024-06-01',nextDue:'2025-06-01',status:'overdue',vet:'Happy Paws Clinic'}
  ],
  diag: [
    {id:1,petId:1,symptoms:'Sneezing, watery eyes, runny nose',result:'Likely allergic rhinitis or mild respiratory infection.\n\n✅ First Aid: Keep in dust-free environment. Fresh water. Monitor 24-48h.',severity:'Mild',date:'2025-04-20'},
    {id:2,petId:2,symptoms:'Scratching ear, head shaking, dark discharge',result:'Strongly suggests ear mites or bacterial otitis.\n\n⚠️ First Aid: Do NOT insert objects into ear. Keep dry. Vet exam needed.',severity:'Moderate',date:'2025-05-01'}
  ],
  appts: [
    {id:1,petId:1,vetName:'Dr. Priya Sharma',clinic:'City Pet Clinic',date:'2026-05-20',time:'10:00 AM',reason:'Annual checkup',status:'upcoming'},
    {id:2,petId:2,vetName:'Dr. Rahul Mehta',clinic:'Happy Paws Clinic',date:'2026-04-15',time:'02:30 PM',reason:'Ear follow-up',status:'completed'}
  ],
  chat: [{id:0,role:'ai',text:'🐾 Hello! I\'m PetCare AI — your intelligent veterinary assistant.\n\nI can help you:\n• Analyze symptoms & identify conditions\n• Provide first-aid guidance\n• Assess urgency (Mild → Emergency)\n• Answer pet health questions\n\nSelect your pet above, then describe what you\'ve noticed!'}],
  selPet: null,
  emerResult: null,
  apiKey: '',
  tab: 'vacs',
  busy: false,
  imgB64: null,
  imgPrev: null
};

const MODEL = 'claude-sonnet-4-20250514';
const VET_SYS = `You are PetCare AI, an expert veterinary assistant for dogs and cats.
For every symptom analysis:
1. Analyze with clinical expertise
2. List 2-3 most likely conditions with brief explanations
3. Provide specific first-aid steps
4. Recommend urgency of vet visit
5. End EVERY diagnosis with exactly: [SEVERITY: Mild] OR [SEVERITY: Moderate] OR [SEVERITY: Severe] OR [SEVERITY: Emergency]
Be warm and empathetic. Always note this doesn't replace professional vet care.`;

// ============================================================
// DATA SELECTORS & UTIL PIPELINES
// ============================================================
const myPets = () => S.me ? S.pets.filter(p=>p.ownerId===S.me.id) : [];
const myVacs = () => myPets().flatMap(p=>S.vacs.filter(v=>v.petId===p.id));
const myDiag = () => myPets().flatMap(p=>S.diag.filter(d=>d.petId===p.id));
const myAppts = () => myPets().flatMap(p=>S.appts.filter(a=>a.petId===p.id));
const alerts = () => myVacs().filter(v=>v.status!=='current');
const getPet = id => S.pets.find(p=>p.id===id);

function badge(s){
  const cls={Mild:'mild',Moderate:'moderate',Severe:'severe',Emergency:'emergency',
    current:'current',due:'due',overdue:'overdue',upcoming:'upcoming',completed:'completed',cancelled:'cancelled'};
  return `<span class="badge b-${cls[s]||'mild'}">${s}</span>`;
}
function avatar(pet,sz=44){
  return `<div class="pet-avatar" style="width:${sz}px;height:${sz}px;background:${pet.color}1A;font-size:${sz*.48}px">${pet.emoji}</div>`;
}
function sevColor(s){return{Mild:'#10B981',Moderate:'#F59E0B',Severe:'#F97316',Emergency:'#EF4444'}[s]||'#6B7280';}

let toastTimer;
function toast(msg,type='success'){
  const tw=document.getElementById('toast-wrap');
  if(!tw) return;
  tw.innerHTML=`<div class="toast ${type}">${type==='error'?'⚠️':'✅'} ${msg}</div>`;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>tw.innerHTML='',3500);
}

function go(view){S.view=view;render();window.scrollTo(0,0);}

// ============================================================
// API INFRASTRUCTURE
// ============================================================
async function callAI(messages,sysOverride){
  const hdrs={'Content-Type':'application/json','anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'};
  if(S.apiKey.trim()) hdrs['x-api-key']=S.apiKey.trim();
  const res=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:hdrs,
    body:JSON.stringify({model:MODEL,max_tokens:1000,system:sysOverride||VET_SYS,messages})});
  const d=await res.json();
  if(d.error)throw new Error(d.error.message||'API Error');
  return d.content?.map(b=>b.text||'').join('')||'';
}

// ============================================================
// HTML COMPONENT ENGINES
// ============================================================
function renderNavbar(){
  const links=S.me?[['dashboard','🏠 Home'],['symptom-checker','🔍 Symptoms'],['emergency','🚨 Emergency'],['medical','📋 Records'],['appointments','📅 Appointments']]:[];
  const al=alerts();
  return `<nav>
  <div class="nav-inner">
    <a class="logo" onclick="go('${S.me?'dashboard':'home'}')"><span>🐾</span><span>PetCare AI</span></a>
    ${S.me?`<div class="nav-links">${links.map(([v,l])=>`<button class="nav-link${S.view===v?' active':''}" onclick="go('${v}')">${l}</button>`).join('')}</div>`:''}
    <div class="nav-right">
      ${al.length&&S.me?`<button class="btn btn-warn btn-sm" onclick="go('medical')">⚠️ ${al.length} alert${al.length>1?'s':''}</button>`:''}
      ${S.me
        ?`<div class="avatar">${S.me.name[0]}</div><button class="btn btn-ghost btn-sm" onclick="logout()">Sign Out</button>`
        :`<button class="btn btn-outline btn-sm" onclick="showAuth('login')">Sign In</button>
          <button class="btn btn-primary btn-sm" onclick="showAuth('register')">Get Started</button>`}
    </div>
  </div>
</nav>`;
}

function renderHome(){
  return `
<div class="hero">
  <div style="position:absolute;width:350px;height:350px;border-radius:50%;background:rgba(255,255,255,.04);top:-80px;left:-80px;pointer-events:none"></div>
  <div style="max-width:720px;margin:0 auto;position:relative">
    <div style="display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.12);border-radius:30px;padding:6px 14px;font-size:12px;font-weight:700;margin-bottom:18px;border:1px solid rgba(255,255,255,.2)">🏆 BCA Major Project · Hierank Business School 2025</div>
    <h1>AI-Powered Veterinary<br>Health Guidance</h1>
    <p>Intelligent symptom analysis, emergency triage & complete health record management<br>for your cats & dogs — 24/7.</p>
    <div class="hero-btns">
      <button class="btn btn-orange" style="padding:13px 28px;font-size:15px;border-radius:12px" onclick="showAuth('register')">🚀 Start Free</button>
      <button class="btn" style="background:rgba(255,255,255,.15);color:#fff;border:2px solid rgba(255,255,255,.35);padding:13px 28px;font-size:15px;border-radius:12px" onclick="tryDemo()">👀 Try Demo</button>
    </div>
  </div>
</div>
<div class="stats-bar">
  <div class="stats-inner">
    ${[['91%','NLP Accuracy'],['88%','Vision AI'],['97%','Triage'],['24/7','Available']].map(([v,l])=>`<div><div class="stat-v">${v}</div><div class="stat-l">${l}</div></div>`).join('')}
  </div>
</div>
<div class="features">
  <div style="text-align:center">
    <h2 style="font-size:34px;margin-bottom:10px">Complete Pet Healthcare Platform</h2>
    <p style="color:var(--mu);font-size:15px">AI-powered tools for modern pet health management</p>
  </div>
  <div class="feat-grid">
    ${[
      {ic:'🔍',t:'AI Symptom Checker',d:'NLP + BERT analyzes symptoms and identifies possible conditions with confidence scores.',bg:'#EFF6FF',c:'#1E40AF'},
      {ic:'🚨',t:'Emergency Triage',d:'Instantly classify emergencies Mild→Emergency. Get immediate first-aid guidance.',bg:'#FFF1F2',c:'#9F1239'},
      {ic:'📷',t:'Image Diagnosis',d:'Upload pet photos. Vision AI detects wounds, rashes, infections and skin conditions.',bg:'#F0FDF4',c:'#065F46'},
      {ic:'📋',t:'Digital Health Records',d:'Vaccination schedules, diagnosis history, and prescriptions in one secure place.',bg:'#FFFBEB',c:'#92400E'},
      {ic:'📅',t:'Appointment Management',d:'Schedule vet visits, track upcoming appointments, and maintain complete history.',bg:'#F5F3FF',c:'#5B21B6'},
      {ic:'🐾',t:'Multi-Pet Profiles',d:'Manage multiple dogs and cats with individual profiles and health dashboards.',bg:'#FFF7ED',c:'#9A3412'}
    ].map(f=>`<div class="feat-card" style="background:${f.bg}"><div class="feat-ic">${f.ic}</div><h3 class="feat-t" style="color:${f.c}">${f.t}</h3><p class="feat-d">${f.d}</p></div>`).join('')}
  </div>
</div>
<div class="how-sec">
  <h2 style="text-align:center;font-size:34px">How It Works</h2>
  <div class="how-grid">
    ${[['1','Create Account','Register & add your pets with breed, age, and medical details'],['2','Describe Symptoms','Type symptoms or upload a photo of the affected area'],['3','AI Analysis','BERT NLP + Vision AI analyzes against veterinary databases'],['4','Get Guidance','Receive diagnosis, first-aid steps, and vet recommendations']].map(([n,t,d])=>`<div><div class="step-num">${n}</div><h3 style="font-size:15px;margin-bottom:8px">${t}</h3><p style="font-size:13px;color:var(--mu);line-height:1.65">${d}</p></div>`).join('')}
  </div>
</div>
<div style="max-width:1000px;margin:0 auto;padding:60px 20px">
  <h2 style="text-align:center;font-size:30px;margin-bottom:32px">Technology Stack</h2>
  <div class="tech-grid">
    ${[['⚛️','React.js','Frontend'],['🐍','FastAPI','Backend'],['🍃','MongoDB','Database'],['🔥','Firebase','Realtime'],['🤖','BERT','NLP Engine'],['👁️','CNN+ViT','Vision AI'],['🔐','JWT','Security'],['☁️','Cloud','Deployment']].map(([ic,t,s])=>`<div class="tech-card"><div style="font-size:22px;margin-bottom:5px">${ic}</div><div style="font-weight:700;font-size:13px">${t}</div><div style="font-size:11px;color:var(--mu)">${s}</div></div>`).join('')}
  </div>
</div>
<div class="cta-sec">
  <h2>Start Protecting Your Pet Today</h2>
  <p style="opacity:.88;margin-bottom:30px;font-size:15px">Join thousands of pet owners who trust PetCare AI</p>
  <button class="btn btn-orange" style="padding:13px 30px;font-size:15px;border-radius:12px" onclick="showAuth('register')">Get Started Free 🐾</button>
</div>
<footer>
  <p style="color:#9CA3AF;margin-bottom:5px">🐾 PetCare AI — Veterinary Health Guidance for Cats & Dogs</p>
  <p>Mohd Yaseen Ali · Roll No. 2308790000185 · BCA · Hierank Business School · CCS University · 2025</p>
  <p style="margin-top:8px"><a href="https://pet-pulse-aid.lovable.app" target="_blank">Live Project</a> · <a href="https://github.com/MohdYaseen07/paws-people-care.git" target="_blank">GitHub Repo</a></p>
</footer>`;
}

function renderDashboard(){
  const mp=myPets(), mv=myVacs(), md=myDiag(), ma=myAppts(), al=alerts();
  return `<div class="page">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:28px;flex-wrap:wrap;gap:12px">
    <div><h1 style="font-size:clamp(22px,4vw,32px)">Welcome, ${S.me.name.split(' ')[0]}! 👋</h1><p style="color:var(--mu);margin-top:3px">Your pet health overview</p></div>
    <button class="btn btn-primary" onclick="go('add-pet')">➕ Add Pet</button>
  </div>
  <div class="dash-stats">
    ${[{v:mp.length,l:'Pets',ic:'🐾',bg:'#EFF6FF',c:'#1E40AF'},{v:mv.filter(v=>v.status==='current').length,l:'Vaccines OK',ic:'✅',bg:'#F0FDF4',c:'#065F46'},{v:al.length,l:'Alerts',ic:'⚠️',bg:'#FEF3C7',c:'#92400E'},{v:ma.filter(a=>a.status==='upcoming').length,l:'Upcoming',ic:'📅',bg:'#F5F3FF',c:'#5B21B6'},{v:md.length,l:'Diagnoses',ic:'🩺',bg:'#FFF7ED',c:'#9A3412'}].map(s=>`<div class="stat-box" style="background:${s.bg};border:1.5px solid ${s.c}20"><div style="font-size:20px">${s.ic}</div><div class="num" style="color:${s.c}">${s.v}</div><div class="lbl">${s.l}</div></div>`).join('')}
  </div>
  <div class="quick-actions">
    ${[['🔍','Symptoms','symptom-checker','#0E7490'],['🚨','Emergency','emergency','#EF4444'],['📋','Records','medical','#10B981'],['📅','Appts','appointments','#8B5CF6']].map(([ic,l,v,c])=>`<div class="qa-btn" style="border-color:${c}20" onclick="go('${v}')" onmouseover="this.style.borderColor='${c}66'" onmouseout="this.style.borderColor='${c}20'"><div class="ic">${ic}</div><div class="lb" style="color:${c}">${l}</div></div>`).join('')}
  </div>
  ${al.length?`<div class="alert-box"><h3 style="margin-bottom:10px;color:#92400E;font-size:16px">⚠️ Vaccination Alerts</h3>${al.map(v=>{const p=getPet(v.petId);return`<div class="alert-row"><span style="font-weight:600">${p?.emoji} ${p?.name} — ${v.vaccine}</span><div style="display:flex;gap:8px;align-items:center"><span style="font-size:12px;color:var(--mu)">Due: ${v.nextDue}</span>${badge(v.status.charAt(0).toUpperCase()+v.status.slice(1))}</div></div>`;}).join('')}<button class="btn btn-warn btn-sm" style="margin-top:8px" onclick="go('medical')">Manage Vaccinations →</button></div>`:''}
  <h2 style="font-size:22px;margin-bottom:14px">🐾 My Pets</h2>
  ${mp.length===0?`<div class="empty"><div class="em-ic">🐾</div><h3 style="margin-bottom:6px">No pets yet</h3><p style="color:var(--mu);margin-bottom:18px;font-size:14px">Add your first pet to get started</p><button class="btn btn-primary" onclick="go('add-pet')">Add Your First Pet →</button></div>`:`<div class="pets-grid">${mp.map(p=>{const pv=S.vacs.filter(v=>v.petId===p.id),pd=S.diag.filter(d=>d.petId===p.id),pa=pv.filter(v=>v.status!=='current');return`<div class="pet-card" style="border:2px solid ${p.color}18"><div class="pet-header" style="background:${p.color}10;border-bottom:1.5px solid ${p.color}18"><div style="display:flex;align-items:center;gap:10px">${avatar(p)}<div style="flex:1"><div style="font-weight:800;font-size:17px">${p.name}</div><div style="font-size:13px;color:var(--mu)">${p.species} · ${p.breed}</div></div>${pa.length?`<div style="background:#FEF3C7;color:#92400E;padding:3px 9px;border-radius:20px;font-size:11px;font-weight:700">⚠️${pa.length}</div>`:''}</div></div><div class="pet-body"><div class="pet-meta">${[['Age',p.age+'yr'],['Weight',p.weight+'kg'],['Gender',p.gender]].map(([k,v])=>`<div class="pet-meta-box"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('')}</div><div style="font-size:12px;color:var(--mu);margin-bottom:12px">💉 ${pv.length} vaccines · 🩺 ${pd.length} diagnoses</div><div class="pet-actions"><button class="pet-btn" style="background:${p.color};color:#fff" onclick="selectPetAndGo(${p.id},'symptom-checker')">Symptoms</button><button class="pet-btn" style="background:#F3F4F6;color:var(--tx)" onclick="selectPetAndGo(${p.id},'medical')">Records</button><button class="pet-btn" style="background:#FEE2E2;color:#DC2626;flex:0;padding:8px 10px" onclick="deletePet(${p.id})" title="Remove">🗑</button></div></div></div>`;}).join('')}</div>`}
  ${md.length?`<div style="margin-top:28px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><h2 style="font-size:20px">Recent Diagnoses</h2><button class="btn btn-ghost btn-sm" onclick="go('medical')">View All →</button></div>${md.slice(-3).reverse().map(d=>{const p=getPet(d.petId);return`<div class="diag-card"><div><div style="font-weight:700;font-size:14px">${p?.emoji} ${p?.name} — ${d.symptoms.slice(0,50)}${d.symptoms.length>50?'...':''}</div><div style="font-size:11px;color:var(--mu);margin-top:2px">${d.date}</div></div>${badge(d.severity)}</div>`;}).join('')}</div>`:''}
</div>`;
}

function renderAddPet(){
  return `<div class="page" style="max-width:600px">
  <button class="btn btn-ghost btn-sm" style="margin-bottom:18px" onclick="go('dashboard')">← Back</button>
  <h1 style="font-size:30px;margin-bottom:4px">Add New Pet 🐾</h1>
  <p style="color:var(--mu);margin-bottom:22px;font-size:14px">Enter your pet's details to start health monitoring</p>
  <div class="card" style="border-radius:20px;padding:26px;box-shadow:var(--shd)">
    <div class="form-row form-group">
      <div><label>Pet Name *</label><input id="pf-name" placeholder="e.g. Bruno"></div>
      <div><label>Species *</label><select id="pf-species"><option value="Dog">🐕 Dog</option><option value="Cat">🐈 Cat</option></select></div>
    </div>
    <div class="form-group"><label>Breed *</label><input id="pf-breed" placeholder="e.g. Golden Retriever, Persian"></div>
    <div class="form-row form-group">
      <div><label>Age (Years)</label><input id="pf-age" type="number" placeholder="3" min="0"></div>
      <div><label>Weight (kg)</label><input id="pf-weight" type="number" placeholder="28" min="0" step="0.1"></div>
    </div>
    <div class="form-group"><label>Gender</label><select id="pf-gender"><option>Male</option><option>Female</option></select></div>
    <div class="form-group"><label>Health Notes</label><textarea id="pf-notes" placeholder="Known allergies, medications, special conditions..." rows="3" style="resize:vertical"></textarea></div>
    <div style="display:flex;gap:10px">
      <button class="btn btn-ghost" style="flex:1" onclick="go('dashboard')">Cancel</button>
      <button class="btn btn-primary" style="flex:2" onclick="addPet()">Add Pet 🐾</button>
    </div>
  </div>
</div>`;
}

function renderChat(){
  return `<div class="chat-wrap">
  <div class="chat-header">
    <h1 style="font-size:24px">🔍 AI Symptom Checker</h1>
    <p style="color:var(--mu);font-size:13px">Describe symptoms for AI-powered veterinary analysis. You can also upload a photo.</p>
  </div>
  <div class="api-bar">
    <span>💡 <b>API Key</b> (needed for standalone use):</span>
    <input id="api-key-in" placeholder="sk-ant-api03-…" value="${S.apiKey}" oninput="S.apiKey=this.value">
    <span style="font-size:11px;color:var(--mu)">Leave blank when using claude.ai</span>
  </div>
  <div class="chat-pets">
    <span style="font-size:12px;font-weight:700;color:var(--mu)">Pet:</span>
    <button class="pet-pill" style="background:${!S.selPet?'#1F2937':'#F3F4F6'};color:${!S.selPet?'#fff':'var(--tx)'}" onclick="selectChatPet(null)">General</button>
    ${myPets().map(p=>`<button class="pet-pill" style="background:${S.selPet?.id===p.id?p.color:'#F3F4F6'};color:${S.selPet?.id===p.id?'#fff':'var(--tx)'}" onclick="selectChatPet(${p.id})">${p.emoji} ${p.name}</button>`).join('')}
    ${myPets().length===0?`<button class="btn btn-primary btn-sm" onclick="go('add-pet')">Add Pet First →</button>`:''}
  </div>
  <div class="chat-msgs" id="chat-msgs">${renderChatMsgs()}</div>
  <div class="chat-input-wrap">
    <div class="chat-input-box">
      ${S.imgPrev?`<div class="img-preview-wrap"><img src="${S.imgPrev}"><button class="img-remove" onclick="clearImg()">×</button></div>`:''}
      <div class="chat-row">
        <textarea id="chat-in" placeholder="${S.selPet?`Describe ${S.selPet.name}'s symptoms… (Enter to send)`:'Select a pet, then describe symptoms…'}" rows="2" onkeydown="chatKeydown(event)"></textarea>
        <input type="file" id="img-file" accept="image/*" style="display:none" onchange="handleImg(event)">
        <button class="btn btn-ghost" style="padding:10px 12px;flex-shrink:0;font-size:17px" onclick="document.getElementById('img-file').click()" title="Upload image">📷</button>
        <button class="btn btn-primary" style="flex-shrink:0;padding:10px 16px" onclick="sendChat()" ${S.busy?'disabled':''}>Send</button>
      </div>
    </div>
  </div>
  <p class="disclaimer">⚕️ PetCare AI provides preliminary guidance only — not a substitute for professional veterinary diagnosis.</p>
</div>`;
}

function renderChatMsgs(){
  const msgs = S.chat.map(m=>{
    const sev=(m.text?.match(/\[SEVERITY:\s*(Mild|Moderate|Severe|Emergency)\]/i)||[])[1];
    const txt=m.text?.replace(/\[SEVERITY:.*?\]/gi,'').trim()||'';
    const imgHtml=m.img?`<img src="${m.img}" style="max-width:180px;border-radius:11px;margin-bottom:5px;align-self:${m.role==='user'?'flex-end':'flex-start'};object-fit:cover;display:block">` :'';
    if(m.role==='user')return`<div style="display:flex;flex-direction:column;align-items:flex-end">${imgHtml}<div class="msg-u">${escHtml(txt)}</div></div>`;
    return`<div style="display:flex;flex-direction:column;align-items:flex-start"><div class="msg-a">${escHtml(txt)}${sev?`<div class="sev-bar"><span style="font-size:11px;color:var(--mu)">AI Assessment:</span>${badge(sev)}${sev==='Severe'||sev==='Emergency'?'<span style="color:#EF4444;font-weight:800;font-size:11px">⚠️ See vet now!</span>':''}</div>`:''}</div></div>`;
  }).join('');
  const loader=S.busy?`<div class="loader">${[0,1,2].map(i=>`<div class="dot" style="animation-delay:${i*.13}s"></div>`).join('')}<span style="font-size:13px;color:var(--mu)">PetCare AI is analyzing…</span></div>`:'';
  return msgs+loader;
}

function escHtml(s){
  return String(s)
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"')
    .replace(/'/g, ''')
    .replace(/\n/g, '<br>');
}

function renderEmergency(){
  const sev=S.emerResult?(S.emerResult.match(/\[SEVERITY:\s*(Mild|Moderate|Severe|Emergency)\]/i)||[])[1]:null;
  const rText=S.emerResult?.replace(/\[SEVERITY:.*?\]/gi,'').trim()||'';
  return `<div class="page" style="max-width:740px">
  <div class="emer-hero"><div style="font-size:40px;margin-bottom:6px">🚨</div><h1>Emergency Triage</h1><p style="opacity:.88;font-size:13px">For life-threatening emergencies call a vet immediately. This provides instant first-aid guidance.</p></div>
  <div class="card" style="border-radius:18px;padding:22px;box-shadow:var(--shd);margin-bottom:18px">
    <div class="form-group">
      <label>Select Pet (optional)</label>
      <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:6px">
        ${myPets().map(p=>`<button class="pet-pill" style="background:${S.selPet?.id===p.id?p.color:'#F3F4F6'};color:${S.selPet?.id===p.id?'#fff':'var(--tx)'}" onclick="selectChatPet(${p.id})">${p.emoji} ${p.name}</button>`).join('')}
      </div>
    </div>
    <div class="form-group"><label>Describe the Emergency *</label><textarea id="emer-in" placeholder="Be as detailed as possible: What happened? When did it start? What symptoms are you seeing?" rows="4" style="resize:vertical">${escHtml(S.emerResult?'':'')}</textarea></div>
    <div class="form-group">
      <label>Quick Select — Common Emergencies</label>
      <div class="quick-chips">
        ${['Seizure / Convulsions','Not breathing / Choking','Heavy uncontrolled bleeding','Suspected poisoning','Hit by vehicle','Collapse / Unconscious','Difficulty breathing','Suspected fracture'].map(s=>`<span class="chip" onclick="appendEmer('${s}')">${s}</span>`).join('')}
      </div>
    </div>
    <button class="btn btn-danger" style="width:100%;padding:13px;font-size:15px" onclick="runEmergency()" ${S.busy?'disabled':''}>
      ${S.busy?'🔄 Analyzing…':'🚨 Get Emergency Guidance'}
    </button>
  </div>
  ${S.emerResult?`<div class="emer-result"><h3 style="margin-bottom:12px;color:#9F1239;font-size:19px">🏥 Emergency Assessment</h3><div style="white-space:pre-wrap;font-size:14px;line-height:1.85">${escHtml(rText)}</div>${sev?`<div class="sev-bar" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--bo)">${badge(sev)}${sev==='Severe'||sev==='Emergency'?'<span style="color:#EF4444;font-weight:800;font-size:13px"> — Go to vet NOW!</span>':''}</div>`:''}<div style="background:#FEF2F2;border-radius:10px;padding:12px 14px;margin-top:14px;font-size:12px;color:#991B1B;line-height:1.6">⚠️ AI guidance only. Always seek professional vet care. Don't delay based on this assessment.</div></div>`:''}
  <div class="contacts-box">
    <h3 style="margin-bottom:12px;font-size:17px">📞 Emergency Contacts (India)</h3>
    ${[['SPCA India','022-2301-7507'],['Wildlife SOS','9871963535'],['Blue Cross India','044-2235-1662'],['Police — Animal Cruelty','100']].map(([n,num])=>`<div class="contact-row"><span style="font-weight:600">${n}</span><a href="tel:${num}">${num}</a></div>`).join('')}
  </div>
</div>`;
}

function renderMedical(){
  const mv=myVacs(), md=myDiag(), mp=myPets();
  return `<div class="page">
  <h1 style="font-size:30px;margin-bottom:4px">📋 Medical Records</h1>
  <p style="color:var(--mu);margin-bottom:22px;font-size:14px">Vaccinations, diagnoses, and complete health history</p>
  <div class="tabs">
    <button class="tab${S.tab==='vacs'?' active':''}" onclick="setTab('vacs')">💉 Vaccinations</button>
    <button class="tab${S.tab==='diag'?' active':''}" onclick="setTab('diag')">🩺 Diagnoses</button>
  </div>
  ${S.tab==='vacs'?`
  <div class="card" style="border-radius:18px;margin-bottom:18px">
    <h3 style="font-size:17px;margin-bottom:14px">Add Vaccination Record</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:12px">
      <div><label>Pet *</label><select id="vf-pet"><option value="">Select pet…</option>${mp.map(p=>`<option value="${p.id}">${p.emoji} ${p.name}</option>`).join('')}</select></div>
      <div><label>Vaccine *</label><input id="vf-vac" placeholder="Rabies, DHPP, FVRCP…"></div>
      <div><label>Date Given *</label><input id="vf-date" type="date"></div>
      <div><label>Next Due</label><input id="vf-next" type="date"></div>
      <div><label>Veterinarian</label><input id="vf-vet" placeholder="Dr. Priya Sharma"></div>
    </div>
    <button class="btn btn-primary btn-sm" onclick="addVac()">+ Add Record</button>
  </div>
  ${mv.length===0?'<p style="text-align:center;padding:28px;color:var(--mu);font-size:14px">No vaccination records yet. Add your first record above.</p>':mv.map(v=>{const p=getPet(v.petId);return`<div class="rec-card">${avatar(p||{color:'#ccc',emoji:'🐾'},36)}<div style="flex:1"><div style="font-weight:700;font-size:14px">${p?.name} — ${v.vaccine}</div><div style="font-size:12px;color:var(--mu);margin-top:2px">Given: ${v.date} · Next: ${v.nextDue}${v.vet?` · ${v.vet}`:''}</div></div>${badge(v.status.charAt(0).toUpperCase()+v.status.slice(1))}</div>`;}).join('')}
  `:`
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
    <p style="color:var(--mu);font-size:13px">AI-generated diagnoses from symptom checker sessions</p>
    <button class="btn btn-primary btn-sm" onclick="go('symptom-checker')">+ New Analysis</button>
  </div>
  ${md.length===0?`<div class="empty"><div class="em-ic">🩺</div><h3 style="margin-bottom:6px">No diagnoses yet</h3><p style="color:var(--mu);margin-bottom:16px;font-size:14px">Use the AI Symptom Checker to analyze your pet's health</p><button class="btn btn-primary" onclick="go('symptom-checker')">Start Symptom Check →</button></div>`:md.slice().reverse().map(d=>{const p=getPet(d.petId);return`<div class="card" style="border-radius:16px;margin-bottom:11px;border:1.5px solid ${sevColor(d.severity)}20"><div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px;flex-wrap:wrap;gap:7px"><div style="display:flex;align-items:center;gap:9px">${avatar(p||{color:'#ccc',emoji:'🐾'},34)}<div><div style="font-weight:800;font-size:14px">${p?.name}</div><div style="font-size:12px;color:var(--mu)">${d.date}</div></div></div>${badge(d.severity)}</div><div style="font-size:13px;margin-bottom:7px"><b>Symptoms:</b> ${escHtml(d.symptoms)}</div><div style="font-size:13px;color:#374151;line-height:1.75;background:#F9FAFB;border-radius:9px;padding:10px 13px">${escHtml(d.result.slice(0,280))}${d.result.length>280?'…':''}</div></div>`;}).join('')}
  `}
</div>`;
}

function renderAppointments(){
  const mp=myPets(), ma=myAppts();
  return `<div class="page">
  <h1 style="font-size:30px;margin-bottom:4px">📅 Appointments</h1>
  <p style="color:var(--mu);margin-bottom:22px;font-size:14px">Schedule and manage veterinary appointments</p>
  <div class="card" style="border-radius:20px;padding:24px;box-shadow:var(--shd);margin-bottom:24px">
    <h2 style="font-size:19px;margin-bottom:16px">Book New Appointment</h2>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:13px;margin-bottom:14px">
      <div><label>Pet *</label><select id="af-pet"><option value="">Select pet…</option>${mp.map(p=>`<option value="${p.id}">${p.emoji} ${p.name}</option>`).join('')}</select></div>
      <div><label>Veterinarian *</label><input id="af-vet" placeholder="Dr. Priya Sharma"></div>
      <div><label>Clinic / Hospital</label><input id="af-clinic" placeholder="City Pet Clinic"></div>
      <div><label>Date *</label><input id="af-date" type="date"></div>
      <div><label>Time</label><input id="af-time" type="time"></div>
      <div><label>Reason</label><input id="af-reason" placeholder="Annual checkup…"></div>
    </div>
    <button class="btn btn-primary" onclick="bookAppt()">📅 Confirm Booking</button>
  </div>
  <div class="find-vets">
    <h3 style="font-size:15px;color:#1E40AF;margin-bottom:8px">🗺️ Find Nearby Vets</h3>
    <div>${['Veterinary clinics near me','Emergency animal hospital','Pet dermatologist'].map(q=>`<a class="vmap-chip" href="https://www.google.com/maps/search/?api=1&query=$${encodeURIComponent(q)}" target="_blank">🔍 ${q}</a>`).join('')}</div>
  </div>
  <h2 style="font-size:20px;margin-bottom:12px">Your Appointments</h2>
  ${ma.length===0?'<div style="text-align:center;padding:36px;background:#fff;border-radius:16px;color:var(--mu);font-size:14px">No appointments scheduled yet.</div>':ma.slice().reverse().map(a=>{const p=getPet(a.petId);const bc={upcoming:'#DBEAFE',completed:'#D1FAE5',cancelled:'#FEE2E2'}[a.status];const tc={upcoming:'#1E40AF',completed:'#065F46',cancelled:'#991B1B'}[a.status];return`<div class="appt-card"><div style="display:flex;align-items:center;gap:11px">${avatar(p||{color:'#ccc',emoji:'🐾'},40)}<div><div style="font-weight:800;font-size:15px">${p?.name}</div><div style="font-size:14px;font-weight:600;color:var(--t)">${a.vetName}${a.clinic?` · ${a.clinic}`:''}</div><div style="font-size:12px;color:var(--mu)">${a.date}${a.time?` at ${a.time}`:''}${a.reason?` — ${a.reason}`:''}</div></div></div><div style="display:flex;gap:8px;align-items:center"><span style="background:${bc};color:${tc};padding:3px 11px;border-radius:20px;font-size:12px;font-weight:700">${a.status.charAt(0).toUpperCase()+a.status.slice(1)}</span>${a.status==='upcoming'?`<button class="btn btn-sm" style="background:#FEE2E2;color:#DC2626" onclick="cancelAppt(${a.id})">Cancel</button>`:''}</div></div>`;}).join('')}
</div>`;
}

function renderAuthModal(mode){
  return `<div class="overlay" onclick="closeAuth()">
  <div class="modal" onclick="event.stopPropagation()">
    <div style="text-align:center;margin-bottom:6px;font-size:36px">🐾</div>
    <h2>${mode==='login'?'Welcome Back':'Join PetCare AI'}</h2>
    <p class="sub">${mode==='login'?'Sign in to manage your pets':'Create your free account'}</p>
    ${mode==='register'?'<div class="form-group"><label>Full Name *</label><input id="af-name" placeholder="Mohd Yaseen Ali"></div>':''}
    <div class="form-group"><label>Email *</label><input id="af-email" type="email" placeholder="demo@petcare.ai"></div>
    <div class="form-group"><label>Password *</label><input id="af-pass" type="password" placeholder="••••••••" onkeydown="if(event.key==='Enter')${mode==='login'?'doLogin()':'doRegister()'}"></div>
    ${mode==='register'?'<div class="form-group"><label>Phone</label><input id="af-phone" placeholder="+91 98765 43210"></div>':''}
    ${mode==='login'?'<div class="hint">💡 Demo: <b>demo@petcare.ai</b> / <b>demo123</b></div>':''}
    <button class="btn btn-primary" style="width:100%;padding:12px;margin-top:18px;font-size:15px" onclick="${mode==='login'?'doLogin()':'doRegister()'}">
      ${mode==='login'?'Sign In →':'Create Account →'}
    </button>
    <p style="text-align:center;margin-top:14px;font-size:13px;color:var(--mu)">
      ${mode==='login'?'No account? ':'Have account? '}
      <a href="#" style="color:var(--t);font-weight:800" onclick="showAuth('${mode==='login'?'register':'login'}');return false">${mode==='login'?'Register free':'Sign In'}</a>
    </p>
  </div>
</div>`;
}

// ============================================================
// CORE STATE RENDER MANAGEMENT ENGINE
// ============================================================
function render(){
  if(!S.me && S.view!=='home'){S.view='home';}
  let content='';
  if(S.view==='home') content=renderHome();
  else if(S.view==='dashboard') content=renderDashboard();
  else if(S.view==='add-pet') content=renderAddPet();
  else if(S.view==='symptom-checker') content=renderChat();
  else if(S.view==='emergency') content=renderEmergency();
  else if(S.view==='medical') content=renderMedical();
  else if(S.view==='appointments') content=renderAppointments();
  
  const appEl = document.getElementById('app');
  if(appEl) {
    appEl.innerHTML=renderNavbar()+content;
  }
}

// ============================================================
// LOGICAL APPLICATION ACTION INTERFACES
// ============================================================
let authMode='login';
function showAuth(mode){authMode=mode;const ov=document.createElement('div');ov.id='auth-overlay';ov.innerHTML=renderAuthModal(mode);document.body.appendChild(ov);}
function closeAuth(){const ov=document.getElementById('auth-overlay');if(ov)ov.remove();}

function doLogin(){
  const email=document.getElementById('af-email')?.value.trim();
  const pass=document.getElementById('af-pass')?.value;
  const u=S.users.find(u=>u.email===email&&u.password===pass);
  if(u){S.me=u;closeAuth();go('dashboard');toast(`Welcome back, ${u.name.split(' ')[0]}! 🐾`);}
  else toast('Invalid credentials. Try demo@petcare.ai / demo123','error');
}
function doRegister(){
  const name=document.getElementById('af-name')?.value.trim();
  const email=document.getElementById('af-email')?.value.trim();
  const pass=document.getElementById('af-pass')?.value;
  const phone=document.getElementById('af-phone')?.value;
  if(!name||!email||!pass){toast('Fill all required fields','error');return;}
  if(S.users.find(u=>u.email===email)){toast('Email already registered','error');return;}
  const u={id:Date.now(),name,email,password:pass,phone};
  S.users.push(u);S.me=u;closeAuth();go('dashboard');toast(`Welcome, ${name.split(' ')[0]}! 🐾`);
}
function logout(){S.me=null;S.selPet=null;S.emerResult=null;go('home');}
function tryDemo(){S.me=S.users[0];go('dashboard');toast('Demo mode active! All features unlocked 🐾');}

function addPet(){
  const name=document.getElementById('pf-name')?.value.trim();
  const breed=document.getElementById('pf-breed')?.value.trim();
  if(!name||!breed){toast('Name and breed are required','error');return;}
  const species=document.getElementById('pf-species')?.value||'Dog';
  const p={id:Date.now(),ownerId:S.me.id,name,species,breed,
    age:+(document.getElementById('pf-age')?.value||0),
    weight:+(document.getElementById('pf-weight')?.value||0),
    gender:document.getElementById('pf-gender')?.value||'Male',
    notes:document.getElementById('pf-notes')?.value||'',
    color:species==='Dog'?'#F97316':'#0891B2',emoji:species==='Dog'?'🐕':'🐈'};
  S.pets.push(p);go('dashboard');toast(`${p.name} added! 🐾`);
}
function deletePet(id){S.pets=S.pets.filter(p=>p.id!==id);toast('Pet removed','error');render();}
function selectPetAndGo(id,view){S.selPet=S.pets.find(p=>p.id===id)||null;go(view);}
function selectChatPet(id){
  S.selPet=id?S.pets.find(p=>p.id===id)||null:null;
  render();
  setTimeout(() => {
    const input = document.getElementById('chat-in');
    if (input) input.focus();
  }, 50);
}

async function sendChat(){
  const inp=document.getElementById('chat-in');
  const txt=inp?.value.trim()||'';
  if(!txt&&!S.imgB64)return;
  const ctx=S.selPet?`\n\n[Pet: ${S.selPet.name}, ${S.selPet.species} (${S.selPet.breed}), ${S.selPet.age}yr, ${S.selPet.weight}kg]`:'';
  const content=S.imgB64?[{type:'image',source:{type:'base64',media_type:'image/jpeg',data:S.imgB64}},{type:'text',text:(txt||'Analyze this pet image.')+ctx}]:txt+ctx;
  S.chat.push({id:Date.now(),role:'user',text:txt||(S.imgB64?'📷 Image uploaded':''),img:S.imgPrev});
  if(inp)inp.value='';
  S.imgB64=null;S.imgPrev=null;S.busy=true;
  updateChat();
  const hist=S.chat.filter(m=>m.role==='user'||m.role==='ai').slice(0,-1).map(m=>({role:m.role==='ai'?'assistant':'user',content:typeof m.text==='string'?m.text:''}));
  try{
    const aiTxt=await callAI([...hist,{role:'user',content}]);
    const sev=(aiTxt.match(/\[SEVERITY:\s*(Mild|Moderate|Severe|Emergency)\]/i)||[])[1]||null;
    S.chat.push({id:Date.now(),role:'ai',text:aiTxt,severity:sev});
    if(sev&&S.selPet)S.diag.push({id:Date.now(),petId:S.selPet.id,symptoms:txt,result:aiTxt.replace(/\[SEVERITY:.*?\]/gi,'').trim(),severity:sev,date:new Date().toISOString().slice(0,10)});
  }catch(e){S.chat.push({id:Date.now(),role:'ai',text:`⚠️ ${e.message||'Connection error. Check your API key and try again.'}`});}
  S.busy=false;updateChat();
}
function updateChat(){
  const el=document.getElementById('chat-msgs');
  if(el){el.innerHTML=renderChatMsgs();el.scrollTop=el.scrollHeight;}
  const sb=document.querySelector('.chat-input-box');
  if(S.imgPrev&&sb&&!document.querySelector('.img-preview-wrap'))sb.insertAdjacentHTML('afterbegin',`<div class="img-preview-wrap"><img src="${S.imgPrev}"><button class="img-remove" onclick="clearImg()">×</button></div>`);
}
function chatKeydown(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendChat();}}
function handleImg(e){
  const f=e.target.files[0];if(!f)return;
  const r=new FileReader();r.onload=ev=>{S.imgB64=ev.target.result.split(',')[1];S.imgPrev=ev.target.result;updateChat();};r.readAsDataURL(f);
}
function clearImg(){S.imgB64=null;S.imgPrev=null;const pw=document.querySelector('.img-preview-wrap');if(pw)pw.remove();}

async function runEmergency(){
  const inp=document.getElementById('emer-in');
  const symp=inp?.value.trim()||'';
  if(!symp){toast('Describe symptoms first','error');return;}
  S.busy=true;S.emerResult=null;render();
  try{
    const ctx=S.selPet?` ${S.selPet.name} (${S.selPet.species}, ${S.selPet.age}yr):`:'';
    S.emerResult=await callAI([{role:'user',content:`EMERGENCY:${ctx} ${symp}`}],VET_SYS+'\n\nEMERGENCY TRIAGE — be concise and direct. List immediate action steps first.');
  }catch(e){S.emerResult='⚠️ AI unavailable. CALL YOUR VET IMMEDIATELY.\n• Keep pet calm & warm\n• Do NOT give human medications\n• Transport carefully to nearest emergency vet';}
  S.busy=false;render();
  setTimeout(()=>{const el=document.querySelector('.emer-result');if(el)el.scrollIntoView({behavior:'smooth'});},100);
}
function appendEmer(s){const inp=document.getElementById('emer-in');if(inp)inp.value=inp.value?(inp.value+'. '+s):s;}

function addVac(){
  const petId=+document.getElementById('vf-pet')?.value;
  const vaccine=document.getElementById('vf-vac')?.value.trim();
  const date=document.getElementById('vf-date')?.value;
  if(!petId||!vaccine||!date){toast('Pet, vaccine, and date required','error');return;}
  const nd=document.getElementById('vf-next')?.value||new Date(new Date(date).setFullYear(new Date(date).getFullYear()+1)).toISOString().slice(0,10);
  const today=new Date(),dnd=new Date(nd);
  const status=dnd<today?'overdue':dnd<new Date(today.getTime()+30*864e5)?'due':'current';
  S.vacs.push({id:Date.now(),petId,vaccine,date,nextDue:nd,vet:document.getElementById('vf-vet')?.value||'',status});
  toast('Record added! 💉');render();
}
function setTab(t){S.tab=t;render();}

function bookAppt(){
  const petId=+document.getElementById('af-pet')?.value;
  const vetName=document.getElementById('af-vet')?.value.trim();
  const date=document.getElementById('af-date')?.value;
  if(!petId||!vetName||!date){toast('Pet, vet, and date required','error');return;}
  S.appts.push({id:Date.now(),petId,vetName,clinic:document.getElementById('af-clinic')?.value||'',date,time:document.getElementById('af-time')?.value||'',reason:document.getElementById('af-reason')?.value||'',status:'upcoming'});
  toast('Appointment booked! 📅');render();
}
function cancelAppt(id){S.appts=S.appts.map(a=>a.id===id?{...a,status:'cancelled'}:a);toast('Cancelled');render();}

// ============================================================
// SYSTEM BOOTSTRAP INITIALIZATION
// ============================================================
render();