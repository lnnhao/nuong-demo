(() => {
  'use strict';
  const $=id=>document.getElementById(id), app=$('app'), toastStack=$('toast-stack'), dialog=$('modal-dialog'), modalTitle=$('modal-title'),modalBody=$('modal-body'),modalClose=$('modal-close');
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=x=>String(x??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[đĐ]/g,'d').toLowerCase().trim();
  const same=(a,b)=>String(a??'')===String(b??'');
  const money=x=>Number.isFinite(Number(x))?new Intl.NumberFormat('vi-VN').format(Number(x))+'\u00a0₫':'—';
  const fmtDate=x=>{try{return new Intl.DateTimeFormat('vi-VN',{dateStyle:'medium',timeStyle:'short'}).format(new Date(x))}catch{return String(x??'—')}};
  const getApi=()=>{if(!window.NuongDemo?.getState)throw new Error('Chưa tải được bộ sưu tập. Vui lòng tải lại trang.');return window.NuongDemo;};
  let state={}, route={page:'home',params:new URLSearchParams()}, slide=0,slideTimer=0,autoSlide=!matchMedia('(prefers-reduced-motion: reduce)').matches,busy=false,modalAction=null;
  let activeImage=0,productQty=1, productKey='', modalReturn=null, cartFilter='';
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const viewer=$('viewer'), choices=new Map();
  function saveUI(k,value){
    choices.set(k,String(value));
    try{sessionStorage.setItem('nuong.nep.ui.'+k,value);}catch{}
  }
  function readUI(k){
    if(choices.has(k))return choices.get(k);
    try{return sessionStorage.getItem('nuong.nep.ui.'+k);}catch{return null;}
  }
  if(readUI('paused')==='1')autoSlide=false;
  function fragment(html){const t=document.createElement('template');t.innerHTML=html;return t.content;}
  function syncHeader(){reloadState();updateHeader();}
  function accent(el){
    if(el&&!motion.matches)el.animate([{opacity:.72,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:230,easing:'ease-out'});
  }
  const deliveryLabels={pickup:'Nhận tại cửa hàng',local:'Giao nội thành',regional:'Giao ngoại vùng'};
  const statusLabels={reserved:'Đã tiếp nhận',packing:'Đang chuẩn bị',ready:'Sẵn sàng giao',cancelled:'Đã hủy'};
  const payLabels={unpaid:'Chưa thanh toán'};
  const reloadState=()=>state=getApi().getState();
  const products=()=>Array.isArray(state.products)?state.products:[];
  const categories=()=>state.categories||{'':'Tất cả'};
  const orders=()=> (state.orders||[]).filter(o=>(o.owner||'guest')===state.account);
  const isMember=()=>state.account==='member';
  const sampleAddresses=delivery=>state.sampleAddresses?.[delivery]||[];
  const sampleLabel=o=>sampleAddresses(o.delivery).find(a=>a.id===o.address)?.label||sampleAddresses(o.delivery)[0]?.label||'Điểm nhận mẫu';
  const productById=id=>products().find(p=>same(p.id,id));
  const variantBySku=sku=>products().flatMap(p=>(p.variants||[]).map(v=>({p,v}))).find(x=>same(x.v.sku,sku));
  const variants=p=>Array.isArray(p?.variants)?p.variants:[];
  const firstVariant=p=>variants(p).find(v=>Number(v.stock)>0)||variants(p)[0];
  const saleable=p=>p&&p.status!=='archived'&&p.status!=='inactive'&&!p.archived;
  const src=x=>{let p=String(x??'');if(p.startsWith('photos/'))p='assets/'+p;if(p.startsWith('./'))p=p.slice(2);if(/^assets\/photos\/[a-zA-Z0-9_.-]+\.jpg$/i.test(p))return './'+p;return './assets/photos/vn-kitchen.jpg';};
  const img=(image,extra='')=>'<img src="'+esc(src(image?.src))+'" alt="'+esc(image?.alt||'Sản phẩm gốm NƯƠNG')+'" '+extra+'>';
  function hash(page,params={}){
    const q=new URLSearchParams();
    Object.entries(params).forEach(([k,v])=>{if(v!==undefined&&v!==null&&v!=='')q.set(k,String(v));});
    return '#'+page+(q.size?'?'+q.toString():'');
  }
  function parseRoute(){
    const raw=location.hash.slice(1)||'home',i=raw.indexOf('?');
    const path=i<0?raw:raw.slice(0,i),params=new URLSearchParams(i<0?'':raw.slice(i+1));
    let [page,id]=path.split('/');
    if(!['home','catalog','product','cart','checkout','orders','account','receipt','admin','about','guide'].includes(page))page='home';
    try{id=decodeURIComponent(id||'')}catch{id=''}
    return {page,id,params};
  }
  function navigate(page,params={},replace=false){
    const h=hash(page,params);
    if(replace){history.replaceState(null,'',h);render();}
    else if(location.hash!==h)location.hash=h;
    else render();
  }
  const btn=(text,action,extra='',cl='primary')=>'<button type="button" class="btn btn-'+cl+'" data-action="'+esc(action)+'"'+(extra?' '+extra:'')+'>'+esc(text)+'</button>';
  const link=(text,path,cl='secondary')=>'<a class="btn btn-'+cl+'" href="'+esc(path)+'">'+esc(text)+'</a>';
  const info=(text,kind='info')=>'<div class="inline-notice alert-'+kind+'" role="status">'+esc(text)+'</div>';
  const empty=(title,copy,action='')=>'<div class="empty-state"><h2>'+esc(title)+'</h2><p>'+esc(copy)+'</p>'+action+'</div>';
  const section=(kicker,title,action='')=>'<div class="section-head"><div><p class="section-kicker">'+esc(kicker)+'</p><h2>'+esc(title)+'</h2></div>'+action+'</div>';
  const badge=status=>'<span class="badge badge-'+esc(status||'neutral')+'">'+esc(statusLabels[status]||status||'')+'</span>';
  const toastScope=page=>page==='admin'?'admin':'storefront';
  function clearOtherScope(nextScope){
    if(!toastStack)return;
    toastStack.querySelectorAll('[data-nuong-scope]').forEach(item=>{
      if(item.dataset.nuongScope!==nextScope)item.remove();
    });
  }
  // Find a free horizontal band before falling back to an edge, even on the CSV screen.
  function positionToast(){
    if(!toastStack.children.length)return;
    const {left,right,height}=toastStack.getBoundingClientRect();
    const lo=Math.max(12,$('site-header').getBoundingClientRect().bottom+6),hi=innerHeight-height-12;
    const controls=[];
    for(const node of document.querySelectorAll('main :is(button,input,a,select,summary,h1,.metric-card strong),footer a')){
      const r=node.getBoundingClientRect();
      if(r.width&&r.right>left&&r.left<right&&r.bottom>0&&r.top<innerHeight)
        controls.push({y:r.top-5,b:r.bottom+5,w:node.matches('.btn-primary,[data-admin-action=export],[data-action=refresh-order],:focus')?200:1});
    }
    const edges=innerWidth<761?[lo,hi]:[hi,lo];
    let best=Infinity,top=hi;
    for(const y of edges.concat(controls.flatMap(x=>[x.b,x.y-height]))){
      if(y<lo||y>hi)continue;
      const score=controls.reduce((n,x)=>n+(x.y<y+height&&x.b>y?x.w:0),0);
      if(score<best){best=score;top=y;}
      if(!score)break;
    }
    toastStack.style.top=Math.max(8,Math.round(top))+'px';
  }
  new ResizeObserver(positionToast).observe(toastStack);
  let raf=0;
  function queueToast(){
    if(toastStack.childElementCount&&!raf)raf=requestAnimationFrame(()=>{raf=0;positionToast();});
  }
  addEventListener('scroll',queueToast,{passive:true});addEventListener('resize',queueToast);
  function toast(message,type='success'){
    if(!message||!toastStack)return;
    const scope=toastScope(route.page);
    // Deduplicate repeated messages within the same workspace, not unrelated warnings.
    toastStack.querySelectorAll('[data-nuong-scope]').forEach(item=>{
      if(item.dataset.nuongScope===scope&&item.dataset.nuongType===type&&item.firstElementChild?.textContent===String(message))item.remove();
    });
    const item=document.createElement('div');item.className='toast toast-'+type;item.dataset.nuongScope=scope;item.dataset.nuongType=type;item.setAttribute('role',type==='warning'||type==='error'?'alert':'status');
    const text=document.createElement('span');text.textContent=message;item.append(text);
    const close=document.createElement('button');close.type='button';close.className='toast-close';close.textContent='×';close.setAttribute('aria-label','Đóng thông báo');close.addEventListener('click',()=>item.remove());item.append(close);toastStack.append(item);
    for(const old of toastStack.querySelectorAll('[data-nuong-scope]')){
      if(old!==item&&(old.dataset.page===route.page||['success','info'].includes(old.dataset.nuongType)))old.remove();
    }
    item.dataset.page=route.page;positionToast();
    if(type==='success'||type==='info'){
      let timer;
      const pause=()=>clearTimeout(timer);
      const start=()=>{pause();timer=setTimeout(()=>{if(!item.matches(':hover,:focus-within'))item.remove();},8000);};
      item.onmouseenter=item.onfocusin=pause;item.onmouseleave=item.onfocusout=start;start();
    }
  }
  function updateHeader(){
    const count=(state.cart||[]).reduce((n,x)=>n+(Number(x.qty)||0),0);
    if($('cart-count'))$('cart-count').textContent=count;
    const cartLink=document.querySelector('a[href="#cart"]');if(cartLink)cartLink.removeAttribute('aria-label');
    const accountEntry=$('account-entry');if(accountEntry)accountEntry.title=isMember()?'Đã vào hồ sơ mẫu':'Trải nghiệm tài khoản mẫu';
    const input=$('header-search-input');if(input&&route.page==='catalog')input.value=route.params.get('q')||'';
    else if(input&&route.page==='home')input.value='';
    document.querySelectorAll('#site-header a[href^="#"]').forEach(a=>{const active=a.getAttribute('href')==='#'+route.page;if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  }
  function confirm({title,message,label='Xác nhận',danger=false,action}){
    if(busy||dialog?.open)return;
    toastStack.replaceChildren();modalReturn=document.activeElement;modalAction=action;
    modalTitle.textContent=title;
    modalBody.innerHTML='<form id="confirm-form"><p>'+esc(message)+'</p><p class="form-error inline-notice" id="confirm-error" role="alert" tabindex="-1" hidden></p><div class="form-actions">'+btn('Quay lại','close-modal','','secondary')+'<button type="submit" class="btn btn-'+(danger?'danger':'primary')+'">'+esc(label)+'</button></div></form>';
    dialog.showModal();modalBody.querySelector('[data-action="close-modal"]').focus();
  }
  function closeModal(){if(!busy&&dialog?.open)dialog.close();}
  dialog?.addEventListener('cancel',ev=>{if(busy)ev.preventDefault();});
  modalClose?.addEventListener('click',closeModal);
  dialog?.addEventListener('close',()=>{if(!dialog.open){modalAction=null; if(modalReturn?.isConnected)modalReturn.focus();modalReturn=null;if(getApi().getState().revision!==state.revision)render();}});
  modalBody?.addEventListener('click',e=>{if(e.target.closest('[data-action="close-modal"]'))closeModal();});
  modalBody?.addEventListener('submit',async e=>{
    if(e.target.id!=='confirm-form')return;e.preventDefault();if(busy||!modalAction)return;
    busy=true;const b=e.target.querySelector('[type=submit]');b.disabled=true;
    const err=$('confirm-error');err.hidden=true;
    try{
      await modalAction();
      if(dialog.open)dialog.close();
    }catch(e){err.textContent=e.message||'Không thể thực hiện thao tác.';err.hidden=false;err.focus();}
    finally{busy=false;if(b.isConnected)b.disabled=false;}
  });
  function refreshDetail(){
    const old=app.querySelector('.product-copy'),active=old.contains(document.activeElement);
    const copy=fragment(detail()).querySelector('.product-copy');
    if(!copy)return render();
    old.replaceWith(copy);
    if(active)copy.querySelector('.variant-btn.active')?.focus({preventScroll:true});
    accent(copy.querySelector('.detail-price'));
  }
  function refreshShop(){
    syncHeader();
    if(route.page==='product')return refreshDetail();
    if(!['cart','checkout'].includes(route.page))return;
    if(!state.cart.length){render();app.querySelector('.empty-state a')?.focus();return;}
    const next=fragment(route.page==='cart'?cart():checkout());
    function replace(selector){
      const old=app.querySelector(selector),fresh=next.querySelector(selector);
      if(old&&fresh&&old.outerHTML!==fresh.outerHTML)old.replaceWith(fresh);
    }
    replace('.summary-card');
    const sampleFocus=app.querySelector('.sample-recipient')?.contains(document.activeElement)?document.activeElement.value:null;
    replace('.sample-recipient');if(sampleFocus)[...app.querySelectorAll('[name=sampleAddress]')].find(x=>x.value===sampleFocus)?.focus({preventScroll:true});
    accent(app.querySelector('.summary-total strong'));
    if(route.page==='cart'){
      for(const old of app.querySelectorAll('.cart-line')){
        const fresh=[...next.querySelectorAll('.cart-line')].find(x=>x.dataset.sku===old.dataset.sku);
        if(!fresh){old.remove();continue;}
        if(old.outerHTML!==fresh.outerHTML){
          const active=old.contains(document.activeElement);old.replaceWith(fresh);
          if(active)fresh.querySelector('select')?.focus({preventScroll:true});
        }
      }
      replace('.cart-warning');
      const code=$('coupon-form').elements.code;
      const dirty=code.value!==code.defaultValue&&!$('coupon-form').contains(document.activeElement);
      replace('#coupon-form');
      if(dirty)$('coupon-form').elements.code.value=code.value;
    }
  }
  function run(action,message,tone='success'){
    if(busy)return false;
    busy=true;
    try{const result=action();refreshShop();toast(typeof message==='function'?message(result):message,typeof tone==='function'?tone(result):tone);return true;}
    catch(e){toast(e?.message||'Chưa thực hiện được thao tác. Vui lòng kiểm tra lại.','error');return false;}
    finally{busy=false;}
  }
  const itemName=sku=>{const x=variantBySku(sku);return x?x.p.name+' · '+x.v.label:'sản phẩm đã chọn';};
  const productLink=(p,v)=>hash('product/'+encodeURIComponent(p.id),{sku:v?.sku});
  const selected=p=>variants(p).find(x=>x.sku===readUI('men.'+p.id))||firstVariant(p);
  function switchGlaze(b){
    const {p,v}=variantBySku(b.dataset.sku),el=b.closest('.product-card');
    saveUI('men.'+p.id,v.sku);
    const copy=fragment(card(p));
    el.querySelectorAll('a').forEach(a=>a.href=productLink(p,v));
    el.querySelectorAll('[data-action=card-glaze]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    for(const selector of ['.card-choice p','.product-meta','.product-actions'])el.querySelector(selector).innerHTML=copy.querySelector(selector).innerHTML;
    accent(el.querySelector('.price'));el.dataset.price=v.price;
    const sort=route.params.get('sort');
    if(route.page==='catalog'&&['price-asc','price-desc'].includes(sort)){
      const grid=el.parentElement;
      grid.append(...[...grid.children].sort((a,b)=>(sort==='price-asc'?1:-1)*(a.dataset.price-b.dataset.price)));
      b.focus();
    }
  }
  function card(p){
    const v=selected(p);if(!v)return '';
    const inStock=Number(v.stock)>0, image=p.images?.[0];
    return '<article class="product-card" data-price="'+v.price+'" data-product="'+esc(p.id)+'"><a class="product-image" href="'+esc(productLink(p,v))+'">'+img(image,'loading="lazy"')+'</a><div class="product-info"><p class="section-kicker">'+esc(categories()[p.category]||'Đồ gốm')+'</p><h3><a href="'+esc(productLink(p,v))+'">'+esc(p.name)+'</a></h3><div class="card-choice"><p class="muted">'+esc(v.label)+'</p><div class="card-glazes">'+p.variants.map(x=>'<button type="button" data-action="card-glaze" data-sku="'+esc(x.sku)+'" title="'+esc(x.label)+'" aria-label="'+esc(x.label+' · '+p.name+(x.stock?'':' · Hết hàng'))+'" aria-pressed="'+(v.sku===x.sku)+'"><i class="glaze" style="background:'+safeColor(x.color)+'"></i></button>').join('')+'</div></div><div class="product-meta"><strong class="price">'+money(v.price)+'</strong><span class="stock-note">'+(inStock?'Còn hàng':'Hết hàng')+'</span></div><div class="product-actions">'+link('Xem chi tiết',productLink(p,v),'secondary')+(inStock?btn('Thêm vào giỏ','quick-add','data-sku="'+esc(v.sku)+'"'):'')+'</div></div></article>';
  }
  const heroSlides=[
    ['vn-pottery-room','Những tầng kệ gốm mộc dưới ánh nắng'],
    ['vn-tea-hero','Ấm gốm và chén trà trên bàn'],
    ['vn-kitchen','Chồng chén bên bếp ấm']
  ];
  let visible=true,watch,remaining=4600,due=0;
  function heroMarkup(){
    return '<section class="hero" aria-label="Bộ sưu tập NƯƠNG"><div class="hero-media">'+
      heroSlides.map(([file,alt],i)=>'<div class="hero-slide'+(i===slide?' active':'')+'" aria-hidden="'+(i!==slide)+'">'+img({src:'assets/photos/'+file+'.jpg',alt},i===slide?'fetchpriority="high"':'fetchpriority="low" decoding="async"')+'</div>').join('')+
      '<div class="hero-controls"><div class="hero-dots">'+heroSlides.map(([file,alt],i)=>'<button class="hero-dot" type="button" data-action="hero-slide" data-slide="'+i+'" aria-label="0'+(i+1)+' '+esc(alt)+'" aria-pressed="'+(i===slide)+'">0'+(i+1)+'</button>').join('')+'</div>'+
      '<button type="button" data-action="hero-toggle" aria-label="Tạm dừng chuyển ảnh"></button></div></div>'+
      '<div class="hero-copy"><p class="section-kicker">Gốm đời thường</p><h1>Gốm cho <em>nhà mình.</em></h1><p>Từ chén trà buổi sớm đến mâm cơm chiều.</p>'+link('Khám phá bộ sưu tập',hash('catalog'),'primary')+'</div></section>';
  }
  function showSlide(n){
    const hero=app.querySelector('.hero');if(!hero)return;
    const items=hero.querySelectorAll('.hero-slide');
    if(!items[n].querySelector('img').naturalWidth)return;
    slide=n;
    items.forEach((el,i)=>{
      el.classList.toggle('active',i===n);el.setAttribute('aria-hidden',String(i!==n));
      hero.querySelectorAll('.hero-dot')[i].setAttribute('aria-pressed',String(i===n));
    });
  }
  function syncHero(){
    const hero=app.querySelector('.hero');if(!hero)return;
    const playing=autoSlide&&!motion.matches&&visible&&!document.hidden;
    const toggle=hero.querySelector('[data-action=hero-toggle]');
    toggle.hidden=motion.matches;
    toggle.title=autoSlide?'Tạm dừng chuyển ảnh':'Tiếp tục chuyển ảnh';
    toggle.setAttribute('aria-label',toggle.title);
    toggle.dataset.playing=String(autoSlide);
    hero.classList.toggle('moving',playing);
    if(slideTimer&&!playing){
      clearTimeout(slideTimer);slideTimer=0;
      remaining=Math.max(100,due-performance.now());
    }else if(!slideTimer&&playing){
      due=performance.now()+remaining;
      slideTimer=setTimeout(()=>{
        slideTimer=0;remaining=4600;
        if(!document.hidden&&autoSlide&&visible&&!motion.matches)showSlide((slide+1)%heroSlides.length);
        syncHero();
      },remaining);
    }
  }
  function startHero(){
    visible=true;remaining=4600;
    watch=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;syncHero();});
    watch.observe(app.querySelector('.hero'));syncHero();
  }
  motion.addEventListener('change',()=>{autoSlide=!motion.matches&&readUI('paused')!=='1';syncHero();});
  document.addEventListener('visibilitychange',syncHero);
  function home(){
    const list=products().filter(saleable);
    const covers={ly:'vn-cup',bat:'vn-bowl',dia:'vn-dishes','trang-tri':'vn-vase'};
    return heroMarkup()+
      '<section class="section category-section"><h2 class="sr-only">Chọn theo nhóm</h2><div class="category-grid">'+Object.entries(categories()).filter(([id])=>id&&list.some(p=>p.category===id)).map(([id,label])=>'<a class="chip category-card" href="'+esc(hash('catalog',{category:id}))+'"><img src="./assets/photos/'+covers[id]+'.jpg" alt="" loading="lazy">'+esc(label)+'<span aria-hidden="true">↗</span></a>').join('')+'</div></section>'+
      '<section class="section">'+section('Bộ sưu tập','Chọn dáng, chọn men',link('Xem tất cả',hash('catalog'),'secondary'))+
      (list.length?'<div class="product-grid">'+list.map(card).join('')+'</div>':empty('Chưa có sản phẩm','Bộ sưu tập đang được cập nhật.'))+'</section>'+
      '<section class="section story-section"><div><p class="section-kicker">Gợi ý chọn gốm</p><h2>Từ đất đến bàn ăn.</h2><p>Chọn dáng theo cách dùng, rồi so màu men và kích thước của từng món.</p>'+link('Cách chọn gốm',hash('guide'))+'</div>'+img({src:'assets/photos/vn-pottery.jpg',alt:'Đôi tay tạo dáng gốm trên bàn xoay'},'loading="lazy"')+'</section>';
  }
  function catalog(){
    const q=route.params.get('q')||'', category=route.params.get('category')||'', glaze=route.params.get('glaze')||'', sort=route.params.get('sort')||'name';
    const rangeMin=route.params.get('min')||'',rangeMax=route.params.get('max')||'';
    const stock=route.params.get('stock')==='1';
    const match=norm(q),lo=rangeMin===''?null:Number(rangeMin),hi=rangeMax===''?null:Number(rangeMax);
    const rangeInvalid=lo!==null&&(!Number.isInteger(lo)||lo<0)||hi!==null&&(!Number.isInteger(hi)||hi<0)||lo!==null&&hi!==null&&lo>hi;
    let list=rangeInvalid?[]:products().filter(p=>saleable(p)&&(!match||norm([p.name,p.tag,p.desc,p.shape,categories()[p.category]].join(' ')).includes(match))&&(!category||p.category===category));
    const candidate=p=>variants(p).filter(v=>(!glaze||v.glaze===glaze)&&(!stock||Number(v.stock)>0)&&(lo===null||Number(v.price)>=lo)&&(hi===null||Number(v.price)<=hi));
    const chosen=p=>selected({...p,variants:candidate(p)});
    list=list.filter(p=>chosen(p));if(sort==='price-asc')list.sort((a,b)=>Number(chosen(a).price)-Number(chosen(b).price));else if(sort==='price-desc')list.sort((a,b)=>Number(chosen(b).price)-Number(chosen(a).price));else list.sort((a,b)=>String(a.name).localeCompare(String(b.name),'vi'));
    const glazes=[...new Map(products().flatMap(p=>variants(p)).map(v=>[v.glaze,v.label])).entries()];
    const opt=(arr,val)=>arr.map(([k,v])=>'<option value="'+esc(k)+'"'+(same(k,val)?' selected':'')+'>'+esc(v)+'</option>').join('');
    const filterCards=list.map(p=>{
      return card({...p,variants:candidate(p)});
    }).join('');
    return '<section class="section"><p class="section-kicker">BỘ SƯU TẬP NƯƠNG</p><h1>Chọn gốm cho nhà.</h1><p class="muted">Tìm theo màu men, công dụng hoặc ngân sách.</p>'+
      '<details class="catalog-options"'+(innerWidth>760||rangeInvalid?' open':'')+'><summary>Bộ lọc và sắp xếp</summary><form id="catalog-filter" class="filter-bar toolbar"><label class="field"><span>Tìm sản phẩm</span><input type="search" name="q" value="'+esc(q)+'" placeholder="Tên gốm…"></label><label class="field"><span>Danh mục</span><select name="category">'+opt(Object.entries(categories()),category)+'</select></label><label class="field"><span>Màu men</span><select name="glaze">'+opt([['','Tất cả màu men'],...glazes],glaze)+'</select></label><label class="field"><span>Sắp xếp</span><select name="sort">'+opt([['name','Tên A–Z'],['price-asc','Giá thấp đến cao'],['price-desc','Giá cao đến thấp']],sort)+'</select></label><label class="field"><span>Giá từ (₫)</span><input type="number" min="0" step="1" name="min" value="'+esc(rangeMin)+'" placeholder="0"></label><label class="field"><span>Đến (₫)</span><input type="number" min="0" step="1" name="max" value="'+esc(rangeMax)+'" placeholder="Không giới hạn"></label><label class="checkbox-field"><input type="checkbox" name="stock" value="1"'+(stock?' checked':'')+'> Còn hàng</label><button class="btn btn-primary" type="submit">Lọc sản phẩm</button>'+link('Bỏ lọc',hash('catalog'),'ghost')+'</form></details><div class="catalog-results"><h2 class="sr-only">Kết quả tìm kiếm</h2>'+
      (rangeInvalid?info('Khoảng giá không hợp lệ. Chọn giá từ nhỏ hơn hoặc bằng giá đến.','warning'):'')+
      '<p class="muted catalog-summary" aria-live="polite">'+list.length+' sản phẩm'+esc([q,Object.hasOwn(categories(),category)&&category?categories()[category]:'',glazes.find(([k])=>k===glaze)?.[1],stock?'Còn hàng':'',rangeMin?'Từ '+money(lo):'',rangeMax?'Đến '+money(hi):''].filter(Boolean).map(x=>' · '+x).join(''))+(route.params.size?' <a class="text-link" href="#catalog">Xóa bộ lọc</a>':'')+'</p>'+
      (list.length?'<div class="product-grid">'+filterCards+'</div>':empty('Chưa có món gốm phù hợp','Thay đổi từ khóa hoặc bộ lọc để tiếp tục.',link('Xem tất cả',hash('catalog'),'secondary')))+'</div></section>';
  }
  function detail(){
    const p=productById(route.id);if(!saleable(p))return '<section class="section">'+empty('Món gốm không còn bán','Hãy chọn một sản phẩm khác trong bộ sưu tập.',link('Bộ sưu tập',hash('catalog'),'primary'))+'</section>';
    const v=variants(p).find(x=>same(x.sku,route.params.get('sku')))||firstVariant(p);if(!v)return '<section class="section">'+empty('Sản phẩm chưa sẵn sàng','Vui lòng chọn món gốm khác.',link('Xem sản phẩm',hash('catalog')))+'</section>';
    activeImage=route.params.get('photo')==='1'?1:0;
    const photos=p.images||[],image=photos[activeImage]||photos[0],held=state.cart.find(l=>l.sku===v.sku)?.qty||0;
    const stock=Math.max(0,Math.min(20,v.stock)-held);
    productQty=Math.max(1,Math.min(stock,Number(readUI('qty.'+v.sku))||1));
    return '<section class="section"><div class="breadcrumb"><a href="#home">Trang chủ</a> / <a href="#catalog">Bộ sưu tập</a> / '+esc(p.name)+'</div>'+
      '<div class="product-detail"><div class="product-gallery"><div class="gallery-main">'+img(image,'fetchpriority="high"')+'<button class="gallery-zoom" data-action="zoom" type="button" aria-label="Phóng to ảnh" aria-haspopup="dialog"></button></div><div class="thumb-grid">'+photos.map((i,n)=>'<button type="button" class="thumb-button'+(n===activeImage?' active':'')+'" data-action="photo" data-index="'+n+'" aria-label="Xem ảnh '+(n+1)+'" aria-pressed="'+String(n===activeImage)+'">'+img(i,'loading="lazy"')+'</button>').join('')+'</div><p class="gallery-caption">Ảnh minh họa dáng gốm. Xem màu ở mục chọn men.</p></div>'+
      '<div class="product-copy"><p class="section-kicker">'+esc(categories()[p.category]||'Gốm NƯƠNG')+'</p><h1>'+esc(p.name)+'</h1><p class="muted">'+esc(p.tag||'')+'</p><p class="price detail-price">'+money(v.price)+'</p><p>'+esc(p.desc||'')+'</p>'+
      '<div class="variant-list"><h2>Chọn màu men</h2>'+variants(p).map(x=>'<button type="button" class="variant-btn'+(same(x.sku,v.sku)?' active':'')+'" data-action="variant" data-sku="'+esc(x.sku)+'" aria-pressed="'+String(same(x.sku,v.sku))+'"><span class="swatch" aria-hidden="true" style="background:'+safeColor(x.color)+'"></span>'+esc(x.label)+(Number(x.stock)<=0?' · Hết hàng':'')+'</button>').join('')+'</div>'+
      '<form id="add-product" class="product-actions"><input type="hidden" name="sku" value="'+esc(v.sku)+'"><div class="field"><label for="product-qty">Số lượng</label><div class="qty-control"><button type="button" data-action="qty-minus" aria-label="Giảm số lượng"'+(stock<=0?' disabled':'')+'>−</button><input name="qty" id="product-qty" type="number" min="1" max="'+Math.max(1,stock)+'" value="'+productQty+'" required'+(stock<=0?' disabled':'')+'><button type="button" data-action="qty-plus" aria-label="Tăng số lượng"'+(stock<=0?' disabled':'')+'>+</button></div></div><button class="btn btn-primary" type="submit"'+(stock<=0?' disabled':'')+'>'+(stock>0?'Thêm vào giỏ':v.stock?'Đã đủ số lượng':'Hết hàng')+'</button></form>'+(held?link('Xem giỏ hàng',hash('cart')):'')+
      '<p class="stock-note">'+(v.stock?'Còn '+v.stock+' món'+(v.stock>20?' · Tối đa 20 mỗi men':'')+(held?' · Trong giỏ '+held:''):'Men này đã hết hàng.')+'</p><dl class="detail-grid"><div><dt>Dáng gốm</dt><dd>'+esc(p.shape||'—')+'</dd></div><div><dt>Kích thước</dt><dd>'+esc(p.measure||'—')+'</dd></div></dl>'+
      '</div></div></section>';
  }
  function safeColor(x){return /^#[0-9a-f]{3,8}$/i.test(String(x))?String(x):'#b8aa91';}
  function quote(){return getApi().quote();}
  const couponValue=q=>typeof q.coupon==='string'?q.coupon:(q.coupon?.code||state.coupon?.code||(typeof state.coupon==='string'?state.coupon:''));
  const summaryRow=(key,val,negative=false)=>'<div class="summary-row"><span>'+esc(key)+'</span><strong>'+(negative&&Number(val)>0?'− ':'')+money(val||0)+'</strong></div>';
  function summary(q,action=''){
    return '<section class="summary-card panel"><h2>Tóm tắt đơn</h2>'+summaryRow('Tiền hàng',q.subtotal)+summaryRow(q.campaign_id==='nhaminh'?'Mã NHAMINH':q.campaign_id==='mamcom'?'Ưu đãi đĩa':'Ưu đãi',q.discount,true)+summaryRow('Phí giao nhận',q.shipping)+((q.shipping_discount||0)>0?summaryRow('Giảm phí giao',q.shipping_discount,true):'')+'<div class="summary-row summary-total"><span>Tổng cộng</span><strong>'+money(q.total)+'</strong></div>'+action+'</section>';
  }
  const errorText=q=>Array.isArray(q.errors)&&q.errors.length?q.errors.map(x=>typeof x==='string'?x:String(x?.message||'Dữ liệu giỏ cần kiểm tra')).join(' · '):'';
  function cart(){
    const q=quote(),lines=q.lines||[];
    const promo=state.promo,hasAvailableCoupon=!!promo&&promo.remainingOrders>0&&promo.remainingUnits>0&&promo.perCustomerUsed<1;
    const couponHint=hasAvailableCoupon?'<p id="coupon-hint" class="muted">Mã ưu đãi hiện có: <strong>NHAMINH</strong> · Giảm 15% từ 300.000\u00a0₫, tối đa 100.000\u00a0₫. Giữ ưu đãi cao hơn nếu đĩa đang giảm giá.</p>':'';
    if(!lines.length)return '<section class="section"><p class="section-kicker">GIỎ HÀNG</p><h1>Món gốm của bạn.</h1>'+empty('Giỏ đang trống','Chọn những món gốm bạn yêu cho ngôi nhà của mình.',link('Tiếp tục mua sắm',hash('catalog'),'primary'))+'</section>';
    const cartLines=lines.map(l=>{
      const x=variantBySku(l.sku),stock=l.status&&l.status!=='active'?0:Math.max(0,Math.min(20,Number(l.stock)||0));
      const qtys=Array.from({length:stock},(_,i)=>i+1);
      const opts=(l.qty>stock?'<option selected disabled value="'+esc(l.qty)+'">'+esc(l.qty)+' · vượt tồn</option>':'')+qtys.map(n=>'<option value="'+n+'"'+(same(n,l.qty)?' selected':'')+'>'+n+'</option>').join('');
      return '<article class="cart-line" data-sku="'+esc(l.sku)+'"><div class="cart-thumb">'+img(x?.p.images?.[0],'loading="lazy"')+'</div><div class="cart-info"><h3>'+(x&&saleable(x.p)?'<a href="'+esc(productLink(x.p,x.v))+'">'+esc(l.name)+'</a>':esc(l.name))+'</h3><p class="muted">'+esc(l.label)+'</p><p class="price">'+money(l.price)+'</p><p class="stock-note">'+(l.status&&l.status!=='active'?'Đã ngừng bán':stock>0?'Còn '+l.stock+' món':'Không còn hàng')+'</p></div><div class="cart-actions">'+(stock>0?'<label class="field"><span>Số lượng</span><select data-cart-qty="'+esc(l.sku)+'" aria-label="Số lượng '+esc(l.name)+'">'+opts+'</select></label>':'')+'<strong>'+money(l.total)+'</strong>'+btn('Bỏ món','remove-cart','data-sku="'+esc(l.sku)+'"','ghost')+'</div></article>';
    }).join('');
    return '<section class="section"><p class="section-kicker">GIỎ HÀNG</p><h1>Món gốm của bạn.</h1>'+
      '<div class="cart-layout"><div class="cart-lines"><h2 class="sr-only">Danh sách món</h2><div class="cart-warning">'+(q.valid===false&&errorText(q)?info(errorText(q),'warning'):'')+'</div>'+cartLines+
      '<form id="coupon-form" class="panel coupon-form"><h2>Mã ưu đãi</h2><label class="field"><span class="sr-only">Mã ưu đãi</span><input name="code" autocomplete="off" value="'+esc(couponValue(q))+'" placeholder="Nhập mã giảm giá"'+(hasAvailableCoupon?' aria-describedby="coupon-hint"':'')+'></label><button type="submit" class="btn btn-secondary">Áp dụng</button>'+(couponValue(q)?btn('Bỏ mã','remove-coupon','','ghost'):'')+couponHint+(q.coupon_message?'<p class="muted">'+esc(q.coupon_message)+'</p>':'')+'</form>'+link('Tiếp tục chọn gốm',hash('catalog'),'secondary')+'</div>'+
      summary(q,q.valid!==false?link('Kiểm tra đơn hàng',hash('checkout'),'primary'):info('Điều chỉnh giỏ để tiếp tục.','warning'))+'</div></section>';
  }
  function receiverPanel(deliveryVal){
    return '<section class="panel sample-recipient"><div class="account-eyebrow">ĐIỂM NHẬN MẪU</div><h2>Thông tin người nhận</h2><p><strong>'+(isMember()?'Khách NƯƠNG · Hồ sơ mẫu':'Khách trải nghiệm')+'</strong></p><p class="muted">'+(isMember()?'Chọn một điểm trong sổ địa chỉ mẫu.':'Bạn có thể đặt thử không cần đăng nhập.')+' Không nhập thông tin cá nhân thật.</p><fieldset class="sample-addresses"><legend>Chọn điểm nhận</legend>'+sampleAddresses(deliveryVal).map(a=>'<label class="delivery-option"><input type="radio" name="sampleAddress" value="'+esc(a.id)+'"'+(same(state.address,a.id)?' checked':'')+'><span><strong>'+esc(a.label)+'</strong><small>'+esc(a.detail)+'</small></span></label>').join('')+'</fieldset></section>';
  }
  function account(){
    const count=orders().length;
    const context=isMember()?'KHOẢNG NHỎ CỦA BẠN':'CHÀO BẠN';
    const intro=isMember()?'Mỗi món gốm, thêm một chút ấm áp cho nhà mình.':'Một hồ sơ đã chuẩn bị sẵn để bạn trải nghiệm việc mua sắm và theo dõi đơn.';
    const main=isMember()?'<article class="panel account-profile"><div class="account-monogram" aria-hidden="true">N</div><div><p class="account-eyebrow">HỒ SƠ MẪU</p><h2>Khách NƯƠNG</h2><p class="muted">Không có thông tin cá nhân hoặc mật khẩu.</p></div>'+btn('Đăng xuất','demo-signout','','secondary')+'</article>':'<article class="panel account-welcome"><p class="section-kicker">NƯƠNG · HỒ SƠ MẪU</p><h2>Gốm cho nhà mình.</h2><p>Vào hồ sơ Khách NƯƠNG chỉ bằng một lần chạm. Không cần email, số điện thoại hay mật khẩu.</p>'+btn('Vào tài khoản mẫu','demo-signin')+'<p class="muted">Bạn vẫn có thể mua sắm với tư cách khách.</p></article>';
    const book=isMember()?'<article class="panel account-address-book"><p class="account-eyebrow">SỔ ĐIỂM NHẬN</p><h2>Địa chỉ mẫu</h2><div class="account-address-grid">'+Object.entries(state.sampleAddresses||{}).filter(([k])=>k!=='pickup').flatMap(([k,all])=>all.map(a=>'<div class="account-address-card"><strong>'+esc(a.label)+'</strong><small>'+esc(a.detail)+'</small></div>')).join('')+'</div><p class="muted">Dùng khi xác nhận đơn; không có địa chỉ thực.</p></article>':'';
    return '<section class="section account-section"><p class="section-kicker">'+context+'</p><h1>'+(isMember()?'Chào Khách NƯƠNG.':'Tài khoản của bạn.')+'</h1><p class="account-intro">'+intro+'</p><div class="account-grid"><div>'+main+book+'</div><section class="panel account-summary" aria-label="Đơn hàng"><p class="account-eyebrow">ĐƠN HÀNG '+(isMember()?'HỒ SƠ MẪU':'KHÁCH')+'</p><h2>'+count+' đơn</h2><p class="muted">'+(isMember()?'Chỉ đơn đặt bằng hồ sơ mẫu hiển thị tại đây.':'Đơn của khách lưu riêng trên trình duyệt.')+'</p>'+link('Xem đơn hàng',hash('orders'),'secondary')+link('Khám phá bộ sưu tập',hash('catalog'),'ghost')+'</section></div><div class="account-reset"><p>Muốn thử lại từ đầu? Đặt lại tất cả giỏ, đơn, tồn kho và trạng thái tài khoản mẫu trên trình duyệt này.</p>'+btn('Đặt lại dữ liệu mẫu','demo-reset','','secondary')+'</div></section>';
  }
  function checkout(){
    const q=quote();if(!(q.lines||[]).length)return '<section class="section">'+empty('Giỏ đang trống','Thêm món gốm trước khi kiểm tra đơn hàng.',link('Xem sản phẩm',hash('catalog'),'primary'))+'</section>';
    const delivery=state.delivery||q.delivery||'local',deliveryVal=typeof delivery==='string'?delivery:delivery.id;
    const deliveryItems=[['pickup','Nhận tại cửa hàng','Không thu phí giao nhận'],['local','Giao nội thành','30.000\u00a0₫ · Miễn phí từ 500.000\u00a0₫'],['regional','Giao ngoại vùng','45.000\u00a0₫ · Miễn phí từ 500.000\u00a0₫']];
    return '<section class="section"><p class="section-kicker">XÁC NHẬN ĐƠN HÀNG</p><h1>Kiểm tra món gốm.</h1>'+
      '<div class="checkout-layout"><div><section class="panel"><h2>Hình thức nhận hàng</h2><p class="muted">Miễn phí giao nhận tính theo tiền hàng trước giảm.</p><div class="delivery-options">'+deliveryItems.map(([id,title,desc])=>'<label class="delivery-option"><input type="radio" name="delivery" value="'+id+'"'+(same(deliveryVal,id)?' checked':'')+'><span><strong>'+title+'</strong><small>'+desc+'</small></span></label>').join('')+'</div></section>'+receiverPanel(deliveryVal)+
      '<section class="panel"><h2>Phương thức thanh toán</h2><p><strong>Thanh toán khi nhận hàng (COD) · Mô phỏng</strong></p></section>'+
      '<section class="panel"><h2>Món gốm trong đơn</h2>'+q.lines.map(l=>'<div class="summary-row"><span>'+esc(l.name)+' · '+esc(l.label)+' × '+esc(l.qty)+'</span><strong>'+money(l.total)+'</strong></div>').join('')+link('Sửa giỏ hàng',hash('cart'),'secondary')+'</section></div>'+
      summary(q,(q.valid!==false?btn('Xác nhận đặt thử','place-order','data-revision="'+esc(q.revision)+'"','primary'):info(errorText(q)||'Giỏ hàng chưa hợp lệ. Quay về giỏ để điều chỉnh.','warning'))+'<p class="checkout-demo-note">Dự án trải nghiệm · Không phát sinh giao dịch thực tế</p>')+'</div></section>';
  }
  const orderHref=o=>hash('receipt/'+encodeURIComponent(o.id));
  function orderList(){
    const list=[...orders()].sort((a,b)=>String(b.created||'').localeCompare(String(a.created||'')));
    return '<section class="section"><p class="section-kicker">ĐƠN HÀNG CỦA TÔI</p><h1>Theo dõi món gốm.</h1><p class="muted">Xem lại những món gốm đã chọn · '+(isMember()?'Hồ sơ mẫu':'Khách trải nghiệm')+'.</p><p>'+link('Tài khoản',hash('account'),'ghost')+'</p>'+
      (list.length?'<div class="order-list">'+list.map(o=>'<article class="order-card panel"><div class="section-head"><div><h2>#'+esc(o.id)+'</h2><p class="muted">'+esc(fmtDate(o.created))+'</p></div>'+badge(o.status)+'</div><p>'+esc((o.lines||[]).map(x=>x.name+' × '+x.qty).join(' · '))+'</p><div class="summary-row"><span>'+esc(payLabels[o.payment]||'Chưa thanh toán')+'</span><strong>'+money(o.total)+'</strong></div>'+link('Xem đơn hàng',orderHref(o),'secondary')+'</article>').join('')+'</div>':empty('Bạn chưa có đơn hàng','Chọn món gốm bạn thích để tiếp tục.',link('Mua sắm',hash('catalog'),'primary')))+'</section>';
  }
  function receipt(){
    const o=orders().find(x=>same(x.id,route.id));if(!o)return '<section class="section">'+empty('Không tìm thấy đơn hàng','Mở lại đơn bằng đúng phiên khách hoặc hồ sơ mẫu đã tạo đơn.',link('Đơn hàng của tôi',hash('orders')))+'</section>';
    const steps=['reserved','packing','ready'], index=steps.indexOf(o.status);
    return '<section class="section"><p class="section-kicker">BIÊN NHẬN</p><h1>Đơn #'+esc(o.id)+'</h1><div class="receipt-layout checkout-layout"><div class="receipt-card panel"><div class="section-head"><div><h2>Trạng thái đơn</h2><p class="muted">'+esc(fmtDate(o.created))+'</p></div>'+badge(o.status)+'</div>'+
      (o.status==='cancelled'?info('Đơn đã được hủy.','warning'):'<ol class="status-list">'+steps.map((s,i)=>'<li class="status-item'+(i<=index?' complete':'')+'"><span>'+String(i+1).padStart(2,'0')+'</span>'+statusLabels[s]+'</li>').join('')+'</ol>')+
      '<p class="muted">'+esc(deliveryLabels[o.delivery]||o.delivery)+' · '+esc(sampleLabel(o))+'</p><p><strong>'+esc(payLabels[o.payment]||'Chưa thanh toán')+'</strong> · COD</p>'+
      '<div class="form-actions">'+btn('Cập nhật trạng thái','refresh-order','','secondary')+link('Đơn hàng của tôi',hash('orders'),'ghost')+'</div><h2>Chi tiết món gốm</h2>'+(o.lines||[]).map(l=>'<div class="summary-row"><span>'+esc(l.name)+' · '+esc(l.label)+' × '+esc(l.qty)+'</span><strong>'+money(l.total)+'</strong></div>').join('')+'</div>'+
      summary(o,'<p class="muted">Đơn trải nghiệm · Không thu tiền hoặc giao hàng thật.</p>'+link('Tiếp tục chọn gốm',hash('catalog'),'primary'))+'</div></section>';
  }
  function guide(){
    return '<section class="section"><p class="section-kicker">NƯƠNG · HƯỚNG DẪN</p><h1>Chọn gốm dễ hơn.</h1><div class="panel"><details name="guide" open><summary>Chọn màu men thế nào?</summary><p>Chọn màu men ở trang chi tiết sản phẩm. Mỗi màu men có giá và tồn kho riêng.</p></details><details name="guide"><summary>Xem lại đơn ở đâu?</summary><p>Vào Đơn hàng bằng đúng phiên khách hoặc tài khoản mẫu trên trình duyệt đã tạo đơn.</p></details><details name="guide"><summary>Bản trải nghiệm là gì?</summary><p>Giỏ và đơn chỉ lưu trên trình duyệt này. Không nhập thông tin thật, không thu tiền hoặc giao hàng thật.</p></details></div>'+link('Khám phá gốm',hash('catalog'),'primary')+'</section>';
  }
  function about(){return '<section class="section story-section"><div><p class="section-kicker">CÂU CHUYỆN NƯƠNG</p><h1>Gốm cho nhà mình.</h1><p>NƯƠNG gợi ý những món gốm cho bữa cơm ấm, chén trà và phút giây bình yên trong nhà.</p><p>Bản trải nghiệm mua sắm: giá, tồn kho và đơn hàng được mô phỏng; không bán hàng, thu tiền hoặc giao hàng thật. <a href="./TU-LIEU.md">Nguồn hình ảnh và chữ</a>.</p>'+link('Xem bộ sưu tập',hash('catalog'),'primary')+'</div>'+img({src:'assets/photos/vn-kitchen.jpg',alt:'Gốm cho những bữa ăn gia đình'},'loading="lazy"')+'</section>';}
  function render(){
    clearTimeout(slideTimer);watch?.disconnect();slideTimer=0;
    try{
      reloadState();
      const nextRoute=parseRoute();
      if(toastScope(route.page)!==toastScope(nextRoute.page))clearOtherScope(toastScope(nextRoute.page));
      route=nextRoute;document.body.dataset.page=route.page;updateHeader();
      const views={home,catalog,product:detail,cart,checkout,orders:orderList,account,receipt,guide,about,admin:()=>window.NuongAdmin?.render?window.NuongAdmin.render(route.params):empty('Quản lý đang tải','Tải lại trang để thử lại.')};
      app.innerHTML=views[route.page]();
      if(getApi().storageAvailable?.()===false)app.insertAdjacentHTML('afterbegin',info('Trình duyệt đang chặn lưu trữ. Thay đổi chỉ giữ trong lần mở trang này.','warning'));
      if(route.page==='admin')window.NuongAdmin?.bind?.(app,{toast,rerender:render,confirm,syncHeader});
      if(route.page==='home')startHero();queueToast();
      document.title=({home:'Trang chủ',catalog:'Bộ sưu tập',product:'Chi tiết gốm',cart:'Giỏ hàng',checkout:'Xác nhận đơn',orders:'Đơn hàng',account:'Tài khoản',receipt:'Biên nhận',admin:'Quản lý mô phỏng',guide:'Hướng dẫn',about:'Câu chuyện'}[route.page]||'NƯƠNG')+' · NƯƠNG';
    }catch(e){app.innerHTML=empty('Chưa tải được dữ liệu',e.message||'Vui lòng tải lại trang.',btn('Tải lại dữ liệu','refresh','','secondary'));}
  }
  function addCart(sku,qty=1){
    if(run(()=>getApi().addToCart(sku,qty),'Đã thêm '+itemName(sku)+' vào giỏ.')&&!motion.matches)
      $('cart-count').animate([{transform:'scale(1)'},{transform:'scale(1.22)'},{transform:'scale(1)'}],{duration:300});
  }
  function updateQty(value){
    const input=$('product-qty');if(!input)return;const n=Math.max(1,Math.min(Number(input.max)||1,Number(value)||1));
    productQty=n;input.value=n;saveUI('qty.'+input.form.elements.sku.value,n);
  }
  app.addEventListener('click',e=>{
    const b=e.target.closest('[data-action]');if(!b||busy)return;
    const action=b.dataset.action;
    switch(action){
      case 'quick-add':addCart(b.dataset.sku);break;
      case 'hero-slide':autoSlide=false;saveUI('paused',1);syncHero();showSlide(+b.dataset.slide);break;
      case 'hero-toggle':autoSlide=!autoSlide;saveUI('paused',autoSlide?0:1);syncHero();break;
      case 'card-glaze':switchGlaze(b);break;
      case 'photo':{
        activeImage=+b.dataset.index;
        route.params.set('photo',activeImage);
        history.replaceState(history.state,'',hash('product/'+encodeURIComponent(route.id),Object.fromEntries(route.params)));
        const next=fragment(img(productById(route.id).images[activeImage])).firstElementChild;
        app.querySelector('.gallery-main img').replaceWith(next);accent(next);
        for(const el of app.querySelectorAll('.thumb-button')){
          el.classList.toggle('active',el===b);el.setAttribute('aria-pressed',String(el===b));
        }
        break;
      }
      case 'zoom':{
        const image=app.querySelector('.gallery-main img');
        viewer.querySelector('img').replaceWith(image.cloneNode());
        viewer.querySelector('figcaption').textContent=image.alt+' · Ảnh minh họa';
        viewer.showModal();break;
      }
      case 'variant':{
        saveUI('men.'+route.id,b.dataset.sku);route.params.set('sku',b.dataset.sku);
        history.replaceState(history.state,'',hash('product/'+encodeURIComponent(route.id),Object.fromEntries(route.params)));
        refreshDetail();break;
      }
      case 'qty-minus':updateQty(Number($('product-qty')?.value)-1);break;
      case 'qty-plus':updateQty(Number($('product-qty')?.value)+1);break;
      case 'remove-cart':{const sku=b.dataset.sku,name=itemName(sku),rev=state.revision;confirm({title:'Bỏ món khỏi giỏ?',message:'Bỏ '+name+' khỏi giỏ hàng?',label:'Xác nhận bỏ món',danger:true,action:()=>{getApi().removeFromCart(sku,rev);refreshShop();toast('Đã bỏ '+name+' khỏi giỏ.');}});break;}
      case 'remove-coupon':if(run(()=>getApi().applyCoupon(''),'Đã bỏ mã ưu đãi.'))$('coupon-form')?.elements.code?.focus({preventScroll:true});break;
      case 'demo-signin':getApi().setDemoAccount(true);render();app.querySelector('[data-action=demo-signout]')?.focus();toast('Đã vào hồ sơ Khách NƯƠNG.');break;
      case 'demo-signout':getApi().setDemoAccount(false);render();app.querySelector('[data-action=demo-signin]')?.focus();toast('Đã trở về chế độ khách.');break;
      case 'demo-reset':confirm({title:'Đặt lại dữ liệu mẫu?',message:'Xóa giỏ và đơn đã thử, khôi phục tồn kho, giá và hồ sơ mẫu trên trình duyệt này.',label:'Đặt lại',danger:true,action:()=>{getApi().reset(state.revision);render();toast('Đã đặt lại bản trải nghiệm.');}});break;
      case 'place-order':{
        const current=quote(),rev=Number(b.dataset.revision);if(current.revision!==rev){render();toast('Giỏ hàng đã thay đổi. Kiểm tra lại trước khi đặt thử.','warning');break;}
        if(current.valid===false){toast(errorText(current)||'Giỏ chưa hợp lệ.','error');break;}
        confirm({title:'Xác nhận đặt thử',message:'Đặt thử '+current.lines.reduce((n,x)=>n+Number(x.qty),0)+' món, tổng '+money(current.total)+'? Điểm nhận: '+sampleLabel({delivery:state.delivery,address:state.address})+'. Dự án trải nghiệm · Không phát sinh giao dịch thực tế',label:'Xác nhận đơn mẫu',action:()=>{
          const o=getApi().createOrder(current.revision,true);reloadState();navigate('receipt/'+encodeURIComponent(o.id));toast('Đã tạo đơn thử #'+o.id+'.');
        }});break;
      }
      case 'refresh-order':if(state.revision!==getApi().getState().revision)render();{const o=orders().find(x=>same(x.id,route.id));if(o)toast('Đơn #'+o.id+': '+(statusLabels[o.status]||o.status)+', '+(payLabels[o.payment]||'chưa thanh toán')+'.','info');}break;
      case 'refresh':render();break;
    }
  });
  app.addEventListener('input',e=>{if(e.target.id==='product-qty')productQty=Number(e.target.value)||1;});
  app.addEventListener('change',e=>{
    if(busy)return;
    const t=e.target;
    if(t.matches('[data-cart-qty]')){
      const sku=t.dataset.cartQty,qty=Number(t.value);
      if(!run(()=>getApi().updateCart(sku,qty),'Đã cập nhật số lượng '+itemName(sku)+'.'))render();
    }else if(t.name==='delivery'&&route.page==='checkout'){
      run(()=>getApi().setDelivery(t.value),'Đã cập nhật hình thức nhận hàng.');
    }else if(t.name==='sampleAddress'&&route.page==='checkout'){
      try{getApi().setSampleAddress(t.value);refreshShop();}catch(err){render();toast(err.message||'Chưa chọn được điểm nhận mẫu.','error');}
    }else if(t.id==='product-qty'){updateQty(t.value);}
  });
  app.addEventListener('submit',e=>{
    if(busy){e.preventDefault();return;}
    const form=e.target, data=Object.fromEntries(new FormData(form));
    if(form.id==='catalog-filter'){
      e.preventDefault();
      const href=hash('catalog',data);
      history.replaceState({...history.state,y:scrollY},'');
      if(href!==location.hash)history.pushState(null,'',href);
      route=parseRoute();updateHeader();
      const next=fragment(catalog()),results=next.querySelector('.catalog-results');
      app.querySelector('.catalog-results').replaceWith(results);accent(results);
      if(!next.querySelector('.catalog-options').open){form.parentElement.open=false;form.parentElement.querySelector('summary').focus();}
    }
    else if(form.id==='add-product'){e.preventDefault();addCart(data.sku,Number(data.qty));}
    else if(form.id==='coupon-form'){
      e.preventDefault();
      const code=String(data.code||'').trim(),fromInput=document.activeElement===form.elements.code;
      if(!code){toast('Nhập mã giảm giá trước khi áp dụng.','warning');form.elements.code?.focus({preventScroll:true});return;}
      if(run(()=>getApi().applyCoupon(code),()=>{const q=quote();return q.coupon_message||'Đã áp dụng mã ưu đãi.';},()=>{const q=quote();return couponValue(q)&&q.campaign_id!=='nhaminh'?'warning':'success';})){
        const fresh=$('coupon-form');(fromInput?fresh?.elements.code:fresh?.querySelector('button[type="submit"]'))?.focus({preventScroll:true});
      }
    }
  });
  const search=$('header-search'),toggle=$('open-search');
  function expand(open){
    search.classList.toggle('expanded',open);
    toggle.setAttribute('aria-expanded',String(open));
    if(open)$('header-search-input').focus();
  }
  toggle.hidden=false;search.hidden=false;
  toggle.addEventListener('click',()=>expand(!search.classList.contains('expanded')));
  search.addEventListener('keydown',e=>{if(e.key==='Escape'&&search.classList.contains('expanded')){e.preventDefault();expand(false);toggle.focus();}});
  search.addEventListener('submit',e=>{e.preventDefault();expand(false);navigate('catalog',{q:$('header-search-input').value.trim()});});
  history.scrollRestoration='manual';
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href^="#"]');if(!a)return;
    if(a.getAttribute('href')==='#app'){e.preventDefault();app.focus();return;}
    history.replaceState({...history.state,y:scrollY},'');expand(false);
  });
  window.addEventListener('hashchange',()=>{
    if(dialog.open)closeModal();if(viewer.open)viewer.close();
    render();window.scrollTo(0,history.state?.y||0);app.focus({preventScroll:true});
    if(!motion.matches&&route.page!=='home')app.animate([{opacity:.78},{opacity:1}],{duration:190});
  });
  window.addEventListener('storage',e=>{if(e.key!==null&&e.key!==getApi().storageKey)return;if(dialog?.open&&!busy){modalAction=null;const b=modalBody.querySelector('[type=submit]');if(b)b.disabled=true;const err=$('confirm-error');if(err){err.hidden=false;err.textContent='Dữ liệu đã đổi ở tab khác. Quay lại để kiểm tra trạng thái mới.';}}else if(!busy)render();});
  window.addEventListener('pageshow',e=>{if(e.persisted)render();});
  render();
})();
