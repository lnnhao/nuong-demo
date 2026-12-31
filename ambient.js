(() => {
  'use strict';
  const button=document.getElementById('ambient-toggle');
  const audio=document.getElementById('ambient-audio');
  const live=document.getElementById('ambient-status');
  const displayText=document.getElementById('ambient-display');
  const wave=button?.querySelector('.ambient-wave'),slash=button?.querySelector('.ambient-slash');
  const stack=document.getElementById('toast-stack');
  if(!button||!audio||!live)return;
  const inAdmin=()=>/^#admin(?:[/?]|$)/i.test(location.hash);
  let wanted=false, seq=0, admin=inAdmin(), display='off', manualPlayNotice=false;
  const TARGET_VOLUME=.40;
  audio.loop=true; audio.volume=TARGET_VOLUME;

  function show(state,announce=false){
    display=state;
    if(displayText)displayText.textContent=state==='on'?'Bật':state==='pending'?'Chờ':'Tắt';
    // SVG presentation is explicit as well as CSS, so cached styles cannot hide the state change.
    for(const [part,hide] of [[wave,state==='off'],[slash,state!=='off']]){if(part){part.toggleAttribute('hidden',hide);part.style.display=hide?'none':'';}}
    button.dataset.state=state;
    button.setAttribute('aria-pressed',String(state==='on'||state==='pending'));
    button.title=state==='off'?'Bật nhạc nền':state==='pending'?'Đang tải nhạc nền — bấm để tắt':'Tắt nhạc nền';
    if(announce)live.textContent=state==='on'?'Nhạc nền đang phát.':state==='pending'?'Đang mở nhạc nền.':'Nhạc nền đã tắt.';
    if(state==='on'&&manualPlayNotice){manualPlayNotice=false;visibleNotice('Nhạc nền đang phát.','success');}
  }
  function visibleNotice(message,type='info'){
    if(!stack)return;
    stack.querySelector('[data-ambient-notice]')?.remove();
    const item=document.createElement('div');
    item.className='toast toast-'+type; item.dataset.ambientNotice='1';
    if(type==='warning')item.dataset.ambientError='1';
    item.setAttribute('role',type==='warning'?'alert':'status');
    const text=document.createElement('span');text.textContent=message;item.append(text);
    const close=document.createElement('button');close.type='button';close.className='toast-close';close.textContent='×';close.setAttribute('aria-label','Đóng thông báo');close.addEventListener('click',()=>item.remove());item.append(close);
    stack.append(item);
    if(type!=='warning')setTimeout(()=>item.remove(),4500);
  }
  function visibleError(message){
    live.textContent=message;
    visibleNotice(message,'warning');
  }
  function pause(clearIntent=false,announce=false){
    ++seq;manualPlayNotice=false;
    if(clearIntent)wanted=false;
    audio.pause();
    show('off',announce);
  }
  function reject(message,resetSource=false){
    pause(true,false);
    if(resetSource&&audio.hasAttribute('src')){audio.removeAttribute('src');audio.load();}
    visibleError(message);
  }
  function start(){
    if(admin||inAdmin()||!wanted)return;
    const token=++seq;
    show('pending',true);
    if(!audio.hasAttribute('src')){
      audio.src=audio.dataset.src;
      // Do not attach the source before a visitor explicitly opts in.
      audio.loop=true;
    }
    audio.volume=TARGET_VOLUME;
    try{
      const attempt=audio.play();
      Promise.resolve(attempt).then(()=>{
        if(token!==seq){if(!wanted||inAdmin())audio.pause();return;}
        if(!wanted||inAdmin()){audio.pause();show('off');return;}
        show('on',true);
      }).catch(error=>{
        if(token!==seq||!wanted||inAdmin())return;
        reject(error?.name==='NotAllowedError'
          ?'Trình duyệt chưa cho phát nhạc. Bấm nút nhạc nền để thử lại.'
          :'Chưa phát được nhạc nền. Bấm nút nhạc nền để thử lại.',
          error?.name==='NotSupportedError'||!!audio.error);
      });
    }catch(error){if(token===seq&&wanted&&!inAdmin())reject('Chưa phát được nhạc nền. Bấm nút nhạc nền để thử lại.',!!audio.error);}
  }
  button.addEventListener('click',()=>{
    if(inAdmin())return;
    stack?.querySelector('[data-ambient-notice]')?.remove();
    if(wanted||display==='pending'||!audio.paused){pause(true,true);visibleNotice('Đã tắt nhạc nền.');return;}
    wanted=true;manualPlayNotice=true;start();
  });
  audio.addEventListener('playing',()=>{
    if(!wanted||inAdmin()){audio.pause();return;}
    show('on',true);
  });
  audio.addEventListener('pause',()=>{
    if(!audio.paused)return;
    if(!wanted||inAdmin()){show('off');return;}
    // A late pause event from an earlier click must not cancel a pending play.
    if(display==='pending')return;
    wanted=false;++seq;show('off',true);
  });
  audio.addEventListener('error',()=>{
    if(wanted&&!inAdmin())reject('Không tải được nhạc nền. Bấm nút nhạc nền để thử lại.',true);
  });
  function syncRoute(){
    const next=inAdmin(),previous=admin;admin=next;
    button.hidden=admin;
    if(admin){pause(false,false);live.textContent='';stack?.querySelector('[data-ambient-notice]')?.remove();return;}
    if(previous&&wanted)start();
  }
  window.addEventListener('hashchange',syncRoute);
  // Do not persist opt-in, autoplay after reload, or continue sound in a cached page.
  window.addEventListener('pagehide',()=>pause(true,false));
  window.addEventListener('pageshow',ev=>{if(ev.persisted){pause(true,false);admin=inAdmin();button.hidden=admin;}});
  show('off');button.hidden=admin;
})();