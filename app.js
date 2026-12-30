// JARVIS sur l'iPhone. Les clés sont créées ici et sur le Mac, jamais envoyées ; le navigateur refuse de les laisser ressortir. Aucune information du Mac n'est écrite sur le téléphone.
'use strict';
const RELAIS='https://telecommande-relais.antenne-7k2m9q.workers.dev',AL='0123456789ABCDEFGHJKMNPQRSTVWXYZ',T8=s=>new TextEncoder().encode(s),S=crypto.subtle,$=i=>document.getElementById(i);
const b64=b=>{let s='';for(const x of new Uint8Array(b))s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'')},
de64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),
colle=(...L)=>{const r=new Uint8Array(L.reduce((n,x)=>n+x.length,0));let p=0;for(const x of L){r.set(x,p);p+=x.length}return r},
attends=ms=>new Promise(r=>setTimeout(r,ms));
function el(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e}
function bt(x,f,c){const b=el('button',c,x);b.type='button';b.onclick=async()=>{b.disabled=true;try{await f()}finally{b.disabled=false}};return b}
let mot;function dis(x){const a=$('avis');a.textContent=x;a.hidden=false;clearTimeout(mot);mot=setTimeout(()=>a.hidden=true,6000)}

// ── le coffre du téléphone : des clés que même cette page ne peut pas relire
const base=()=>new Promise((o,n)=>{const r=indexedDB.open('jarvis',1);r.onupgradeneeded=()=>r.result.createObjectStore('c');r.onsuccess=()=>o(r.result);r.onerror=()=>n(r.error)});
async function coffre(mode,f){const d=await base();try{return await new Promise((o,n)=>{const t=d.transaction('c',mode),r=f(t.objectStore('c'));t.oncomplete=()=>o(r&&r.result);t.onerror=()=>n(t.error)})}finally{d.close()}}
const lit=k=>coffre('readonly',s=>s.get(k)),garde=(k,v)=>coffre('readwrite',s=>s.put(v,k)),oublie=()=>coffre('readwrite',s=>s.clear());

// ── messages chiffrés (voir telephone.swift, struct Voie)
async function voie(maitre,sel,nom){const k=await S.importKey('raw',maitre,'HKDF',false,['deriveBits','deriveKey']),p=i=>({name:'HKDF',hash:'SHA-256',salt:sel,info:T8(i+'-'+nom)});
  return{sujet:b64(await S.deriveBits(p('sujet'),k,128)),cle:await S.deriveKey(p('cle'),k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}}
const passe=async(d,f)=>new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(f)).arrayBuffer());
async function ferme(v,o){const z=await passe(T8(JSON.stringify(o)),new CompressionStream('deflate-raw')),p=new Uint8Array(Math.ceil((z.length+2)/256)*256);if(p.length>2816)throw Error('Ton message est trop long.');
  p[0]=z.length>>8;p[1]=z.length&255;p.set(z,2);const iv=crypto.getRandomValues(new Uint8Array(12));return b64(colle(iv,new Uint8Array(await S.encrypt({name:'AES-GCM',iv,additionalData:T8('jarvis1|'+v.sujet)},v.cle,p))))}
async function ouvre(v,s){try{const d=de64(s),p=new Uint8Array(await S.decrypt({name:'AES-GCM',iv:d.slice(0,12),additionalData:T8('jarvis1|'+v.sujet)},v.cle,d.slice(12)));
  return JSON.parse(new TextDecoder().decode(await passe(p.slice(2,2+(p[0]<<8|p[1])),new DecompressionStream('deflate-raw'))))}catch{return null}}
