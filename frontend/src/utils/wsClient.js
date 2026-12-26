/** Browser credentials are sent in the first encrypted WS frame, never in the URL. */
export function buildWsUrl() {
  const apiBase = (import.meta.env.VITE_API_URL||import.meta.env.VITE_API_BASE_URL||(import.meta.env.PROD?'/api/v1':'http://localhost:5000/api/v1'));
  const normalized = apiBase.replace(/\/+$/, '');
  const wsBase = normalized.startsWith('https://')
    ? normalized.replace(/^https:\/\//, 'wss://')
    : normalized.startsWith('http://')
      ? normalized.replace(/^http:\/\//, 'ws://')
      : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}${normalized}`;
  return `${wsBase}/ws`;
}
export function connectWorkspaceChanges({onChange,onStatus=()=>{}}){
 let ws,retry,timer,disposed=false,pending=false;
 const refresh=async()=>{if(disposed||pending||document.hidden)return;pending=true;try{await onChange()}catch{}finally{pending=false}};
 const schedule=()=>{timer=setTimeout(async()=>{await refresh();if(!disposed)schedule()},45000+Math.random()*30000)};
 const connect=()=>{
  if(disposed)return;
  const token=localStorage.getItem('projecthub_token');if(!token)return;
  ws=new WebSocket(buildWsUrl());
  ws.onopen=()=>ws.send(JSON.stringify({event:'ws:authenticate',token}));
  ws.onmessage=({data})=>{try{const x=JSON.parse(data);if(x.event==='ws:connected'){onStatus(true);void refresh()}else if(x.event==='workspace:changed')void refresh()}catch{}};
  ws.onclose=()=>{if(disposed)return;onStatus(false);retry=setTimeout(connect,3000+Math.random()*3000)};
 };
 const onVisible=()=>{if(!document.hidden)void refresh()};
 document.addEventListener('visibilitychange',onVisible);connect();schedule();
 return ()=>{disposed=true;clearTimeout(timer);clearTimeout(retry);document.removeEventListener('visibilitychange',onVisible);if(ws)ws.close()};
}
