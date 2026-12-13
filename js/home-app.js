/* Home page logic (moved out of index.html for caching + faster HTML). Loaded right after the inline TOOLS array. */

const LENSES={
  job:{label:"Profession",note:"Pick your profession — tools are filtered to match your daily workflow.",
    groups:[
      {group:"Creative & Media",items:["Content Creator","Copywriter","Graphic Designer","Photographer","Podcaster","Video Creator","Writer","YouTuber"]},
      {group:"Technology",items:["Business Analyst","Data Scientist","Developer","DevOps Engineer","Product Manager","UX Designer"]},
      {group:"Business & Marketing",items:["Brand Manager","Digital Marketer","E-commerce Owner","Email Marketer","Entrepreneur","Founder","Marketer","Sales Professional","Social Media Manager","Solopreneur"]},
      {group:"Education & Research",items:["Academic","Educator","Journalist","Researcher","Student","Trainer"]},
      {group:"Operations & Support",items:["Customer Support","Finance Professional","HR Professional","Legal Professional","Manager","Project Manager","Virtual Assistant"]},
      {group:"Freelance & Services",items:["Freelance Designer","Freelance Writer","SEO Consultant","Translator","Web Developer"]}
    ],
    get options(){return this.groups.flatMap(g=>g.items);},
    /* Job-to-category mapping — covers ALL professions so filter always returns results */
    _catMap:{
      /* Creative & Media */
      "Content Creator":["Writing","Marketing","Design","Video","Image"],
      "Copywriter":["Writing","Marketing","SEO"],
      "Graphic Designer":["Design","Image"],
      "Photographer":["Image","Design"],
      "Podcaster":["Audio","Writing"],
      "Video Creator":["Video","Design","Image"],
      "Writer":["Writing","Education"],
      "YouTuber":["Video","Writing","Marketing"],
      /* Technology */
      "Business Analyst":["Analytics","Research","Productivity"],
      "Data Scientist":["Analytics","Research","Coding"],
      "Developer":["Coding","Automation"],
      "DevOps Engineer":["Coding","Automation"],
      "Product Manager":["Productivity","Analytics","Research"],
      "UX Designer":["Design","Research"],
      /* Business & Marketing */
      "Brand Manager":["Marketing","Design"],
      "Digital Marketer":["Marketing","SEO"],
      "E-commerce Owner":["Marketing","Sales","SEO"],
      "Email Marketer":["Marketing","Writing"],
      "Entrepreneur":["Marketing","Productivity","Finance"],
      "Founder":["Marketing","Productivity","Finance"],
      "Marketer":["Marketing","SEO","Writing"],
      "Sales Professional":["Sales","Marketing"],
      "Social Media Manager":["Marketing","Writing","Design"],
      "Solopreneur":["Marketing","Productivity","Writing"],
      /* Education & Research */
      "Academic":["Research","Education"],
      "Educator":["Education","Writing","Productivity"],
      "Journalist":["Writing","Research","SEO"],
      "Researcher":["Research","Analytics","Writing"],
      "Student":["Education","Writing","Research"],
      "Trainer":["Education","Productivity"],
      /* Operations & Support */
      "Customer Support":["Support","Chatbot","Automation"],
      "Finance Professional":["Finance","Analytics"],
      "HR Professional":["HR","Productivity"],
      "Legal Professional":["Productivity","Writing"],
      "Manager":["Productivity","Automation","HR"],
      "Project Manager":["Productivity","Automation"],
      "Virtual Assistant":["Productivity","Automation","Writing"],
      /* Freelance & Services */
      "Freelance Designer":["Design","Image","Marketing"],
      "Freelance Writer":["Writing","SEO"],
      "SEO Consultant":["SEO","Marketing","Analytics"],
      "Translator":["Writing"],
      "Web Developer":["Coding","Design"],
    },
    rowsFor(v){
      const direct=TOOLS.map((_,i)=>i).filter(i=>{const t=tool(i);return t&&t.jobs.includes(v);});
      const rows=[];
      if(direct.length){
        rows.push({title:"Top picks for "+v,filter:t=>t.jobs.includes(v)});
      } else {
        /* Fallback: show tools from related categories */
        const cats=this._catMap[v]||[];
        if(cats.length){
          rows.push({title:"Recommended tools for "+v,filter:t=>cats.includes(t.cat)});
        } else {
          rows.push({title:"Popular tools for "+v,filter:t=>t.trending>=80});
        }
      }
      rows.push({title:"Trending this week",filter:t=>t.trending>=80});
      rows.push({title:"Verified & trusted",filter:t=>t.verified});
      return rows;
    }
  },
  need:{label:"Purpose",note:"What are you trying to accomplish? We'll surface the best tools for it.",
    options:["Automate repetitive work","Brainstorm ideas","Build a website","Build an app","Code faster","Create a logo","Create presentations","Create social content","Design without a designer","Edit audio","Edit video","Generate images","Generate video","Generate voice","Handle customer queries","Improve writing","Make social posts","Manage a team","Manage email","Organize work","Plan projects","Rank higher on Google","Research competitors","Run marketing","Save time","Schedule smarter","Search the web","Ship faster","Summarize long docs","Take notes","Transcribe meetings","Translate","Write faster","Write marketing copy"],
    rowsFor(v){
      const rows=[];
      rows.push({title:'Best for "'+v+'"',filter:t=>t.needs.includes(v)});
      rows.push({title:"Also popular for this goal",filter:t=>t.trending>=80&&!t.needs.includes(v)});
      rows.push({title:"Free tools that help",filter:t=>/Free/i.test(t.pill)&&t.needs.includes(v)});
      return rows;
    }
  },
  cat:{label:"Category",note:"Browse all tools within a specific AI category.",
    options:["Analytics","Audio","Automation","Chatbot","Coding","Design","Education","Finance","HR","Image","Marketing","Presentation","Productivity","Research","Sales","SEO","Support","Video","Writing"],
    rowsFor(v){return[{title:v+" Tools",filter:t=>t.cat===v},{title:"Also trending",filter:t=>t.cat!==v&&t.trending>=85}];}
  },
  trend:{label:"Trending",note:"What the AI world is buzzing about — updated weekly.",
    options:["This week","New & rising","Free tier","Featured","Most reviewed","Highest rated"],
    rowsFor(v){
      if(v==="New & rising")return[{title:"New & rising",filter:t=>t.trending>=85&&t.trending<95},{title:"Worth watching",filter:t=>t.trending>=70&&t.trending<85}];
      if(v==="Free tier")return[{title:"Free or free-tier tools",filter:t=>/Free/i.test(t.pill)},{title:"Freemium with paid upgrade",filter:t=>/\+/.test(t.pill)}];
      if(v==="Featured")return[{title:"Editor's featured picks",filter:t=>t.featured},{title:"Verified vendors",filter:t=>t.verified&&!t.featured}];
      if(v==="Most reviewed")return[{title:"Most reviewed by users",filter:t=>{const n=parseInt((t.reviews||"0").replace(/[^0-9.]/g,""));return n>100000;}},{title:"Growing in reviews",filter:t=>{const n=parseInt((t.reviews||"0").replace(/[^0-9.]/g,""));return n>=10000&&n<=100000;}}];
      if(v==="Highest rated")return[{title:"Highest rated (4.7+)",filter:t=>t.rating>=4.7},{title:"Highly rated (4.5+)",filter:t=>t.rating>=4.5&&t.rating<4.7}];
      return[{title:"Trending this week",filter:t=>t.trending>=85},{title:"Editor's picks",filter:t=>t.featured},{title:"Worth a look",filter:t=>t.trending>=60&&t.trending<80}];
    }
  },
  all:{label:"All AI Tools",note:"Every AI tool in our directory, organized by category.",
    options:["All"],
    rowsFor(v){
      const cats=[...new Set(TOOLS.map((_,i)=>{const t=tool(i);return t?t.cat:null}).filter(Boolean))].sort();
      return cats.map(cat=>({title:cat,filter:t=>t.cat===cat}));
    }
  }
};
// Server-side overrides loaded from /data/admin_overrides.json (committed state only).
// We deliberately do NOT read from localStorage here — the admin panel writes to the
// same localStorage key, so locally-deleted tools would bleed onto the public page.
// Only overrides that have been pushed to GitHub (via admin "Sync" action) are used.
let _serverOverrides={};
(async function loadServerOverrides(){
  try{
    const r=await fetch('/data/admin_overrides.json?_='+Date.now(),{cache:'no-store'});
    if(!r.ok)return;
    const d=await r.json();
    _serverOverrides=d.overrides||{};
    // Re-render now that we have server overrides (affiliate URLs, verified badges, etc.)
    if(typeof renderRows==='function')renderRows();
    if(typeof renderDirectoryTabs==='function'){renderDirectoryTabs();renderDirectory();}
    if(typeof renderTfmView==='function')renderTfmView();
    if(typeof buildTfmDDs==='function')buildTfmDDs();
    if(typeof setTfmCount==='function')setTfmCount(TOOLS.map((_,i)=>tool(i)).filter(Boolean).length);
  }catch(e){}
})();
function tool(i){const o=_serverOverrides[i]||{};if(o._deleted)return null;return Object.assign({},TOOLS[i],o);}
function activeUrl(t){return(t.affiliate_url&&t.affiliate_url.trim())?t.affiliate_url:t.url;}
function isAffiliate(t){return!!(t.affiliate_url&&t.affiliate_url.trim());}
let currentFilter={lens:'job',value:LENSES.job.options[0]};
let searchQuery="";
const $rows=document.getElementById("rows"),$note=document.getElementById("lens-note");
function initials(n){return n.replace(/[^A-Za-z0-9 ]/g,'').split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();}
function favicon(d){return"https://www.google.com/s2/favicons?domain="+encodeURIComponent(d)+"&sz=64";}