async function poste(v,o){let r;const m=await ferme(v,o);try{r=await fetch(`${RELAIS}/${v.sujet}`,{method:'POST',body:m,credentials:'omit',referrerPolicy:'no-referrer'})}catch{throw Error('Le relais ne répond pas. Vérifie internet, puis réessaie.')}if(!r.ok)throw Error(r.status===429?'Trop de messages d’un coup. Réessaie dans une minute.':'Le relais a refusé le message ('+r.status+').')}
// connexion permanente : un signe de vie toutes les 25 s ; perdue, on la rouvre, de moins en moins vite
function ecoute(v,f,pret){let e=null,fini=false,mt,bat,d=2000;const ouvrir=()=>{const w=e=new WebSocket(RELAIS.replace('http','ws')+'/'+v.sujet);let vivant=true;
  const perdu=()=>{if(fini||w!==e)return;e=null;clearInterval(bat);w.close();clearTimeout(mt);mt=setTimeout(ouvrir,d);d=Math.min(d*2,60000)};
  w.onopen=()=>{if(w!==e)return;d=2000;bat=setInterval(()=>{if(!vivant)return perdu();vivant=false;w.send('ping')},25000);pret&&pret()};w.onclose=w.onerror=perdu;
  w.onmessage=async m=>{vivant=true;if(m.data==='pong'||fini||w!==e)return;const o=await ouvre(v,m.data);if(o&&!fini)f(o)}};
  ouvrir();return{close(){fini=true;clearTimeout(mt);clearInterval(bat);e?.close()}}}

// ── état et ordres
let K=null,E=null,flux=null,vuT=0,dernier=0,attente=new Map,fermeCode=null,brouillon='',choix={};
function lien(){const oui=Date.now()-dernier<150000;$('lien').textContent=!K?'':oui?'Mac relié':E?'Mac injoignable':'En attente';$('lien').className=oui?'oui':'';$('lien').hidden=!K}
function rend(id,o){const a=attente.get(id);if(a){attente.delete(id);a(o)}}
// une réponse n'est acceptée qu'une fois, pour un ordre en attente ; un état doit être plus récent que le précédent
function recu(o){if(o.k==='rep'&&o.heure&&attente.has(o.id)){dernier=Date.now();lien();return rend(o.id,o)}if(!(Math.abs(Date.now()-o.t)<120000))return;if(o.k==='rep'){dernier=Date.now();lien();rend(o.id,o)}else if(o.k==='etat'&&o.t>vuT){vuT=o.t;dernier=Date.now();E=o;lien();peint();if(o.pour)rend(o.pour,{ok:true})}}
let suite=Promise.resolve(),dernT=0;
function ordre(o,plus={}){return suite=suite.catch(()=>{}).then(()=>envoie(o,plus))}
async function envoie(o,plus){const id=b64(crypto.getRandomValues(new Uint8Array(16))),t=dernT=Math.max(Date.now(),dernT+1);let r;const p=new Promise(f=>{r=f});attente.set(id,r);
  try{for(let i=0;i<3;i++){await poste(K.monte,{...plus,k:'ordre',id,o,t});let x=await Promise.race([p,attends(i?9000:6000)]);
      if(x&&x.attente){const q=new Promise(f=>attente.set(id,f));x=await Promise.race([q,attends(15000)])||{ok:false,erreur:'Le Mac a reçu l’ordre mais n’a pas encore fini.'}}if(x)return x}
    return{ok:false,muet:true,erreur:'Ton Mac ne répond pas. Il est peut-être éteint, en veille ou sans internet.'}}
  catch(e){return{ok:false,erreur:navigator.onLine===false?'Ton téléphone n’a pas internet.':e.message||'Envoi impossible.'}}finally{attente.delete(id)}}
async function rafraichis(){const r=await ordre('etat');if(r.heure)dis(r.erreur);if(r.muet){dernier=0;lien();if(!E)peint()}return r}
/** Ordre délicat : le code personnel est vérifié par le Mac et vaut dix minutes ; le téléphone essaie sans, et ne le demande que si le Mac le réclame. Il ne le garde jamais. */
let enCours=false,arret=0;
async function delicat(...a){if(enCours){dis('Un ordre est déjà en route.');return null}enCours=true;try{return await demandeEtEnvoie(...a)}finally{enCours=false}}
async function demandeEtEnvoie(o,plus,titre,detail){let erreur='';const x=await ordre(o,plus);if(x.ok)return x;if(!x.code){dis(x.erreur||'Refusé par le Mac.');return x}for(;;){const c=await demandeCode(titre,detail,erreur);if(!c)return null;
    const r=await ordre(o,{...plus,code:c});if(r.ok)return r;if(!r.code){dis(r.erreur||'Refusé par le Mac.');return r}erreur=r.erreur}}
