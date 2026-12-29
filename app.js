(() => {
  'use strict';
  const $=id=>document.getElementById(id), app=$('app'), toastStack=$('toast-stack'), dialog=$('modal-dialog'), modalTitle=$('modal-title'),modalBody=$('modal-body'),modalClose=$('modal-close');
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=x=>String(x??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[đĐ]/g,'d').toLowerCase().trim();
  const same=(a,b)=>String(a??'')===String(b??'');
  const money=x=>Number.isFinite(Number(x))?new Intl.NumberFormat('vi-VN').format(Number(x))+' ₫':'—';
  const fmtDate=x=>{try{return new Intl.DateTimeFormat('vi-VN',{dateStyle:'medium',timeStyle:'short'}).format(new Date(x))}catch{return String(x??'—')}};
  const getApi=()=>{if(!window.NuongDemo?.getState)throw new Error('Chưa tải được bộ sưu tập. Vui lòng tải lại trang.');return window.NuongDemo;};
  let state={}, route={page:'home',params:new URLSearchParams()}, slide=0,slideTimer=0,autoSlide=!matchMedia('(prefers-reduced-motion: reduce)').matches,busy=false,modalAction=null;
  let activeImage=0,productQty=1, productKey='', modalReturn=null, cartFilter='';
  const deliveryLabels={pickup:'Nhận tại cửa hàng',local:'Giao nội thành',regional:'Giao ngoại vùng'};
  const statusLabels={reserved:'Đã tiếp nhận',packing:'Đang chuẩn bị',ready:'Sẵn sàng giao',cancelled:'Đã hủy'};
  const payLabels={unpaid:'Chưa thanh toán'};
  const reloadState=()=>state=getApi().getState();
  const products=()=>Array.isArray(state.products)?state.products:[];
  const categories=()=>state.categories||{'':'Tất cả'};
  const orders=()=>state.orders||[];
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
    if(!['home','catalog','product','cart','checkout','orders','receipt','admin','about','guide'].includes(page))page='home';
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
    if(type==='success'||type==='info')setTimeout(()=>item.remove(),8000);
  }
  function updateHeader(){
    const count=(state.cart||[]).reduce((n,x)=>n+(Number(x.qty)||0),0);
    if($('cart-count'))$('cart-count').textContent=count;
    const cartLink=document.querySelector('a[href="#cart"]');if(cartLink)cartLink.removeAttribute('aria-label');
    const input=$('header-search-input');if(input&&route.page==='catalog')input.value=route.params.get('q')||'';
    else if(input&&route.page==='home')input.value='';
    document.querySelectorAll('#site-header a[href^="#"]').forEach(a=>{const active=a.getAttribute('href')==='#'+route.page;if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  }
  function confirm({title,message,label='Xác nhận',danger=false,action}){
    if(busy||dialog?.open)return;
    modalReturn=document.activeElement;modalAction=action;
    modalTitle.textContent=title;
    modalBody.innerHTML='<form id="confirm-form"><p>'+esc(message)+'</p><p class="form-error inline-notice" id="confirm-error" role="alert" tabindex="-1" hidden></p><div class="form-actions">'+btn('Quay lại','close-modal','','secondary')+'<button type="submit" class="btn btn-'+(danger?'danger':'primary')+'">'+esc(label)+'</button></div></form>';
    dialog.showModal();modalBody.querySelector('[data-action="close-modal"]').focus();
  }
  function closeModal(){if(!busy&&dialog?.open)dialog.close();}
  dialog?.addEventListener('cancel',ev=>{if(busy)ev.preventDefault();});
  modalClose?.addEventListener('click',closeModal);
  dialog?.addEventListener('close',()=>{if(!dialog.open){modalAction=null; if(modalReturn?.isConnected)modalReturn.focus();modalReturn=null;}});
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
  function run(action,message,tone='success'){
    if(busy)return false;
    busy=true;
    try{const result=action();reloadState();render();toast(typeof message==='function'?message(result):message,typeof tone==='function'?tone(result):tone);return true;}
    catch(e){toast(e?.message||'Chưa thực hiện được thao tác. Vui lòng kiểm tra lại.','error');return false;}
    finally{busy=false;}
  }
  const itemName=sku=>{const x=variantBySku(sku);return x?x.p.name+' · '+x.v.label:'sản phẩm đã chọn';};
  const productLink=(p,v)=>hash('product/'+encodeURIComponent(p.id),{sku:v?.sku});
  function card(p){
    const v=firstVariant(p);if(!v)return '';
    const inStock=Number(v.stock)>0, image=p.images?.[0];
    return '<article class="product-card"><a class="product-image" href="'+esc(productLink(p,v))+'">'+img(image,'loading="lazy"')+(p.tag?'<span class="product-tag">'+esc(p.tag)+'</span>':'')+'</a><div class="product-info"><p class="section-kicker">'+esc(categories()[p.category]||'Đồ gốm')+'</p><h3><a href="'+esc(productLink(p,v))+'">'+esc(p.name)+'</a></h3><p class="muted">'+esc(v.label||p.shape||'')+'</p><div class="product-meta"><strong class="price">'+money(v.price)+'</strong><span class="stock-note">'+(inStock?'Còn hàng':'Hết hàng')+'</span></div><div class="product-actions">'+link('Xem chi tiết',productLink(p,v),'secondary')+(inStock?btn('Thêm vào giỏ','quick-add','data-sku="'+esc(v.sku)+'"'):'')+'</div></div></article>';
  }
  const heroSlides=[
    {image:'assets/photos/vn-kitchen.jpg',alt:'Không gian bếp Việt với đồ gốm',kicker:'NƯƠNG · GỐM & NHỮNG NGÀY THƯỜNG',title:'Gốm cho <em>nhà mình.</em>',copy:'Từ mâm cơm ấm đến chén trà buổi sáng.',cta:'Khám phá bộ sưu tập'},
    {image:'assets/photos/vn-tea-hero.jpg',alt:'Trà và gốm trong không gian yên tĩnh',kicker:'MỘT KHOẢNG CHẬM',title:'Bình yên trong <em>từng chén trà.</em>',copy:'Những món gốm nhỏ, cho thói quen mỗi ngày.',cta:'Xem ly & tách'},
    {image:'assets/photos/vn-pottery-room.jpg',alt:'Góc phòng với bộ gốm trang trí',kicker:'MỘT GÓC NHÀ',title:'Nét gốm mộc, <em>chạm gần hơn.</em>',copy:'Chọn một món gốm vừa vặn với không gian của bạn.',cta:'Xem đồ trang trí'}
  ];
  function heroMarkup(){
    const s=heroSlides[slide];
    return '<section class="hero" aria-label="Bộ sưu tập NƯƠNG"><div class="hero-copy"><p class="section-kicker">'+esc(s.kicker)+'</p><h1>'+s.title+'</h1><p>'+esc(s.copy)+'</p>'+link(s.cta,hash('catalog',{category:slide===1?'ly':slide===2?'trang-tri':''}),'primary')+'</div><div class="hero-media">'+heroSlides.map((x,i)=>'<div class="hero-slide'+(i===slide?' active':'')+'" aria-hidden="'+String(i!==slide)+'">'+img({src:x.image,alt:x.alt},i===slide?'fetchpriority="high"':'loading="lazy"')+'</div>').join('')+'</div><div class="hero-controls"><div class="hero-dots">'+heroSlides.map((x,i)=>'<button class="hero-dot'+(i===slide?' active':'')+'" type="button" data-action="hero-slide" data-slide="'+i+'" aria-label="'+String(i+1).padStart(2,'0')+' Xem ảnh '+(i+1)+'" aria-pressed="'+String(i===slide)+'">'+String(i+1).padStart(2,'0')+'</button>').join('')+'</div>'+btn(autoSlide?'Dừng':'Phát','hero-toggle','aria-label="'+(autoSlide?'Dừng chuyển ảnh':'Phát chuyển ảnh')+'"','ghost')+'</div></section>';
  }
  function startHero(){
    clearInterval(slideTimer);slideTimer=0;
    if(route.page==='home'&&autoSlide)slideTimer=setInterval(()=>{
      if(document.hidden||dialog?.open||app.querySelector('.hero:hover')||app.querySelector('.hero:focus-within'))return;
      slide=(slide+1)%heroSlides.length;const hero=app.querySelector('.hero');if(hero)hero.outerHTML=heroMarkup();
    },4500);
  }
  function home(){
    const list=products().filter(saleable).slice(0,6);
    return heroMarkup()+
      '<section class="section">'+section('CHỌN CHO NGÀY THƯỜNG','Gốm dành cho từng góc nhà',link('Xem tất cả',hash('catalog'),'ghost'))+
      '<div class="category-grid">'+Object.entries(categories()).filter(([id])=>id).map(([id,label])=>'<a class="chip category-card" href="'+esc(hash('catalog',{category:id}))+'">'+esc(label)+' <span aria-hidden="true">↗</span></a>').join('')+'</div></section>'+
      '<section class="section">'+section('TỪ XƯỞNG GỐM','Món gốm được yêu thích',link('Tất cả sản phẩm',hash('catalog'),'secondary'))+
      '<div class="product-grid">'+list.map(card).join('')+'</div></section>'+
      '<section class="section story-section"><div><p class="section-kicker">GỐM NHÀ NƯƠNG</p><h2>Chậm lại, vừa vặn.</h2><p>Chọn đồ gốm theo màu men, kiểu dáng và thói quen sống của bạn.</p>'+link('Cách chọn gốm',hash('guide'),'secondary')+'</div>'+img({src:'assets/photos/vn-pottery-room.jpg',alt:'Góc nhà với đồ gốm'},'loading="lazy"')+'</section>';
  }
  function catalog(){
    const q=route.params.get('q')||'', category=route.params.get('category')||'', glaze=route.params.get('glaze')||'', sort=route.params.get('sort')||'name';
    const rangeMin=route.params.get('min')||'',rangeMax=route.params.get('max')||'';
    const stock=route.params.get('stock')==='1';
    const match=norm(q),lo=rangeMin===''?null:Number(rangeMin),hi=rangeMax===''?null:Number(rangeMax);
    const rangeInvalid=lo!==null&&(!Number.isInteger(lo)||lo<0)||hi!==null&&(!Number.isInteger(hi)||hi<0)||lo!==null&&hi!==null&&lo>hi;
    let list=rangeInvalid?[]:products().filter(p=>saleable(p)&&(!match||norm([p.name,p.tag,p.desc,p.shape,categories()[p.category]].join(' ')).includes(match))&&(!category||p.category===category));
    const candidate=p=>variants(p).filter(v=>(!glaze||v.glaze===glaze)&&(!stock||Number(v.stock)>0)&&(lo===null||Number(v.price)>=lo)&&(hi===null||Number(v.price)<=hi));
    const chosen=p=>candidate(p).find(v=>Number(v.stock)>0)||candidate(p)[0];
    list=list.filter(p=>chosen(p));if(sort==='price-asc')list.sort((a,b)=>Number(chosen(a).price)-Number(chosen(b).price));else if(sort==='price-desc')list.sort((a,b)=>Number(chosen(b).price)-Number(chosen(a).price));else list.sort((a,b)=>String(a.name).localeCompare(String(b.name),'vi'));
    const glazes=[...new Map(products().flatMap(p=>variants(p)).map(v=>[v.glaze,v.label])).entries()];
    const opt=(arr,val)=>arr.map(([k,v])=>'<option value="'+esc(k)+'"'+(same(k,val)?' selected':'')+'>'+esc(v)+'</option>').join('');
    const filterCards=list.map(p=>{
      const v=chosen(p);const copy={...p,variants:[v]};return card(copy);
    }).join('');
    return '<section class="section"><p class="section-kicker">BỘ SƯU TẬP NƯƠNG</p><h1>Chọn gốm cho nhà.</h1><p class="muted">Tìm theo màu men, công dụng hoặc ngân sách.</p>'+
      '<form id="catalog-filter" class="filter-bar toolbar"><label class="field"><span>Tìm sản phẩm</span><input type="search" name="q" value="'+esc(q)+'" placeholder="Tên gốm…"></label><label class="field"><span>Danh mục</span><select name="category">'+opt(Object.entries(categories()),category)+'</select></label><label class="field"><span>Màu men</span><select name="glaze">'+opt([['','Tất cả màu men'],...glazes],glaze)+'</select></label><label class="field"><span>Sắp xếp</span><select name="sort">'+opt([['name','Tên A–Z'],['price-asc','Giá thấp đến cao'],['price-desc','Giá cao đến thấp']],sort)+'</select></label><label class="field"><span>Giá từ (₫)</span><input type="number" min="0" step="1" name="min" value="'+esc(rangeMin)+'" placeholder="0"></label><label class="field"><span>Đến (₫)</span><input type="number" min="0" step="1" name="max" value="'+esc(rangeMax)+'" placeholder="Không giới hạn"></label><label class="checkbox-field"><input type="checkbox" name="stock" value="1"'+(stock?' checked':'')+'> Còn hàng</label><button class="btn btn-primary" type="submit">Lọc sản phẩm</button>'+link('Bỏ lọc',hash('catalog'),'ghost')+'</form>'+
      (rangeInvalid?info('Khoảng giá không hợp lệ. Chọn giá từ nhỏ hơn hoặc bằng giá đến.','warning'):'')+
      '<p class="muted" aria-live="polite">'+list.length+' sản phẩm phù hợp</p>'+
      (list.length?'<div class="product-grid">'+filterCards+'</div>':empty('Chưa có món gốm phù hợp','Thay đổi từ khóa hoặc bộ lọc để tiếp tục.',link('Xem tất cả',hash('catalog'),'secondary')))+'</section>';
  }
  function detail(){
    const p=productById(route.id);if(!saleable(p))return '<section class="section">'+empty('Món gốm không còn bán','Hãy chọn một sản phẩm khác trong bộ sưu tập.',link('Bộ sưu tập',hash('catalog'),'primary'))+'</section>';
    const v=variants(p).find(x=>same(x.sku,route.params.get('sku')))||firstVariant(p);if(!v)return '<section class="section">'+empty('Sản phẩm chưa sẵn sàng','Vui lòng chọn món gốm khác.',link('Xem sản phẩm',hash('catalog')))+'</section>';
    if(productKey!==p.id+'|'+v.sku){activeImage=0;productQty=1;productKey=p.id+'|'+v.sku;}
    const photos=p.images||[], image=photos[activeImage]||photos[0], stock=Math.max(0,Math.min(20,Number(v.stock)||0));
    if(stock>0)productQty=Math.max(1,Math.min(stock,productQty));else productQty=1;
    return '<section class="section"><div class="breadcrumb"><a href="#home">Trang chủ</a> / <a href="#catalog">Bộ sưu tập</a> / '+esc(p.name)+'</div>'+
      '<div class="product-detail"><div class="product-gallery"><div class="gallery-main">'+img(image,'fetchpriority="high"')+'</div><div class="thumb-grid">'+photos.map((i,n)=>'<button type="button" class="thumb-button'+(n===activeImage?' active':'')+'" data-action="photo" data-index="'+n+'" aria-label="Xem ảnh '+(n+1)+'" aria-pressed="'+String(n===activeImage)+'">'+img(i,'loading="lazy"')+'</button>').join('')+'</div></div>'+
      '<div class="product-copy"><p class="section-kicker">'+esc(categories()[p.category]||'Gốm NƯƠNG')+'</p><h1>'+esc(p.name)+'</h1><p class="muted">'+esc(p.tag||'')+'</p><p class="price detail-price">'+money(v.price)+'</p><p>'+esc(p.desc||'')+'</p>'+
      '<div class="variant-list"><h2>Chọn màu men</h2>'+variants(p).map(x=>'<button type="button" class="variant-btn'+(same(x.sku,v.sku)?' active':'')+'" data-action="variant" data-sku="'+esc(x.sku)+'" aria-pressed="'+String(same(x.sku,v.sku))+'"><span class="swatch" aria-hidden="true" style="background:'+safeColor(x.color)+'"></span>'+esc(x.label)+(Number(x.stock)<=0?' · Hết hàng':'')+'</button>').join('')+'</div>'+
      '<form id="add-product" class="product-actions"><input type="hidden" name="sku" value="'+esc(v.sku)+'"><label class="field"><span>Số lượng</span><div class="qty-control"><button type="button" data-action="qty-minus" aria-label="Giảm số lượng"'+(stock<=0?' disabled':'')+'>−</button><input name="qty" id="product-qty" type="number" min="1" max="'+Math.max(1,stock)+'" value="'+productQty+'" required'+(stock<=0?' disabled':'')+'><button type="button" data-action="qty-plus" aria-label="Tăng số lượng"'+(stock<=0?' disabled':'')+'>+</button></div></label><button class="btn btn-primary" type="submit"'+(stock<=0?' disabled':'')+'>'+(stock>0?'Thêm vào giỏ':'Hết hàng')+'</button></form>'+
      '<p class="stock-note">'+(stock>0?'Còn '+stock+' sản phẩm màu men này.':'Màu men này hiện đã hết hàng.')+'</p><dl class="detail-grid"><div><dt>Dáng gốm</dt><dd>'+esc(p.shape||'—')+'</dd></div><div><dt>Kích thước</dt><dd>'+esc(p.measure||'—')+'</dd></div></dl>'+
      '<p class="muted">Ảnh thể hiện kiểu dáng chung; xem màu men theo lựa chọn.</p></div></div></section>';
  }
  function safeColor(x){return /^#[0-9a-f]{3,8}$/i.test(String(x))?String(x):'#b8aa91';}
  function quote(){return getApi().quote();}
  const couponValue=q=>typeof q.coupon==='string'?q.coupon:(q.coupon?.code||state.coupon?.code||(typeof state.coupon==='string'?state.coupon:''));
  const summaryRow=(key,val,negative=false)=>'<div class="summary-row"><span>'+esc(key)+'</span><strong>'+(negative&&Number(val)>0?'− ':'')+money(val||0)+'</strong></div>';
  function summary(q,action=''){
    return '<aside class="summary-card panel"><h2>Tóm tắt đơn</h2>'+summaryRow('Tiền hàng',q.subtotal)+summaryRow('Ưu đãi',q.discount,true)+summaryRow('Phí giao nhận',q.shipping)+((q.shipping_discount||0)>0?summaryRow('Giảm phí giao',q.shipping_discount,true):'')+'<div class="summary-row summary-total"><span>Tổng cộng</span><strong>'+money(q.total)+'</strong></div>'+action+'</aside>';
  }
  const errorText=q=>Array.isArray(q.errors)&&q.errors.length?q.errors.map(x=>typeof x==='string'?x:String(x?.message||'Dữ liệu giỏ cần kiểm tra')).join(' · '):'';
  function cart(){
    const q=quote(),lines=q.lines||[];
    const promo=state.promo,hasAvailableCoupon=!!promo&&promo.remainingOrders>0&&promo.remainingUnits>0&&promo.perCustomerUsed<1;
    const couponHint=hasAvailableCoupon?'<p id="coupon-hint" class="muted">Mã ưu đãi hiện có: <strong>NHAMINH</strong> · Đơn từ 300.000 ₫</p>':'';
    if(!lines.length)return '<section class="section"><p class="section-kicker">GIỎ HÀNG</p><h1>Món gốm của bạn.</h1>'+empty('Giỏ đang trống','Chọn những món gốm bạn yêu cho ngôi nhà của mình.',link('Tiếp tục mua sắm',hash('catalog'),'primary'))+'</section>';
    const cartLines=lines.map(l=>{
      const x=variantBySku(l.sku),stock=l.status&&l.status!=='active'?0:Math.max(0,Math.min(20,Number(l.stock)||0));
      const qtys=Array.from({length:stock},(_,i)=>i+1);
      const opts=(l.qty>stock?'<option selected disabled value="'+esc(l.qty)+'">'+esc(l.qty)+' · vượt tồn</option>':'')+qtys.map(n=>'<option value="'+n+'"'+(same(n,l.qty)?' selected':'')+'>'+n+'</option>').join('');
      return '<article class="cart-line"><div class="cart-thumb">'+img(x?.p.images?.[0],'loading="lazy"')+'</div><div class="cart-info"><h3>'+(x&&saleable(x.p)?'<a href="'+esc(productLink(x.p,x.v))+'">'+esc(l.name)+'</a>':esc(l.name))+'</h3><p class="muted">'+esc(l.label)+'</p><p class="price">'+money(l.price)+'</p><p class="stock-note">'+(l.status&&l.status!=='active'?'Đã ngừng bán':stock>0?'Còn '+stock+' sản phẩm':'Không còn hàng')+'</p></div><div class="cart-actions">'+(stock>0?'<label class="field"><span>Số lượng</span><select data-cart-qty="'+esc(l.sku)+'" aria-label="Số lượng '+esc(l.name)+'">'+opts+'</select></label>':'')+'<strong>'+money(l.total)+'</strong>'+btn('Bỏ món','remove-cart','data-sku="'+esc(l.sku)+'"','ghost')+'</div></article>';
    }).join('');
    return '<section class="section"><p class="section-kicker">GIỎ HÀNG</p><h1>Món gốm của bạn.</h1>'+
      '<div class="cart-layout"><div class="cart-lines">'+(q.valid===false&&errorText(q)?info(errorText(q),'warning'):'')+cartLines+
      '<form id="coupon-form" class="panel coupon-form"><h2>Mã ưu đãi</h2><label class="field"><span class="sr-only">Mã ưu đãi</span><input name="code" autocomplete="off" value="'+esc(couponValue(q))+'" placeholder="Nhập mã giảm giá"'+(hasAvailableCoupon?' aria-describedby="coupon-hint"':'')+'></label><button type="submit" class="btn btn-secondary">Áp dụng</button>'+(couponValue(q)?btn('Bỏ mã','remove-coupon','','ghost'):'')+couponHint+(q.coupon_message?'<p class="muted">'+esc(q.coupon_message)+'</p>':'')+'</form>'+link('Tiếp tục chọn gốm',hash('catalog'),'secondary')+'</div>'+
      summary(q,q.valid!==false?link('Kiểm tra đơn hàng',hash('checkout'),'primary'):info('Điều chỉnh giỏ để tiếp tục.','warning'))+'</div></section>';
  }
  function checkout(){
    const q=quote();if(!(q.lines||[]).length)return '<section class="section">'+empty('Giỏ đang trống','Thêm món gốm trước khi kiểm tra đơn hàng.',link('Xem sản phẩm',hash('catalog'),'primary'))+'</section>';
    const delivery=state.delivery||q.delivery||'local',deliveryVal=typeof delivery==='string'?delivery:delivery.id;
    const deliveryItems=[['pickup','Nhận tại cửa hàng','Không thu phí giao nhận'],['local','Giao nội thành','30.000 ₫ · Miễn phí từ 500.000 ₫'],['regional','Giao ngoại vùng','45.000 ₫ · Miễn phí từ 500.000 ₫']];
    return '<section class="section"><p class="section-kicker">XÁC NHẬN ĐƠN HÀNG</p><h1>Kiểm tra món gốm.</h1>'+
      '<div class="checkout-layout"><div><section class="panel"><h2>Hình thức nhận hàng</h2><p class="muted">Chọn cách nhận hàng phù hợp.</p><div class="delivery-options">'+deliveryItems.map(([id,title,desc])=>'<label class="delivery-option"><input type="radio" name="delivery" value="'+id+'"'+(same(deliveryVal,id)?' checked':'')+'><span><strong>'+title+'</strong><small>'+desc+'</small></span></label>').join('')+'</div></section>'+
      '<section class="panel"><h2>Phương thức thanh toán</h2><p><strong>Thanh toán khi nhận hàng (COD)</strong></p></section>'+
      '<section class="panel"><h2>Món gốm trong đơn</h2>'+q.lines.map(l=>'<div class="summary-row"><span>'+esc(l.name)+' · '+esc(l.label)+' × '+esc(l.qty)+'</span><strong>'+money(l.total)+'</strong></div>').join('')+link('Sửa giỏ hàng',hash('cart'),'secondary')+'</section></div>'+
      summary(q,(q.valid!==false?btn('Xác nhận đặt thử','place-order','data-revision="'+esc(q.revision)+'"','primary'):info(errorText(q)||'Giỏ hàng chưa hợp lệ. Quay về giỏ để điều chỉnh.','warning'))+'<p class="muted">Bản trải nghiệm: không thu tiền hoặc giao hàng thật.</p>')+'</div></section>';
  }
  const orderHref=o=>hash('receipt/'+encodeURIComponent(o.id));
  function orderList(){
    const list=[...orders()].sort((a,b)=>String(b.created||'').localeCompare(String(a.created||'')));
    return '<section class="section"><p class="section-kicker">ĐƠN HÀNG CỦA TÔI</p><h1>Theo dõi món gốm.</h1><p class="muted">Xem lại những món gốm đã chọn.</p>'+
      (list.length?'<div class="order-list">'+list.map(o=>'<article class="order-card panel"><div class="section-head"><div><h2>#'+esc(o.id)+'</h2><p class="muted">'+esc(fmtDate(o.created))+'</p></div>'+badge(o.status)+'</div><p>'+esc((o.lines||[]).map(x=>x.name+' × '+x.qty).join(' · '))+'</p><div class="summary-row"><span>'+esc(payLabels[o.payment]||'Chưa thanh toán')+'</span><strong>'+money(o.total)+'</strong></div>'+link('Xem đơn hàng',orderHref(o),'secondary')+'</article>').join('')+'</div>':empty('Bạn chưa có đơn hàng','Chọn món gốm bạn thích để tiếp tục.',link('Mua sắm',hash('catalog'),'primary')))+'</section>';
  }
  function receipt(){
    const o=orders().find(x=>same(x.id,route.id));if(!o)return '<section class="section">'+empty('Không tìm thấy đơn hàng','Mở lại đơn bằng trình duyệt đã tạo đơn.',link('Đơn hàng của tôi',hash('orders')))+'</section>';
    const steps=['reserved','packing','ready'], index=steps.indexOf(o.status);
    return '<section class="section"><p class="section-kicker">BIÊN NHẬN</p><h1>Đơn #'+esc(o.id)+'</h1><div class="receipt-layout checkout-layout"><div class="receipt-card panel"><div class="section-head"><div><h2>Trạng thái đơn</h2><p class="muted">'+esc(fmtDate(o.created))+'</p></div>'+badge(o.status)+'</div>'+
      (o.status==='cancelled'?info('Đơn đã được hủy.','warning'):'<ol class="status-list">'+steps.map((s,i)=>'<li class="status-item'+(i<=index?' complete':'')+'"><span>'+String(i+1).padStart(2,'0')+'</span>'+statusLabels[s]+'</li>').join('')+'</ol>')+
      '<p class="muted">'+esc(deliveryLabels[o.delivery]||o.delivery)+'</p><p><strong>'+esc(payLabels[o.payment]||'Chưa thanh toán')+'</strong> · COD</p>'+
      '<div class="form-actions">'+btn('Cập nhật trạng thái','refresh-order','','secondary')+link('Đơn hàng của tôi',hash('orders'),'ghost')+'</div><h2>Chi tiết món gốm</h2>'+(o.lines||[]).map(l=>'<div class="summary-row"><span>'+esc(l.name)+' · '+esc(l.label)+' × '+esc(l.qty)+'</span><strong>'+money(l.total)+'</strong></div>').join('')+'</div>'+
      summary(o,'<p class="muted">Đơn trải nghiệm · Không thu tiền hoặc giao hàng thật.</p>'+link('Tiếp tục chọn gốm',hash('catalog'),'primary'))+'</div></section>';
  }
  function guide(){
    return '<section class="section"><p class="section-kicker">NƯƠNG · HƯỚNG DẪN</p><h1>Chọn gốm dễ hơn.</h1><div class="panel"><details name="guide" open><summary>Chọn màu men thế nào?</summary><p>Chọn màu men ở trang chi tiết sản phẩm. Mỗi màu men có giá và tồn kho riêng.</p></details><details name="guide"><summary>Xem lại đơn ở đâu?</summary><p>Vào Đơn hàng của tôi bằng trình duyệt đã tạo đơn.</p></details><details name="guide"><summary>Bản trải nghiệm là gì?</summary><p>Giỏ và đơn chỉ lưu trên trình duyệt này. Không nhập thông tin thật, không thu tiền hoặc giao hàng thật.</p></details></div>'+link('Khám phá gốm',hash('catalog'),'primary')+'</section>';
  }
  function about(){return '<section class="section story-section"><div><p class="section-kicker">CÂU CHUYỆN NƯƠNG</p><h1>Gốm cho nhà mình.</h1><p>NƯƠNG gợi ý những món gốm cho bữa cơm ấm, chén trà và phút giây bình yên trong nhà.</p><p>Bản trải nghiệm mua sắm: giá, tồn kho và đơn hàng được mô phỏng; không bán hàng, thu tiền hoặc giao hàng thật. <a href="./TU-LIEU.md">Nguồn hình ảnh và chữ</a>.</p>'+link('Xem bộ sưu tập',hash('catalog'),'primary')+'</div>'+img({src:'assets/photos/vn-kitchen.jpg',alt:'Gốm cho những bữa ăn gia đình'},'loading="lazy"')+'</section>';}
  function render(){
    clearInterval(slideTimer);slideTimer=0;
    try{
      reloadState();
      const nextRoute=parseRoute();
      if(toastScope(route.page)!==toastScope(nextRoute.page))clearOtherScope(toastScope(nextRoute.page));
      route=nextRoute;updateHeader();
      const views={home,catalog,product:detail,cart,checkout,orders:orderList,receipt,guide,about,admin:()=>window.NuongAdmin?.render?window.NuongAdmin.render(route.params):empty('Quản lý đang tải','Tải lại trang để thử lại.')};
      app.innerHTML=views[route.page]();
      if(getApi().storageAvailable?.()===false)app.insertAdjacentHTML('afterbegin',info('Trình duyệt đang chặn lưu trữ. Thay đổi chỉ giữ trong lần mở trang này.','warning'));
      if(route.page==='admin')window.NuongAdmin?.bind?.(app,{toast,rerender:render,confirm});
      if(route.page==='home')startHero();
      document.title=({home:'Trang chủ',catalog:'Bộ sưu tập',product:'Chi tiết gốm',cart:'Giỏ hàng',checkout:'Xác nhận đơn',orders:'Đơn hàng',receipt:'Biên nhận',admin:'Quản lý mô phỏng',guide:'Hướng dẫn',about:'Câu chuyện'}[route.page]||'NƯƠNG')+' · NƯƠNG';
    }catch(e){app.innerHTML=empty('Chưa tải được dữ liệu',e.message||'Vui lòng tải lại trang.',btn('Tải lại dữ liệu','refresh','','secondary'));}
  }
  function addCart(sku,qty=1){run(()=>getApi().addToCart(sku,qty),'Đã thêm '+itemName(sku)+' vào giỏ.');}
  function updateQty(value){
    const input=$('product-qty');if(!input)return;const n=Math.max(1,Math.min(Number(input.max)||1,Number(value)||1));
    productQty=n;input.value=n;
  }
  app.addEventListener('click',e=>{
    const b=e.target.closest('[data-action]');if(!b||busy)return;
    const action=b.dataset.action;
    switch(action){
      case 'quick-add':addCart(b.dataset.sku);break;
      case 'hero-slide':slide=Number(b.dataset.slide)||0;render();break;
      case 'hero-toggle':autoSlide=!autoSlide;render();break;
      case 'photo':activeImage=Number(b.dataset.index)||0;render();break;
      case 'variant':{const params=Object.fromEntries(route.params);params.sku=b.dataset.sku;navigate('product/'+encodeURIComponent(route.id),params,true);break;}
      case 'qty-minus':updateQty(Number($('product-qty')?.value)-1);break;
      case 'qty-plus':updateQty(Number($('product-qty')?.value)+1);break;
      case 'remove-cart':{const sku=b.dataset.sku,name=itemName(sku);confirm({title:'Bỏ món khỏi giỏ?',message:'Bỏ '+name+' khỏi giỏ hàng?',label:'Xác nhận bỏ món',danger:true,action:()=>{getApi().removeFromCart(sku);render();toast('Đã bỏ '+name+' khỏi giỏ.');}});break;}
      case 'remove-coupon':if(run(()=>getApi().applyCoupon(''),'Đã bỏ mã ưu đãi.'))$('coupon-form')?.elements.code?.focus({preventScroll:true});break;
      case 'place-order':{
        const current=quote(),rev=Number(b.dataset.revision);if(current.revision!==rev){render();toast('Giỏ hàng đã thay đổi. Kiểm tra lại trước khi đặt thử.','warning');break;}
        if(current.valid===false){toast(errorText(current)||'Giỏ chưa hợp lệ.','error');break;}
        confirm({title:'Xác nhận đặt thử',message:'Đặt thử '+current.lines.reduce((n,x)=>n+Number(x.qty),0)+' món, tổng '+money(current.total)+'? Không thu tiền hoặc giao hàng thật.',label:'Đặt đơn thử',action:()=>{
          const o=getApi().createOrder(current.revision,true);reloadState();navigate('receipt/'+encodeURIComponent(o.id));toast('Đã tạo đơn thử #'+o.id+'.');
        }});break;
      }
      case 'refresh-order':render();{const o=orders().find(x=>same(x.id,route.id));if(o)toast('Đơn #'+o.id+': '+(statusLabels[o.status]||o.status)+', '+(payLabels[o.payment]||'chưa thanh toán')+'.','info');}break;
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
    }else if(t.id==='product-qty'){updateQty(t.value);}
  });
  app.addEventListener('submit',e=>{
    if(busy){e.preventDefault();return;}
    const form=e.target, data=Object.fromEntries(new FormData(form));
    if(form.id==='catalog-filter'){e.preventDefault();navigate('catalog',data);}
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
  if($('header-search'))$('header-search').hidden=false;
  $('header-search')?.addEventListener('submit',e=>{e.preventDefault();navigate('catalog',{q:$('header-search-input')?.value?.trim()||''});});
  document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(a&&dialog?.open&&!busy)dialog.close();});
  window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);app.focus?.({preventScroll:true});});
  window.addEventListener('storage',e=>{if(!e.key||!String(e.key).toLowerCase().includes('nuong'))return;if(dialog?.open&&!busy){modalAction=null;const b=modalBody.querySelector('[type=submit]');if(b)b.disabled=true;const err=$('confirm-error');if(err){err.hidden=false;err.textContent='Dữ liệu đã đổi ở tab khác. Quay lại để kiểm tra trạng thái mới.';}}else if(!busy)render();});
  window.addEventListener('pageshow',e=>{if(e.persisted)render();});
  render();
})();