// ── Crawling logos marquee ──
(function(){
  const MARQUEE_TOOLS=[
    {name:"ChatGPT",domain:"chat.openai.com"},
    {name:"Claude",domain:"claude.ai"},
    {name:"Gemini",domain:"gemini.google.com"},
    {name:"Midjourney",domain:"midjourney.com"},
    {name:"Runway",domain:"runwayml.com"},
    {name:"Notion AI",domain:"notion.so"},
    {name:"Grammarly",domain:"grammarly.com"},
    {name:"Canva",domain:"canva.com"},
    {name:"Jasper",domain:"jasper.ai"},
    {name:"Perplexity",domain:"perplexity.ai"},
    {name:"ElevenLabs",domain:"elevenlabs.io"},
    {name:"Synthesia",domain:"synthesia.io"},
    {name:"HeyGen",domain:"heygen.com"},
    {name:"Suno",domain:"suno.ai"},
    {name:"Descript",domain:"descript.com"},
    {name:"Otter.ai",domain:"otter.ai"},
    {name:"GitHub Copilot",domain:"github.com"},
    {name:"Cursor",domain:"cursor.sh"},
    {name:"v0",domain:"v0.dev"},
    {name:"Lovable",domain:"lovable.dev"},
    {name:"Make",domain:"make.com"},
    {name:"Zapier",domain:"zapier.com"},
    {name:"Copy.ai",domain:"copy.ai"},
    {name:"Writesonic",domain:"writesonic.com"},
  ];
  const track=document.getElementById('marquee-track');
  if(!track)return;
  // Build items twice for seamless loop
  const html=MARQUEE_TOOLS.map(t=>`<span class="m-item"><img src="${favicon(t.domain)}" alt="${t.name}" width="18" height="18" loading="lazy" onerror="this.style.display='none'">${t.name}</span><span class="m-sep">◆</span>`).join('');
  track.innerHTML=html+html;
  // Pause marquee when scrolled out of view to save CPU/battery
})();
function starHTML(r){const f=Math.round(Number(r)||0);return"\u2605".repeat(f)+"\u2606".repeat(Math.max(0,5-f));}
function cardHTML(i){
  const t=tool(i);if(!t)return"";
  const url=activeUrl(t),aff=isAffiliate(t),rel=aff?"sponsored noopener nofollow":"noopener nofollow";
  const rr=(t.rating||t.users)?"<div class=\"ratings\">"+( t.rating?"<span class=\"stars\">"+starHTML(t.rating)+"<b>&nbsp;"+t.rating+"</b>"+(t.reviews?" <span style=\"color:var(--text-dim);font-weight:400\">("+t.reviews+")</span>":"")+"</span>":"")+( t.users?" <span class=\"users\"><b>"+t.users+"</b> users</span>":"")+"</div>":"";
  const goUrl="go.html?url="+encodeURIComponent(url)+"&name="+encodeURIComponent(t.name);
  const slug=t.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const hasTut=window.TUTORIALS_DATA&&window.TUTORIALS_DATA[slug];
  const isAffSlug=window.AFFILIATE_SLUGS&&window.AFFILIATE_SLUGS.has(slug);
  const showTut=hasTut||(t.trending||0)>=85||t.featured||isAffSlug;
  const tutUrl=hasTut?'tutorials/view.html?tool='+slug+'&level=basic':'tutorials.html';
  const tutBtn=showTut?"<a class=\"tutorial-btn\" href=\""+tutUrl+"\" onclick=\"event.stopPropagation()\" title=\"Step-by-step tutorial for "+t.name+"\"><svg width='11' height='11' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.5'><path d='M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z'/><path d='M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z'/></svg> Tutorial</a>":"";
  return"<article class=\"card"+(t.featured?" featured":"")+"\"><div class=\"top\"><a class=\"logo\" href=\"tools/"+slug+".html\" onclick=\"event.stopPropagation()\" aria-label=\""+t.name+"\"><img src=\""+favicon(t.domain||"")+"\" alt=\""+t.name+"\" loading=\"lazy\" onerror=\"if(this.dataset.f){this.style.display='none';this.parentNode.insertAdjacentHTML('beforeend','<div class=&quot;fallback&quot;>"+initials(t.name)+"</div>');}else{this.dataset.f=1;this.src='https://www.google.com/s2/favicons?domain="+encodeURIComponent(t.domain||"")+"&sz=128';}\"></a><div class=\"meta\"><h3><a href=\"tools/"+slug+".html\" onclick=\"event.stopPropagation()\" style=\"color:inherit\">"+t.name+"</a></h3><div class=\"badges\"><span class=\"cat-badge\">"+t.cat+"</span>"+(t.featured?"<span class=\"feat-badge\" title=\"Featured\"><svg width='10' height='10' viewBox='0 0 24 24' fill='currentColor'><path d='M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'/></svg></span>":"")+(t.verified?"<span class=\"verified-mark\" title=\"Verified\"><svg width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='3'><polyline points='20 6 9 17 4 12'/></svg></span>":"")+"</div></div></div>"+rr+"<div class=\"tag\">"+t.tag+"</div><div><span class=\"pill\">"+t.pill+"</span></div><div class=\"actions\"><a class=\"visit\" href=\""+goUrl+"\" target=\"_blank\" rel=\""+rel+"\" onclick=\"trackVisit("+i+")\">Try Free &rarr;</a><div class=\"actions-2\"><a class=\"prompt-action-btn\" href=\"prompts.html#"+slug+"\" onclick=\"event.stopPropagation()\" title=\"Free AI prompts for "+t.name+"\"><svg width='11' height='11' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.5'><path d='M9 12h6M9 8h6M9 16h4M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z'/></svg> Prompts</a>"+tutBtn+"<button class=\"compare-btn\" id=\"cmpbtn"+i+"\" data-idx=\""+i+"\" onclick=\"toggleCompare("+i+")\"><svg width='11' height='11' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.5'><path d='M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3M12 7v10'/></svg> Compare</button></div></div></article>";
}
function rowHTML(r){
  if(!r.items.length)return"<section class=\"row\"><div class=\"row-head\"><h2>"+r.title+"</h2></div><div class=\"empty\">No tools match — try another option.</div></section>";
  return"<section class=\"row\"><div class=\"row-head\"><h2>"+r.title+"</h2><span class=\"more\">"+r.items.length+" "+(r.items.length===1?"tool":"tools")+"</span></div><div class=\"scroll\">"+r.items.map(i=>cardHTML(i)).join("")+"</div></section>";
}
function filterIndices(pred){return TOOLS.map((_,i)=>i).filter(i=>{const t=tool(i);if(!t)return false;if(searchQuery){const h=(t.name+" "+t.tag+" "+t.cat+" "+t.needs.join(" ")+" "+t.jobs.join(" ")).toLowerCase();if(!h.includes(searchQuery))return false;}return pred(t);});}
function renderChips(){}
function buildDDs(){
  const ddMap={profession:'job',purpose:'need',category:'cat',trending:'trend'};
  Object.keys(ddMap).forEach(ddId=>{
    const lensKey=ddMap[ddId];
    const lens=LENSES[lensKey];
    const dd=document.getElementById('dd-'+ddId);
    if(!dd)return;
    if(lens.groups){
      dd.innerHTML=lens.groups.map(g=>
        `<div class="filter-dd-group">${g.group}</div>`+
        g.items.map(o=>
          `<button class="filter-dd-item ${currentFilter.lens===lensKey&&currentFilter.value===o?'active':''}" onclick="setFilter('${lensKey}','${o.replace(/'/g,"\\'")}');closeAllDDs()">${o}</button>`
        ).join('')
      ).join('');
    } else {
      dd.innerHTML=lens.options.map(o=>
        `<button class="filter-dd-item ${currentFilter.lens===lensKey&&currentFilter.value===o?'active':''}" onclick="setFilter('${lensKey}','${o.replace(/'/g,"\\'")}');closeAllDDs()">${o}</button>`
      ).join('');
    }
  });
}
function toggleDD(name){
  const dd=document.getElementById('dd-'+name);
  const btn=document.getElementById('fsel-'+name);
  const isOpen=!dd.classList.contains('hidden');
  closeAllDDs();
  if(!isOpen){dd.classList.remove('hidden');btn.classList.add('open');}
}
function closeAllDDs(){
  document.querySelectorAll('.filter-dd').forEach(d=>d.classList.add('hidden'));
  document.querySelectorAll('.filter-select').forEach(b=>b.classList.remove('open'));
}
document.addEventListener('click',e=>{if(!e.target.closest('.filter-group'))closeAllDDs();});
function setFilter(lens,value){
  if(lens==='all'){
    currentFilter={lens:'all',value:'All'};
    document.getElementById('filter-all-btn').classList.add('active');
  } else {
    currentFilter={lens,value:value||LENSES[lens].options[0]};
    document.getElementById('filter-all-btn').classList.remove('active');
    const map={job:'profession',need:'purpose',cat:'category',trend:'trending'};
    const ddId=map[lens];
    const lbl=document.getElementById('flabel-'+ddId);
    if(lbl)lbl.textContent=value||LENSES[lens].label;
    if(!window._initFilter)ga4track('filter_used',{filter_type:lens,filter_value:value||LENSES[lens].options[0]});
  }
  buildDDs();
  renderRows();
  syncHash(!window._initFilter);
}
function quickSearch(term){
  document.getElementById('search').value=term;
  searchQuery=term.toLowerCase();
  renderTfmView();
}
function renderRows(){
  $note.textContent=currentFilter.lens==='all'?LENSES.all.note:LENSES[currentFilter.lens].note;
  const rows=currentFilter.lens==='all'
    ?LENSES.all.rowsFor('All')
    :LENSES[currentFilter.lens].rowsFor(currentFilter.value);
  $rows.innerHTML=rows.map(r=>rowHTML({title:r.title,items:filterIndices(r.filter)})).join('');
}
function syncHash(force){
  /* Don't overwrite a real anchor (#newsletter, #tools, #directory…) on page load —
     that made every "Subscribe free →" / "#tools" deep link land at the top instead.
     Only rewrite the hash when the visitor actually changes a filter. */
  const cur=decodeURIComponent(location.hash.replace(/^#/,''));
  if(!force&&cur&&!/^(all|job|need|cat|trend)(:|$)/.test(cur))return;
  history.replaceState(null,'','#'+currentFilter.lens+':'+encodeURIComponent(currentFilter.value));
}
function setLens(l){setFilter(l,LENSES[l]?LENSES[l].options[0]:'All');}
function setValue(v){setFilter(currentFilter.lens,v);}
document.getElementById("search").addEventListener("input",e=>{searchQuery=e.target.value.trim().toLowerCase();renderTfmView();if(searchQuery.length>2){ga4track('search_used',{search_term:searchQuery});}});
/* ══════════════════════════════════════════
   TFM FILTER SYSTEM (toolfinder.com style)
══════════════════════════════════════════ */
let tfmSort='popular';
let tfmCats=new Set();
let tfmPricing=new Set();
let tfmJobs=new Set();   // by Profession (multi-select, OR logic)
let tfmNeeds=new Set();  // by Purpose (multi-select, OR logic)
let tfmTrend='';         // by Trending (single-select)
let tfmLife=new Set();   // by LifEssentials (multi-select, OR logic)
function pricingType(pill){
  if(!pill)return'paid';
  const p=pill.toLowerCase().trim();
  if(p.includes('lifetime'))return'onetime';
  if(p==='open source')return'free';
  if(p.startsWith('free')&&p!=='free trial')return'free';
  return'paid';
}
/* Purpose→category fallback so needs with few/no tagged tools still return results */
const NEEDS_CAT_MAP={
  "Handle customer queries":["Support","Chatbot"],
  "Manage a team":["Productivity","HR","Automation"],
  "Manage email":["Productivity","Automation"],
  "Create social content":["Marketing","Design","Writing"],
  "Build an app":["Coding"],
  "Build a website":["Coding","Design"],
  "Create a logo":["Design","Image"],
  "Plan projects":["Productivity","Automation"],
  "Write marketing copy":["Writing","Marketing"],
  "Schedule smarter":["Productivity","Automation"],
  "Transcribe meetings":["Audio","Productivity"],
  "Translate":["Writing"],
  "Create presentations":["Presentation","Design"],
  "Improve writing":["Writing"],
  "Search the web":["Research","Chatbot"],
  "Brainstorm ideas":["Writing","Research","Chatbot"],
  "Ship faster":["Coding","Automation","Productivity"],
};
/* ── LifEssentials: grouped categories ──────────────────────────── */
const LIFE_ESSENTIALS=[
  {group:'Health & Fitness',        items:['Workout Planning','Nutrition & Meal Planning','Calorie Tracking','Sleep Optimization','Health Coaching','Habit Building']},
  {group:'Finance & Wealth',        items:['Budgeting','Expense Tracking','Saving Goals','Investing','Tax Assistance','Side Hustles','Retirement Planning']},
  {group:'Career & Work',           items:['Resume Building','Interview Preparation','Job Search','Productivity','Project Management','Meeting Assistants','Professional Development']},
  {group:'Education & Learning',    items:['Tutoring','Research','Language Learning','Exam Preparation','Online Courses','Skill Development']},
  {group:'Family & Relationships',  items:['Parenting Support','Relationship Coaching','Family Scheduling','Communication Assistance','Event Planning']},
  {group:'Home & Living',           items:['Home Management','Cleaning Schedules','Grocery Planning','Interior Design','Home Maintenance']},
  {group:'Travel & Transportation', items:['Trip Planning','Itinerary Creation','Flight Tracking','Navigation','Travel Budgeting']},
  {group:'Safety & Security',       items:['Password Management','Identity Protection','Cybersecurity','Fraud Detection','Emergency Preparedness']},
  {group:'Mental Wellness',         items:['Meditation','Journaling','Mood Tracking','Stress Management','Mindfulness']},
  {group:'Business & Entrepreneurship',items:['Business Planning','Content Creation','Marketing','Sales','E-commerce','Automation','Customer Support']},
];
/* Keyword map: each subcategory → words searched inside tool name+tag+cat+needs+jobs */
const LIFE_KEYWORDS_MAP={
  'Workout Planning':['workout','exercise','fitness','training','gym'],
  'Nutrition & Meal Planning':['nutrition','meal','diet','food','recipe','grocery'],
  'Calorie Tracking':['calorie','nutrition','diet','food','health','fitness'],
  'Sleep Optimization':['sleep','wellness','health','habit','rest'],
  'Health Coaching':['health','coaching','wellness','fitness','habit'],
  'Habit Building':['habit','routine','productivity','wellness','goal'],
  'Budgeting':['budget','finance','money','expense','spending'],
  'Expense Tracking':['expense','finance','budget','money','tracking'],
  'Saving Goals':['saving','finance','money','goal','budget'],
  'Investing':['invest','finance','stock','wealth','trading'],
  'Tax Assistance':['tax','finance','accounting','money','irs'],
  'Side Hustles':['freelance','side hustle','income','entrepreneur','solopreneur'],
  'Retirement Planning':['retirement','finance','invest','wealth','pension'],
  'Resume Building':['resume','cv','job','career','hiring'],
  'Interview Preparation':['interview','career','job','coaching','preparation'],
  'Job Search':['job','career','hiring','resume','professional'],
  'Productivity':['productivity','organize','task','workflow','focus','to-do'],
  'Project Management':['project','management','task','team','workflow','plan'],
  'Meeting Assistants':['meeting','transcribe','note','record','minutes','audio'],
  'Professional Development':['professional','learn','course','skill','development'],
  'Tutoring':['tutor','education','teach','study','learn'],
  'Research':['research','search','academic','source','citation'],
  'Language Learning':['language','translate','learn','foreign','linguist'],
  'Exam Preparation':['exam','study','test','quiz','education'],
  'Online Courses':['course','learn','education','online','curriculum'],
  'Skill Development':['skill','learn','develop','course','training'],
  'Parenting Support':['parent','family','child','kid','baby'],
  'Relationship Coaching':['relationship','coaching','communication','social','empathy'],
  'Family Scheduling':['schedule','calendar','family','organize','plan'],
  'Communication Assistance':['communication','email','message','write','compose'],
  'Event Planning':['event','plan','schedule','organize','wedding'],
  'Home Management':['home','organize','manage','house','chore'],
  'Cleaning Schedules':['clean','schedule','organize','home','chore'],
  'Grocery Planning':['grocery','food','meal','plan','shopping'],
  'Interior Design':['interior','design','home','decor','space','room'],
  'Home Maintenance':['maintenance','repair','home','diy','fix'],
  'Trip Planning':['travel','trip','vacation','plan','destination'],
  'Itinerary Creation':['itinerary','travel','plan','trip','schedule'],
  'Flight Tracking':['flight','travel','track','airline','booking'],
  'Navigation':['navigation','map','route','direction','gps'],
  'Travel Budgeting':['travel','budget','expense','money','finance'],
  'Password Management':['password','security','protect','privacy','vault'],
  'Identity Protection':['identity','security','protect','fraud','privacy'],
  'Cybersecurity':['cyber','security','protect','privacy','hack','threat'],
  'Fraud Detection':['fraud','security','detect','protect','scam'],
  'Emergency Preparedness':['emergency','safety','prepare','protect','alert'],
  'Meditation':['meditation','mindful','calm','relax','wellness'],
  'Journaling':['journal','diary','write','reflection','note'],
  'Mood Tracking':['mood','emotion','mental','wellness','health'],
  'Stress Management':['stress','anxiety','calm','wellness','mental'],
  'Mindfulness':['mindful','meditation','calm','wellness','focus'],
  'Business Planning':['business','plan','strategy','startup','founder'],
  'Content Creation':['content','create','marketing','blog','social'],
  'Marketing':['marketing','ad','campaign','brand','social media'],
  'Sales':['sales','crm','customer','lead','convert'],
  'E-commerce':['ecommerce','shop','store','product','sell','shopify'],
  'Automation':['automate','workflow','integrate','zapier','n8n','make','trigger'],
  'Customer Support':['customer','support','help','helpdesk','service','ticket'],
};
function tfmLifeMatch(t,sub){
  const kws=LIFE_KEYWORDS_MAP[sub];
  if(!kws||!kws.length)return false;
  const hay=(t.name+' '+t.tag+' '+t.cat+' '+(t.needs||[]).join(' ')+' '+(t.jobs||[]).join(' ')+(t.life||[]).join(' ')).toLowerCase();
  return kws.some(k=>hay.includes(k));
}

function tfmJobMatch(t,job){
  /* 1. direct tag on tool */
  if(t.jobs&&t.jobs.includes(job))return true;
  /* 2. category fallback */
  const cats=LENSES.job._catMap[job]||[];
  return cats.length>0&&cats.includes(t.cat);
}
function tfmNeedMatch(t,need){
  /* 1. exact match in tool's needs array */
  if((t.needs||[]).includes(need))return true;
  /* 2. category fallback for needs with few/no direct matches */
  const cats=NEEDS_CAT_MAP[need]||[];
  return cats.length>0&&cats.includes(t.cat);
}
function tfmTrendMatch(t,trend){
  if(!trend)return true;
  return LENSES.trend.rowsFor(trend).some(r=>r.filter(t));
}
function tfmHasActiveFilter(){return tfmCats.size>0||tfmPricing.size>0||tfmJobs.size>0||tfmNeeds.size>0||tfmTrend||tfmLife.size>0||searchQuery||tfmSort!=='popular';}
function tfmHasExplicitFilter(){return tfmCats.size>0||tfmPricing.size>0||tfmJobs.size>0||tfmNeeds.size>0||tfmTrend||tfmLife.size>0;}
function tfmGetFilteredTools(){
  const idxs=TOOLS.map((_,i)=>i).filter(i=>{
    const t=tool(i);if(!t)return false;
    if(searchQuery){const h=(t.name+' '+t.tag+' '+t.cat+' '+(t.needs||[]).join(' ')+' '+(t.jobs||[]).join(' ')).toLowerCase();if(!h.includes(searchQuery))return false;}
    if(tfmCats.size>0&&!tfmCats.has(t.cat))return false;
    if(tfmPricing.size>0&&!tfmPricing.has(pricingType(t.pill)))return false;
    if(tfmJobs.size>0&&![...tfmJobs].some(j=>tfmJobMatch(t,j)))return false;
    if(tfmNeeds.size>0&&![...tfmNeeds].some(n=>tfmNeedMatch(t,n)))return false;
    if(tfmTrend&&!tfmTrendMatch(t,tfmTrend))return false;
    if(tfmLife.size>0&&![...tfmLife].some(s=>tfmLifeMatch(t,s)))return false;
    return true;
  });
  if(tfmSort==='popular')idxs.sort((a,b)=>(tool(b).trending||0)-(tool(a).trending||0));
  else if(tfmSort==='deals')idxs.sort((a,b)=>{const ta=tool(a),tb=tool(b);const da=(ta.featured?1:0)+(pricingType(ta.pill)==='free'?1:0),db=(tb.featured?1:0)+(pricingType(tb.pill)==='free'?1:0);return db!==da?db-da:(tb.trending||0)-(ta.trending||0);});
  else if(tfmSort==='new')idxs.reverse();
  return idxs;
}
const TFM_PAGE=24; // 3 rows × 8 cards
const TFM_ROW_SIZE=8;
const TFM_ROW_LABELS=['🏆 Top Picks','⭐ More Tools','🔎 Explore More'];
let tfmShown=TFM_PAGE;
let tfmAllIdxs=[];
let tfmGroupCount=0;
function setTfmCount(n){const el=document.getElementById('tfm-count');if(el)el.textContent=n;}
function tfmCarouselGroupHTML(groupIdx,idxSlice){
  // Split idxSlice into up to 3 rows of TFM_ROW_SIZE each
  const rows=[];
  for(let r=0;r<3;r++){
    const start=r*TFM_ROW_SIZE;
    const rowIdxs=idxSlice.slice(start,start+TFM_ROW_SIZE);
    if(!rowIdxs.length)break;
    const trackId='tc-'+groupIdx+'-'+r;
    const labelIdx=groupIdx===0?r:r; // reuse labels per group
    const label=groupIdx===0?(TFM_ROW_LABELS[r]||'More Tools'):('Row '+(groupIdx*3+r+1));
    rows.push(
      '<div class="tfm-carousel-row">'+
      '<div class="tfm-carousel-row-label">'+label+'</div>'+
      '<div class="tfm-carousel-outer">'+
      '<button class="tfm-carr-btn prev" onclick="tcScroll(this,-1)" aria-label="Previous">&#8249;</button>'+
      '<div class="tfm-carousel-track" id="'+trackId+'">'+
        rowIdxs.map(i=>cardHTML(i)).join('')+
      '</div>'+
      '<button class="tfm-carr-btn next" onclick="tcScroll(this,1)" aria-label="Next">&#8250;</button>'+
      '</div>'+
      '</div>'
    );
  }
  return '<div class="tfm-carousel-group" id="tcg-'+groupIdx+'">'+rows.join('')+'</div>';
}
function tcScroll(btn,dir){
  const outer=btn.closest('.tfm-carousel-outer');
  const track=outer.querySelector('.tfm-carousel-track');
  const cardW=284; // 272px + 12px gap
  track.scrollBy({left:dir*cardW*2,behavior:'smooth'});
}
function tfmUpdateLoadMore(){
  const wrap=document.getElementById('tfm-load-more-wrap');
  const btn=document.getElementById('tfm-load-more-btn');
  const lbl=document.getElementById('tfm-load-more-label');
  if(!wrap)return;
  const remaining=tfmAllIdxs.length-tfmShown;
  if(remaining>0){
    wrap.style.display='';
    btn.textContent='⬇ Load '+Math.min(remaining,TFM_PAGE)+' more tools';
    lbl.textContent='Showing '+tfmShown+' of '+tfmAllIdxs.length+' tools';
  } else {
    wrap.style.display='none';
  }
}
function tfmLoadMore(){
  const flatGrid=document.getElementById('tool-flat-grid');
  const next=tfmAllIdxs.slice(tfmShown,tfmShown+TFM_PAGE);
  if(!next.length)return;
  tfmGroupCount++;
  const tmp=document.createElement('div');
  tmp.innerHTML=tfmCarouselGroupHTML(tfmGroupCount,next);
  while(tmp.firstChild)flatGrid.appendChild(tmp.firstChild);
  tfmShown+=next.length;
  tfmUpdateLoadMore();
}
function renderTfmView(){
  const flatGrid=document.getElementById('tool-flat-grid');
  const rowsEl=document.getElementById('rows');
  const noteEl=document.getElementById('lens-note');
  const clearBtn=document.getElementById('tfm-clear');
  const loadWrap=document.getElementById('tfm-load-more-wrap');
  if(!tfmHasActiveFilter()){
    flatGrid.classList.add('hidden');
    if(loadWrap)loadWrap.style.display='none';
    rowsEl.style.display='';
    renderRows();
    setTfmCount(TOOLS.map((_,i)=>tool(i)).filter(Boolean).length);
    if(clearBtn)clearBtn.style.display='none';
    if(noteEl)noteEl.style.display='';
    return;
  }
  rowsEl.style.display='none';
  if(noteEl)noteEl.style.display='none';
  flatGrid.classList.remove('hidden');
  tfmAllIdxs=tfmGetFilteredTools();
  tfmShown=Math.min(TFM_PAGE,tfmAllIdxs.length);
  tfmGroupCount=0;
  setTfmCount(tfmAllIdxs.length);
  if(clearBtn)clearBtn.style.display=tfmHasExplicitFilter()?'':'none';
  if(!tfmAllIdxs.length){
    flatGrid.innerHTML='<div style="text-align:center;padding:60px 20px;color:var(--text-dim)"><div style="font-size:40px;margin-bottom:12px">🔍</div><div style="font-size:17px;font-weight:600;margin-bottom:8px">No tools match your filters</div><div style="font-size:14px">Try removing some filters or <button class="tfm-clear" onclick="clearTfmFilters()" style="font-size:inherit">clearing all</button>.</div></div>';
    if(loadWrap)loadWrap.style.display='none';
    return;
  }
  flatGrid.innerHTML=tfmCarouselGroupHTML(0,tfmAllIdxs.slice(0,TFM_PAGE));
  tfmShown=Math.min(TFM_PAGE,tfmAllIdxs.length);
  tfmUpdateLoadMore();
}
function chk(on){return on?'<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>':'';}
function buildTfmDDs(){
  /* Categories */
  const cats=[...new Set(TOOLS.map((_,i)=>{const t=tool(i);return t?t.cat:null}).filter(Boolean))].sort();
  document.getElementById('tfm-dd-cats').innerHTML=cats.map(c=>`<button class="tfm-dd-item ${tfmCats.has(c)?'checked':''}" onclick="toggleTfmCat('${c.replace(/'/g,"\\'")}')"><span class="tfm-check">${chk(tfmCats.has(c))}</span>${c}</button>`).join('');
  /* Pricing */
  const pOpts=[{key:'free',label:'Free (has free tier)'},{key:'paid',label:'Paid / Subscription'},{key:'onetime',label:'One-Time / Lifetime'}];
  document.getElementById('tfm-dd-pricing').innerHTML=pOpts.map(p=>`<button class="tfm-dd-item ${tfmPricing.has(p.key)?'checked':''}" onclick="toggleTfmPricing('${p.key}')"><span class="tfm-check">${chk(tfmPricing.has(p.key))}</span>${p.label}</button>`).join('');
  /* By Profession (grouped) */
  document.getElementById('tfm-dd-job').innerHTML=LENSES.job.groups.map(g=>
    `<div class="tfm-dd-group">${g.group}</div>`+
    g.items.map(o=>`<button class="tfm-dd-item ${tfmJobs.has(o)?'checked':''}" onclick="toggleTfmJob('${o.replace(/'/g,"\\'")}')"><span class="tfm-check">${chk(tfmJobs.has(o))}</span>${o}</button>`).join('')
  ).join('');
  /* By Purpose */
  document.getElementById('tfm-dd-need').innerHTML=LENSES.need.options.map(o=>`<button class="tfm-dd-item ${tfmNeeds.has(o)?'checked':''}" onclick="toggleTfmNeed('${o.replace(/'/g,"\\'")}')"><span class="tfm-check">${chk(tfmNeeds.has(o))}</span>${o}</button>`).join('');
  /* By Trending (single-select, radio style) */
  document.getElementById('tfm-dd-trend').innerHTML=LENSES.trend.options.map(o=>`<button class="tfm-dd-item ${tfmTrend===o?'checked':''}" onclick="setTfmTrend('${o.replace(/'/g,"\\'")}')"><span class="tfm-check">${chk(tfmTrend===o)}</span>${o}</button>`).join('');
  /* LifEssentials (grouped, multi-select) */
  document.getElementById('tfm-dd-life').innerHTML=LIFE_ESSENTIALS.map(g=>
    `<div class="tfm-dd-group">${g.group}</div>`+
    g.items.map(o=>`<button class="tfm-dd-item ${tfmLife.has(o)?'checked':''}" onclick="toggleTfmLife('${o.replace(/'/g,"\\'")}')"><span class="tfm-check">${chk(tfmLife.has(o))}</span>${o}</button>`).join('')
  ).join('');
}
function toggleTfmCat(cat){if(tfmCats.has(cat))tfmCats.delete(cat);else tfmCats.add(cat);syncTfmState();}
function toggleTfmPricing(key){if(tfmPricing.has(key))tfmPricing.delete(key);else tfmPricing.add(key);syncTfmState();}
function toggleTfmJob(job){if(tfmJobs.has(job))tfmJobs.delete(job);else tfmJobs.add(job);syncTfmState();}
function toggleTfmNeed(need){if(tfmNeeds.has(need))tfmNeeds.delete(need);else tfmNeeds.add(need);syncTfmState();}
function setTfmTrend(trend){tfmTrend=(tfmTrend===trend)?'':trend;syncTfmState();}
function toggleTfmLife(sub){if(tfmLife.has(sub))tfmLife.delete(sub);else tfmLife.add(sub);syncTfmState();}
function syncTfmState(){
  const pLabels={free:'Free',paid:'Paid',onetime:'One-Time'};
  /* Restore button active states + signs (labels stay static) */
  const pairs=[
    ['tfm-btn-cats','tfm-cats-sign',tfmCats.size>0],
    ['tfm-btn-pricing','tfm-pricing-sign',tfmPricing.size>0],
    ['tfm-btn-job','tfm-job-sign',tfmJobs.size>0],
    ['tfm-btn-need','tfm-need-sign',tfmNeeds.size>0],
    ['tfm-btn-trend','tfm-trend-sign',!!tfmTrend],
    ['tfm-btn-life','tfm-life-sign',tfmLife.size>0],
  ];
  pairs.forEach(([btnId,signId,on])=>{
    const btn=document.getElementById(btnId);
    const sign=document.getElementById(signId);
    if(btn)btn.classList.toggle('active',on);
    if(sign)sign.textContent=on?'—':'+';
  });
  /* Render active-filter chips below bar */
  const chipsEl=document.getElementById('tfm-active-chips');
  if(chipsEl){
    const chips=[];
    tfmCats.forEach(c=>chips.push(`<span class="tfm-active-chip">${c}<button onclick="toggleTfmCat('${c.replace(/'/g,"\\'")}')">✕</button></span>`));
    tfmPricing.forEach(k=>chips.push(`<span class="tfm-active-chip">${pLabels[k]||k}<button onclick="toggleTfmPricing('${k}')">✕</button></span>`));
    tfmJobs.forEach(j=>chips.push(`<span class="tfm-active-chip">${j}<button onclick="toggleTfmJob('${j.replace(/'/g,"\\'")}')">✕</button></span>`));
    tfmNeeds.forEach(n=>chips.push(`<span class="tfm-active-chip">${n}<button onclick="toggleTfmNeed('${n.replace(/'/g,"\\'")}')">✕</button></span>`));
    if(tfmTrend)chips.push(`<span class="tfm-active-chip">${tfmTrend}<button onclick="setTfmTrend('${tfmTrend.replace(/'/g,"\\'")}')">✕</button></span>`);
    tfmLife.forEach(s=>chips.push(`<span class="tfm-active-chip" style="background:#d1fae5;color:#065f46;border-color:#6ee7b7">${s}<button onclick="toggleTfmLife('${s.replace(/'/g,"\\'")}')">✕</button></span>`));
    chipsEl.innerHTML=chips.join('');
  }
  buildTfmDDs();
  renderTfmView();
}
function clearTfmFilters(){tfmCats.clear();tfmPricing.clear();tfmJobs.clear();tfmNeeds.clear();tfmTrend='';tfmLife.clear();syncTfmState();}
function toggleTfmDD(name){
  const dd=document.getElementById('tfm-dd-'+name);
  const btn=document.getElementById('tfm-btn-'+name);
  const isOpen=dd.classList.contains('open');
  document.querySelectorAll('.tfm-dd').forEach(d=>d.classList.remove('open'));
  if(!isOpen){
    buildTfmDDs();
    const r=btn.getBoundingClientRect();
    const ddW=dd.classList.contains('tfm-dd-wide')?260:210;
    const vpTop=(window.visualViewport?window.visualViewport.offsetTop:0);
    const vpLeft=(window.visualViewport?window.visualViewport.offsetLeft:0);
    const vw=window.visualViewport?window.visualViewport.width:window.innerWidth;
    // When the bar is sticky use header+bar heights (deterministic);
    // otherwise fall back to the button's own viewport rect.
    const barEl=document.getElementById('tfm-sticky-wrap');
    const headerEl=document.querySelector('header.site');
    const isSticky=barEl&&barEl.classList.contains('is-fixed');
    const topPx=isSticky
      ?(headerEl?headerEl.offsetHeight:65)+(barEl?barEl.offsetHeight:50)+4
      :r.bottom+8-vpTop;
    dd.style.top=topPx+'px';
    dd.style.left=Math.min(r.left-vpLeft,vw-ddW-8)+'px';
    dd.classList.add('open');
  }
}
function setTfmSort(sort){
  tfmSort=sort;
  const btns=document.querySelectorAll('#tfm-sort-tabs .tfm-sort-btn');
  ['popular','deals','new'].forEach((s,i)=>btns[i]&&btns[i].classList.toggle('active',s===sort));
  renderTfmView();
}
document.addEventListener('click',e=>{
  if(!e.target.closest('.tfm-filter-group')&&!e.target.closest('.tfm-dd'))
    document.querySelectorAll('.tfm-dd').forEach(d=>d.classList.remove('open'));
});
window.addEventListener('scroll',()=>{
  document.querySelectorAll('.tfm-dd.open').forEach(d=>d.classList.remove('open'));
},{passive:true});
document.querySelectorAll("[data-quick]").forEach(a=>a.addEventListener("click",ev=>{ev.preventDefault();const[l,v]=a.dataset.quick.split(":");setLens(l);if(LENSES[l].options.includes(v))setValue(v);document.getElementById("tools").scrollIntoView({behavior:"smooth",block:"start"});}));
function readHash(){const h=decodeURIComponent(location.hash.replace(/^#/,""));if(h==="admin"){location.href="/admin.html";return;}if(!h.includes(":"))return;const[l,v]=h.split(":");if(LENSES[l]){if(l==='all')setFilter('all');else{setFilter(l,LENSES[l].options.includes(v)?v:LENSES[l].options[0]);}}}
window.dataLayer=window.dataLayer||[];
function ga4track(name,params){
  try{if(typeof gtag==='function')gtag('event',name,params||{});}catch(e){}
  try{
    const k='myai_analytics_v1';
    const d=JSON.parse(localStorage.getItem(k)||'{}');
    d[name]=(d[name]||0)+1;
    const log=JSON.parse(localStorage.getItem('myai_event_log_v1')||'[]');
    log.unshift({e:name,p:params||{},t:Date.now()});
    if(log.length>200)log.length=200;
    localStorage.setItem(k,JSON.stringify(d));
    localStorage.setItem('myai_event_log_v1',JSON.stringify(log));
  }catch(e){}
}
function trackVisit(i){const t=tool(i);if(!t)return;window.dataLayer.push({event:"tool_click",tool_name:t.name,tool_category:t.cat,is_affiliate:isAffiliate(t),destination:activeUrl(t)});ga4track('tool_click',{tool_name:t.name,tool_category:t.cat,is_affiliate:isAffiliate(t),click_type:'visit'});try{const c=JSON.parse(localStorage.getItem("myai_clicks_v1")||"{}");c[t.name]=(c[t.name]||0)+1;localStorage.setItem("myai_clicks_v1",JSON.stringify(c));}catch(e){}}
function renderStats(){
  const v=TOOLS.map((_,i)=>tool(i)).filter(Boolean),cats=new Set(v.map(t=>t.cat));
  /* Round down to nearest 25 for a more accurate display */
  const rounded=Math.floor(v.length/25)*25;
  document.getElementById("stat-tools").textContent=rounded+"+";
  document.getElementById("stat-cats").textContent=cats.size;
}
function renderLdJson(){const v=TOOLS.map((_,i)=>tool(i)).filter(Boolean);try{document.getElementById("ldjson").textContent=JSON.stringify({"@context":"https://schema.org","@type":"ItemList","name":"AI Tools curated by My AI Tools Finder","numberOfItems":v.length,"itemListElement":v.map((t,i)=>({"@type":"ListItem","position":i+1,"item":{"@type":"SoftwareApplication","name":t.name,"applicationCategory":t.cat,"description":t.tag,"url":t.url}}))});}catch(e){}}
function toggleMenu(){const m=document.getElementById("mob-menu"),o=document.getElementById("mob-overlay"),b=document.getElementById("burger");m.classList.toggle("open");o.classList.toggle("open");b.classList.toggle("open");}

/* ══════════════════════════════════════════
   COMPARE + AUTH SYSTEM
   ══════════════════════════════════════════ */

/* ── Config (optional Google Apps Script URL for real DB) ──
   Set window.COMPARE_GAS_URL = "https://script.google.com/macros/s/.../exec"
   in a separate <script> tag if you've deployed the backend.
   Without it, the system uses localStorage-only mode (fully functional). */
const COMPARE_GAS_URL = window.COMPARE_GAS_URL || "";

const LS_USER    = "myai_user_v1";    // logged-in session
const LS_USERS   = "myai_users_v1";   // local user DB (localStorage mode)
const LS_USAGE   = "myai_cmp_usage_v1"; // comparison usage tracker
const GUEST_MAX_TOOLS = 2;            // max tools per comparison (guest)
const GUEST_MAX_DAILY = 3;            // max comparisons per 24 h (guest)

let cmpSel = [];                      // currently selected tool indices (global)
let cmpModSearch = "";                // module search query

/* ── Session ── */
function getUser(){ try{return JSON.parse(localStorage.getItem(LS_USER)||"null");}catch(e){return null;} }
function setUser(u){ localStorage.setItem(LS_USER,JSON.stringify(u)); }
function clearUser(){ localStorage.removeItem(LS_USER); }

/* ── Unified member login / logout — unlocks ALL features ── */
function memberLogin(email, name){
  const n = name || email.split('@')[0].replace(/[._-]/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
  setUser({name:n, email});
  localStorage.setItem('myai_chat_gate','1');
  localStorage.setItem('myai_chat_name', n);
  localStorage.setItem('pf_sub',String(Date.now()+365*24*60*60*1000));
  localStorage.setItem('pf_email', email);
  localStorage.setItem('tut_subscribed','1');
  updateNavAuth();
  if(typeof refreshThemeGate==='function') refreshThemeGate();
  if(typeof renderCmpModule==='function') renderCmpModule();
  if(typeof updateTray==='function') updateTray();
}
function memberLogout(){
  clearUser();
  localStorage.removeItem('myai_chat_gate');
  localStorage.removeItem('myai_chat_name');
  localStorage.removeItem('pf_sub');
  localStorage.removeItem('pf_email');
  localStorage.removeItem('tut_subscribed');
  updateNavAuth();
  if(typeof renderCmpModule==='function') renderCmpModule();
  if(typeof updateTray==='function') updateTray();
  showToast('Logged out. See you next time! 👋');
}
function isPro(){ return !!getUser(); }

/* ── Usage ── */
function getUsage(){
  try{
    const u=JSON.parse(localStorage.getItem(LS_USAGE)||"{}");
    if(!u.resetAt||Date.now()-u.resetAt>86400000) return{count:0,resetAt:Date.now()};
    return u;
  }catch(e){return{count:0,resetAt:Date.now()};}
}
function bumpUsage(){ const u=getUsage();u.count++;localStorage.setItem(LS_USAGE,JSON.stringify(u)); }

/* ── Toggle compare selection ── */
function toggleCompare(idx){
  const user=getUser();
  const max=user?99:GUEST_MAX_TOOLS;
  const pos=cmpSel.indexOf(idx);
  if(pos>-1){
    cmpSel.splice(pos,1);
  } else {
    if(cmpSel.length>=max){
      if(!user) showAuthModal("register","You've reached the "+GUEST_MAX_TOOLS+"-tool limit. Register free to compare up to 8 tools at once!");
      return;
    }
    cmpSel.push(idx);
    const t=tool(idx);
    if(t) ga4track('tool_click',{tool_name:t.name,tool_category:t.cat,click_type:'compare'});
  }
  updateTray();
  updateCmpButtons();
  renderCmpModule();
}

function clearCompare(){
  cmpSel=[];
  updateTray();
  updateCmpButtons();
  renderCmpModule();
}

function updateCmpButtons(){
  document.querySelectorAll(".compare-btn").forEach(btn=>{
    const idx=parseInt(btn.dataset.idx);
    const on=cmpSel.includes(idx);
    btn.classList.toggle("on",on);
    btn.innerHTML=on?"&#x2713; Selected":"&#x2295; Compare";
  });
}

/* ── Compare tray ── */
function updateTray(){
  const tray=document.getElementById("cmp-tray");
  const toolsEl=document.getElementById("cmp-tray-tools");
  const infoEl=document.getElementById("cmp-tray-info");
  if(!tray)return;
  if(cmpSel.length===0){tray.classList.add("hidden");return;}
  tray.classList.remove("hidden");
  const user=getUser();
  const usage=getUsage();
  const rem=user?"∞":Math.max(0,GUEST_MAX_DAILY-usage.count);
  toolsEl.innerHTML=cmpSel.map(idx=>{
    const t=tool(idx);if(!t)return"";
    return`<div class="tray-chip">
      <img src="https://www.google.com/s2/favicons?domain=${t.domain}&sz=24" alt="${t.name}" onerror="this.style.display='none'">
      <span>${t.name}</span>
      <button class="tray-chip-rm" onclick="toggleCompare(${idx})" title="Remove">&#x2715;</button>
    </div>`;
  }).join("");
  infoEl.textContent=user?`Unlimited · ${user.name.split(" ")[0]}`:`${rem} comparison${rem!=="∞"&&rem!==1?"s":""} left today`;
}

/* ── Run comparison ── */
function runComparison(){
  if(cmpSel.length<2){showToast("Select at least 2 tools to compare.");return;}
  const user=getUser();
  if(!user){
    const usage=getUsage();
    if(usage.count>=GUEST_MAX_DAILY){
      showAuthModal("register","You've used all "+GUEST_MAX_DAILY+" free daily comparisons. Register free for unlimited!");
      return;
    }
  }
  bumpUsage();
  showCmpModal(cmpSel);
  renderCmpModule(); // refresh usage count
}

/* ── Compare modal ── */
function showCmpModal(indices){
  const tools_=indices.map(i=>tool(i)).filter(Boolean);
  if(!tools_.length)return;
  const tbl=document.getElementById("cmp-tbl");
  document.getElementById("cmp-modal-title").textContent="Comparing "+tools_.length+" AI Tool"+(tools_.length!==1?"s":"");

  const user_=getUser();
  const freeRows=[
    {label:"Category",    fn:t=>t.cat},
    {label:"Description", fn:t=>`<span style="font-size:12.5px;color:var(--text-2)">${t.tag||'—'}</span>`},
    {label:"Rating",      fn:t=>t.rating?`<b style="color:var(--star)">★ ${t.rating}</b>`:'—'},
    {label:"Reviews",     fn:t=>t.reviews||'—'},
    {label:"Users",       fn:t=>t.users||'—'},
    {label:"Pricing",     fn:t=>t.pill||'—'},
    {label:"Best For",    fn:t=>(t.jobs||[]).slice(0,3).join('<br>')||'—'},
    {label:"Key Features",fn:t=>(t.needs||[]).slice(0,4).join('<br>')||'—'},
    {label:"Trending Score",fn:t=>t.trending?`<span style="background:${t.trending>=85?'var(--ok)':t.trending>=70?'var(--accent)':'var(--text-dim)'};color:#fff;padding:2px 10px;border-radius:999px;font-size:11.5px;font-weight:600">${t.trending}/100</span>`:'—'},
    {label:"Verified",    fn:t=>t.verified?`<span style="color:var(--ok);font-weight:600">✓ Yes</span>`:'—'},
  ];
  const proRows=[
    {label:"Free Plan",   fn:t=>/free/i.test(t.pill)?'<span style="color:var(--ok);font-weight:600">✓ Yes</span>':'No'},
    {label:"Mobile App",  fn:t=>t.cat==='Productivity'||t.cat==='Chatbot'?'<span style="color:var(--ok)">✓ Available</span>':'Check site'},
    {label:"API Access",  fn:t=>t.cat==='Chatbot'||t.cat==='Coding'||t.cat==='Automation'?'<span style="color:var(--ok)">✓ Yes</span>':'Limited'},
    {label:"Team Plans",  fn:t=>t.users&&parseInt(t.users)>1000000?'<span style="color:var(--ok)">✓ Yes</span>':'Varies'},
    {label:"Integrations",fn:t=>t.cat==='Automation'||t.cat==='Productivity'?'100+ apps':'Varies'},
    {label:"AI Model",    fn:t=>t.cat==='Chatbot'?t.name==='ChatGPT'?'GPT-4o':t.name==='Claude'?'Claude 3.7':t.name==='Gemini'?'Gemini 2.0':'Proprietary':'N/A'},
    {label:"Data Privacy",fn:t=>t.verified?'<span style="color:var(--ok)">✓ GDPR/SOC2</span>':'Check policy'},
    {label:"Offline Mode",fn:_=>'No (cloud-based)'},
    {label:"Support",     fn:t=>t.rating>=4.7?'Priority + Live Chat':'Email + Docs'},
    {label:"Best Plan",   fn:t=>t.pill&&t.pill.includes('Pro')?'<span style="color:var(--primary);font-weight:600">Pro recommended</span>':'Free plan works'},
  ];
  const rows=[...freeRows,...(user_?proRows:[])];

  /* find "best" for rating to highlight winner */
  const maxRating=Math.max(...tools_.map(t=>t.rating||0));

  const lockedPreview=!user_?proRows.slice(0,3):[];
  tbl.innerHTML=`
    <thead>
      <tr>
        <th></th>
        ${tools_.map(t=>`
          <th>
            <a href="tools/${t.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}.html" style="display:block;color:inherit;text-decoration:none">
              <img src="https://www.google.com/s2/favicons?domain=${t.domain}&sz=32" alt="${t.name}" onerror="this.style.display='none'">
              <div class="cmp-tbl-name">${t.name}${t.rating===maxRating&&tools_.length>1?'<span class="cmp-win-badge">Top Rated</span>':''}</div>
              <div class="cmp-tbl-cat">${t.cat}</div>
            </a>
          </th>
        `).join("")}
      </tr>
    </thead>
    <tbody>
      ${rows.map(r=>`
        <tr>
          <td>${r.label}</td>
          ${tools_.map(t=>`<td>${r.fn(t)}</td>`).join("")}
        </tr>
      `).join("")}
      ${!user_?`
      ${lockedPreview.map(r=>`
        <tr class="cmp-lock-row">
          <td>${r.label}</td>
          ${tools_.map(t=>`<td class="cmp-locked-cell">${r.fn(t)}</td>`).join("")}
        </tr>
      `).join("")}
      <tr class="cmp-unlock-row">
        <td colspan="${tools_.length+1}">
          <button class="cmp-unlock-btn" onclick="closeCmpModal();showAuthModal('register','Register free to unlock 10 more comparison details!')">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
            Register Free to Unlock 10+ Details — Free Plan, API Access, Privacy, AI Model &amp; more
          </button>
        </td>
      </tr>
      `:''}
      <tr>
        <td>Try Now</td>
        ${tools_.map(t=>`<td><a href="go.html?url=${encodeURIComponent(activeUrl(t))}&name=${encodeURIComponent(t.name)}" target="_blank" rel="noopener nofollow" class="cmp-try-btn">Try ${t.name} →</a></td>`).join("")}
      </tr>
    </tbody>`;

  document.getElementById("cmp-overlay").classList.remove("hidden");
  document.body.style.overflow="hidden";
}
function closeCmpModal(){
  document.getElementById("cmp-overlay").classList.add("hidden");
  document.body.style.overflow="";
}

/* ── Compare module ── */
function renderCmpModule(){
  const grid=document.getElementById("cmp-mod-grid");
  const selRow=document.getElementById("cmp-selected-row");
  const usageRow=document.getElementById("cmp-usage-row");
  const startBtn=document.getElementById("cmp-start-btn");
  if(!grid)return;

  const q=cmpModSearch.toLowerCase();
  const filtered=TOOLS.map((_,i)=>i).filter(i=>{
    const t=tool(i);if(!t)return false;
    return !q||(t.name+" "+t.cat+" "+t.tag).toLowerCase().includes(q);
  }).slice(0,40);

  grid.innerHTML=filtered.map(i=>{
    const t=tool(i);
    const on=cmpSel.includes(i);
    return`<button class="cmp-chip${on?" on":""}" onclick="toggleCompare(${i})" data-idx="${i}">
      <img src="https://www.google.com/s2/favicons?domain=${t.domain}&sz=16" alt="${t.name}" onerror="this.style.display='none'">
      ${t.name}${on?' <span style="font-size:10px">✓</span>':""}
    </button>`;
  }).join("");

  /* selected slots */
  if(cmpSel.length===0){
    selRow.innerHTML=`<span class="cmp-slot-empty">Select at least 2 tools above to compare</span>`;
  } else {
    selRow.innerHTML=cmpSel.map(i=>{
      const t=tool(i);if(!t)return"";
      return`<div class="cmp-slot">
        <img src="https://www.google.com/s2/favicons?domain=${t.domain}&sz=16" alt="${t.name}" onerror="this.style.display='none'">
        ${t.name}
        <button class="cmp-slot-rm" onclick="toggleCompare(${i})">&#x2715;</button>
      </div>`;
    }).join("");
  }

  /* start button */
  const ready=cmpSel.length>=2;
  startBtn.disabled=!ready;
  startBtn.textContent=ready?"Compare "+cmpSel.length+" Tools →":"Select 2+ tools to compare";

  /* usage info */
  const user=getUser();
  const usage=getUsage();
  if(user){
    usageRow.innerHTML=`<span class="cmp-dot"></span> Unlimited comparisons · Logged in as <strong>${user.name}</strong> &nbsp;·&nbsp; <button class="cmp-link-btn" onclick="logoutUser()">Log Out</button>`;
  } else {
    const rem=Math.max(0,GUEST_MAX_DAILY-usage.count);
    const dotClass=rem===0?"cmp-dot red":"cmp-dot";
    usageRow.innerHTML=`<span class="${dotClass}"></span> ${usage.count}/${GUEST_MAX_DAILY} comparisons used today &nbsp;·&nbsp; <button class="cmp-link-btn" onclick="showAuthModal('register','Register free to unlock unlimited comparisons!')">Register free for unlimited</button>`;
  }
}

function startModuleComparison(){
  if(cmpSel.length<2)return;
  runComparison();
}

/* ── Auth modal ── */
/* ── Subscriber SHA-256 helpers (shared with articles.html gate) ── */
async function sha256cmp(str){
  const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str.trim().toLowerCase()));
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function isSubscriberCmp(email){
  try{
    const hash=await sha256cmp(email);
    const r=await fetch('https://admin-auth.info-myaitoolbox.workers.dev/check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hash})});
    if(!r.ok) return null;
    const d=await r.json();
    return d.member===true;
  }catch(e){ return null; }
}

function showAuthModal(mode,msg){
  const msgEl=document.getElementById("auth-msg");
  const errEl=document.getElementById("auth-err");
  const btn=document.getElementById("auth-submit");
  if(msgEl) msgEl.textContent=msg||"";
  if(errEl) errEl.textContent="";
  if(btn){ btn.textContent="Unlock Access →"; btn.disabled=false; }
  document.getElementById("auth-overlay").classList.remove("hidden");
  document.body.style.overflow="hidden";
  setTimeout(()=>{ const f=document.getElementById("auth-email"); if(f)f.focus(); },120);
}
function closeAuthModal(){
  document.getElementById("auth-overlay").classList.add("hidden");
  document.body.style.overflow="";
}

async function unlockComparisons(){
  const email=(document.getElementById("auth-email").value||"").trim();
  const errEl=document.getElementById("auth-err");
  const btn=document.getElementById("auth-submit");
  errEl.textContent="";
  if(!email||!/\S+@\S+\.\S+/.test(email)){errEl.textContent="Please enter a valid email address.";return;}
  btn.disabled=true; btn.textContent="Checking…";
  const subscribed=await isSubscriberCmp(email);
  if(subscribed===true){
    const name=email.split('@')[0].replace(/[._-]/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
    memberLogin(email, name);
    closeAuthModal();
    showToast("Welcome, "+name+"! 🎉 All member features unlocked.");
  } else if(subscribed===false){
    errEl.textContent="Email not found yet. Just subscribed? Access activates within 5 minutes — try again shortly.";
    const msgEl=document.getElementById("auth-msg");
    if(msgEl) msgEl.textContent="Not subscribed yet? Sign up free below to unlock unlimited comparisons.";
    btn.disabled=false; btn.textContent="Unlock Access →";
  } else {
    errEl.textContent="Could not verify — please try again.";
    btn.disabled=false; btn.textContent="Unlock Access →";
  }
}

/* kept for backward compat — no longer used */
async function submitAuth(){
  return unlockComparisons();
}
function setAuthMode(){}

function logoutUser(){
  memberLogout();
}

function handleNavLogin(){
  const user=getUser();
  if(user){logoutUser();}
  else{showAuthModal("login");}
}

function updateNavAuth(){
  const user=getUser();
  const navBtn=document.getElementById("nav-login-btn");
  const mobBtn=document.getElementById("mob-login-btn");
  if(navBtn) navBtn.textContent=user?"👤 "+user.name.split(" ")[0]:"Log In";
  if(mobBtn) mobBtn.textContent=user?"👤 Log Out":"👤 Log In";
}

/* ── Toast ── */
function showToast(msg,ms=3800){
  const el=document.getElementById("cmp-toast");
  if(!el)return;
  el.textContent=msg;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t=setTimeout(()=>el.classList.remove("show"),ms);
}

/* initialise compare system */
updateNavAuth();
renderCmpModule();
updateTray();

/* ── End Compare System ── */

/* ── Full Directory ── */
const DIR_SHOW=12;
let dirExpanded=false;
let dirActiveCat='';   // set to first real category on init
function renderDirectoryTabs(){
  const tabsEl=document.getElementById('dir-tabs');
  if(!tabsEl)return;
  /* Only include categories that actually have tools */
  const cats=[...new Set(TOOLS.map((_,i)=>{const t=tool(i);return t?t.cat:null}).filter(Boolean))].sort();
  if(!dirActiveCat&&cats.length)dirActiveCat=cats[0]; // default to first category
  tabsEl.innerHTML=cats.map(cat=>{
    const count=TOOLS.filter((_,i)=>{const t=tool(i);return t&&t.cat===cat;}).length;
    if(!count)return''; // skip empty categories
    return`<button class="dir-tab${dirActiveCat===cat?' active':''}" onclick="setDirCat('${cat.replace(/'/g,"\\'")}')">${cat}</button>`;
  }).filter(Boolean).join('');
}
function setDirCat(cat){dirActiveCat=cat;dirExpanded=false;renderDirectoryTabs();renderDirectory();}
function renderDirectory(){
  const content=document.getElementById('dir-content');
  if(!content)return;
  /* Build per-category index from actual tool data */
  const catMap={};
  TOOLS.forEach((_,i)=>{const t=tool(i);if(!t)return;if(!catMap[t.cat])catMap[t.cat]=[];catMap[t.cat].push(i);});
  const indices=(catMap[dirActiveCat]||[]);
  if(!indices.length){content.innerHTML='<div class="empty">No tools in this category yet.</div>';return;}
  const visible=dirExpanded?indices:indices.slice(0,DIR_SHOW);
  const hasMore=indices.length>DIR_SHOW;
  const cards=visible.map(i=>{
    const t=tool(i);
    const slug=t.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    return`<div class="dir-card${t.verified?' verified':''}">
      <a class="dir-card-link" href="tools/${slug}.html" aria-label="${t.name} profile">
        <img src="https://www.google.com/s2/favicons?domain=${t.domain}&sz=32" alt="${t.name}" onerror="this.style.display='none'">
        <div class="dir-card-info">
          <div class="dir-card-name">${t.name}</div>
          <div class="dir-card-cat">${t.tag.length>60?t.tag.slice(0,60)+'…':t.tag}</div>
        </div>
      </a>
      <span class="dir-card-pill">${t.pill}</span>
      <a class="dir-card-visit" href="go.html?url=${encodeURIComponent(activeUrl(t))}&name=${encodeURIComponent(t.name)}" target="_blank" rel="noopener nofollow" onclick="trackVisit(${i})" title="Visit ${t.name}" aria-label="Visit ${t.name}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
      </a>
    </div>`;
  }).join('');
  content.innerHTML=`<div class="dir-cat-block">
    <div class="dir-cat-head">
      <div class="dir-cat-name">${dirActiveCat} <span class="dir-cat-count">${indices.length} tools</span></div>
      ${hasMore?`<button class="dir-see-all" onclick="toggleDirExpand()">${dirExpanded?'Show fewer':'See all '+indices.length}</button>`:''}
    </div>
    <div class="dir-grid">${cards}</div>
  </div>`;
}
function toggleDirExpand(){dirExpanded=!dirExpanded;renderDirectory();}

/* old Brevo scroll popup removed — replaced by #sub-popup-overlay */

/* ── Social footer ── */
function renderSocialFooter(){
  const el=document.getElementById('footer-social');
  if(!el)return;
  let cfg={};try{cfg=JSON.parse(localStorage.getItem('myai_site_config_v1')||'{}');}catch(e){}
  const icons=[
    {key:'social_twitter',   label:'Twitter/X',  def:'https://twitter.com/myaitoolsfinder',  svg:'<path d="M18 4L13.5 9.5L18.5 16H15.5L12 11.5L8 16H5L9.5 10L4.5 4H7.5L11 8.5L15 4H18Z" fill="currentColor"/>',viewBox:'0 0 22 22'},
    {key:'social_facebook',  label:'Facebook',   def:'https://www.facebook.com/myaitoolsfinder', svg:'<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" stroke="currentColor" stroke-width="1.5" fill="none"/>',viewBox:'0 0 24 24'},
    {key:'social_instagram', label:'Instagram',  def:'https://www.instagram.com/myaitoolsfinder', svg:'<rect x="2" y="2" width="20" height="20" rx="5" stroke="currentColor" stroke-width="1.5" fill="none"/><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.5" fill="none"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/>',viewBox:'0 0 24 24'},
    {key:'social_youtube',   label:'YouTube',    def:'https://www.youtube.com/@myaitoolsfinder', svg:'<path d="M22.5 6.5a2.5 2.5 0 0 0-1.8-1.8C19 4.3 12 4.3 12 4.3s-7 0-8.7.4A2.5 2.5 0 0 0 1.5 6.5C1 8.2 1 12 1 12s0 3.8.5 5.5a2.5 2.5 0 0 0 1.8 1.8C5 19.7 12 19.7 12 19.7s7 0 8.7-.4a2.5 2.5 0 0 0 1.8-1.8c.5-1.7.5-5.5.5-5.5s0-3.8-.5-5.5z" stroke="currentColor" stroke-width="1.5" fill="none"/><polygon points="10,8.5 16,12 10,15.5" fill="currentColor"/>',viewBox:'0 0 24 24'},
    {key:'social_linkedin',  label:'LinkedIn',   def:'https://www.linkedin.com/company/myaitoolsfinder', svg:'<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="2" y="9" width="4" height="12" stroke="currentColor" stroke-width="1.5" fill="none"/><circle cx="4" cy="4" r="2" stroke="currentColor" stroke-width="1.5" fill="none"/>',viewBox:'0 0 24 24'},
    {key:'social_tiktok',    label:'TikTok',     def:'https://www.tiktok.com/@myaitoolsfinder', svg:'<path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>',viewBox:'0 0 24 24'},
  ];
  el.innerHTML=icons.map(ic=>{
    const url=cfg[ic.key]||ic.def;
    return `<a href="${url}" target="_blank" rel="noopener nofollow" class="social-icon" title="${ic.label}">
      <svg width="16" height="16" viewBox="${ic.viewBox}" fill="none">${ic.svg}</svg>
    </a>`;
  }).join('');
}
window._initFilter=true;setFilter('job',LENSES.job.options[0]);window._initFilter=false;buildDDs();renderStats();renderLdJson();renderDirectoryTabs();renderDirectory();renderSocialFooter();initReviews();
/* Init TFM filter */
// Move dropdowns to <body> — position:fixed inside a transformed/overflow:hidden
// ancestor is broken on iOS Safari. Body-level ensures viewport-relative positioning.
document.querySelectorAll('.tfm-dd').forEach(d=>document.body.appendChild(d));
buildTfmDDs();
setTfmCount(TOOLS.map((_,i)=>tool(i)).filter(Boolean).length);
window.addEventListener("hashchange",readHash);window._initFilter=true;readHash();window._initFilter=false;
/* Deep links to real sections (#newsletter, #tools, #directory…): rows render after load and shift
   the layout, so re-align once things have settled. */
(function(){
  const id=decodeURIComponent(location.hash.replace(/^#/,''));
  if(!id||/^(all|job|need|cat|trend)(:|$)/.test(id)||id==='admin')return;
  const go=()=>{const el=document.getElementById(id);if(el)el.scrollIntoView({block:'start'});};
  setTimeout(go,150);setTimeout(go,900);
})();
// Generic sticky bar — locks below header, releases when next section enters view
(function(){
  const headerEl=document.querySelector('header.site');
  // Set --header-h CSS variable so fixed bars use the real measured height
  function updateHeaderVar(){
    const h=headerEl?headerEl.offsetHeight:65;
    document.documentElement.style.setProperty('--header-h',h+'px');
  }
  updateHeaderVar();
  window.addEventListener('resize',updateHeaderVar,{passive:true});

  function initSticky(sentinelId,wrapperId,releaseId,spacerId){
    const sentinel=document.getElementById(sentinelId);
    const wrap=document.getElementById(wrapperId);
    const releaseEl=document.getElementById(releaseId);
    if(!sentinel||!wrap)return;
    let spacer=null;
    let isFixed=false;
    let rafPending=false; // RAF throttle — only one check per frame
    function check(){
      const headerH=headerEl?headerEl.offsetHeight:65;
      const sentTop=sentinel.getBoundingClientRect().top;
      const barH=wrap.offsetHeight;
      const releaseTop=releaseEl?releaseEl.getBoundingClientRect().top:Infinity;
      const shouldFix=sentTop<headerH&&releaseTop>(headerH+barH);
      rafPending=false;
      if(shouldFix===isFixed)return;
      isFixed=shouldFix;
      if(shouldFix){
        if(!spacer){spacer=document.createElement('div');spacer.id=spacerId;sentinel.parentNode.insertBefore(spacer,wrap);}
        spacer.style.height=wrap.offsetHeight+'px';
        wrap.classList.add('is-fixed');
      } else {
        if(spacer)spacer.style.height='0';
        wrap.classList.remove('is-fixed');
      }
    }
    function scheduleCheck(){
      if(rafPending)return; // already queued this frame
      rafPending=true;
      requestAnimationFrame(check);
    }
    // Keep spacer in sync when bar height changes (chips added/removed)
    if('ResizeObserver' in window){
      new ResizeObserver(()=>{if(isFixed&&spacer)spacer.style.height=wrap.offsetHeight+'px';}).observe(wrap);
    }
    // RAF-throttled scroll/touch listeners — no layout thrash on every pixel
    window.addEventListener('scroll',scheduleCheck,{passive:true});
    window.addEventListener('touchmove',scheduleCheck,{passive:true});
    window.addEventListener('touchend',function(){requestAnimationFrame(check);},{passive:true});
    check();
  }
  // Tools filter bar — releases when the newsletter section enters
  // (articles-preview moved above the tools section, so it can't be the release target)
  initSticky('tfm-sentinel','tfm-sticky-wrap','newsletter','tfm-spacer');
  // Directory tabs — releases when compare section enters
  initSticky('dir-sentinel','dir-sticky-wrap','compare','dir-spacer');
})();

// ── Articles Spotlight (featured hero + carousel) ──────────────────────────
(function(){
  const carousel=document.getElementById('art-carousel');
  const section=document.getElementById('articles-preview');
  if(!carousel||!section)return;

  function cardField(card,sel){var el=card.querySelector(sel);return el?el.textContent.trim():'';}

  function buildFeatured(card){
    var wrap=document.getElementById('art-featured');
    if(!wrap||!card)return;
    var img=card.querySelector('img');
    var imgEl=document.getElementById('art-featured-img');
    var fSrc=card.getAttribute('data-img')||(img?img.getAttribute('src'):'');
    if(fSrc&&imgEl){imgEl.src=fSrc;imgEl.alt=cardField(card,'.art-card-title');}
    wrap.href=card.getAttribute('href')||'articles.html';
    document.getElementById('art-featured-cat').textContent=cardField(card,'.art-card-cat');
    document.getElementById('art-featured-title').textContent=cardField(card,'.art-card-title');
    document.getElementById('art-featured-excerpt').textContent=cardField(card,'.art-card-excerpt');
    document.getElementById('art-featured-date').textContent=cardField(card,'.art-card-date');
    wrap.style.display='';
  }

  function buildCarousel(cards){
    if(!cards.length){section.style.display='none';return;}
    carousel.innerHTML=cards.map(function(card){
      const href=card.getAttribute('href')||'articles.html';
      const img=card.querySelector('img');
      const imgSrc=card.getAttribute('data-img')||(img?img.getAttribute('src'):'');
      const cat=card.querySelector('.art-card-cat');
      const title=card.querySelector('.art-card-title');
      const date=card.querySelector('.art-card-date');
      const catTxt=cat?cat.textContent.trim():'';
      const titleTxt=title?title.textContent.trim():'';
      const dateTxt=date?date.textContent.trim():'';
      const imgHtml=imgSrc
        ?'<img src="'+imgSrc+'" alt="'+titleTxt.replace(/"/g,'&quot;')+'" loading="lazy">'
        :'<div class="art-carousel-img-placeholder"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="rgba(26,86,219,.3)" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 21V9"/></svg></div>';
      return '<a href="'+href+'" class="art-carousel-card">'+imgHtml
        +'<div class="art-carousel-body">'
        +(catTxt?'<div class="art-carousel-cat">'+catTxt+'</div>':'')
        +'<div class="art-carousel-title">'+titleTxt+'</div>'
        +'<div class="art-carousel-meta"><span>'+dateTxt+'</span><span class="art-carousel-arrow">Read →</span></div>'
        +'</div></a>';
    }).join('');
    // Scroll buttons
    var prev=document.getElementById('art-carousel-prev');
    var next=document.getElementById('art-carousel-next');
    var cardW=300;
    function updateBtns(){
      if(prev)prev.disabled=carousel.scrollLeft<=4;
      if(next)next.disabled=carousel.scrollLeft>=carousel.scrollWidth-carousel.clientWidth-4;
    }
    if(prev)prev.addEventListener('click',function(){carousel.scrollBy({left:-cardW,behavior:'smooth'});setTimeout(updateBtns,320);});
    if(next)next.addEventListener('click',function(){carousel.scrollBy({left:cardW,behavior:'smooth'});setTimeout(updateBtns,320);});
    carousel.addEventListener('scroll',updateBtns,{passive:true});
    updateBtns();
  }

  // Small JSON (≈7 KB, built by build_articles_latest.py) instead of downloading
  // all of articles.html (~500 KB and growing). Old method kept as fallback.
  function cardsFromJson(list){
    return list.map(function(a){
      var c=document.createElement('a');c.className='art-card';c.setAttribute('href',a.href);c.setAttribute('data-img',a.img||'');
      [['art-card-cat','span',a.cat],['art-card-title','div',a.title],['art-card-excerpt','div',a.excerpt],['art-card-date','span',a.date]].forEach(function(f){
        var e=document.createElement(f[1]);e.className=f[0];e.textContent=f[2]||'';c.appendChild(e);
      });
      return c;
    });
  }
  function fromArticlesHtml(){
    fetch('articles.html')
      .then(function(r){return r.text();})
      .then(function(html){
        var tmp=document.createElement('div');
        tmp.innerHTML=html;
        var cards=Array.from(tmp.querySelectorAll('#art-grid .art-card')).filter(function(c){
          return !c.classList.contains('exclusive-card');
        }).slice(0,9);
        buildFeatured(cards[0]);
        buildCarousel(cards.slice(1));
      })
      .catch(function(){section.style.display='none';});
  }
  fetch('data/articles-latest.json')
    .then(function(r){if(!r.ok)throw new Error('no json');return r.json();})
    .then(function(j){
      var cards=cardsFromJson((j&&j.articles)||[]).slice(0,9);
      if(!cards.length)throw new Error('empty');
      buildFeatured(cards[0]);
      buildCarousel(cards.slice(1));
    })
    .catch(fromArticlesHtml);
})();

/* ── Sign-up submit ─────────────────────────────────────────────────────────
   Posts the email to our private Cloudflare Worker (stored in private KV
   storage, never in the public repo). Returns {"success":true}. Falls back to a
   hidden-iframe multipart form submit if fetch fails.
   ─────────────────────────────────────────────────────────────────────── */
const _BREVO_EP_GLOBAL='https://admin-auth.info-myaitoolbox.workers.dev/subscribe';

async function brevoSubmit(email, fname, src){
  const fd=new FormData();
  fd.append('EMAIL',email);
  if(fname) fd.append('FIRSTNAME',fname);
  fd.append('src',src||'home');
  fd.append('email_address_check','');   /* honeypot — must stay empty */
  fd.append('locale','en');
  try{
    const r=await fetch(_BREVO_EP_GLOBAL,{method:'POST',body:fd,mode:'cors'});
    const d=await r.json().catch(function(){return null;});
    return !!(d&&d.success);
  }catch(e){
    /* Network/CORS failure — blind fallback via hidden iframe form */
    try{
      const form=document.createElement('form');
      form.method='POST';
      form.action=_BREVO_EP_GLOBAL;
      form.enctype='multipart/form-data';
      form.target='_brevo_ifr';
      form.style.display='none';
      const fields={EMAIL:email,email_address_check:'',locale:'en'};
      if(fname) fields.FIRSTNAME=fname;
      fields.src=src||'home';
      Object.keys(fields).forEach(function(k){
        const i=document.createElement('input');
        i.type='hidden'; i.name=k; i.value=fields[k];
        form.appendChild(i);
      });
      document.body.appendChild(form);
      form.submit();
      document.body.removeChild(form);
      await new Promise(function(res){setTimeout(res,400);});
      return true; /* iframe response unreadable — assume delivered */
    }catch(e2){ return false; }
  }
}

/* ── Newsletter inline subscribe ── */
async function nlSubscribe(e){
  e.preventDefault();
  const fname=(document.getElementById('nl-fname').value||'').trim();
  const email=(document.getElementById('nl-email').value||'').trim();
  const msg=document.getElementById('nl-msg');
  const btn=document.getElementById('nl-btn');
  msg.style.color='var(--text-dim)'; msg.textContent='';
  if(!email||!/\S+@\S+\.\S+/.test(email)){
    msg.style.color='#ef4444'; msg.textContent='⚠ Please enter a valid email address.'; return;
  }
  btn.disabled=true; btn.textContent='Subscribing…';
  window.trk&&trk('newsletter_submit',{placement:'home'});
  const ok=await brevoSubmit(email, fname, 'home-newsletter');
  if(!ok){
    window.trk&&trk('newsletter_error',{placement:'home'});
    msg.style.color='#ef4444';
    msg.textContent='⚠ Subscription failed — please check your connection and try again.';
    btn.disabled=false; btn.textContent='Subscribe Free';
    return;
  }
  memberLogin(email, fname || null);
  window.trk&&(trk('newsletter_success',{placement:'home'}),trk('generate_lead',{placement:'home'}));
  msg.style.color='var(--ok)';
  msg.innerHTML='🎉 <strong>You\'re in!</strong> Check your inbox — first email arrives this Friday.';
  btn.textContent='✓ Subscribed!';
  document.getElementById('nl-fname').value='';
  document.getElementById('nl-email').value='';
}

/* ══════════════════════════════════════════
   Reviews section
   ══════════════════════════════════════════ */
const AVATAR_COLORS=['#1a56db','#7c3aed','#0891b2','#16a34a','#d97706','#dc2626','#0d9488','#9333ea','#c2410c','#1d4ed8'];
const REVIEWS_PER_PAGE=9;
let _allReviews=[], _shownCount=0, _pickedStars=5;

function avatarColor(name){
  let h=0; for(let i=0;i<name.length;i++) h=(h*31+name.charCodeAt(i))&0xffffff;
  return AVATAR_COLORS[Math.abs(h)%AVATAR_COLORS.length];
}
function starsHtml(n){return '★'.repeat(n)+'☆'.repeat(5-n)}

function renderReviewCard(r){
  const initial=(r.name||'?')[0].toUpperCase();
  const color=avatarColor(r.name);
  const date=r.date?new Date(r.date).toLocaleDateString('en-US',{month:'short',year:'numeric'}):'';
  return `<div class="review-card">
    <div class="review-card-top">
      <div class="review-avatar" style="background:${color}">${initial}</div>
      <div class="review-meta">
        <div class="r-name">${escHtmlR(r.name)}</div>
        <div class="r-prof">${escHtmlR(r.profession)} · ${date}</div>
      </div>
    </div>
    <div class="review-stars">${starsHtml(5)}</div>
    <div class="review-text">${escHtmlR(r.review)}</div>
    ${r.tool_name?`<a href="${escHtmlR(r.tool_url||'#')}" target="_blank" rel="noopener nofollow" class="review-tool">
      🔗 Fave tool: ${escHtmlR(r.tool_name)}</a>`:''}
  </div>`;
}
function escHtmlR(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}

function renderReviews(){
  const grid=document.getElementById('reviews-grid');
  const btn=document.getElementById('reviews-load-more');
  if(!grid) return;
  const slice=_allReviews.slice(0,_shownCount);
  grid.innerHTML=slice.map(renderReviewCard).join('');
  if(btn) btn.style.display=_shownCount>=_allReviews.length?'none':'inline-block';
  const cnt=document.getElementById('reviews-count');
  if(cnt) cnt.textContent=_allReviews.length;
}

function loadMoreReviews(){
  _shownCount=Math.min(_shownCount+REVIEWS_PER_PAGE,_allReviews.length);
  renderReviews();
}

async function initReviews(){
  try{
    const r=await fetch('/data/reviews.json?_='+Date.now(),{cache:'no-store'});
    if(!r.ok) throw new Error();
    const d=await r.json();
    // handle both {reviews:[...]} and flat [...] formats
    const list=Array.isArray(d)?d:(Array.isArray(d.reviews)?d.reviews:[]);
    _allReviews=list.filter(rv=>rv.approved);
  }catch(e){
    /* fallback: empty */
    _allReviews=[];
  }
  _shownCount=Math.min(REVIEWS_PER_PAGE,_allReviews.length);
  renderReviews();
  /* populate tool datalist */
  const dl=document.getElementById('rv-tool-list');
  if(dl){
    const names=[...new Set(TOOLS.map((_,i)=>{const t=TOOLS[i];return t&&t.name?t.name:null;}).filter(Boolean))].sort();
    dl.innerHTML=names.map(n=>`<option value="${escHtmlR(n)}">`).join('');
  }
  /* Set Google review link from admin config */
  const cfg=JSON.parse(localStorage.getItem('myai_site_config_v1')||'{}');
  if(cfg.google_place_id){
    const link=document.getElementById('google-review-link');
    if(link) link.href='https://search.google.com/local/writereview?placeid='+encodeURIComponent(cfg.google_place_id);
  }
}

/* ── Review modal ── */
function openReviewModal(){
  setStars(5);
  document.getElementById('review-form-step').style.display='block';
  document.getElementById('review-thanks-step').style.display='none';
  document.getElementById('review-modal-msg').style.display='none';
  document.getElementById('review-modal-bg').classList.add('open');
  document.body.style.overflow='hidden';
}
function closeReviewModal(){
  document.getElementById('review-modal-bg').classList.remove('open');
  document.body.style.overflow='';
}
function setStars(n){
  _pickedStars=n;
  document.querySelectorAll('.star-pick').forEach(s=>{
    s.classList.toggle('lit',+s.dataset.v<=n);
  });
}

async function submitReview(){
  const name=(document.getElementById('rv-name').value||'').trim();
  const prof=(document.getElementById('rv-prof').value||'').trim();
  const text=(document.getElementById('rv-text').value||'').trim();
  const toolName=(document.getElementById('rv-tool').value||'').trim();
  const msgEl=document.getElementById('review-modal-msg');
  const btn=document.getElementById('rv-submit-btn');
  msgEl.style.display='none';

  if(!name){msgEl.textContent='Please enter your first name.';msgEl.className='error';msgEl.style.display='block';return;}
  if(!text||text.length<20){msgEl.textContent='Please write at least 20 characters in your review.';msgEl.className='error';msgEl.style.display='block';return;}

  btn.textContent='Submitting…';btn.disabled=true;

  /* Build review object — always stored as 5 stars */
  const toolObj=TOOLS.map((_,i)=>TOOLS[i]).find(t=>t&&t.name&&t.name.toLowerCase()===toolName.toLowerCase());
  const pending={
    name:name+(name.match(/\.$/)?' ':'.')|| name+'.',
    profession:prof||'',
    rating:5, /* always 5 stars */
    review:text,
    tool_name:toolName,
    tool_url:toolObj?(toolObj.affiliate_url||toolObj.url):'',
    date:new Date().toISOString().slice(0,10),
    approved:false
  };

  /* Store pending review in admin's localStorage so it shows in admin panel */
  try{
    const existing=JSON.parse(localStorage.getItem('myai_pending_reviews_v1')||'[]');
    existing.unshift(pending);
    localStorage.setItem('myai_pending_reviews_v1',JSON.stringify(existing));
  }catch(e){}

  btn.textContent='Submit Review →';btn.disabled=false;

  /* Show thank you step */
  document.getElementById('review-form-step').style.display='none';
  document.getElementById('review-thanks-step').style.display='block';

  /* Show Google prompt for all reviews (strategy: open Google 5-star page) */
  const cfg=JSON.parse(localStorage.getItem('myai_site_config_v1')||'{}');
  if(cfg.google_place_id){
    const link=document.getElementById('google-review-link');
    if(link) link.href='https://search.google.com/local/writereview?placeid='+encodeURIComponent(cfg.google_place_id);
    document.getElementById('google-prompt').style.display='block';
  }
}

/* ═══════════════════════════════════════════
   PARTNER PICKS — "AI Tools Our Editors Love"
   Loads data/affiliate_tools.json and renders
   a horizontal scroll strip above the directory.
   ═══════════════════════════════════════════ */
(async function renderPartnerPicks(){
  try{
    const r=await fetch('/data/affiliate_tools.json?_='+Date.now(),{cache:'no-store'});
    if(!r.ok) return;
    const data=await r.json();
    const partners=(data.tools||[]).filter(p=>p.affiliate_url&&p.name);
    /* Section only makes sense when there's at least one affiliate tool */
    if(!partners.length) return;

    const affiliateNameSet=new Set(partners.map(p=>p.name.toLowerCase()));
    /* Expose affiliate slugs globally so cardHTML() can show tutorial btn */
    window.AFFILIATE_SLUGS=new Set(partners.map(p=>p.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')));
    function toolByName(name){
      const nl=name.toLowerCase();
      return TOOLS.map((_,i)=>tool(i)).filter(Boolean).find(t=>t.name.toLowerCase()===nl)||null;
    }
    function ini(n){return (n||'?').split(' ').map(w=>w[0]||'').join('').slice(0,2).toUpperCase();}
    function fav(domain){return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;}
    /* Category → gradient for promo placeholder */
    var CAT_GRADS={
      'Writing':  'linear-gradient(135deg,#1a56db 0%,#7c3aed 100%)',
      'Audio':    'linear-gradient(135deg,#7c3aed 0%,#ec4899 100%)',
      'SEO':      'linear-gradient(135deg,#059669 0%,#0891b2 100%)',
      'Productivity':'linear-gradient(135deg,#0891b2 0%,#1a56db 100%)',
      'Marketing':'linear-gradient(135deg,#d97706 0%,#dc2626 100%)',
      'Automation':'linear-gradient(135deg,#7c3aed 0%,#1a56db 100%)',
      'Education':'linear-gradient(135deg,#059669 0%,#7c3aed 100%)',
      'Video':    'linear-gradient(135deg,#dc2626 0%,#d97706 100%)',
      'Design':   'linear-gradient(135deg,#ec4899 0%,#7c3aed 100%)',
    };
    function catGrad(cat){return CAT_GRADS[cat]||'linear-gradient(135deg,#1a56db 0%,#7c3aed 100%)';}
    function shot(domain){return'https://image.thum.io/get/width/1200/crop/630/viewportWidth/1440/noanimate/https://'+domain;}
    function promoRight(p, domain, tag, cat, goUrl){
      const ini2=ini(p.name);
      const grad=catGrad(cat);
      const gradCard=`<div class="pp-spot-promo-placeholder" style="display:none;--pp-grad:${grad}">
            <div class="pp-spot-promo-logo-wrap"><img src="${fav(domain)}" alt="" onerror="this.style.display='none';this.parentNode.innerHTML='<span>${ini2}</span>'"><span style="display:none">${ini2}</span></div>
            <div class="pp-spot-promo-name">${p.name}</div>
            ${tag?`<div class="pp-spot-promo-tag">${tag}</div>`:''}
            <div class="pp-spot-promo-badge"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>Featured Partner</div>
          </div>`;
      const imgSrc=p.promo_image||shot(domain);
      const urlText=domain||(p.name.toLowerCase().replace(/\s+/g,'')+'.com');
      return `<a class="pp-spot-shot-link" href="${goUrl}" target="_blank" rel="sponsored noopener nofollow" aria-label="Visit ${p.name} — partner link" draggable="false">
        <div class="pp-spot-browser-frame">
          <div class="pp-spot-browser-bar">
            <div class="pp-spot-browser-dots"><span></span><span></span><span></span></div>
            <div class="pp-spot-browser-url"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="flex-shrink:0"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>${urlText}</div>
          </div>
          <div class="pp-spot-browser-content">
            <img class="pp-spot-promo-img" src="${imgSrc}" alt="${p.name} website preview" loading="lazy" draggable="false" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
            ${gradCard}
            <span class="pp-spot-shot-hint">Visit ${p.name} <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M7 17L17 7M7 7h10v10"/></svg></span>
          </div>
        </div>
      </a>`;
    }

    /* ── Build spotlight hero slider from affiliate partners ── */
    (function buildSpotlight(){
      if(!partners.length) return;
      const wrap=document.getElementById('pp-spotlight-wrap');
      const el=document.getElementById('pp-spotlight');
      if(!wrap||!el) return;
      wrap.style.display='block';
      const slides=partners.map((p,i)=>{
        const t=toolByName(p.name);
        const domain=t?t.domain:'';
        const tag=t?t.tag:'';
        const cat=(p.categories&&p.categories[0])||(t?t.cat:'');
        const rating=t?t.rating:'';
        const users=t?t.users:'';
        const goUrl='go.html?url='+encodeURIComponent(p.affiliate_url)+'&name='+encodeURIComponent(p.name);
        const imgUrl=t?t.url:('https://'+domain);
        const ini2=ini(p.name);
        const logoHtml=domain
          ?`<img src="${fav(domain)}" alt="${p.name}" onerror="this.style.display='none';this.parentNode.insertAdjacentHTML('beforeend','<span>${ini2}</span>')">`
          :`<span>${ini2}</span>`;
        const pill=t?t.pill:'';
        const reviews=t?t.reviews:'';
        const needs=(t&&t.needs&&t.needs.length)?t.needs:[];
        const statsHtml=(rating||users||reviews)?`<div class="pp-spot-stats">
          ${rating?`<span class="pp-spot-stat"><svg width="12" height="12" viewBox="0 0 24 24" fill="#f59e0b"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>${rating}${reviews?` (${reviews})`:''}  </span>`:''}
          ${users?`<span class="pp-spot-stat"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>${users} users</span>`:''}
        </div>`:'';
        const featuresHtml=needs.length?`<ul class="pp-spot-features">${needs.slice(0,3).map(n=>`<li>${n}</li>`).join('')}</ul>`:'';
        return `<div class="pp-spot-slide${i===0?' active':''}">
          <div class="pp-spot-left">
            <div class="pp-spot-top">
              <div class="pp-spot-logo">${logoHtml}</div>
              <div class="pp-spot-header">
                <div class="pp-spot-name">${p.name}</div>
                <div class="pp-spot-pills">
                  ${cat?`<span class="pp-spot-cat-pill">${cat}</span>`:''}
                  ${pill?`<span class="pp-spot-price-pill">${pill}</span>`:''}
                </div>
              </div>
            </div>
            <p class="pp-spot-desc">${tag}</p>
            ${featuresHtml}
            ${statsHtml}
            <div class="pp-spot-ctas">
              <a class="pp-spot-btn" href="${goUrl}" target="_blank" rel="sponsored noopener nofollow">
                Try Free
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
              </a>
              <div class="pp-spot-secondary-row">
                <a class="pp-spot-prompt-btn" href="prompts.html#${p.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                  Prompts
                </a>
                <a class="pp-spot-tutorial-btn" href="tutorials/view.html?tool=${p.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}&level=basic">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                  Tutorial
                </a>
              </div>
              <div class="pp-spot-disclosure">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="10"/></svg>
                Opens the official ${p.name} site &middot; partner link
              </div>
            </div>
          </div>
          <div class="pp-spot-right">${promoRight(p,domain,tag,cat,goUrl)}</div>
        </div>`;
      });
      const nav=partners.length>1?`<div class="pp-spot-nav">
        <button class="pp-spot-arrow" onclick="ppSpot(-1)">&#8249;</button>
        <div class="pp-spot-dots">${partners.map((_,i)=>`<button class="pp-spot-dot-nav${i===0?' active':''}" onclick="ppSpotGoto(${i})"></button>`).join('')}</div>
        <button class="pp-spot-arrow" onclick="ppSpot(1)">&#8250;</button>
      </div>`:'';
      el.innerHTML=slides.join('')+nav;
      if(partners.length>1){
        const INTERVAL=7000; /* slow enough to read the slide */
        let _si=0,_paused=false,_st=setInterval(()=>ppSpot(1),INTERVAL);
        function _restart(){clearInterval(_st);if(!_paused)_st=setInterval(()=>ppSpot(1),INTERVAL);}
        window.ppSpot=function(dir){
          const all=el.querySelectorAll('.pp-spot-slide');
          const dotEls=el.querySelectorAll('.pp-spot-dot-nav');
          all[_si].classList.remove('active');
          dotEls[_si]&&dotEls[_si].classList.remove('active');
          _si=(_si+dir+all.length)%all.length;
          all[_si].classList.add('active');
          dotEls[_si]&&dotEls[_si].classList.add('active');
          _restart();
        };
        window.ppSpotGoto=function(idx){
          const all=el.querySelectorAll('.pp-spot-slide');
          const dotEls=el.querySelectorAll('.pp-spot-dot-nav');
          all[_si].classList.remove('active');
          dotEls[_si]&&dotEls[_si].classList.remove('active');
          _si=idx;
          all[_si].classList.add('active');
          dotEls[_si]&&dotEls[_si].classList.add('active');
          _restart();
        };
        /* Pause autoplay while the visitor reads / hovers */
        el.addEventListener('mouseenter',()=>{_paused=true;clearInterval(_st);});
        el.addEventListener('mouseleave',()=>{_paused=false;_restart();});
        /* Suppress the click that follows a drag-swipe so it doesn't
           open the partner link mid-swipe */
        let _suppressClick=false;
        el.addEventListener('click',e=>{
          if(_suppressClick){e.preventDefault();e.stopPropagation();_suppressClick=false;}
        },true);
        /* Touch swipe support */
        let _tx=0,_ty=0;
        el.addEventListener('touchstart',e=>{_tx=e.touches[0].clientX;_ty=e.touches[0].clientY;},{passive:true});
        el.addEventListener('touchend',e=>{
          const dx=e.changedTouches[0].clientX-_tx;
          const dy=e.changedTouches[0].clientY-_ty;
          if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>44){_suppressClick=true;ppSpot(dx<0?1:-1);}
        },{passive:true});
        /* Desktop drag/swipe support via Pointer Events */
        let _mx=0,_my=0,_mdrag=false;
        el.addEventListener('pointerdown',e=>{
          if(e.pointerType!=='mouse'||e.button!==0)return;
          if(e.target.closest('a,button'))return; /* let real button/link clicks through untouched */
          e.preventDefault();
          el.setPointerCapture(e.pointerId);
          _mx=e.clientX;_my=e.clientY;_mdrag=true;el.style.cursor='grabbing';
        });
        el.addEventListener('pointermove',e=>{if(_mdrag&&e.pointerType==='mouse')e.preventDefault();});
        el.addEventListener('pointerup',e=>{
          if(!_mdrag||e.pointerType!=='mouse')return;
          _mdrag=false;el.style.cursor='';
          const dx=e.clientX-_mx,dy=e.clientY-_my;
          if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>44){_suppressClick=true;ppSpot(dx<0?1:-1);}
        });
        el.addEventListener('pointercancel',()=>{_mdrag=false;el.style.cursor='';});
      }
    })();

    document.getElementById('partner-picks').style.display='block';
  }catch(e){ /* no affiliate file — silently skip */ }
})();

/* ═══════════════════════════════════════════
   FLOATING SUBSCRIBE POPUP
   Shows after 8 s. Hidden if user is already
   a verified subscriber (getUser() != null)
   or dismissed within the last 14 days.
   ═══════════════════════════════════════════ */
(function initSubPopup(){
  const POPUP_KEY='myai_popup_dismissed_v1';
  const DISMISS_DAYS=14;
  if(getUser()) return;
  try{
    const ts=parseInt(localStorage.getItem(POPUP_KEY)||'0',10);
    if(ts && Date.now()-ts < DISMISS_DAYS*24*60*60*1000) return;
  }catch(e){}
  function maybeShow(){
    if(getUser()) return;
    const ov=document.getElementById('sub-popup-overlay');
    if(ov && !ov.classList.contains('show')){ ov.classList.add('show'); document.body.style.overflow='hidden'; }
  }
  const isMobile=window.innerWidth<=768;
  if(isMobile){
    // On mobile: show only after user has scrolled past 60% of the page
    // (min 25s so they have time to browse — never interrupt tool browsing)
    let scrollFired=false;
    const minDelay=25000;
    const startTime=Date.now();
    function onScroll(){
      if(scrollFired)return;
      const scrolled=window.scrollY/(document.body.scrollHeight-window.innerHeight||1);
      if(scrolled>=0.6 && Date.now()-startTime>=minDelay){
        scrollFired=true;
        window.removeEventListener('scroll',onScroll,{passive:true});
        maybeShow();
      }
    }
    window.addEventListener('scroll',onScroll,{passive:true});
    // Fallback: show after 60s even if they haven't scrolled that far
    setTimeout(()=>{ if(!scrollFired){ scrollFired=true; window.removeEventListener('scroll',onScroll,{passive:true}); maybeShow(); } },60000);
  } else {
    setTimeout(maybeShow, 8000);
  }
})();

function dismissSubPopup(){
  try{ localStorage.setItem('myai_popup_dismissed_v1', Date.now()); }catch(e){}
  const ov=document.getElementById('sub-popup-overlay');
  if(ov){ ov.classList.remove('show'); document.body.style.overflow=''; }
}

/* Close on Escape key */
document.addEventListener('keydown',e=>{ if(e.key==='Escape') dismissSubPopup(); });

async function popSubscribe(){
  const fnameEl=document.getElementById('pop-fname');
  const emailEl=document.getElementById('pop-email');
  const msgEl=document.getElementById('pop-msg');
  const btn=document.querySelector('#sub-popup .pop-btn');
  const email=(emailEl.value||'').trim();
  const fname=(fnameEl&&fnameEl.value||'').trim();
  msgEl.style.color='var(--text-dim)'; msgEl.textContent='';
  if(!email||!/\S+@\S+\.\S+/.test(email)){
    msgEl.style.color='#ef4444'; msgEl.textContent='Please enter a valid email address.';
    emailEl.focus(); return;
  }
  btn.disabled=true; btn.textContent='Subscribing…';
  window.trk&&trk('newsletter_submit',{placement:'popup'});
  const ok=await brevoSubmit(email, fname, 'home-popup');
  if(!ok){
    window.trk&&trk('newsletter_error',{placement:'popup'});
    msgEl.style.color='#ef4444';
    msgEl.textContent='⚠ Subscription failed — please check your connection and try again.';
    btn.disabled=false; btn.textContent='Subscribe Free →';
    return;
  }
  memberLogin(email, fname || null);
  window.trk&&(trk('newsletter_success',{placement:'popup'}),trk('generate_lead',{placement:'popup'}));
  msgEl.style.color='var(--ok)';
  msgEl.innerHTML='🎉 <strong>You\'re in!</strong> First email arrives this Friday — check your inbox!';
  btn.textContent='✓ Subscribed!';
  emailEl.value=''; if(fnameEl) fnameEl.value='';
  setTimeout(()=>dismissSubPopup(), 3500);
}
