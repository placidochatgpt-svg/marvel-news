/* Shared discussion for feed detail and permanent article pages. */
const selector='[data-mif-comments]',drafts=new Map(),mounted=new WeakMap(),live=new Set();
let client=null,session=null,sessionReady=false,authEpoch=0,subscription=null;
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
const validId=id=>/^[A-Za-z0-9-]{1,80}$/.test(id||'');
const avatarKey=k=>/^(tva|arc|web|cosmic|gamma|mystic|tiktok|pass-(10|20|30|50|53|70|78|90|100))$/.test(k||'')?k:'tva';
const avatarUrl=k=>'/account/avatars/'+(avatarKey(k)==='tiktok'?'tiktok-community':avatarKey(k))+'.webp'+(k==='pass-10'?'?v=2':'');
function button(text,cls='mif-comment-button'){const b=el('button',cls,text);b.type='button';return b;}
function accountLink(text){const a=el('a','mif-comment-link',text);a.href='/account/';return a;}
function errorMessage(error){const m=String(error?.message||'');if(m.includes('PROFILE_REQUIRED'))return 'Imposta prima il tuo nome utente nel profilo.';if(m.includes('EMAIL_REQUIRED'))return 'Conferma la tua email prima di commentare.';if(m.includes('RATE_LIMIT'))return 'Hai raggiunto il limite di pubblicazione. Riprova più tardi.';if(m.includes('DUPLICATE_COMMENT'))return 'Hai già pubblicato questo commento.';return 'Operazione non riuscita. Riprova.';}
function mount(root){
 const id=root.dataset.mifComments;if(!validId(id)||mounted.has(root))return;
 root.classList.add('mif-news-comments');root.setAttribute('aria-label','Commenti della community');
 const h=el('h2','mif-comments-title','Commenti della community'),intro=el('p','mif-comments-intro','Confrontati con gli altri fan. Rispetta tutti e segnala eventuali spoiler nel testo.');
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
 state.render=()=>{list.replaceChildren();for(const r of state.rows){
   const item=el('div','mif-comment-item'),photo=el('img','mif-comment-avatar'),content=el('div','mif-comment-content'),meta=el('div','mif-comment-meta'),author=el('strong','mif-comment-author',r.author_name||'Utente Marvel'),date=el('time','mif-comment-date');
   photo.src=avatarUrl(r.avatar_key);photo.alt='';photo.width=38;photo.height=38;photo.loading='lazy';
   const d=new Date(r.created_at);if(Number.isFinite(+d)){date.dateTime=d.toISOString();date.textContent=new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short'}).format(d);}
   meta.append(author,date);const text=el('p','mif-comment-body',String(r.body||''));content.append(meta,text);item.append(photo,content);
   if(session&&r.can_delete){const remove=button('Elimina','mif-comment-remove');remove.setAttribute('aria-label','Elimina commento di '+author.textContent);remove.onclick=async()=>{if(!confirm('Eliminare questo commento?'))return;remove.disabled=true;const c=client;try{const {data,error}=await c.rpc('mif_news_remove_comment',{p_id:r.id});if(error||data!==true)throw error||Error('not removed');await load(state,true);}catch(e){state.formStatus.textContent=errorMessage(e);remove.disabled=false;}};content.append(remove);}
   list.append(item);
  }if(!state.rows.length&&!state.loading)list.append(el('p','mif-comment-empty','Non ci sono ancora commenti. Inizia la discussione!'));};
 form.onsubmit=async e=>{e.preventDefault();const body=input.value.trim(),uid=session?.id;if(state.busy||!uid||!session.email_confirmed_at||!client||!body||body.length>1000)return;
  state.busy=true;count();formStatus.textContent='Pubblicazione…';
  try{const {error}=await client.rpc('mif_news_post_comment',{p_article:id,p_body:body});if(error)throw error;if(session?.id!==uid)return;drafts.delete(id);input.value='';formStatus.textContent='Commento pubblicato.';await load(state,true);for(const other of live)if(other!==state&&other.id===id&&other.root.isConnected)void load(other,true);}
  catch(e){if(session?.id===uid){formStatus.textContent=errorMessage(e);if(String(e?.message).includes('PROFILE_REQUIRED')){formStatus.append(document.createTextNode(' '),accountLink('Imposta username'));}}}
  finally{state.busy=false;count();}};
 more.onclick=()=>load(state,false);retry.onclick=()=>{if(client)void load(state,true);else connect();};
 state.updateForm();if(client)void load(state,true);else{listStatus.textContent='Caricamento commenti…';setTimeout(()=>{if(!client&&root.isConnected){listStatus.textContent='Servizio commenti momentaneamente non disponibile.';retry.hidden=false;}},12000);}
}
async function load(s,reset){
 if(!client||!s.root.isConnected||(!reset&&s.loading))return;
 const ver=++s.version,offset=reset?0:s.offset;s.loading=true;s.more.disabled=true;s.retry.hidden=true;s.listStatus.textContent='Caricamento commenti…';
 try{const {data,error}=await client.rpc('mif_news_comments',{p_article:s.id,p_offset:offset});if(ver!==s.version||!s.root.isConnected)return;if(error||!Array.isArray(data))throw error||Error('invalid comments');
  const page=data.slice(0,30),combined=reset?page:[...s.rows,...page];s.rows=[...new Map(combined.map(r=>[r.id,r])).values()];s.offset=offset+page.length;s.more.hidden=data.length<=30;s.listStatus.textContent='';s.loading=false;s.render();
 }catch(e){if(ver===s.version&&s.root.isConnected){s.listStatus.textContent='Impossibile caricare i commenti.';s.retry.hidden=false;}}
 finally{if(ver===s.version){s.loading=false;s.more.disabled=false;}}
}
function scan(){for(const s of live)if(!s.root.isConnected)live.delete(s);document.querySelectorAll(selector).forEach(mount);}
async function refreshAuth(){if(!client)return;const epoch=++authEpoch;try{const {data,error}=await client.auth.getSession();if(epoch!==authEpoch)return;session=error?null:data?.session?.user||null;}catch{if(epoch!==authEpoch)return;session=null;}sessionReady=true;for(const s of live){if(!s.root.isConnected)continue;s.updateForm();s.rows=[];s.list.replaceChildren();void load(s,true);}}
function connect(){const shared=window.MIFPortalAccountClient;if(!shared||client===shared)return;client=shared;subscription?.unsubscribe?.();subscription=client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){++authEpoch;session=null;sessionReady=true;for(const s of live){s.rows=[];s.list.replaceChildren();s.updateForm();void load(s,true);}}else if(['INITIAL_SESSION','SIGNED_IN','USER_UPDATED','TOKEN_REFRESHED'].includes(event))setTimeout(refreshAuth,0);}).data.subscription;void refreshAuth();}
window.addEventListener('mif-portal-account-ready',connect);window.addEventListener('pageshow',()=>{connect();if(client)void refreshAuth();});
scan();connect();const detail=document.getElementById('article-detail');if(detail)new MutationObserver(scan).observe(detail,{childList:true});
