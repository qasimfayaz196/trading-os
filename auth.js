const V='https://www.gstatic.com/firebasejs/12.18.0/firebase-';
const A=await import(V+'auth.js'), F=await import(V+'firestore.js');
const OWNER='qasimfayaz196@gmail.com';
const top_=window===window.top;
const local=k=>!/^(_|firebase)|theme|font/i.test(k);
const el=(tag,text,css)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(css)e.style.cssText=css;return e};
const btn=(text,fn)=>{const b=el('button',text,'margin:6px;padding:8px 16px;cursor:pointer;border-radius:8px;border:1px solid #c9a24b;background:#1d212b;color:#eee;font:14px system-ui');b.onclick=fn;return b};
const screen=()=>{const d=el('div','','position:fixed;inset:0;z-index:99999;background:#12141a;color:#eee;overflow:auto;padding:40px 16px;text-align:center;font:15px system-ui');document.body.append(d);return d};

export async function requireUser(app){
  const auth=A.getAuth(app), db=F.getFirestore(app);
  await auth.authStateReady();
  const gate=screen(); gate.append(el('h2','My Trading OS'));
  const u=auth.currentUser;
  if(!u){
    const note=el('p','Sign in to continue.');
    gate.append(note,btn('Sign in with Google',()=>A.signInWithPopup(auth,new A.GoogleAuthProvider())
      .then(()=>location.reload()).catch(e=>note.textContent='Sign in failed: '+e.code)));
    return new Promise(()=>{});
  }
  const email=u.email.toLowerCase(), ref=F.doc(db,'access','config');
  const out=async()=>{await A.signOut(auth);location.reload()};
  let cfg,role;
  try{
    const s=await F.getDoc(ref);
    cfg=s.exists()?s.data():{owner:OWNER,users:{}};
    role=email===cfg.owner?'owner':cfg.users[email];
    if(!s.exists()&&role==='owner') await F.setDoc(ref,cfg);
  }catch(e){}
  if(!role){gate.append(el('p',email+' has no access. Ask the owner, or check your internet.'),btn('Use another account',out));return new Promise(()=>{})}
  let flush=async()=>{};
  if(top_&&role!=='journal'){
    try{flush=await sync(db)}
    catch(e){gate.append(el('p','Could not load your saved data: '+(e.code||e.message)),btn('Try again',()=>location.reload()));return new Promise(()=>{})}
  }
  gate.remove();
  if(top_){
    const open=btn('👤 Account',()=>panel(email,role,cfg,ref,db,async()=>{await flush();if(role!=='journal')Object.keys(localStorage).filter(local).forEach(k=>{localStorage.removeItem(k);localStorage.removeItem('_s:'+k)});await out()}));
    open.style.cssText+=';position:fixed;right:8px;bottom:8px;z-index:9000';
    document.body.append(open);
    dispatchEvent(new Event('pageshow'));
  }
}

// Copies this browser's saved data (whiteboard, challenge settings) to Firestore and back.
async function sync(db){
  const col=F.collection(db,'sync'), SIZE=250000;
  const push=async k=>{const v=localStorage.getItem(k), id=encodeURIComponent(k), n=Math.ceil(v.length/SIZE)||1;
    const batch=F.writeBatch(db);
    for(let i=0;i<n;i++) batch.set(F.doc(col,id+'~'+i),{k,i,n,part:v.slice(i*SIZE,(i+1)*SIZE)});
    await batch.commit(); localStorage.setItem('_s:'+k,hash(v))};
  const remote={};
  (await F.getDocs(col)).forEach(d=>{const x=d.data();(remote[x.k]??=[])[x.i]=x});
  for(const k in remote){
    const p=remote[k], v=p.slice(0,p[0].n).map(x=>x.part).join(''), mine=localStorage.getItem(k), last=localStorage.getItem('_s:'+k);
    if(mine===v){localStorage.setItem('_s:'+k,hash(v));continue}
    if(mine!==null&&hash(v)===last) continue;          // only this device changed it: upload below
    if(mine!==null&&hash(mine)!==last) try{localStorage.setItem('_bak:'+k,mine)}catch(e){}
    localStorage.setItem(k,v); localStorage.setItem('_s:'+k,hash(v));
  }
  let busy=false;
  const flush=async()=>{if(busy)return;busy=true;
    try{for(const k of Object.keys(localStorage).filter(local)) if(hash(localStorage.getItem(k))!==localStorage.getItem('_s:'+k)) await push(k)}
    catch(e){console.error('Sync failed',e)}finally{busy=false}};
  await flush(); setInterval(flush,4000);
  return flush;
}
function hash(s){let h=5381;for(let i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return s.length+':'+h}

function panel(email,role,cfg,ref,db,signOut){
  const p=screen(); p.append(el('h2','Account'),el('p',email+' ('+role+')'),btn('Close',()=>p.remove()),btn('Sign out',signOut));
  if(role!=='owner') return;
  const save=async next=>{try{await F.setDoc(ref,next);Object.assign(cfg,next);p.remove();panel(email,email===next.owner?'owner':next.users[email],cfg,ref,db,signOut)}catch(e){alert('Not saved: '+e.code)}};
  const input=()=>{const i=el('input','','padding:8px;margin:6px;width:260px');i.type='email';i.placeholder='name@gmail.com';return i};
  const valid=v=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
  p.append(el('h3','Manage access'));
  for(const [m,r] of Object.entries(cfg.users)){const row=el('p',m+' · '+r);row.append(btn('Remove',()=>{const users={...cfg.users};delete users[m];save({...cfg,users})}));p.append(row)}
  const add=input(), sel=el('select','','padding:8px');
  for(const [v,t] of [['journal','Journal only'],['full','Full access']]){const o=el('option',t);o.value=v;sel.append(o)}
  p.append(add,sel,btn('Add',()=>{const m=add.value.trim().toLowerCase();if(valid(m)&&m!==cfg.owner)save({...cfg,users:{...cfg.users,[m]:sel.value}})}));
  p.append(el('h3','Change owner email'));
  const next=input();
  p.append(next,btn('Make owner',()=>{const m=next.value.trim().toLowerCase();
    if(!valid(m)||m===cfg.owner) return;
    if(prompt('Type the new owner email again to confirm:')?.trim().toLowerCase()!==m) return alert('Emails did not match.');
    const users={...cfg.users,[cfg.owner]:'full'};delete users[m];save({owner:m,users})}));
}
