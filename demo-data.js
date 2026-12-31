/* NƯƠNG — bản trình diễn công khai, dữ liệu mẫu chỉ trong trình duyệt.
   Không có máy chủ, tài khoản thật, thanh toán, dữ liệu cá nhân hoặc giao dịch thật. */
(() => {
  'use strict';
  const KEY='nuong.nep.preview.20261231.v1';
  const sampleAddresses={local:[{id:'local-home',label:'Nhà mẫu · Nội thành',detail:'Khu dân cư mô phỏng A'},{id:'local-studio',label:'Văn phòng mẫu · Nội thành',detail:'Điểm nhận mô phỏng B'}],regional:[{id:'regional-home',label:'Nhà mẫu · Ngoại vùng',detail:'Khu dân cư mô phỏng C'}],pickup:[{id:'pickup-store',label:'Nhận tại NƯƠNG',detail:'Điểm nhận cửa hàng mẫu'}]};
  const addresses=delivery=>sampleAddresses[delivery]||sampleAddresses.local;
  const currentOwner=s=>s.account==='member'?'member':'guest';
  const chosen=s=>addresses(s.delivery).find(a=>a.id===s.address)||addresses(s.delivery)[0];
  function normalizeAccount(s){s.account=currentOwner(s);s.address=chosen(s).id;return s;}
  const categories={'':'Tất cả',ly:'Ly & tách',bat:'Chén & bát',dia:'Đĩa','trang-tri':'Bình & trang trí'};
  const raw=[
    ['cup','Ly Sương','ly','01','Nhấp trà, uống nước mỗi ngày','Ly thấp, thành cong','Ø 8 × 8,5 cm · 230 ml','Ly nhỏ vừa tay, cho chén trà đầu ngày hay một ngụm nước mát.',180000,['vn-cup','Ly gốm nhỏ men xanh trên bàn gỗ'],['vn-tea-pour','Rót trà từ ấm gốm vào chén']],
    ['bowl','Chén cơm Bồi','bat','02','Dáng sâu, miệng rộng','Chén sâu, đáy nhỏ','Ø 15 × 6 cm · 520 ml','Dáng chén ôm nhẹ, lòng rộng cho cơm, canh hoặc món nhỏ.',245000,['vn-bowl','Chén gốm men tối trên mặt gỗ'],['vn-pho','Tô phở cùng đôi đũa, Hải Phòng']],
    ['plate','Đĩa Nắng','dia','03','Cho mâm cơm thêm đẹp','Đĩa phẳng, viền nâng','Ø 23 × 2,4 cm','Mặt đĩa rộng, viền nhẹ để bày món mặn hoặc rau trong bữa cơm nhà.',285000,['vn-dishes','Đĩa và chén gốm trắng nhìn từ trên'],['vn-meal-alt','Món Việt bày trên đĩa gốm cùng chén nước chấm']],
    ['vase','Bình hoa Lặng','trang-tri','04','Nhẹ nhàng cho góc nhà','Bình cổ hẹp, thân bầu','Ø 11 × 17 cm','Dáng bình cổ hẹp, phù hợp vài cành hoa hoặc đặt riêng trên kệ.',420000,['vn-vase','Bình gốm hoa vàng đỏ trong góc nhà'],['vase-main','Bình gốm trong không gian sống']],
    ['tallcup','Ly có quai Hiên','ly','05','Dành cho trà và cà phê','Ly trụ, quai nhỏ','Ø 8 × 11 cm · 340 ml','Dáng ly cao có quai, phù hợp nhấp trà hoặc cà phê.',220000,['tallcup-alt','Bàn tay cầm ly gốm có quai'],['mug-main','Ly có quai đặt bên bàn gỗ']],
    ['smallplate','Đĩa nhỏ Rìa','dia','06','Đựng bánh và món ăn kèm','Đĩa nhỏ có viền','Ø 15 × 2,2 cm','Đĩa nhỏ cho bánh, trái cây, món ăn kèm bên chén trà.',165000,['smallplate-alt','Đĩa tròn họa tiết men trên vải'],['vn-plate','Món ăn trên đĩa gốm, dùng đũa']]
  ];
  const glazes=[['sand','Cát ấm','#c8b695',0],['moss','Rêu dịu','#7c8c73',25000],['coal','Than mờ','#57544b',35000]];
  const clone=x=>JSON.parse(JSON.stringify(x));
  const fail=msg=>{throw new Error(msg);};
  let memory=null,persist=true;
  const stamp=()=>Date.now()*1000+Math.floor(Math.random()*1000);
  const now=()=>new Date().toISOString();
  const dayOffset=n=>new Date(Date.now()+n*86400000).toISOString();
  const integer=(v,min,max,msg)=>{if(typeof v==='string'&&/^\d+$/.test(v))v=Number(v);if(!Number.isSafeInteger(v)||v<min||v>max)fail(msg);return v;};
  function seed(){
    const products=raw.map(([id,name,category,num,tag,shape,measure,desc,price,...pics],i)=>({
      id,name,category,num,tag,shape,measure,desc,price,status:'active',
      images:pics.map(([name,alt])=>({src:'assets/photos/'+name+'.jpg',alt})),
      variants:glazes.map(([glaze,label,color,extra],j)=>({id:id+'-'+glaze,sku:id+'-'+glaze,glaze,label,color,price:price+extra,
        stock:id==='cup'&&glaze==='sand'?1:id==='plate'&&glaze==='coal'?0:(i+j)%7+3}))
    }));
    const s={version:1,revision:stamp(),nextOrder:4,products,cart:[],orders:[],coupon:'',delivery:'local',account:'guest',address:'local-home',events:[]};
    const sample=[['bowl-sand',1,'reserved','local'],['tallcup-moss',2,'packing','pickup'],['vase-coal',1,'ready','regional']];
    s.orders=sample.map(([sku,qty,status,delivery],i)=>{
      const {p,v}=find(s,sku),subtotal=v.price*qty,shipping=fee(delivery,subtotal);
      return {id:'N-MAU-'+String(i+1).padStart(4,'0'),created:dayOffset(-i),lines:[line(p,v,qty)],subtotal,discount:0,shipping,delivery_fee:shipping,shipping_discount:0,total:subtotal+shipping,status,payment:'unpaid',coupon:'',delivery,campaign_id:'',campaign_name:'',promoUnits:0,units:0,owner:'guest',address:addresses(delivery)[0].id};
    });
    return s;
  }
  function valid(s){return s&&s.version===1&&Number.isSafeInteger(s.revision)&&Number.isSafeInteger(s.nextOrder)&&Array.isArray(s.products)&&Array.isArray(s.cart)&&Array.isArray(s.orders)&&Array.isArray(s.events)&&['local','regional','pickup'].includes(s.delivery);}
  function save(s){memory=clone(s);if(persist)try{localStorage.setItem(KEY,JSON.stringify(memory));}catch(e){persist=false;}}
  function load(){
    if(persist)try{const r=localStorage.getItem(KEY);if(r){const s=JSON.parse(r);if(valid(s)){memory=normalizeAccount(s);return clone(memory);}}else memory=null;}catch(e){persist=false;}
    if(!memory||!valid(memory))save(seed());
    return clone(normalizeAccount(memory));
  }
  function find(s,sku){
    for(const p of s.products){const v=p.variants.find(v=>v.sku===sku);if(v)return {p,v};}
    fail('Không tìm thấy mã sản phẩm.');
  }
  function product(s,id){const p=s.products.find(p=>p.id===id);if(!p)fail('Không tìm thấy sản phẩm.');return p;}
  function order(s,id){const o=s.orders.find(o=>o.id===id);if(!o)fail('Không tìm thấy đơn mẫu.');return o;}
  function ensureActive(p){if(p.status!=='active')fail('Sản phẩm đã ngừng bán. Vui lòng bỏ khỏi giỏ.');}
  function checkStock(v,qty){if(qty>20)fail('Tối đa 20 món cho mỗi màu men của một sản phẩm.');if(qty>v.stock)fail('Số lượng vượt tồn kho (còn '+v.stock+'). Vui lòng kiểm tra giỏ.');}
  function bump(s){s.revision=Math.max(s.revision+1,stamp());save(s);}
  function checkRevision(s,revision){if(revision!==undefined&&revision!==null&&String(s.revision)!==String(revision))fail('Dữ liệu đã thay đổi. Hãy tải lại và kiểm tra trước khi thao tác.');}
  function event(s,kind,ref,description){s.events.unshift({created:now(),kind,ref,description});s.events=s.events.slice(0,100);}
  function promo(s){
    const active=s.orders.filter(o=>o.status!=='cancelled');
    const uses=active.filter(o=>o.campaign_id==='nhaminh'),usedOrders=uses.length,usedUnits=uses.reduce((sum,o)=>sum+o.promoUnits,0);
    const plateUsedUnits=active.filter(o=>o.campaign_id==='mamcom').reduce((sum,o)=>sum+o.promoUnits,0);
    return {usedOrders,usedUnits,maxOrders:20,maxUnits:30,perCustomerUsed:usedOrders,remainingOrders:Math.max(0,20-usedOrders),remainingUnits:Math.max(0,30-usedUnits),plateUsedUnits,plateMaxUnits:12,plateRemainingUnits:Math.max(0,12-plateUsedUnits)};
  }
  function getState(){const s=load();return clone({...s,categories,promo:promo(s),sampleAddresses});}
  function line(p,v,qty){
    const subtotal=qty*v.price;
    return {sku:v.sku,qty,name:p.name,product:p.id,product_id:p.id,glaze:v.glaze,label:v.label,color:v.color,price:v.price,stock:v.stock,status:p.status,category:p.category,image:p.images[0]?.src||'',images:p.images,line_subtotal:subtotal,line_discount:0,line_total:subtotal,total:subtotal,promo_units:0};
  }
  function fee(delivery,subtotal){return !subtotal||delivery==='pickup'||subtotal>=500000?0:delivery==='regional'?45000:30000;}
  function candidate(lines,eligible,percent,unitCap,maxDiscount,id,name){
    const ordered=lines.filter(eligible).sort((a,b)=>b.price-a.price||a.sku.localeCompare(b.sku));
    let left=unitCap,done=0,discount=0;const allocation={};
    for(const l of ordered){
      if(left<=0||discount>=maxDiscount)break;
      const n=Math.min(left,l.qty);
      for(let i=0;i<n;i++){
        const d=Math.min(Math.floor(l.price*percent/100),maxDiscount-discount);
        if(d<=0)break;
        if(!allocation[l.sku])allocation[l.sku]={discount:0,units:0};
        allocation[l.sku].discount+=d;allocation[l.sku].units++;discount+=d;done++;left--;
      }
    }
    return discount>0?{id,name,discount,units:done,allocation}:null;
  }
  function quoteState(s){
    const errors=[];
    const lines=s.cart.map(({sku,qty})=>{
      const {p,v}=find(s,sku);
      if(p.status!=='active')errors.push(p.name+' · '+v.label+' đã ngừng bán.');
      else if(qty>Math.min(v.stock,20)||qty<=0)errors.push(p.name+' · '+v.label+' chỉ còn '+v.stock+' món.');
      return line(p,v,qty);
    });
    const subtotal=lines.reduce((sum,l)=>sum+l.line_subtotal,0),shipping=fee(s.delivery,subtotal),pr=promo(s);
    let selected=null,coupon_message='';
    if(s.coupon==='NHAMINH'){
      if(subtotal<300000)coupon_message='Mã NHAMINH cần đơn từ 300.000 đ.';
      else if(pr.perCustomerUsed>=1)coupon_message='Trình duyệt này đã dùng mã NHAMINH cho một đơn chưa hủy.';
      else if(pr.remainingOrders<1||pr.remainingUnits<1)coupon_message='Mã NHAMINH đã hết hạn mức.';
      else selected=candidate(lines,l=>true,15,pr.remainingUnits,100000,'nhaminh','Ưu đãi nhà mình');
      if(selected)coupon_message='Đã áp dụng mã NHAMINH.';
      else if(!coupon_message)coupon_message='Mã NHAMINH chưa áp dụng được.';
    }
    const plate=pr.plateRemainingUnits>0&&candidate(lines,l=>l.category==='dia'&&l.status==='active',10,pr.plateRemainingUnits,Number.MAX_SAFE_INTEGER,'mamcom','Sắc men bữa cơm');
    if(plate&&(!selected||plate.discount>selected.discount)){
      if(selected)coupon_message='Ưu đãi đĩa giảm nhiều hơn. Bạn vẫn có thể dùng mã cho đơn sau.';
      selected=plate;
    }
    const discount=selected?.discount||0;
    for(const l of lines){
      const a=selected?.allocation[l.sku];
      if(a){l.line_discount=a.discount;l.line_total=l.line_subtotal-a.discount;l.total=l.line_total;l.promo_units=a.units;l.campaign_id=selected.id;l.campaign_name=selected.name;}
    }
    return {revision:s.revision,lines,subtotal,discount,shipping,delivery_fee:shipping,shipping_discount:0,total:subtotal-discount+shipping,coupon:s.coupon,coupon_message,delivery:s.delivery,campaign_id:selected?.id||'',campaign_name:selected?.name||'',promoUnits:selected?.units||0,units:selected?.units||0,valid:lines.length>0&&!errors.length,errors:lines.length?errors:['Giỏ hàng đang trống.']};
  }
  function quote(){return clone(quoteState(load()));}
  function addToCart(sku,qty=1){
    const s=load(),{p,v}=find(s,sku);
    ensureActive(p);qty=integer(qty,1,20,'Số lượng phải từ 1 đến 20.');
    const old=s.cart.find(l=>l.sku===sku),total=(old?.qty||0)+qty;
    checkStock(v,total);
    if(old)old.qty=total;else s.cart.push({sku,qty});
    bump(s);return quoteState(s);
  }
  function updateCart(sku,qty){
    const s=load(),{p,v}=find(s,sku),old=s.cart.find(l=>l.sku===sku);
    if(!old)fail('Món này không có trong giỏ.');
    ensureActive(p);qty=integer(qty,1,20,'Chọn từ 1 đến 20 hoặc dùng nút Bỏ món.');
    checkStock(v,qty);if(old.qty!==qty){old.qty=qty;bump(s);}return quoteState(s);
  }
  function removeFromCart(sku,revision){
    const s=load();checkRevision(s,revision);const index=s.cart.findIndex(l=>l.sku===sku);
    if(index<0)fail('Món này đã được bỏ khỏi giỏ.');
    s.cart.splice(index,1);if(!s.cart.length)s.coupon='';bump(s);return quoteState(s);
  }
  function applyCoupon(code=''){
    const s=load();
    if(typeof code!=='string'||code.length>32)fail('Mã ưu đãi không hợp lệ.');
    code=code.trim().toUpperCase();
    if(code&&code!=='NHAMINH')fail('Không tìm thấy mã. Hãy thử NHAMINH.');
    if(s.coupon!==code){s.coupon=code;bump(s);}return quoteState(s);
  }
  function setDelivery(delivery){
    const s=load();
    if(!['local','regional','pickup'].includes(delivery))fail('Phương thức giao nhận không hợp lệ.');
    if(s.delivery!==delivery){s.delivery=delivery;s.address=addresses(delivery)[0].id;bump(s);}return quoteState(s);
  }
  function setSampleAddress(id){const s=load();if(!addresses(s.delivery).some(a=>a.id===id))fail('Chọn điểm nhận mẫu hợp lệ.');if(s.address!==id){s.address=id;bump(s);}return quoteState(s);}
  function setDemoAccount(member){if(typeof member!=='boolean')fail('Trạng thái trải nghiệm không hợp lệ.');const s=load(),next=member?'member':'guest';if(s.account!==next){s.account=next;bump(s);}return getState();}
  function createOrder(revision,confirm=false){
    const s=load();
    if(confirm!==true)fail('Cần xác nhận đặt đơn thử.');
    if(revision===undefined||revision===null)fail('Vui lòng kiểm tra lại giỏ trước khi đặt đơn.');
    const prior=s.orders.find(o=>o.quoteRevision!==undefined&&String(o.quoteRevision)===String(revision));
    if(prior){if((prior.owner||'guest')!==currentOwner(s))fail('Đơn đã thuộc phiên trải nghiệm khác.');return clone(prior);}
    checkRevision(s,revision);
    const q=quoteState(s);
    if(!q.valid)fail(q.errors.join(' '));
    if(s.orders.length>=500)fail('Đã đạt giới hạn đơn mẫu. Hãy đặt lại bản trình diễn khi cần.');
    for(const l of q.lines){const {p,v}=find(s,l.sku);ensureActive(p);checkStock(v,l.qty);}
    const id='N-MAU-'+String(s.nextOrder++).padStart(4,'0');
    for(const l of q.lines)find(s,l.sku).v.stock-=l.qty;
    const o={...q,id,coupon:q.campaign_id==='nhaminh'?q.coupon:'',coupon_message:'',created:now(),status:'reserved',payment:'unpaid',owner:currentOwner(s),address:chosen(s).id,quoteRevision:s.revision};
    s.orders.unshift(o);s.cart=[];s.coupon='';
    event(s,'order',id,'Ghi nhận đơn thử; chưa thu tiền.');bump(s);return clone(o);
  }
  function updateStock(sku,qty,expectedRevision){
    const s=load();checkRevision(s,expectedRevision);
    const {v}=find(s,sku);
    qty=integer(qty,0,9999,'Tồn kho phải từ 0 đến 9.999.');
    const reserved=s.orders.filter(o=>o.status!=='cancelled').flatMap(o=>o.lines).filter(l=>l.sku===sku).reduce((sum,l)=>sum+l.qty,0);
    if(reserved+qty>9999)fail('Tồn khả dụng cộng lượng đã giữ vượt 9.999.');
    if(v.stock!==qty){event(s,'inventory',sku,'Kiểm đếm tồn mẫu: '+v.stock+' → '+qty);v.stock=qty;bump(s);}return clone(v);
  }
  function updatePrice(sku,price,expectedRevision){
    const s=load();checkRevision(s,expectedRevision);
    const {v}=find(s,sku);
    price=integer(price,1000,100000000,'Giá phải là số nguyên từ 1.000 đến 100.000.000 đ.');
    if(v.price!==price){event(s,'price',sku,'Cập nhật giá mẫu: '+v.price+' → '+price);v.price=price;bump(s);}return clone(v);
  }
  function updateProductStatus(id,status,confirm=false,expectedRevision){
    const s=load();checkRevision(s,expectedRevision);
    if(confirm!==true)fail('Cần xác nhận thay đổi trạng thái sản phẩm.');
    if(!['active','archived'].includes(status))fail('Trạng thái sản phẩm không hợp lệ.');
    const p=product(s,id);
    if(p.status!==status){p.status=status;event(s,'product',id,status==='active'?'Mở lại bán thử.':'Ngừng bán thử.');bump(s);}return clone(p);
  }
  function cancelOrder(id,confirm=false,expectedRevision){
    const s=load();checkRevision(s,expectedRevision);
    if(confirm!==true)fail('Cần xác nhận hủy đơn mẫu.');
    const o=order(s,id);
    if(o.status==='cancelled')fail('Đơn này đã hủy; không hoàn tồn lần nữa.');
    for(const l of o.lines){const {v}=find(s,l.sku);if(v.stock+l.qty>9999)fail('Không thể hoàn tồn vì vượt giới hạn tồn kho.');}
    for(const l of o.lines)find(s,l.sku).v.stock+=l.qty;
    o.status='cancelled';o.cancelledAt=now();event(s,'order',id,'Hủy đơn thử, hoàn tồn và hạn mức ưu đãi.');bump(s);return clone(o);
  }
  function updateOrderStatus(id,status,confirm=false,expectedRevision){
    if(status==='cancelled')return cancelOrder(id,confirm,expectedRevision);
    const s=load();checkRevision(s,expectedRevision);
    if(confirm!==true)fail('Cần xác nhận cập nhật trạng thái đơn mẫu.');
    const o=order(s,id),allowed={reserved:'packing',packing:'ready'};
    if(allowed[o.status]!==status)fail('Không thể chuyển trạng thái đơn mẫu này.');
    o.status=status;event(s,'order',id,status==='packing'?'Đang chuẩn bị đơn mẫu.':'Đơn mẫu sẵn sàng.');bump(s);return clone(o);
  }
  function reset(revision){const previous=load();checkRevision(previous,revision);const old=previous.revision,s=seed();s.revision=Math.max(old+1,s.revision);save(s);return getState();}
  window.NuongDemo=Object.freeze({storageKey:KEY,getState,quote,addToCart,addCart:addToCart,updateCart,removeFromCart,removeCart:removeFromCart,applyCoupon,setCoupon:applyCoupon,setDelivery,setSampleAddress,setDemoAccount,createOrder,updateStock,updatePrice,updateProductStatus,cancelOrder,updateOrderStatus,reset,storageAvailable:()=>persist});
})();