function demandeCode(titre,detail,erreur){return new Promise(f=>{const v=$('voile'),s=el('section'),i=el('input'),fin=x=>{fermeCode=null;i.value='';v.hidden=true;v.replaceChildren();f(x)};fermeCode?.('');fermeCode=fin;i.id='code';i.type='text';i.inputMode='numeric';i.maxLength=6;i.autocomplete='off';i.setAttribute('aria-label','Ton code à 6 chiffres');
  const ok=bt('Confirmer',()=>fin(i.value),'fort');ok.disabled=true;i.oninput=()=>{i.value=i.value.replace(/\D/g,'');ok.disabled=i.value.length!==6};
  s.append(el('h3','',titre));if(detail)s.append(el('p','gris',detail));if(erreur)s.append(el('p','err',erreur));s.append(el('p','','Ton code à 6 chiffres (valable 10 minutes)'),i);const r=el('div','rang');r.append(bt('Annuler',()=>fin('')),ok);s.append(r);v.replaceChildren(s);v.hidden=false;i.focus()})}
async function simple(o,plus,bien){const r=await ordre(o,plus);dis(r.ok?bien:r.erreur||'Refusé par le Mac.')}

// ── l'écran
const quand=t=>{const d=new Date(t*1000),j=new Date;j.setHours(0,0,0,0);const n=Math.floor((d-j)/864e5),h=d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});return(n===0?'aujourd’hui':n===1?'demain':n===-1?'hier':d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}))+' à '+h};
function carte(t,c){const s=el('section',c);if(t)s.append(el('h2','',t));return s}
function ligne(a,b){const l=el('div','ligne');l.append(el('span','',a),el('b','',b));return l}
// une carte qui vient d'apparaître ou de changer de place ne s'accepte pas dans la seconde : un double appui ne doit pas accepter la suivante
let places=new Map;function posee(L){const n=new Map;L.forEach((a,i)=>{const v=places.get(a.id);n.set(a.id,v&&v.i===i?v:{i,t:Date.now()})});places=n}
const lue=a=>Date.now()-(places.get(a.id)?.t??Date.now())>1200||(dis('Nouvelle demande : lis-la avant d’accepter.'),false);
function accord(a){const s=carte(a.de+(a.genre==='question'?' te pose une question':' attend ton accord'),'alerte');
  if(a.genre==='question'){const R=choix[a.id]??={};let n=0;for(const q of a.questions){s.append(el('h3','',q.q));const r=el('div','rang');for(const[o,d]of q.o){if(d)s.append(el('p','gris',o+' : '+d));const b=bt(o,()=>{const L=R[q.q]||[];R[q.q]=q.m?(L.includes(o)?L.filter(x=>x!==o):[...L,o]):[o];peint()},(R[q.q]||[]).includes(o)?'fort':'');b.setAttribute('aria-pressed',b.className==='fort');r.append(b)}s.append(r);if(R[q.q]?.length)n++}
    const r=el('div','rang'),ok=bt('Envoyer ma réponse',async()=>{if((await delicat('repondre',{cible:a.id,reponses:R},'Envoyer ta réponse ?',''))?.ok){delete choix[a.id];dis('Réponse envoyée.')}},'fort');ok.disabled=n<a.questions.length||a.coupe;r.append(ok);s.append(r);if(a.coupe)s.append(el('p','gris','Cette question ne peut pas être montrée en entier ici : réponds sur le Mac.'));return s}
  s.append(el('h3','',a.titre));if(a.but)s.append(el('p','',a.but));if(a.detail)s.append(el('pre','',a.detail));if(a.coupe)s.append(el('p','err','Cette demande ne peut pas être montrée en entier ici. Tu peux refuser ici ; pour accepter, regarde sur le Mac.'));
  const r=el('div','rang');r.append(bt('Refuser',()=>simple('refuser',{cible:a.id},'Refusé.'),'non'));if(!a.coupe)r.append(bt('Accepter',async()=>{if(lue(a)&&(await delicat('accepter',{cible:a.id},'Accepter ?',a.titre))?.ok)dis('Accepté.')},'fort'));s.append(r);return s}
