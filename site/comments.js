/* Shared discussion for feed detail and permanent article pages. */
import {COSMETIC_REWARDS,OBJECTIVE_MEDALS,passState} from '/account/site-progression.js?v=9';
import {effectMarkup} from '/account/pass-effects.js?v=5';
import {insigniaArt,illustratedIconLevels,atlasIconLevels} from '/account/pass-insignia.js?v=4';
const selector='[data-mif-comments]',drafts=new Map(),mounted=new WeakMap(),live=new Set();
let client=null,session=null,sessionReady=false,authEpoch=0,sessionGeneration=0,subscription=null;
const currentSession=(uid,generation)=>session?.id===uid&&sessionGeneration===generation;
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
const validId=id=>/^[A-Za-z0-9-]{1,80}$/.test(id||'');
const avatarKey=k=>/^(tva|arc|web|cosmic|gamma|mystic|tiktok|pass-(10|20|30|50|53|70|78|90|100))$/.test(k||'')?k:'tva';
const avatarUrl=k=>'/account/avatars/'+(avatarKey(k)==='tiktok'?'tiktok-community':avatarKey(k))+'.webp'+(k==='pass-10'?'?v=2':'');
function button(text,cls='mif-comment-button'){const b=el('button',cls,text);b.type='button';return b;}
function accountLink(text){const a=el('a','mif-comment-link',text);a.href='/account/?test=1';return a;}
function errorMessage(error){const m=String(error?.message||'');if(m.includes('COMMENT_MODERATION'))return 'Commento non pubblicato: evita insulti, parolacce, bestemmie, minacce e discriminazioni. Modifica il testo e riprova.';if(m.includes('PROFILE_REQUIRED'))return 'Imposta prima il tuo nome utente nel profilo.';if(m.includes('EMAIL_REQUIRED'))return 'Conferma la tua email prima di commentare.';if(m.includes('RATE_LIMIT'))return 'Hai raggiunto il limite di pubblicazione. Riprova più tardi.';if(m.includes('DUPLICATE_COMMENT'))return 'Hai già pubblicato questo commento.';return 'Operazione non riuscita. Riprova.';}
function mount(root){
 const id=root.dataset.mifComments;if(!validId(id)||mounted.has(root))return;
 root.classList.add('mif-news-comments');root.setAttribute('aria-label','Commenti della community');
 const h=el('h2','mif-comments-title','Commenti della community'),intro=el('p','mif-comments-intro','Confrontati con gli altri fan. Le critiche rispettose sono benvenute; insulti, parolacce, bestemmie, minacce e discriminazioni non sono consentiti. Segnala eventuali spoiler.');
 const form=el('form','mif-comment-form'),gate=el('div','mif-comment-gate'),label=el('label','mif-comment-label','Scrivi un commento'),input=el('textarea','mif-comment-input'),formBar=el('div','mif-comment-formbar'),length=el('small','mif-comment-length','0 / 1000'),submit=button('Pubblica commento'),formStatus=el('p','mif-comment-status'),listStatus=el('p','mif-comment-status'),list=el('div','mif-comment-list'),more=button('Carica altri commenti','mif-comment-button mif-comment-secondary'),retry=button('Riprova','mif-comment-button mif-comment-secondary');
 input.rows=3;input.maxLength=1000;input.required=true;input.placeholder='Cosa ne pensi di questa notizia?';input.value=drafts.get(id)||'';label.append(input);submit.type='submit';formBar.append(length,submit);form.append(label,formBar);formStatus.setAttribute('role','status');listStatus.setAttribute('role','status');list.setAttribute('aria-label','Discussione');retry.hidden=true;more.hidden=true;
 root.replaceChildren(h,intro,gate,form,formStatus,listStatus,list,retry,more);
 const state={root,id,form,gate,input,submit,formStatus,listStatus,list,more,retry,rows:[],offset:0,version:0,busy:false,loading:false,accountKey:null};
 mounted.set(root,state);live.add(state);
 const count=()=>{length.textContent=input.value.length+' / 1000';submit.disabled=state.busy||!session?.email_confirmed_at||!input.value.trim();};
 input.addEventListener('input',()=>{drafts.set(id,input.value);count();});
 state.updateForm=()=>{const key=session?.id||null;if(state.accountKey!==key){state.accountKey=key;state.formStatus.textContent='';}gate.replaceChildren();form.hidden=true;
  if(!sessionReady){gate.textContent='Connessione al servizio account…';}
  else if(!session){gate.append(el('span','','Accedi o registrati per partecipare alla discussione.'),accountLink('Accedi / Registrati'));}
  else if(!session.email_confirmed_at){gate.append(el('span','','Conferma la tua email per commentare.'),accountLink('Il mio profilo'));}
  else{form.hidden=false;gate.textContent='Scrivi con il tuo profilo Marvel Italia Fans.';}count();};
 state.render=()=>{list.replaceChildren();for(const r of state.rows)list.append(renderComment(state,r,0));if(!state.rows.length&&!state.loading)list.append(el('p','mif-comment-empty','Non ci sono ancora commenti. Inizia la discussione!'));};
 form.onsubmit=async e=>{e.preventDefault();const body=input.value.trim(),uid=session?.id,generation=sessionGeneration;if(state.busy||!uid||!session.email_confirmed_at||!client||!body||body.length>1000)return;
  state.busy=true;count();formStatus.textContent='Pubblicazione…';
  try{const {error}=await client.rpc('mif_news_reply',{p_article:id,p_body:body,p_parent:null});if(error)throw error;if(!currentSession(uid,generation)||!root.isConnected)return;drafts.delete(id);input.value='';formStatus.textContent='Commento pubblicato.';await load(state,true);for(const other of live)if(other!==state&&other.id===id&&other.root.isConnected)void load(other,true);}
  catch(e){if(currentSession(uid,generation)&&root.isConnected){formStatus.textContent=errorMessage(e);if(String(e?.message).includes('PROFILE_REQUIRED')){formStatus.append(document.createTextNode(' '),accountLink('Imposta username'));}}}
  finally{if(currentSession(uid,generation)&&root.isConnected){state.busy=false;count();}}};
 more.onclick=()=>load(state,false);retry.onclick=()=>{if(client)void load(state,true);else connect();};
 state.updateForm();if(client)void load(state,true);else{listStatus.textContent='Caricamento commenti…';setTimeout(()=>{if(!client&&root.isConnected){listStatus.textContent='Servizio commenti momentaneamente non disponibile.';retry.hidden=false;}},12000);}
}
async function load(s,reset){
 if(!client||!s.root.isConnected||(!reset&&s.loading))return;
 const ver=++s.version,offset=reset?0:s.offset;s.loading=true;s.more.disabled=true;s.retry.hidden=true;s.listStatus.textContent='Caricamento commenti…';
 try{const {data,error}=await client.rpc('mif_news_thread',{p_article:s.id,p_parent:null,p_offset:offset});if(ver!==s.version||!s.root.isConnected)return;if(error||!Array.isArray(data))throw error||Error('invalid comments');
  const page=data.slice(0,30),combined=reset?page:[...s.rows,...page];s.rows=[...new Map(combined.map(r=>[r.id,r])).values()];s.offset=offset+page.length;s.more.hidden=data.length<=30;s.listStatus.textContent='';s.loading=false;s.render();
 }catch(e){if(ver===s.version&&s.root.isConnected){s.listStatus.textContent='Impossibile caricare i commenti.';s.retry.hidden=false;}}
 finally{if(ver===s.version){s.loading=false;s.more.disabled=false;}}
}
let profileSerial=0,profileDialog=null,profileVersion=0;
function canParticipate(){return !!session?.email_confirmed_at;}
function renderComment(state,r,depth){
 const wrap=el('div','mif-comment-thread'),item=el('div','mif-comment-item'),photo=el('img','mif-comment-avatar'),content=el('div','mif-comment-content'),meta=el('div','mif-comment-meta'),date=el('time','mif-comment-date');
 photo.src=avatarUrl(r.avatar_key);photo.alt='';photo.width=38;photo.height=38;photo.loading='lazy';
 const d=new Date(r.created_at);if(Number.isFinite(+d)){date.dateTime=d.toISOString();date.textContent=new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short'}).format(d);}
 if(r.is_deleted){meta.append(el('strong','mif-comment-author','Commento eliminato'),date);item.append(content);content.append(meta);}
 else{
  const face=button('','mif-comment-profile-button');face.setAttribute('aria-label','Apri profilo di '+r.author_name);face.append(photo);face.onclick=()=>openProfile(r.id,face);
  const author=button(r.author_name||'Utente Marvel','mif-comment-author mif-comment-author-link');author.onclick=()=>openProfile(r.id,author);
  meta.append(author,date);content.append(meta,el('p','mif-comment-body',String(r.body||'')));item.append(face,content);
 }
 const actions=el('div','mif-comment-actions'),status=el('p','mif-comment-status'),branch=el('div','mif-comment-replies'),replyHost=el('div','mif-comment-reply-host');
 status.setAttribute('role','status');branch.hidden=true;let branchOffset=0,branchVersion=0,branchOpen=false;
 const showReplies=button('','mif-comment-action');showReplies.setAttribute('aria-expanded','false');
 const updateReplyLabel=()=>{showReplies.textContent=branchOpen?'Nascondi risposte':'Mostra '+Number(r.reply_count||0)+' '+(Number(r.reply_count)===1?'risposta':'risposte');showReplies.hidden=!r.reply_count&&!branchOpen;};
 const refreshBranch=async(reset=true)=>{const ver=++branchVersion;branchOpen=true;branch.hidden=false;showReplies.setAttribute('aria-expanded','true');updateReplyLabel();if(reset){branchOffset=0;branch.replaceChildren();}
  const loading=el('p','mif-comment-status','Caricamento risposte…');branch.append(loading);
  try{const {data,error}=await client.rpc('mif_news_thread',{p_article:state.id,p_parent:r.id,p_offset:branchOffset});if(ver!==branchVersion||!wrap.isConnected)return;if(error||!Array.isArray(data))throw error||Error('invalid thread');loading.remove();
   const page=data.slice(0,30);for(const row of page)branch.append(renderComment(state,row,depth+1));branchOffset+=page.length;
   if(!page.length&&reset)branch.append(el('p','mif-comment-empty','Nessuna risposta.'));
   if(data.length>30){const more=button('Altre risposte','mif-comment-action');more.onclick=()=>{more.remove();void refreshBranch(false);};branch.append(more);}
  }catch{if(ver===branchVersion){loading.textContent='Risposte non disponibili.';const retry=button('Riprova','mif-comment-action');retry.onclick=()=>{retry.remove();void refreshBranch(true);};branch.append(retry);}}};
 showReplies.onclick=()=>{if(branchOpen){++branchVersion;branchOpen=false;branch.hidden=true;showReplies.setAttribute('aria-expanded','false');updateReplyLabel();}else void refreshBranch(true);};
 if(!r.is_deleted){
  const like=button('','mif-comment-action mif-comment-like');const paintLike=()=>{like.textContent=(r.liked?'♥':'♡')+' '+Number(r.like_count||0);like.setAttribute('aria-pressed',String(!!r.liked));like.setAttribute('aria-label',(r.liked?'Rimuovi Mi piace':'Mi piace')+', '+Number(r.like_count||0));};paintLike();
  like.onclick=async()=>{if(!canParticipate()){status.replaceChildren(accountLink('Accedi e verifica la tua email per mettere Mi piace'));return;}const uid=session.id,generation=sessionGeneration,wanted=!r.liked;like.disabled=true;try{const {data,error}=await client.rpc('mif_news_like',{p_id:r.id,p_liked:wanted});if(error||data!==wanted)throw error||Error('like failed');if(!currentSession(uid,generation)||!wrap.isConnected)return;r.like_count=Math.max(0,Number(r.like_count||0)+(wanted?1:-1));r.liked=wanted;paintLike();status.textContent='';}catch(e){if(currentSession(uid,generation)&&wrap.isConnected)status.textContent=errorMessage(e);}finally{if(currentSession(uid,generation)&&wrap.isConnected)like.disabled=false;}};
  actions.append(like);
  if(depth<3){const reply=button('Rispondi','mif-comment-action');reply.onclick=()=>{if(!canParticipate()){status.replaceChildren(accountLink('Accedi e verifica la tua email per rispondere'));return;}if(replyHost.childElementCount){replyHost.replaceChildren();return;}const form=el('form','mif-comment-form'),input=el('textarea','mif-comment-input'),bar=el('div','mif-comment-formbar'),cancel=button('Annulla','mif-comment-action'),send=button('Pubblica risposta');input.rows=2;input.maxLength=1000;input.required=true;input.placeholder='Rispondi a '+r.author_name+'…';input.setAttribute('aria-label',input.placeholder);send.type='submit';cancel.onclick=()=>replyHost.replaceChildren();bar.append(cancel,send);form.append(input,bar);replyHost.append(form);input.focus();form.onsubmit=async ev=>{ev.preventDefault();const body=input.value.trim(),uid=session?.id,generation=sessionGeneration;if(!canParticipate()||!body||body.length>1000||send.disabled)return;send.disabled=true;try{const {error}=await client.rpc('mif_news_reply',{p_article:state.id,p_body:body,p_parent:r.id});if(error)throw error;if(!currentSession(uid,generation)||!wrap.isConnected)return;replyHost.replaceChildren();r.reply_count=Number(r.reply_count||0)+1;status.textContent='Risposta pubblicata.';await refreshBranch(true);}catch(e){if(currentSession(uid,generation)&&wrap.isConnected){status.textContent=errorMessage(e);send.disabled=false;}}};};actions.append(reply);}
  if(session&&r.can_delete){const remove=button('Elimina','mif-comment-action mif-comment-remove');remove.onclick=async()=>{if(!canParticipate()||!confirm('Eliminare questo commento?'))return;const uid=session.id,generation=sessionGeneration;remove.disabled=true;try{const {data,error}=await client.rpc('mif_news_remove_comment',{p_id:r.id});if(error||data!==true)throw error||Error('not removed');if(!currentSession(uid,generation)||!wrap.isConnected)return;r.is_deleted=true;r.body='';if(!r.reply_count)wrap.remove();else wrap.replaceWith(renderComment(state,r,depth));}catch(e){if(currentSession(uid,generation)&&wrap.isConnected){status.textContent=errorMessage(e);remove.disabled=false;}}};actions.append(remove);}
 }
 actions.append(showReplies);updateReplyLabel();content.append(actions,status,replyHost);wrap.append(item,branch);return wrap;
}
const publicRewards=[...COSMETIC_REWARDS,...OBJECTIVE_MEDALS];
function cosmetic(type,level){return publicRewards.find(r=>r.type===type&&r.level===Number(level))||null;}
function profileInsignia(r){
 const box=el('span','mif-public-insignia');box.title=r.name;box.setAttribute('role','img');box.setAttribute('aria-label',r.name);box.style.setProperty('--mif-medal-color',r.color);
 if(r.type==='icon'&&illustratedIconLevels.has(r.level)){const img=el('img');img.src='/account/insignia/icon-'+r.level+'.webp?v=1';img.alt='';box.append(img);}
 else if(r.type==='icon'&&atlasIconLevels.has(r.level)){const n=atlasIconLevels.get(r.level),sprite=el('span','mif-public-sprite');sprite.style.backgroundPosition=((n%4)*100/3)+'% '+(Math.floor(n/4)*20)+'%';box.append(sprite);}
 else box.innerHTML=insigniaArt(r,'mifpub'+(++profileSerial))||'';
 return box;
}
function buildProfile(p){
 const box=el('div','mif-public-profile'),banner=el('div','mif-public-banner'),face=el('div','mif-public-face'),photo=el('img','mif-public-avatar'),identity=el('div','mif-public-identity'),line=el('div','mif-public-name-row'),equipped=p.equipped||{},level=passState(Number(p.level_xp||0)/10).level;
 const avatar=cosmetic('avatar',equipped.avatar),frame=cosmetic('frame',equipped.frame),effect=cosmetic('effect',equipped.effect),bg=cosmetic('background',equipped.background),title=cosmetic('title',equipped.title),icon=cosmetic('icon',equipped.icon),medal=cosmetic('medal',equipped.medal);
 photo.src=avatarUrl(p.avatar_key);photo.alt='';photo.width=88;photo.height=88;face.append(photo);
 if(frame){face.style.setProperty('--mif-frame',frame.color);face.classList.add('has-frame');}
 if(effect){const layer=el('span','mif-public-effect');layer.setAttribute('aria-hidden','true');layer.innerHTML=effectMarkup(effect.level,false,true);face.append(layer);}
 if(bg){banner.style.backgroundImage='linear-gradient(90deg,rgba(8,12,22,.86),rgba(8,12,22,.48)),url("/account/backgrounds/background-'+bg.level+'.webp?v=1")';}
 line.append(el('h3','mif-public-name',p.username||'Utente Marvel'));if(icon)line.append(profileInsignia(icon));if(medal)line.append(profileInsignia(medal));
 identity.append(line);if(title){const t=el('p','mif-public-title',title.name);t.style.color=title.color;identity.append(t);}identity.append(el('span','mif-public-level','LV '+level+' / 100'));
 banner.append(face,identity);box.append(banner);
 const stats=el('div','mif-public-stats');const earnedMedals=publicRewards.filter(r=>r.type==='medal'&&(r.extra?(p.extra_rewards||[]).includes(r.level):r.level<=level));
 for(const [label,value] of [['XP totali',Number(p.xp||0).toLocaleString('it-IT')],['Progetti visti',p.projects??'—'],['Episodi visti',p.episodes??'—'],['Medaglie',earnedMedals.length],['Commenti',p.comments??0],['Mi piace ricevuti',p.likes_received??0]]){const card=el('div','mif-public-stat');card.append(el('strong','',String(value)),el('small','',label));stats.append(card);}box.append(stats);
 if(p.projects==null||p.episodes==null)box.append(el('p','mif-comment-status','I conteggi TVA sono disponibili solo se sincronizzati online.'));
 const custom=el('div','mif-public-custom');for(const [label,r] of [['Avatar',avatar],['Titolo',title],['Cornice',frame],['Sfondo',bg],['Effetto',effect],['Icona',icon],['Medaglia',medal]]){const row=el('div','mif-public-custom-row');row.append(el('small','',label),el('strong','',r?.name||(label==='Avatar'?({tva:'TVA',arc:'Tecnologia',web:'Ragnatela',cosmic:'Cosmico',gamma:'Gamma',mystic:'Mistico',tiktok:'Ambasciatore TikTok'}[p.avatar_key]||'Avatar base'):'Predefinito')));custom.append(row);}box.append(el('h4','','Personalizzazioni equipaggiate'),custom);
 const medals=el('div','mif-public-medals');for(const r of earnedMedals){const card=el('div','mif-public-medal-card');card.append(profileInsignia(r),el('small','',r.name));medals.append(card);}box.append(el('h4','','Medaglie ottenute'),medals);if(!earnedMedals.length)medals.append(el('p','mif-comment-status','Nessuna medaglia ottenuta.'));
 return box;
}
async function openProfile(id,trigger){
 if(!client)return;if(profileDialog?.open)profileDialog.close();
 const dialog=el('dialog','mif-public-dialog');profileDialog=dialog;const header=el('div','mif-public-dialog-head'),close=button('Chiudi','mif-comment-button mif-comment-secondary'),body=el('div','mif-public-dialog-body','Caricamento profilo…');
 header.append(el('h2','','Profilo community'),close);dialog.append(header,body);document.body.append(dialog);close.onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dialog.remove();if(profileDialog===dialog){++profileVersion;profileDialog=null;if(trigger?.isConnected)trigger.focus?.();}},{once:true});dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});dialog.showModal();const version=++profileVersion,generation=sessionGeneration;
 try{const {data,error}=await client.rpc('mif_news_profile',{p_id:id});if(version!==profileVersion||generation!==sessionGeneration||!dialog.open)return;if(error||!data)throw error||Error('missing profile');body.replaceChildren(buildProfile(data));}catch{if(version===profileVersion&&generation===sessionGeneration&&dialog.open)body.textContent='Profilo non disponibile.';}
}
function scan(){for(const s of live)if(!s.root.isConnected)live.delete(s);document.querySelectorAll(selector).forEach(mount);}
// Invalidate account-bound UI and in-flight work synchronously at an identity change.
// Never keep drafts or reply controls from a previous login in this tab.
function applySession(next,force=false){
 const changed=!sessionReady||(session?.id||null)!==(next?.id||null)||!!session?.email_confirmed_at!==!!next?.email_confirmed_at;
 session=next;sessionReady=true;
 if(!changed&&!force)return;
 if(changed){
  sessionGeneration++;drafts.clear();++profileVersion;
  if(profileDialog){const dialog=profileDialog;profileDialog=null;if(dialog.open)dialog.close();dialog.remove();}
 }
 for(const s of live){
  if(!s.root.isConnected)continue;
  if(changed){s.version++;s.busy=false;s.loading=false;s.input.value='';s.formStatus.textContent='';s.rows=[];s.offset=0;s.list.replaceChildren();s.more.hidden=true;s.retry.hidden=true;}
  s.updateForm();
  const generation=sessionGeneration;
  setTimeout(()=>{if(generation===sessionGeneration&&s.root.isConnected)void load(s,true);},0);
 }
}
async function refreshAuth(force=false){if(!client)return;const epoch=++authEpoch;let next=null;try{const {data,error}=await client.auth.getSession();next=error?null:data?.session?.user||null;}catch{}if(epoch!==authEpoch)return;applySession(next,force);}
function connect(){const shared=window.MIFPortalAccountClient;if(!shared||client===shared)return;client=shared;subscription?.unsubscribe?.();subscription=client.auth.onAuthStateChange((event,next)=>{if(['SIGNED_OUT','INITIAL_SESSION','SIGNED_IN','USER_UPDATED','TOKEN_REFRESHED'].includes(event)){++authEpoch;applySession(event==='SIGNED_OUT'?null:next?.user||null);}}).data.subscription;void refreshAuth();}
window.addEventListener('mif-portal-account-ready',connect);window.addEventListener('pageshow',()=>{connect();if(client)void refreshAuth(true);});
scan();connect();const detail=document.getElementById('article-detail');if(detail)new MutationObserver(scan).observe(detail,{childList:true});
