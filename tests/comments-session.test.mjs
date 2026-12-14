import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../site/comments.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
function fixture(){
 const tasks=[];
 const context=vm.createContext({window:{addEventListener(){}},document:{querySelectorAll:()=>[],getElementById:()=>null},setTimeout:f=>tasks.push(f),COSMETIC_REWARDS:[],OBJECTIVE_MEDALS:[]});
 vm.runInContext(source+`
 globalThis.fixture={applySession,currentSession,drafts,live,generation:()=>sessionGeneration,dialog:()=>profileDialog};
 `,context);
 const f=context.fixture;
 const state={root:{isConnected:true},version:0,busy:true,loading:true,input:{value:'private draft'},formStatus:{textContent:'pending'},rows:[{id:'old'}],offset:30,list:{replaceChildren(){this.cleared=true}},more:{hidden:false},retry:{hidden:false},updateForm(){this.updated=true}};
 f.live.add(state);
 return {f,state,tasks};
}
test('account switch invalidates draft, old requests and account-specific discussion',()=>{
 const {f,state}=fixture(),a={id:'a',email_confirmed_at:'yes'},b={id:'b',email_confirmed_at:'yes'};
 f.applySession(a);const old=f.generation();f.drafts.set('article','private');state.input.value='private';state.busy=true;state.rows=[{id:'old'}];
 f.applySession(b);
 assert.equal(f.drafts.size,0);assert.equal(state.input.value,'');assert.equal(state.rows.length,0);assert.equal(state.busy,false);assert.equal(state.more.hidden,true);assert.equal(f.currentSession('a',old),false);
 f.applySession(a);assert.equal(f.currentSession('a',old),false);
});
test('same-account token refresh preserves draft and does not reload the thread',()=>{
 const {f,state,tasks}=fixture(),a={id:'a',email_confirmed_at:'yes'};
 f.applySession(a);const gen=f.generation(),count=tasks.length;f.drafts.set('article','draft');state.input.value='draft';state.rows=[{id:'same'}];
 f.applySession({...a});
 assert.equal(f.generation(),gen);assert.equal(f.drafts.get('article'),'draft');assert.equal(state.input.value,'draft');assert.equal(state.rows.length,1);assert.equal(tasks.length,count);
 f.applySession(null);assert.equal(state.input.value,'');assert.equal(f.drafts.size,0);assert.equal(f.currentSession('a',gen),false);
});
