/* Gestor independiente, sin dependencias. Audio HTML y Web Audio API. */
export class GameAudio {
  constructor(key='guagua.audio.v1') {
    this.key=key; this.defaults={master:100,music:70,sfx:85,muted:false};this.state={...this.defaults};this.sources=new Map();this.listeners=new Set();
    try {const saved=JSON.parse(localStorage.getItem(key)||'{}');for(const k of ['master','music','sfx'])if(typeof saved[k]==='number'&&Number.isFinite(saved[k]))this.state[k]=Math.max(0,Math.min(100,saved[k]));this.state.muted=saved.muted===true;}catch{}
  }
  level(channel){return this.state.muted?0:this.state.master*this.state[channel]/10000;}
  set(channel,value){if(!['master','music','sfx'].includes(channel)||!Number.isFinite(Number(value)))return;this.state[channel]=Math.max(0,Math.min(100,Number(value)));this.update();}
  mute(value=!this.state.muted){this.state.muted=!!value;this.update();}
  reset(){this.state={...this.defaults};this.update();}
  subscribe(fn){this.listeners.add(fn);fn({...this.state});return ()=>this.listeners.delete(fn);}
  register(source,channel='sfx',base=1){if(!['music','sfx'].includes(channel))throw Error('Canal inválido');if(!Number.isFinite(base))throw Error('Volumen base inválido');this.sources.set(source,{channel,base:Math.max(0,Math.min(1,base))});this.apply(source,this.sources.get(source));return ()=>this.sources.delete(source);}
  apply(source,{channel,base}){const value=this.level(channel)*base;if(typeof source==='function')source(value);else if('volume' in source)source.volume=value;else if('gain' in source)source.gain.value=value;}
  update(){for(const [source,config] of this.sources)this.apply(source,config);try{localStorage.setItem(this.key,JSON.stringify(this.state));}catch{}for(const fn of this.listeners)fn({...this.state});}
}
export function mountAudioMenu(host,audio,{assets=new URL('./assets/',import.meta.url).href,toggle=null}={}){
 const root=document.createElement('div');root.className='audio-menu';const icon=(name)=>`${assets}${name}.png`;
 root.innerHTML=`${toggle?'':'<button type="button" class="audio-toggle" aria-label="Abrir opciones de sonido" aria-expanded="false"><img alt=""></button>'}<section class="audio-panel" hidden aria-label="Opciones de sonido"><img class="audio-ornament" src="${icon('ornament')}" alt=""><h2>✦ Sonido ✦</h2>${[['master','Volumen general','icon_volume'],['music','Música','icon_music'],['sfx','Efectos de sonido','icon_sfx']].map(([key,label,img])=>`<label class="audio-line"><img alt="" src="${icon(img)}"><span>${label}</span><output data-value="${key}"></output></label><input class="audio-range" type="range" min="0" max="100" step="1" data-channel="${key}" aria-label="${label}">`).join('')}<div class="audio-actions"><button type="button" data-mute>Silenciar</button><button type="button" data-reset>Restablecer</button></div><button class="audio-close" type="button">Cerrar</button></section>`;
 host.append(root);const button=toggle||root.querySelector('.audio-toggle'),panel=root.querySelector('.audio-panel');button.setAttribute('aria-expanded','false');
 const open=(value)=>{panel.hidden=!value;button.setAttribute('aria-expanded',String(value));if(!value)button.focus();};const click=()=>open(panel.hidden);button.addEventListener('click',click);root.querySelector('.audio-close').onclick=()=>open(false);root.querySelector('[data-mute]').onclick=()=>audio.mute();root.querySelector('[data-reset]').onclick=()=>audio.reset();
 const ranges=[...root.querySelectorAll('input')];for(const range of ranges)range.oninput=()=>audio.set(range.dataset.channel,range.value);
 const unsubscribe=audio.subscribe(state=>{for(const range of ranges){const v=state[range.dataset.channel];range.value=v;range.style.setProperty('--level',`${v}%`);root.querySelector(`[data-value="${range.dataset.channel}"]`).textContent=`${v}%`;}root.querySelector('[data-mute]').textContent=state.muted?'Activar sonido':'Silenciar';const img=button.querySelector('img');if(img)img.src=icon(state.muted?'icon_muted':'icon_volume');});
 const escape=e=>{if(e.key==='Escape'&&!panel.hidden){e.stopPropagation();open(false);}};root.addEventListener('keydown',escape);const stop=e=>{if(!panel.hidden)e.stopPropagation();};for(const type of ['pointerdown','pointerup','click','keydown','keyup'])root.addEventListener(type,stop);
 return {root,open,close:()=>open(false),destroy(){unsubscribe();button.removeEventListener('click',click);root.remove();}};
}
