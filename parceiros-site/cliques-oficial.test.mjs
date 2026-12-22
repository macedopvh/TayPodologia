import test from 'node:test';import assert from 'node:assert/strict';
import {enviarCliqueOficial,podeMedirClique} from './cliques-oficial.mjs';
const partnerId='cb57b543-aaae-4e04-9eb0-000000000001',eventId='cb57b543-aaae-4e04-9eb0-000000000002';
const official={hostname:'www.taypodologia.com.br'},preview={hostname:'tay-preview.vercel.app'};
test('default off, malformed id and preview never send; explicit official flag emits only opaque identifiers',{
},async()=>{
 let calls=[];const options={fetcher:(url,opt)=>{calls.push({url,opt});return Promise.reject(Error('network failed'));},randomUUID:()=>eventId};
 for(const [perfil,local] of [[{id:partnerId},official],[{id:partnerId,clickTrackingEnabled:true},preview],[{id:'invalid',clickTrackingEnabled:true},official]])enviarCliqueOficial(perfil,local,options);
 assert.equal(calls.length,0);
 const perfil={id:partnerId,clickTrackingEnabled:true,name:'private?',phone:'999999999'};
 enviarCliqueOficial(perfil,official,options);
 assert.equal(calls.length,1);assert.equal(calls[0].url,'/api/tay-hml?op=site-partner-click');
 assert.equal(calls[0].opt.keepalive,true);assert.equal(calls[0].opt.credentials,'omit');assert.equal(calls[0].opt.referrerPolicy,'no-referrer');
 assert.deepEqual(JSON.parse(calls[0].opt.body),{partnerId,eventId});assert.equal(podeMedirClique(perfil,preview),false);
 await Promise.resolve();
});
