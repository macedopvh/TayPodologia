import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler, seal } from '../../api/tay-hml.mjs';

const origin='https://www.taypodologia.com.br', stage='tay-staged.vercel.app', secret='s'.repeat(40);
const env={VERCEL_ENV:'production',VERCEL_URL:stage,TAY_OFFICIAL_SITE_ENABLED:'1',
 TAY_SESSION_SECRET:secret,TAY_HML_BRIDGE_SECRET:'b'.repeat(40),TAY_HML_BRIDGE_URL:'https://script.google.com/macros/s/FAKE/exec'};
const token=seal({kind:'official-session',actor:'admin-exemplo',stamp:'a'.repeat(43),exp:Date.now()+90000},secret);
const headers={host:new URL(origin).host,origin,'content-type':'application/json'};
const rows={
 'site-team':[{name:'Equipe Exemplo',services:['Podologia'], actor:'PRIVADO'}, {name:'Rascunho',services:['Podologia'],published:false}],
 'site-partners':[{name:'Coworking Exemplo',specialty:'Cabelo',bio:'Teste',phone:'69900000000',cpf:'PRIVADO'}],
 'site-blog':[{slug:'artigo-publico',title:'Artigo público',excerpt:'Resumo',publishedAt:'2026-01-01',body:'PRIVADO'},
 {slug:'artigo-rascunho',title:'Rascunho',published:false}]
};
const reader=kind=>Response.json({ok:true,data:structuredClone(rows[kind])});
async function request({transport=reader,expire=()=>{},config=env, patch={}}={}){
 const log=[];
 const fake=async (_url,options)=>{
  const {p}=JSON.parse(options.body);
  const input=JSON.parse(Buffer.from(p,'base64url'));
  log.push(input.kind);
  return transport(input.kind,input);
 };
 const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(body){this.body=body;},send(body){this.body=body;}};
 await makeHandler(config,fake,expire)({method:'GET',query:{op:'site-vitrine'},headers,...patch},res);
 return {...res, log};
}
test('one snapshot contains only public projections, with an edge-only one minute cache',async()=>{
 const hit=await request();
 assert.deepEqual(hit.log,['site-team','site-partners','site-blog']);
 assert.equal(hit.code,200);
 assert.equal(hit.headers['Cache-Control'],'no-store');
 assert.equal(hit.headers['Vercel-CDN-Cache-Control'],'public, s-maxage=60');
 assert.ok(hit.headers['Vercel-Cache-Tag']);
 assert.equal(hit.headers['Set-Cookie'],undefined);
 assert.equal(hit.body.data['site-team'].data.length,1);
 assert.equal(hit.body.data['site-blog'].data.length,1);
 assert.doesNotMatch(JSON.stringify(hit.body),/PRIVADO|Rascunho/);
});
test('distinguishes empty content from a missing slice, and never caches a partial or failed read',async()=>{
 const partial=await request({transport:kind=>kind==='site-partners'?Response.json({ok:false}):Response.json({ok:true,data:[]})});
 assert.deepEqual(partial.body.data['site-team'].data,[]);
 assert.equal(partial.body.data['site-partners'],null);
 assert.equal(partial.headers['Vercel-CDN-Cache-Control'],undefined);
 const failed=await request({transport:()=>{throw Error('unavailable')}});
 assert.equal(failed.code,503);
 assert.equal(failed.headers['Vercel-CDN-Cache-Control'],undefined);
});
test('anonymous public reads are allowed, but unexpected host/parameters and preview cache are rejected',async()=>{
 assert.equal((await request({patch:{headers:{host:stage}}})).code,200);
 assert.equal((await request({patch:{headers:{host:'unexpected.test'}}})).code,421);
 assert.equal((await request({patch:{query:{op:'site-vitrine',slug:'artigo'}}})).code,400);
 const hml=await request({config:{...env,VERCEL_ENV:'preview',TAY_HML_ENABLED:'1',TAY_HML_ORIGIN:'https://'+stage},patch:{headers:{host:stage}}});
 assert.equal(hml.code,200);
 assert.equal(hml.headers['Vercel-CDN-Cache-Control'],undefined);
});
test('an authenticated successful unpublish hard-expires the snapshot, without caching admin responses',async()=>{
 const action='site-team-save', id='f915679e-ba5a-48cc-a284-c67de994ff39';
 const patch={method:'POST',query:{},headers:{...headers,cookie:'__Host-tay-hml='+token},body:{action,id,published:false}};
 let expired=0;
 const expire=tag=>{assert.equal(tag,'tay-site-vitrine-publica-v1');expired++;};
 const res=await request({patch,expire,transport:(_kind,payload)=>{
  assert.equal(payload.input.published,false);
  return Response.json({ok:true,operational:true,data:{id}});
 }});
 assert.equal(res.code,200);
 assert.equal(res.headers['Vercel-CDN-Cache-Control'],undefined);
 assert.equal(expired,1);
 await request({patch,expire,transport:()=>Response.json({ok:false,code:'DENIED'})});
 await request({patch:{...patch,body:{action:'profile'}},expire,transport:()=>Response.json({ok:true,operational:true})});
 await request({patch:{...patch,body:{action,published:false}},expire,transport:()=>Response.json({ok:true,operational:true})});
 assert.equal(expired,1);
});
