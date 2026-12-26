import axios from 'axios';
const baseURL=(import.meta.env.VITE_API_URL||import.meta.env.VITE_API_BASE_URL||(import.meta.env.PROD?'/api/v1':'http://localhost:5000/api/v1'));
const api=axios.create({baseURL,headers:{'Content-Type':'application/json'},timeout:15000});
const refreshClient=axios.create({baseURL,headers:{'Content-Type':'application/json'},timeout:10000});
let refreshing=null;
async function rotate(failedToken){
 const current=localStorage.getItem('projecthub_token');
 if(current&&current!==failedToken)return current; // a concurrent request/tab already refreshed
 const refreshToken=localStorage.getItem('projecthub_refresh_token');
 if(!refreshToken)throw Error('Session expired');
 const result=await refreshClient.post('/auth/refresh',{refreshToken});
 const session=result.data?.data;
 if(!session?.accessToken||!session?.refreshToken)throw Error('Session expired');
 // Do not restore a session explicitly signed out or replaced while the request was in flight.
 if(localStorage.getItem('projecthub_refresh_token')!==refreshToken)throw Error('Session changed');
 localStorage.setItem('projecthub_token',session.accessToken);
 localStorage.setItem('projecthub_refresh_token',session.refreshToken);
 return session.accessToken;
}
function renew(failedToken){
 if(!refreshing){
  // Web Locks serializes refresh across tabs on supported secure origins; promise deduplicates per tab.
  const run=()=>rotate(failedToken);
  refreshing=(globalThis.navigator?.locks?navigator.locks.request('projecthub-tenant-refresh',run):run()).finally(()=>{refreshing=null});
 }
 return refreshing;
}
api.interceptors.request.use(config=>{
 const token=localStorage.getItem('projecthub_token');
 if(token)config.headers.Authorization='Bearer '+token;
 return config;
},error=>Promise.reject(error));
api.interceptors.response.use(response=>response.data,async error=>{
 const config=error.config;
 const publicAuth=/^\/auth\/(login|signup|refresh|forgot-password|reset-password)(?:\?|$)/.test(config?.url||'')||/^\/invitations\/accept/.test(config?.url||'');
 if(error.response?.status===401&&!publicAuth){
  if(config&&!config._projecthubRetried&&localStorage.getItem('projecthub_refresh_token')&&!/\/auth\/logout$/.test(config.url||'')){
   config._projecthubRetried=true;
   const failed=(config.headers?.Authorization||'').replace(/^Bearer /,'');
   try{config.headers.Authorization='Bearer '+await renew(failed);return api.request(config)}catch{}
  }
  localStorage.removeItem('projecthub_token');
  localStorage.removeItem('projecthub_refresh_token');
  localStorage.removeItem('projecthub_user');
  if(!window.location.pathname.includes('/login'))window.location.href='/login?session=expired';
 }
 return Promise.reject(error.response?.data||error.message);
});
export default api;