function peint(){if(!K)return;const m=$('m'),a=document.activeElement,pos=a&&a.id==='ecris'?[a.selectionStart,a.selectionEnd]:null,L=[];lien();
  if(!E){const s=carte();s.append(el('h3','',dernier?'Je lis l’état du Mac…':'Je cherche ton Mac…'),el('p','gris','Il doit être allumé, réveillé, avec JARVIS ouvert.'));const r=el('div','rang');r.append(bt('Réessayer',rafraichis));s.append(r);m.replaceChildren(s,pied());return}
  if(E.bloque==='page'){const s=carte('Télécommande bloquée','alerte');s.append(el('p','','Cette page n’est plus celle que ton Mac connaît. Par sécurité, il ne lui montre plus rien. Regarde les réglages de JARVIS, sur le Mac.'));m.replaceChildren(s,pied());return}
  if(E.bloque){const s=carte('Ordres bloqués','alerte');s.append(el('p','','Débloque-les dans les réglages de JARVIS, sur le Mac.'));L.push(s)}
  posee(E.accords||[]);for(const x of E.accords||[])L.push(accord(x));if(E.reste)L.push(Object.assign(carte(),{textContent:`Et ${E.reste} autre${E.reste>1?'s':''} demande${E.reste>1?'s':''} après.`}));
  if(!E.avis&&'Notification'in window&&'PushManager'in window&&Notification.permission!=='denied'){const s=carte('Notifications');s.append(el('p','','JARVIS peut te prévenir ici quand il attend ton accord ou qu’un travail est fini.'));const r=el('div','rang');r.append(bt('Activer les notifications',abonne,'fort'));s.append(r);L.push(s)}
  if(E.soucis?.length){const s=carte('À faire','alerte');for(const x of E.soucis)s.append(el('p','',x));L.push(s)}
  if(E.prod?.on){const p=E.prod,s=carte('Production'),r=el('div','rang');s.append(el('h3','',p.pause?'En pause':'Au travail'),el('p','gris',p.texte));
    r.append(p.pause?bt('Reprendre',()=>simple('reprendre',{},'La production reprend.'),'fort'):bt('Mettre en pause',()=>simple('pause',{},'Pause demandée.')),bt(Date.now()<arret?'Toucher encore pour arrêter':'Arrêter',async()=>{if(Date.now()>arret){arret=Date.now()+5000;setTimeout(peint,5100);return peint()}arret=0;if((await delicat('arreter',{},'Arrêter la production ?','L’épisode en cours sera repris au prochain passage.'))?.ok)dis('Production arrêtée.')},'non'));s.append(r);L.push(s)}
  {const s=carte('Claude');for(const x of E.fil||[])s.append(el('div','dit'+(x.g==='toi'?' toi':''),x.x));if((E.fil||[]).some(x=>x.coupe))s.append(el('p','gris','Réponse raccourcie : la suite est sur le Mac.'));if(!E.fil?.length)s.append(el('p','gris','Écris-lui comme sur le Mac : il travaille dans tes projets et te demande ton accord ici.'));
    if(E.claude){const r=el('div','rang');s.append(el('p','gris',E.claude+'…'));r.append(bt('Arrêter Claude',()=>simple('arreterClaude',{},'Claude s’arrête.'),'non'));s.append(r)}
    const i=el('textarea'),b=bt('Envoyer',async()=>{const x=brouillon.trim();if(!x)return;if((await delicat('ecrire',{texte:x},'Envoyer à Claude ?',''))?.ok){if(brouillon.trim()===x)brouillon='';dis('Envoyé à Claude.');peint()}},'fort'),r=el('div','rang');i.id='ecris';i.placeholder='Écris à Claude';i.maxLength=2000;i.setAttribute('aria-label','Ton message pour Claude');i.value=brouillon;i.style.marginTop='12px';i.oninput=()=>brouillon=i.value;r.append(b);s.append(i,r);L.push(s)}
  if(E.forfait?.length){const s=carte('Ton forfait');for(const f of E.forfait){s.append(ligne(f.nom,Math.round(f.part*100)+' %'));const b=el('div','barre'),i=el('i');i.style.width=Math.min(100,f.part*100)+'%';b.append(i);s.append(b);if(f.retour)s.append(el('p','gris','Remis à zéro '+quand(f.retour)))}L.push(s)}
  const y=scrollY;m.replaceChildren(...L,pied());scrollTo(0,y);if(pos){const i=$('ecris');i.focus();i.setSelectionRange(...pos)}}
