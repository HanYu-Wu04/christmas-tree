import bundledImageNames from 'virtual:album-images'

const database = 'christmas-tree'
const store = 'gallery'
export function photoStorage(action, value) {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(database,1)
    request.onupgradeneeded=()=>{
      if(!request.result.objectStoreNames.contains(store))request.result.createObjectStore(store,{keyPath:'id'})
    }
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result
      const tx=db.transaction(store,action==='getAll'?'readonly':'readwrite')
      const table=tx.objectStore(store)
      const result=action==='getAll'?table.getAll():table[action](value)
      tx.oncomplete=()=>{ db.close(); resolve(result.result) }
      tx.onabort=tx.onerror=()=>{ db.close(); reject(tx.error??result.error) }
    }
  })
}

export function defaultPhotos() {
  const captions=localRead('ct_bundled_captions',{})
  return bundledImageNames.map(name=>({
    id:'bundled-'+name,
    name,
    caption:captions[name]||'',
    url:import.meta.env.BASE_URL+'image/'+name.split('/').map(encodeURIComponent).join('/'),
    default:true,
    bundled:true,
  }))
}

export function localRead(key,fallback) {
  try { return JSON.parse(localStorage.getItem(key))??fallback }
  catch { return fallback }
}
export function localWrite(key,value) {
  try { localStorage.setItem(key,JSON.stringify(value)) } catch {}
}

export function dateCountdown(now) {
  const y=now.getFullYear()
  const holiday=new Date(y,11,25)
  const festive=now>=holiday && now<new Date(y,11,26)
  if(now>=new Date(y,11,26))holiday.setFullYear(y+1)
  const seconds=Math.max(0,Math.ceil((holiday-now)/1000))
  return { festive, values:[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60] }
}
