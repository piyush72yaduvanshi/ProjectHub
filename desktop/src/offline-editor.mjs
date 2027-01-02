import {decryptPacket,encryptPacket,TRANSITIONS,MAX_PACKET_BYTES} from './offline-packet.mjs';
const by=id=>document.getElementById(id),status=v=>{by('offline-status').textContent=v},file=by('offline-file'),password=by('offline-password'),editor=by('offline-editor'),tasks=by('offline-tasks');
let packet=null,passphrase='',working=false;
function close(){
 packet=null;passphrase='';password.value='';file.value='';tasks.replaceChildren();by('offline-context').textContent='';editor.hidden=true;status('Packet closed.');
}
function render(){
 editor.hidden=false;by('offline-context').textContent='Server: '+packet.origin+' · '+packet.tasks.length+' tasks · exported '+new Date(packet.createdAt).toLocaleString();
 tasks.replaceChildren();
 for(const t of packet.tasks){
  const box=document.createElement('div');box.className='offline-task';
  const label=document.createElement('label');label.textContent=t.title+' — original '+t.baseStatus;const select=document.createElement('select');
  for(const v of [t.baseStatus,...TRANSITIONS[t.baseStatus]]){const option=document.createElement('option');option.value=v;option.textContent=v;select.append(option)}
  select.value=t.desiredStatus;select.addEventListener('change',()=>{t.desiredStatus=select.value});label.append(select);box.append(label);tasks.append(box);
 }
}
by('offline-open').addEventListener('click',async()=>{
 if(working)return;working=true;const chosen=file.files?.[0],secret=password.value;password.value='';status('Opening encrypted packet…');
 try{
  if(!chosen||chosen.size>MAX_PACKET_BYTES)throw Error('Select a bounded encrypted work packet');
  const opened=await decryptPacket(await chosen.text(),secret);
  packet=opened;passphrase=secret;render();status('Offline drafts opened. No network requests were made.');
 }catch(e){close();status(e.message)}finally{working=false}
});
by('offline-close').addEventListener('click',()=>{if(!working)close()});
by('offline-save').addEventListener('click',async()=>{
 if(working||!packet)return;working=true;
 try{const result=await window.desktopSetup.savePacket(await encryptPacket(packet,passphrase));status(result.ok?'Encrypted drafts saved. Import this file on your project board after reconnecting.':result.message)}
 catch(e){status(e.message)}finally{working=false}
});
