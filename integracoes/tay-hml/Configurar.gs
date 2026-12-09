/* Execute no editor Apps Script, somente com a conta dona dos recursos de teste. */
function prepararTayHml(){
 const p=PropertiesService.getScriptProperties();
 const key=p.getProperty('TAY_HML_BRIDGE_SECRET');
 const admin=p.getProperty('TAY_HML_PRIMEIRO_ADMIN');
 const hash=p.getProperty('TAY_HML_PRIMEIRO_VERIFICADOR');
 if(!key||key.length<32||!admin||!/^[a-z][a-z0-9._-]{2,44}$/.test(admin)||!hash||!/^[a-f0-9]{64}$/.test(hash))throw Error('Preencha as três propriedades iniciais conforme o guia.');
 const lock=LockService.getScriptLock();
 lock.waitLock(10000);
 try{
  let sheetId=p.getProperty('TAY_HML_SHEET'), book;
  if(sheetId){book=SpreadsheetApp.openById(sheetId);if(!synthetic_(book.getName()))throw Error('A planilha não é de homologação.');}
  else{
   book=SpreadsheetApp.create('TAY HML | Operação');
   sheetId=book.getId();
   p.setProperty('TAY_HML_SHEET',sheetId);
   book.setSpreadsheetTimeZone(TZ);
  }
  let journal=book.getSheetByName('Operacoes');
  if(!journal)journal=book.insertSheet('Operacoes');
  const marker=journal.getRange('A1').getValue();
  if(marker&&marker!=='tay-hml-v1')throw Error('A aba de operações não está vazia.');
  if(!marker)journal.getRange('A1').setValue('tay-hml-v1');
  let users=book.getSheetByName('Usuarios');
  if(!users){
   users=book.insertSheet('Usuarios');
   users.getRange(1,1,1,5).setValues([USER_HEADER]);
   users.setFrozenRows(1);
   users.getRange('A1:E1').setFontWeight('bold');
   users.getRange('A:E').setNumberFormat('@');
  }
  const header=users.getRange(1,1,1,5).getDisplayValues()[0];
  if(!USER_HEADER.every((x,i)=>header[i]===x))throw Error('Cabeçalho de usuários incompatível.');
  if(users.getLastRow()===1)users.getRange(2,1,1,5).setValues([[admin,'admin','SIM','',hash]]);
  else if(user_({sheet:sheetId,people:{}},admin)?.role!=='admin')throw Error('Primeiro admin não está ativo na aba Usuarios.');
  const hours={'1':[['08:00','18:00']],'2':[['08:00','18:00']],'3':[['08:00','18:00']],'4':[['08:00','18:00']],'5':[['08:00','18:00']],'6':[['08:00','15:00']]};
  const people=JSON.parse(p.getProperty('TAY_HML_PEOPLE')||'{}');
  for(const [id,suffix,services] of [['a','A',['Podologia','Manicure']],['b','B',['Podologia','Pedicure']]]){
   const professional='Profissional teste '+suffix,name='TAY HML | '+professional, previous=people[id];
   const cal=previous?.calendar?CalendarApp.getCalendarById(previous.calendar):CalendarApp.createCalendar(name,{timeZone:TZ});
   if(!cal||cal.getName()!==name||cal.getTimeZone()!==TZ)throw Error('Agenda fora da homologação.');
   people[id]={...previous,name:professional,calendar:cal.getId(),hours,services};
   p.setProperty('TAY_HML_PEOPLE',JSON.stringify(people));
   const blockName=BLOCK_PREFIX+professional;
   const blocks=previous?.blockCalendar?CalendarApp.getCalendarById(previous.blockCalendar):CalendarApp.createCalendar(blockName,{timeZone:TZ});
   if(!blocks||blocks.getName()!==blockName||blocks.getTimeZone()!==TZ||blocks.getId()===cal.getId())throw Error('Agenda de bloqueios fora da homologação.');
   people[id].blockCalendar=blocks.getId();
   p.setProperty('TAY_HML_PEOPLE',JSON.stringify(people));
  }
  p.setProperty('TAY_HML_SERVICES',JSON.stringify({Podologia:45,Manicure:30,Pedicure:45}));
  p.setProperty('TAY_HML_MODE','synthetic');
  p.deleteProperty('TAY_HML_PRIMEIRO_VERIFICADOR');
  p.deleteProperty('TAY_HML_PRIMEIRO_ADMIN');
  console.log('Planilha privada para gestão: '+book.getUrl());
 }finally{lock.releaseLock();}
}
