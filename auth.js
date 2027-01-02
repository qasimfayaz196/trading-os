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
  const cardFor=n=>/^challenge/.test(n)?'challenge':/^(cot|fx)/.test(n)?'fundamentals':n==='meta'&&!level('journal')?(level('fundamentals')?'fundamentals':'challenge'):'journal';
  globalThis.__local=n=>email!==cfg.owner&&level(cardFor(n))==='use';
  if(email!==cfg.owner) globalThis.__student=email;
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
  if(!student&&email!==cfg.owner){
    const now=JSON.stringify(me), again=()=>{localStorage.removeItem('_role:'+email);location.reload()};
    F.onSnapshot(ref,s=>{if(!s.metadata.fromCache&&s.exists()&&JSON.stringify(s.data().users[email])!==now) again()},e=>{if(e.code==='permission-denied') again()});
  }
  // Home page: show only the cards this person may open, plus cards added later.
  const grid=document.querySelector('.cards');
  if(grid){
    for(const c of cfg.cards){const a=el('a');a.className='hc';a.href=encodeURI(c.url);a.dataset.card=c.id;a.append(el('span','🧩'),el('b',c.name));grid.append(a)}
    const ids={journal:'#jl',fundamentals:'#goFx',whiteboard:'#goWb',challenge:'a[href^="Gold"]'};
    for(const c of [...BASE,...cfg.cards]){const node=grid.querySelector(ids[c.id]||'[data-card="'+c.id+'"]');if(node&&!level(c.id))node.style.display='none'}
  }
  if(!owner&&!student&&!Object.values(me).some(v=>v!=='view'))
    document.body.append(el('div','View only: changes will not be saved','position:fixed;left:8px;bottom:8px;z-index:9000;background:#c9a24b;color:#111;padding:6px 12px;font:13px system-ui'));
  if(email!==cfg.owner&&Object.values(me).includes('use')){const bar=el('div','','position:fixed;left:8px;bottom:8px;z-index:9000');bar.append(btn('⬇ Backup my data',backup),btn('⬆ Restore',restore));document.body.append(bar)}
  const open=btn('👤 Account',()=>panel(email,cfg,ref,async()=>{
    await flush();localStorage.removeItem('_synced:'+email);Object.keys(localStorage).filter(local).forEach(k=>{localStorage.removeItem(k);localStorage.removeItem('_c:'+k)});await out()}));
  open.style.cssText+=';position:fixed;right:8px;bottom:8px;z-index:9000';
  document.body.append(open);
  dispatchEvent(new Event('pageshow'));
}

