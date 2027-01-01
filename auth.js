const V='https://www.gstatic.com/firebasejs/12.18.0/firebase-';
const A=await import(V+'auth.js'), F=await import(V+'firestore.js');
const OWNER='qasimfayaz196@gmail.com';
const top_=window===window.top;
const BASE=[{id:'journal',name:'Trading Journal'},{id:'fundamentals',name:'Fundamentals'},{id:'whiteboard',name:'Whiteboard'},{id:'challenge',name:'Gold Challenge'}];
const local=k=>!/^(_|firebase)|theme|font/i.test(k);
const el=(tag,text,css)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(css)e.style.cssText=css;return e};
const btn=(text,fn)=>{const b=el('button',text,'margin:6px;padding:8px 16px;cursor:pointer;border-radius:8px;border:1px solid #c9a24b;background:#1d212b;color:#eee;font:14px system-ui');b.onclick=fn;return b};
const screen=()=>{const d=el('div','','position:fixed;inset:0;z-index:99999;background:#12141a;color:#eee;overflow:auto;padding:40px 16px;text-align:center;font:15px system-ui');document.body.append(d);return d};

export async function requireUser(app){
  const auth=A.getAuth(app), db=F.getFirestore(app);
  await auth.authStateReady();
  const gate=screen(); gate.append(el('h2','My Trading OS')); gate.style.display='none';
  const u=auth.currentUser;
  if(!u){
    gate.style.display='';
    const note=el('p','Sign in to continue.');
    gate.append(note,btn('Sign in with Google',()=>A.signInWithPopup(auth,new A.GoogleAuthProvider())
      .then(()=>location.reload()).catch(e=>note.textContent='Sign in failed: '+e.code)));
    return new Promise(()=>{});
  }
  const email=u.email.toLowerCase(), ref=F.doc(db,'access','config');
  const out=async()=>{await A.signOut(auth);location.reload()};
  let cfg,me;
  const ck='_role:'+email, saved=localStorage.getItem(ck);
  const check=async()=>{
    const snap=await F.getDocFromServer(ref);
    const c={owner:OWNER,users:{},cards:[],...(snap.exists()?snap.data():{})};
    if(email===c.owner){
      let dirty=!snap.exists();               // convert entries saved by the earlier version
      for(const [m,v] of Object.entries(c.users)) if(typeof v==='string'){c.users[m]=v==='full'?{'*':'edit'}:{journal:'use'};dirty=true}
      if(dirty) await F.setDoc(ref,c);
      return {cfg:c,me:{'*':'use'}};
    }
    return c.users[email]?{cfg:c,me:c.users[email]}:null;
  };
  const text=r=>JSON.stringify([r.cfg.owner,r.cfg.users,r.cfg.cards,r.me]);
  if(saved){
    ({cfg,me}=JSON.parse(saved));
    // Check again in the background; reload only if access changed. Firebase rules still protect the data.
    check().then(r=>{ if(!r){localStorage.removeItem(ck);location.reload()}
      else if(text(r)!==text({cfg,me})){localStorage.setItem(ck,JSON.stringify(r));location.reload()} })
      .catch(e=>{if(e.code==='permission-denied'){localStorage.removeItem(ck);location.reload()}});
  }else{
    gate.style.display='';
    try{const r=await check(); if(r){({cfg,me}=r);localStorage.setItem(ck,JSON.stringify(r))}}catch(e){}
  }
  cfg??={owner:OWNER,users:{},cards:[]};
  // Students: tools only. Their data stays on their own device.
  let student=false;
  if(!me){
    const g=await grant(db,email);
    if(g){student=true; if(!g.locked) me=Object.fromEntries(g.cards.map(c=>[c,'use']));
      globalThis.__student=email;
      if(top_){navigator.serviceWorker?.register('sw.js'); watch(db,email,g)}
      if(g.locked) return stop('Access locked by the teacher. Your saved data is still on this device.');
    }
  }
  const level=c=>me?.[c]??me?.['*']??'';
  const stop=(text)=>{gate.style.display='';gate.append(el('p',text),btn('Home',()=>location.href='index.html'),btn('Use another account',out));return new Promise(()=>{})};
  if(!me) return stop(email+' has no access. Ask the owner, or check your internet.');
  const file=decodeURIComponent(location.pathname);
  const custom=cfg.cards.find(c=>top_&&file.endsWith('/'+c.url));
  const here=custom?custom.id:/Gold Challenge\.html$/.test(file)?'challenge':top_&&/journal\.html$/.test(file)?'journal':null;
  if(here&&!level(here)) return stop('You do not have access to this card.');
  const owner=email===cfg.owner;
  let flush=async()=>{};
  if(top_&&!student){
    try{const done='_synced:'+email, job=sync(db,owner,level,email);
      if(localStorage.getItem(done)){let real=async()=>{};job.then(f=>real=f).catch(e=>console.error('Sync failed',e));flush=()=>real()}
      else{flush=await job;localStorage.setItem(done,'1')}}
    catch(e){gate.style.display='';gate.append(el('p','Could not load your saved data: '+(e.code||e.message)),btn('Try again',()=>location.reload()));return new Promise(()=>{})}
  }
  gate.remove();
  if(!top_) return;
  // Home page: show only the cards this person may open, plus cards added later.
  const grid=document.querySelector('.cards');
  if(grid){
    for(const c of cfg.cards){const a=el('a');a.className='hc';a.href=encodeURI(c.url);a.dataset.card=c.id;a.append(el('span','🧩'),el('b',c.name));grid.append(a)}
    const ids={journal:'#jl',fundamentals:'#goFx',whiteboard:'#goWb',challenge:'a[href^="Gold"]'};
    for(const c of [...BASE,...cfg.cards]){const node=grid.querySelector(ids[c.id]||'[data-card="'+c.id+'"]');if(node&&!level(c.id))node.style.display='none'}
  }
  if(!owner&&!student&&!Object.values(me).some(v=>v!=='view'))
    document.body.append(el('div','View only: changes will not be saved','position:fixed;left:8px;bottom:8px;z-index:9000;background:#c9a24b;color:#111;padding:6px 12px;font:13px system-ui'));
  if(student){const bar=el('div','','position:fixed;left:8px;bottom:8px;z-index:9000');bar.append(btn('⬇ Backup my data',backup),btn('⬆ Restore',restore));document.body.append(bar)}
  const open=btn('👤 Account',()=>panel(email,cfg,ref,async()=>{
    await flush();localStorage.removeItem('_synced:'+email);Object.keys(localStorage).filter(local).forEach(k=>{localStorage.removeItem(k);localStorage.removeItem('_c:'+k)});await out()}));
  open.style.cssText+=';position:fixed;right:8px;bottom:8px;z-index:9000';
  document.body.append(open);
  dispatchEvent(new Event('pageshow'));
}