function pied(){const p=el('p','gris',E?'État du '+new Date(E.t).toLocaleString('fr-FR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}):''),d=el('div'),r=el('div','rang');
  if(E?.avis)r.append(bt('Essayer une notification',()=>simple('essai',{},'Envoyée.')));let sur=false;const o=bt('Oublier ce Mac',async()=>{if(!sur){sur=true;o.textContent='Toucher encore pour confirmer';return}flux?.close();try{await(await navigator.serviceWorker.ready).pushManager.getSubscription().then(s=>s?.unsubscribe())}catch{}await oublie();location.reload()},'non');r.append(o);d.append(p,r);return d}
async function abonne(){try{if(await Notification.requestPermission()!=='granted')return dis('Notifications refusées. Tu peux les autoriser dans Réglages, Notifications, JARVIS.');
    const w=await navigator.serviceWorker.ready;let s=await w.pushManager.getSubscription();if(s)await s.unsubscribe();s=await w.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:de64(K.signature)});
    const r=await ordre('abonner',{adresse:s.endpoint,cle:b64(s.getKey('p256dh')),secret:b64(s.getKey('auth'))});if(!r.ok)return dis(r.erreur);dis('Notifications activées.');await simple('essai',{},'Une notification d’essai arrive.');await rafraichis()}catch(e){dis('Activation impossible : '+e.message)}}

// ── association
async function graine(t){t=t.toUpperCase().replace(/[\s-]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1');if(!/^[0-9A-HJKMNP-TV-Z]{30}$/.test(t))return null;let v=0,b=0;const r=[];for(const c of t.slice(0,26)){v=v<<5|AL.indexOf(c);b+=5;if(b>=8){b-=8;r.push(v>>b&255);v&=(1<<b)-1}}
  const s=new Uint8Array(r.slice(0,16)),h=new Uint8Array(await S.digest('SHA-256',s)),n=h[0]*65536+h[1]*256+h[2];return[0,1,2,3].map(i=>AL[n>>19-5*i&31]).join('')===t.slice(26)?s:null}
let camera=null;function coupeCamera(){camera?.getTracks().forEach(t=>t.stop());camera=null}
function accueil(erreur){coupeCamera();const s=carte();s.append(el('h3','','Relier ce téléphone à ton Mac'),el('p','','Sur le Mac, ouvre JARVIS, touche l’engrenage, puis « JARVIS sur mon iPhone ». Choisis ton code à 6 chiffres et touche « Relier mon iPhone » : le code à scanner apparaît.'));if(erreur)s.append(el('p','err',erreur));
  const r=el('div','rang');r.append(bt('Scanner le code',scanne,'fort'),bt('Le taper',tape));s.append(r);$('m').replaceChildren(s);lien()}
function tape(){coupeCamera();const s=carte(),i=el('input');i.id='saisie';i.autocomplete='off';i.autocapitalize='characters';i.spellcheck=false;i.setAttribute('autocorrect','off');i.setAttribute('aria-label','Code affiché sur le Mac');const r=el('div','rang');
  r.append(bt('Retour',()=>accueil()),bt('Relier',async()=>{const g=await graine(i.value);if(!g)return dis('Ce code n’est pas bon. Vérifie chaque signe.');await associe(g)},'fort'));s.append(el('h3','','Tape le code affiché sur le Mac'),el('p','gris','30 signes. Les espaces ne comptent pas.'),i,r);$('m').replaceChildren(s);i.focus()}
async function scanne(){const s=carte(),v=el('video'),r=el('div','rang');v.playsInline=true;v.muted=true;v.setAttribute('playsinline','');r.append(bt('Retour',()=>accueil()),bt('Le taper',tape));s.append(el('h3','','Vise le code affiché sur le Mac'),v,el('p','gris','C’est celui qui apparaît après « Relier mon iPhone ». Celui de l’étape 1 sert seulement à installer l’application.'),r);
  try{camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1280},height:{ideal:720}},audio:false})}catch{return accueil('La caméra n’est pas autorisée. Tu peux taper le code à la place.')}
  $('m').replaceChildren(s);v.srcObject=camera;await v.play().catch(()=>{});const c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true}),moi=camera;let trouve='';
  const forme=t=>/^[0-9A-HJKMNP-TV-Z]{30}$/.test(t)&&(trouve=t);
  (async()=>{while(camera===moi){if(v.videoWidth){const q=Math.min(v.videoWidth,v.videoHeight);c.width=c.height=Math.min(q,560);x.drawImage(v,(v.videoWidth-q)/2,(v.videoHeight-q)/2,q,q,0,0,c.width,c.height);trouve='';lisQR(x.getImageData(0,0,c.width,c.height).data,c.width,c.height,forme);const g=trouve&&await graine(trouve);if(g&&camera===moi){coupeCamera();return associe(g)}}await attends(120)}})()}