// Copies browser-saved data (whiteboard, challenge settings) to Firestore and back.
async function sync(db,owner,level,email){
  const SIZE=250000, cardOf=k=>k.startsWith('goldChallenge')?'challenge':'whiteboard';
  const cards=['challenge','whiteboard'].filter(c=>owner?level(c):['view','edit'].includes(level(c)));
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
  const box=t=>{const d=el('div','','max-width:520px;margin:18px auto;padding:14px;border:1px solid #333;border-radius:10px');d.append(el('h3',t));p.append(d);return d};
  const input=hint=>{const i=el('input','','padding:8px;margin:6px;width:260px');i.placeholder=hint;return i};
  const valid=v=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
  const cards=[...BASE,...cfg.cards], nameOf=id=>cards.find(c=>c.id===id)?.name||(id==='*'?'All cards':id);
  const LEVELS=[['view','View only (sees my data)'],['use','Use (own data on their device)'],['edit','Edit my data']];
  const msg=el('p','','font-weight:bold;color:#4fae8e');
  // Puts a designed email on the clipboard and opens Gmail; paste it into the message and press Send.
  const gmail=async m=>{
    const link=new URL('index.html',location.href).href, esc=t=>String(t).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
    const words={view:'View only',use:'Use with your own data',edit:'View and edit'};
    const items=Object.entries(had[m]||{}).map(([id,v])=>[nameOf(id),words[v]||v]);
    const subject='You have been given access to My Trading OS';
    const text='Hello,\n\nYou have been given access to My Trading OS.\n\n'+items.map(([n,v])=>'• '+n+': '+v).join('\n')+'\n\nOpen: '+link+'\nSign in with Google using: '+m+'\n\nRegards,\nMy Trading OS';
    const html='<div style="max-width:520px;font-family:Arial,sans-serif;border:1px solid #ddd;border-radius:10px;overflow:hidden"><div style="background:#12141a;color:#c9a24b;padding:20px;font-size:22px;font-weight:bold">My Trading OS</div><div style="padding:22px;color:#222"><p>Hello,</p><p>You have been given access to <b>My Trading OS</b>.</p><table style="border-collapse:collapse;width:100%">'
      +items.map(([n,v])=>'<tr><td style="border:1px solid #ddd;padding:8px"><b>'+esc(n)+'</b></td><td style="border:1px solid #ddd;padding:8px">'+esc(v)+'</td></tr>').join('')
      +'</table><p style="margin:24px 0"><a href="'+link+'" style="background:#c9a24b;color:#111;padding:12px 22px;border-radius:6px;text-decoration:none;font-weight:bold">Open My Trading OS</a></p><p>Sign in with Google using <b>'+esc(m)+'</b>.</p><p>Regards,<br>My Trading OS</p></div></div>';
    let copied=true;
    const job=navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([text],{type:'text/plain'})})]).catch(()=>copied=false);
    await job;
    const win=open('https://mail.google.com/mail/?view=cm&fs=1&to='+encodeURIComponent(m)+'&su='+encodeURIComponent(subject)+(copied?'':'&body='+encodeURIComponent(text)),'_blank');
    msg.textContent=!win?'Allow pop-ups for this site, then press the button again.':copied?'Email copied. In Gmail, click the message area, press Ctrl+V, then Send.':'Check the draft in Gmail, then press Send.';
  };
  const persist=async next=>{await F.setDoc(ref,next);Object.assign(cfg,next);
    localStorage.setItem('_role:'+email,JSON.stringify({cfg,me:{'*':'use'}}))};
  const run=async job=>{msg.textContent='Saving…';try{await job();msg.textContent='Saved ✓';return true}catch(e){msg.textContent='Not saved: '+(e.code||e.message);return false}};
  const share=box('Give access'); p.insertBefore(msg,share);
  const step=el('div'); share.append(step);
  const clear=()=>step.textContent='';
  const had={};
  const one=(who='')=>{clear();const i=input('name@gmail.com');i.value=who;
    step.append(el('p','1. Email'),i,btn('Next',()=>{const m=i.value.trim().toLowerCase();if(!valid(m)||m===cfg.owner) return msg.textContent='Enter another person’s email.';msg.textContent='';two(m)}))};
  const two=m=>{clear();step.append(el('p','2. Which cards for '+m+'?'));
    const ticks=cards.map(c=>{const l=el('label','','display:block;margin:6px'),t=el('input');t.type='checkbox';t.value=c.id;t.checked=!!(had[m]?.[c.id]||had[m]?.['*']);l.append(t,' '+c.name);step.append(l);return t});
    step.append(btn('Back',()=>one(m)),btn('Next',()=>{const chosen=ticks.filter(t=>t.checked).map(t=>t.value);if(!chosen.length) return msg.textContent='Tick at least one card.';msg.textContent='';three(m,chosen)}))};
  const three=(m,chosen)=>{clear();step.append(el('p','3. What may '+m+' do?'));
    const picks=chosen.map(id=>{const row=el('p',nameOf(id)+'  '),sel=el('select','','padding:6px');
      for(const [v,t] of LEVELS){const o=el('option',t);o.value=v;sel.append(o)} row.append(sel);sel.value=had[m]?.[id]||had[m]?.['*']||'view';step.append(row);return [id,sel]});
    step.append(btn('Back',()=>two(m)),btn('Save',async()=>{
      const access=Object.fromEntries(picks.map(([id,sel])=>[id,sel.value])), users={...cfg.users};
      const ownOnly=Object.values(access).every(v=>v==='use');
      const ok=await run(async()=>{
        if(ownOnly){delete users[m];await F.setDoc(F.doc(db,'grants',m),{cards:chosen,locked:false,ts:Date.now()})}
        else{users[m]=access;await F.deleteDoc(F.doc(db,'grants',m))}
        await persist({...cfg,users})});
      if(ok){clear();step.append(el('p','Access saved. The email is not sent automatically.'),btn('Create email',()=>{had[m]=Object.fromEntries(picks.map(([id,sel])=>[id,sel.value]));gmail(m)}),btn('Add another',()=>one()));list()}
    }))};
  one();
  const people=box('People with access'), rows=el('div'); people.append(rows);
  async function list(){
    let g=[],st=[];
    try{const [a,b]=await Promise.all([F.getDocs(F.collection(db,'grants')),F.getDocs(F.collection(db,'status'))]);g=a.docs;st=b.docs.map(d=>d.data())}
    catch(e){msg.textContent='Could not load students: '+e.code}
    rows.textContent='';
    for(const k in had) delete had[k];
    for(const d of g) had[d.id]=Object.fromEntries(d.data().cards.map(c=>[c,'use']));
    Object.assign(had,cfg.users);
    const line=(m,text,...buttons)=>{const r=el('div','','margin:10px 0');r.append(el('p',m+' · '+text),btn('Change',()=>one(m)),btn('Gmail',()=>gmail(m)),...buttons);rows.append(r)};
    for(const [m,have] of Object.entries(cfg.users)) line(m,Object.entries(have).map(([k,v])=>nameOf(k)+': '+v).join(', '),
      btn('Remove',async()=>{const users={...cfg.users};delete users[m];if(await run(()=>persist({...cfg,users})))list()}));
    for(const d of g){const x=d.data(),m=d.id,dev=st.filter(v=>v.email===m),done=dev.length&&dev.every(v=>v.ts===x.ts&&v.locked);
      line(m,x.cards.map(nameOf).join(', ')+': use · '+(x.locked?(done?'✅ Locked':'❌ Lock pending'):'Active'),
        btn(x.locked?'Unlock':'Lock',async()=>{if(await run(()=>F.setDoc(F.doc(db,'grants',m),{cards:x.cards,locked:!x.locked,ts:Date.now()})))list()}))}
  }
  list();
  const nc=box('Add a new card'), name=input('Card name'), url=input('File name, e.g. notes.html');
  nc.append(name,url,btn('Add card',()=>{const n=name.value.trim(),f=url.value.trim();
    if(!n||!/^[\w -]+\.html$/.test(f)) return msg.textContent='Enter a name and an .html file name.';
    run(()=>persist({...cfg,cards:[...cfg.cards,{id:'c'+Date.now(),name:n,url:f}]}))}));
  const own=box('Change owner email'), next=input('new-owner@gmail.com');
  own.append(next,btn('Make owner',()=>{const m=next.value.trim().toLowerCase();
    if(!valid(m)||m===cfg.owner) return;
    if(prompt('Type the new owner email again to confirm:')?.trim().toLowerCase()!==m) return;
    const users={...cfg.users,[cfg.owner]:{'*':'edit'}};delete users[m];run(()=>persist({...cfg,owner:m,users}))}));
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
  F.onSnapshot(F.doc(db,'grants',email),s=>{ if(s.metadata.fromCache) return;
    if(!s.exists()){localStorage.removeItem('_grant:'+email);location.reload();return}
    const g={...s.data(),seen:Date.now()}; localStorage.setItem('_grant:'+email,JSON.stringify(g)); report(db,email,g);
    const changed=g.ts!==now.ts; now=g; if(changed) location.reload()});
  addEventListener('online',()=>location.reload());
  setInterval(()=>{const g=JSON.parse(localStorage.getItem('_grant:'+email));if(!g.locked&&Date.now()-g.seen>WEEK)location.reload()},36e5);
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
  const here=(b,p)=>b?.local||(b?.type==='firestore'&&p.length&&globalThis.__local?.(p[0]));
  return Object.fromEntries(Object.keys(real).map(n=>[n,(...x)=>{
    if(n==='collection'||n==='doc') return (here(x[0],x.slice(1))?mine:real)[n](...x);
    if(n==='writeBatch'){let a,b;const L=()=>a??=mine.writeBatch(),R=()=>b??=real.writeBatch(...x);
      const pick=op=>(r,...v)=>{(r.local?L():R())[op](r,...v)};
      return {set:pick('set'),update:pick('update'),delete:pick('delete'),commit:async()=>{await a?.commit();await b?.commit()}}}
    return (x[0]?.local?mine:real)[n](...x)}]));
}