// Copies browser-saved data (whiteboard, challenge settings) to Firestore and back.
async function sync(db,owner,level,email){
  const SIZE=250000, cardOf=k=>k.startsWith('goldChallenge')?'challenge':'whiteboard';
  const cards=['challenge','whiteboard'].filter(level);
  if(!cards.length) return async()=>{};
  const own=c=>!owner&&level(c)==='use';
  const col=c=>own(c)?F.collection(db,'users',email,'sync'):F.collection(db,'sync');
  const write=c=>owner||level(c)==='use'||level(c)==='edit';
  const push=async k=>{const v=localStorage.getItem(k), id=encodeURIComponent(k), n=Math.ceil(v.length/SIZE)||1, c=cardOf(k);
    const batch=F.writeBatch(db);
    for(let i=0;i<n;i++) batch.set(F.doc(col(c),id+'~'+i),{k,i,n,card:c,part:v.slice(i*SIZE,(i+1)*SIZE)});
    await batch.commit(); localStorage.setItem('_c:'+k,hash(v))};
  const remote={};
  for(const c of cards){
    const q=owner||own(c)?col(c):F.query(col(c),F.where('card','==',c));
    (await F.getDocs(q)).forEach(d=>{const x=d.data();if(cardOf(x.k)===c)(remote[x.k]??=[])[x.i]=x});
  }
  for(const k in remote){
    const p=remote[k], v=p.slice(0,p[0].n).map(x=>x.part).join(''), mine=localStorage.getItem(k);
    const last=localStorage.getItem('_c:'+k)??localStorage.getItem('_s:'+k);
    if(write(cardOf(k))&&mine!==null&&mine!==v&&hash(v)===last) continue;   // only this device changed it
    if(mine!==null&&mine!==v&&hash(mine)!==last) try{localStorage.setItem('_bak:'+k,mine)}catch(e){}
    localStorage.setItem(k,v);
    if(p[0].card) localStorage.setItem('_c:'+k,hash(v)); else localStorage.removeItem('_c:'+k);
  }
  let busy=false;
  const flush=async()=>{if(busy)return;busy=true;
    try{for(const k of Object.keys(localStorage).filter(local)){const c=cardOf(k);
      if(level(c)&&write(c)&&hash(localStorage.getItem(k))!==localStorage.getItem('_c:'+k)) await push(k)}}
    catch(e){console.error('Sync failed',e)}finally{busy=false}};
  await flush(); setInterval(flush,4000);
  return flush;
}
function hash(s){let h=5381;for(let i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return s.length+':'+h}

function panel(email,cfg,ref,signOut,db=F.getFirestore()){
  const p=screen(); p.append(el('h2','Account'),el('p',email),btn('Close',()=>p.remove()),btn('Sign out',signOut));
  if(email!==cfg.owner) return;
  const again=()=>{p.remove();panel(email,cfg,ref,signOut)};
  const save=async next=>{try{await F.setDoc(ref,next);Object.assign(cfg,next);again();alert('Saved')}catch(e){alert('Not saved: '+e.code)}};
  const input=hint=>{const i=el('input','','padding:8px;margin:6px;width:260px');i.placeholder=hint;return i};
  const valid=v=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
  const cards=[{id:'*',name:'All cards (including future ones)'},...BASE,...cfg.cards];
  const box=(title)=>{const d=el('div','','max-width:520px;margin:18px auto;padding:14px;border:1px solid #333;border-radius:10px');d.append(el('h3',title));p.append(d);return d};
  const editor=(parent,m,have)=>{
    const picks={};
    for(const c of cards){const row=el('label',c.name,'display:flex;justify-content:space-between;gap:10px;margin:6px 0;text-align:left'), sel=el('select');
      for(const [v,t] of [['','No access'],['view','View my data (read only)'],['edit','Edit my data']]){const o=el('option',t);o.value=v;sel.append(o)}
      sel.value=have[c.id]||'';picks[c.id]=sel;row.append(sel);parent.append(row)}
    parent.append(btn('Save access',()=>{const who=typeof m==='string'?m:m.value.trim().toLowerCase();
      if(!valid(who)||who===cfg.owner) return alert('Enter another person’s email.');
      const access={};for(const id in picks) if(picks[id].value) access[id]=picks[id].value;
      if(!Object.keys(access).length) return alert('Choose at least one card.');
      save({...cfg,users:{...cfg.users,[who]:access}})}));
  };
  const add=box('Share with a person'), who=input('name@gmail.com'); add.append(who); editor(add,who,{});
  for(const [m,have] of Object.entries(cfg.users)){const d=box(m);editor(d,m,have);
    d.append(btn('Send link',()=>location.href='mailto:'+m+'?subject=My Trading OS&body='+encodeURIComponent('Sign in with '+m+': '+new URL('index.html',location.href))),
      btn('Remove all access',()=>{const users={...cfg.users};delete users[m];save({...cfg,users})}))}
  const nc=box('Add a new card'), name=input('Card name'), url=input('File name, e.g. notes.html');
  nc.append(name,url,btn('Add card',()=>{const n=name.value.trim(),f=url.value.trim();
    if(!n||!/^[\w -]+\.html$/.test(f)) return alert('Enter a name and an .html file name.');
    save({...cfg,cards:[...cfg.cards,{id:'c'+Date.now(),name:n,url:f}]})}));
  for(const c of cfg.cards){const row=el('p',c.name+' · '+c.url);row.append(btn('Remove',()=>save({...cfg,cards:cfg.cards.filter(x=>x.id!==c.id)})));nc.append(row)}
  students(box('Students (tools only, data stays with them)'),db);
  const own=box('Change owner email'), next=input('new-owner@gmail.com');
  own.append(next,btn('Make owner',()=>{const m=next.value.trim().toLowerCase();
    if(!valid(m)||m===cfg.owner) return;
    if(prompt('Type the new owner email again to confirm:')?.trim().toLowerCase()!==m) return alert('Emails did not match.');
    const users={...cfg.users,[cfg.owner]:{'*':'edit'}};delete users[m];save({...cfg,owner:m,users})}));
}

const WEEK=7*864e5;
async function grant(db,email){
  const key='_grant:'+email, old=JSON.parse(localStorage.getItem(key)||'null');
  if(old&&!old.locked&&Date.now()-old.seen<WEEK&&window===window.top) return old;   // the live watcher checks it
  try{const s=await F.getDocFromServer(F.doc(db,'grants',email));
    if(!s.exists()) return null;
    const g={...s.data(),seen:Date.now()}; localStorage.setItem(key,JSON.stringify(g)); report(db,email,g); return g}
  catch(e){ if(!old) return null; if(Date.now()-old.seen>WEEK) old.locked=true; return old}
}
function report(db,email,g){
  let id=localStorage.getItem('_device'); if(!id){id=Math.random().toString(36).slice(2,8);localStorage.setItem('_device',id)}
  F.setDoc(F.doc(db,'status',email+'~'+id),{email,device:id,locked:!!g.locked,ts:g.ts,at:Date.now()}).catch(()=>{});
}
function watch(db,email,first){
  let now=first;
  F.onSnapshot(F.doc(db,'grants',email),s=>{ if(!s.exists()||s.metadata.fromCache) return;
    const g={...s.data(),seen:Date.now()}; localStorage.setItem('_grant:'+email,JSON.stringify(g)); report(db,email,g);
    const changed=g.ts!==now.ts; now=g; if(changed) location.reload()});
  addEventListener('online',()=>location.reload());
  setInterval(()=>{const g=JSON.parse(localStorage.getItem('_grant:'+email));if(!g.locked&&Date.now()-g.seen>WEEK)location.reload()},36e5);
}
async function students(box,db){
  const who=el('input','','padding:8px;margin:6px;width:260px'); who.placeholder='student@gmail.com'; box.append(who);
  const ticks=BASE.map(c=>{const l=el('label',c.name+' ','margin:6px;display:inline-block'),i=el('input');i.type='checkbox';i.value=c.id;l.append(i);box.append(l);return i});
  const list=el('div'); 
  const set=async(m,cards,locked)=>{try{await F.setDoc(F.doc(db,'grants',m),{cards,locked,ts:Date.now()});await show()}catch(e){alert('Not saved: '+e.code)}};
  box.append(btn('Give access',()=>{const m=who.value.trim().toLowerCase(),cards=ticks.filter(t=>t.checked).map(t=>t.value);
    if(!m.includes('@')||!cards.length) return alert('Enter an email and tick at least one card.'); set(m,cards,false)}),list);
  async function show(){
    const [g,s]=await Promise.all([F.getDocs(F.collection(db,'grants')),F.getDocs(F.collection(db,'status'))]);
    const all=s.docs.map(d=>d.data()); list.textContent='';
    g.forEach(d=>{const x=d.data(),m=d.id,dev=all.filter(v=>v.email===m),done=dev.length&&dev.every(v=>v.ts===x.ts&&v.locked);
      const row=el('p',m+' · '+x.cards.join(', ')+' · '+(x.locked?(done?'✅ Locked':'❌ Lock pending'):'Active'));
      row.append(btn(x.locked?'Unlock':'Lock',()=>set(m,x.cards,!x.locked)),
        btn('Send link',()=>location.href='mailto:'+m+'?subject=My Trading OS&body='+encodeURIComponent('Sign in with '+m+': '+new URL('index.html',location.href))));
      list.append(row)});
  }
  show().catch(e=>list.textContent='Could not load: '+e.code);
}
function backup(){
  const d={};for(const k of Object.keys(localStorage)) if(local(k)||k.startsWith('_stu:'+globalThis.__student)) d[k]=localStorage.getItem(k);
  const l=el('a');l.href=URL.createObjectURL(new Blob([JSON.stringify(d)]));l.download='my-trading-data.json';l.click();
}
function restore(){
  const i=el('input');i.type='file';i.accept='.json';
  i.onchange=async()=>{try{const d=JSON.parse(await i.files[0].text());
    for(const [k,v] of Object.entries(d)) if(local(k)||k.startsWith('_stu:'+globalThis.__student)) localStorage.setItem(k,v);location.reload()}catch(e){alert('Could not restore this file.')}};
  i.click();
}
// Same Firestore calls for the pages; for students they read and write this device only.
export function store(real){
  const key=()=>'_stu:'+globalThis.__student, load=()=>JSON.parse(localStorage.getItem(key())||'{}'), subs=new Set();
  const put=db=>{try{localStorage.setItem(key(),JSON.stringify(db))}catch(e){alert('Device storage is full. Download a backup.');throw e}subs.forEach(f=>f())};
  const ref=(type,path)=>({local:true,type,path,id:path.split('/').pop()});
  const snap=(r,db)=>({id:r.id,ref:r,exists:()=>r.path in db,data:()=>db[r.path]&&structuredClone(db[r.path]),metadata:{fromCache:false,hasPendingWrites:false}});
  const read=r=>{const db=load();if(r.type==='doc')return snap(r,db);
    const docs=Object.keys(db).filter(p=>p.startsWith(r.path+'/')&&!p.slice(r.path.length+1).includes('/')).map(p=>snap(ref('doc',p),db));
    return {docs,size:docs.length,empty:!docs.length,forEach:f=>docs.forEach(f),docChanges:()=>docs.map(doc=>({type:'added',doc})),metadata:{fromCache:false,hasPendingWrites:false}}};
  const set=(r,v,o)=>{const db=load();db[r.path]=o?.merge?{...db[r.path],...v}:v;put(db)};
  const del=r=>{const db=load();delete db[r.path];put(db)};
  const path=(b,p)=>[b?.local?b.path:null,...p].filter(Boolean).join('/');
  const mine={
    collection:(b,...p)=>ref('col',path(b,p)),
    doc:(b,...p)=>ref('doc',path(b,p.length?p:[Date.now().toString(36)+Math.random().toString(36).slice(2,7)])),
    getDoc:async r=>read(r),getDocs:async r=>read(r),
    setDoc:async(r,v,o)=>set(r,v,o),updateDoc:async(r,v)=>set(r,v,{merge:true}),deleteDoc:async r=>del(r),
    addDoc:async(c,v)=>{const r=mine.doc(c);set(r,v);return r},
    writeBatch:()=>{const q=[];const b={set:(r,v,o)=>(q.push(()=>set(r,v,o)),b),update:(r,v)=>(q.push(()=>set(r,v,{merge:true})),b),delete:r=>(q.push(()=>del(r)),b),commit:async()=>q.forEach(f=>f())};return b},
    onSnapshot:(r,next)=>{const f=()=>(next.next||next)(read(r));subs.add(f);const other=e=>{if(e.key===key())f()};addEventListener('storage',other);queueMicrotask(f);return()=>{subs.delete(f);removeEventListener('storage',other)}},
    query:r=>r,orderBy:()=>null,serverTimestamp:()=>Date.now()
  };
  return Object.fromEntries(Object.keys(real).map(n=>[n,(...x)=>globalThis.__student&&mine[n]?mine[n](...x):real[n](...x)]));
}