async function associe(g){const s=carte();s.append(el('h3','','Je parle à ton Mac…'));$('m').replaceChildren(s);let e;
  try{const sel=T8('JARVIS-association-1'),[monte,descend]=await Promise.all([voie(g,sel,'monte'),voie(g,sel,'descend')]),moi=await S.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveBits']),pub=new Uint8Array(await S.exportKey('raw',moi.publicKey));
    let rep;const p=new Promise(f=>rep=f);await new Promise((f,n)=>{e=ecoute(descend,o=>o.k==='cle'&&rep(o),f);setTimeout(()=>n(Error('Le relais ne répond pas.')),15000)});let o;for(let i=0;i<3&&!o;i++){await poste(monte,{k:'associe',cle:b64(pub)});o=await Promise.race([p,attends(6000)])}
    if(!o)throw Error('Ton Mac n’a pas répondu. Vérifie que le code est encore affiché.');
    const autre=de64(o.cle),x=await S.deriveBits({name:'ECDH',public:await S.importKey('raw',autre,{name:'ECDH',namedCurve:'P-256'},false,[])},moi.privateKey,256),hk=await S.importKey('raw',x,'HKDF',false,['deriveBits']),
    maitre=await S.deriveBits({name:'HKDF',hash:'SHA-256',salt:g,info:colle(T8('JARVIS-cles-1'),pub,autre)},hk,256),n=new DataView(await S.deriveBits({name:'HKDF',hash:'SHA-256',salt:new Uint8Array(),info:T8('numero')},await S.importKey('raw',maitre,'HKDF',false,['deriveBits']),32)).getUint32(0)%1000000,
    k={monte:await voie(maitre,new Uint8Array(),'monte'),descend:await voie(maitre,new Uint8Array(),'descend'),signature:o.signature};
    const f=carte();f.append(el('h3','','Compare ce numéro avec celui du Mac'),el('div','num',String(n).padStart(6,'0')),el('p','','S’il est identique, valide sur le Mac. Sinon, annule.'));const r=el('div','rang');r.append(bt('Annuler',async()=>{flux?.close();K=null;await oublie();accueil()}),bt('C’est validé',rafraichis,'fort'));f.append(r);$('m').replaceChildren(f);
    await garde('k',k);navigator.storage?.persist?.();K=k;branche(true)}catch(x){accueil(x.message||'Association impossible.')}finally{e?.close()}}
function branche(calme){flux?.close();flux=ecoute(K.descend,recu,()=>calme||rafraichis());lien()}

// ── vie de l'application
document.addEventListener('visibilitychange',()=>{if(!K)return;if(document.hidden){fermeCode?.('');flux?.close();flux=null}else if(!flux)branche()});
setInterval(()=>{lien();if(K&&E&&!document.hidden)rafraichis()},110000);
(async()=>{if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
  const seul=navigator.standalone||matchMedia('(display-mode: standalone)').matches;K=await lit('k').catch(()=>null)||null;
  if(!K&&!seul){const s=carte();s.append(el('h3','','Installe JARVIS sur ton iPhone'));const o=el('ol');for(const x of['Ouvre cette page dans Safari.','Touche le bouton Partager.','Choisis « Sur l’écran d’accueil », puis « Ajouter ».','Ouvre JARVIS depuis ton écran d’accueil.'])o.append(el('li','',x));s.append(o);$('m').replaceChildren(s);lien();return}
  if(!K)return accueil();peint();branche()})();
