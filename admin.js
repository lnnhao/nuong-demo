/* NƯƠNG · trình diễn quản trị. Vai trò chỉ tùy biến giao diện trên trình duyệt. */
(() => {
  'use strict';
  const views = {overview:'Tổng quan',orders:'Đơn hàng',inventory:'Sản phẩm & tồn kho',promo:'Khuyến mãi',reports:'Báo cáo'};
  const statuses = {reserved:'Đã tiếp nhận',packing:'Đang chuẩn bị',ready:'Sẵn sàng',cancelled:'Đã hủy'};
  const nextStatus = {reserved:'packing',packing:'ready'};
  const delivery = {pickup:'Nhận tại cửa hàng',local:'Giao nội thành',regional:'Giao ngoại vùng'};
  const orderLabel = (o,status=o.status) => status==='ready' ? o.delivery==='pickup'?'Sẵn sàng nhận':'Sẵn sàng giao' : statuses[status];
  const api = () => window.NuongDemo;
  const esc = value => String(value??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = s => s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/đ/g,'d').trim();
  const fmt = n => Number(n).toLocaleString('vi-VN');
  const money = n => fmt(n)+'\u00a0đ';
  const amount = n => `<span class="adm-money">${money(n)}</span>`;
  const dateLabel = d => new Date(d).toLocaleString('vi-VN',{dateStyle:'short',timeStyle:'short'});
  const sum = (rows,field) => rows.reduce((n,row)=>n+row[field],0);
  const valid = s => s.orders.filter(o=>o.status!=='cancelled');
  const roleKey='nuong.atelier.admin.role';
  let owner=true;
  try {owner=sessionStorage.getItem(roleKey)!=='staff'} catch {}
  const drafts=new Map();
  const expanded=new Set();
  let selected,orderFilter,orderId,page,productFilter,productSearch,stockFilter;
  const option=(key,label,value)=>`<option value="${esc(key)}"${key===value?' selected':''}>${esc(label)}</option>`;
  const action=(key,label,attrs='',cls='btn-secondary')=>`<button type="button" class="btn ${cls}" data-admin-action="${key}" ${attrs}>${esc(label)}</button>`;
  const badge=o=>`<span class="badge adm-${esc(o.status)}">${esc(orderLabel(o))}</span>`;
  const image=p=>{
    const src=p?.images?.[0]?.src||p?.image||'';
    return /^assets\/photos\/[a-z0-9-]+\.jpg$/i.test(src)?`<img src="./${src}" alt="" width="46" height="46" loading="lazy">`:'';
  };
  const metric=(title,value,caption)=>`<div class="metric-card${String(value).length>12?' adm-long':''}"><p>${esc(title)}</p><strong>${esc(value)}</strong><small>${esc(caption)}</small></div>`;
  const panelHead=(title,extra='')=>`<div class="adm-head"><h2>${esc(title)}</h2>${extra}</div>`;
  const empty=(label,cta='')=>`<div class="empty-state"><p>${esc(label)}</p>${cta}</div>`;
  const stockLink=sku=>'#admin?tab=inventory&amp;q='+encodeURIComponent(sku);
  function overview(s) {
    const active=s.products.filter(p=>p.status==='active');
    const variants=active.flatMap(p=>p.variants.map(v=>({p,v})));
    const low=variants.filter(({v})=>v.stock<=3).sort((a,b)=>a.v.stock-b.v.stock);
    const recent=s.orders.slice(0,6).map(o=>`<a class="adm-row" href="#admin?tab=orders&amp;id=${encodeURIComponent(o.id)}">
      ${image(o.lines[0])}<span><strong>${esc(o.id)}</strong><small>${esc(o.lines[0]?.name)} · ${sum(o.lines,'qty')} món</small></span>
      ${badge(o)}${amount(o.total)}</a>`).join('');
    const alerts=low.slice(0,6).map(({p,v})=>`<a class="adm-row" href="${stockLink(v.sku)}">${image(p)}
      <span><strong>${esc(p.name)}</strong><small>${esc(v.label)} · ${esc(v.sku)}</small></span>
      <span class="badge ${v.stock?'adm-reserved':'adm-cancelled'}">${v.stock?'Còn '+fmt(v.stock):'Hết hàng'}</span></a>`).join('');
    return `<div class="metric-grid">
      ${metric('Đơn cần xử lý',fmt(s.orders.filter(o=>nextStatus[o.status]).length),'Tiếp nhận và chuẩn bị')}
      ${metric('Đang mở bán',fmt(active.length),fmt(variants.length)+' biến thể')}
      ${metric('Tồn khả dụng',fmt(variants.reduce((n,{v})=>n+v.stock,0)),fmt(low.length)+' mã còn từ 0 đến 3 món')}
      ${metric('Giá trị đơn thử',money(sum(valid(s),'total')),'Trừ đơn hủy · Chưa thu')}
    </div>
    <section class="panel">${panelHead('Đơn hàng gần đây',action('tab','Xem tất cả','data-tab="orders"','btn-ghost'))}
      ${recent||empty('Chưa có đơn thử.','<a class="btn btn-primary" href="#catalog">Xem bộ sưu tập</a>')}</section>
    <section class="panel">${panelHead('Sắp hết hàng',action('tab','Xem kho','data-tab="inventory" data-stock="low"','btn-ghost'))}
      ${alerts||empty('Không có mã sắp hết.')}</section>`;
  }
  function orderCard(o) {
    const id=esc(o.id),next=nextStatus[o.status];
    const items=o.lines.map(l=>`<li><strong>${esc(l.name)} · ${esc(l.label)}</strong> <small>${esc(l.sku)}</small>
      <div class="adm-head"><span>${fmt(l.qty)} × ${amount(l.price)}</span>${amount(l.line_total)}</div>
      ${l.line_discount?'<small>Đã giảm '+amount(l.line_discount)+'</small>':''}</li>`).join('');
    const actions=(next?action('transition',next==='packing'?'Bắt đầu soạn':orderLabel(o,next),`data-id="${id}" data-next="${next}"`,'btn-primary'):'')+
      (owner&&o.status!=='cancelled'?action('cancel','Hủy đơn',`data-id="${id}"`,'adm-danger'):'');
    const promo=o.campaign_id==='nhaminh'?'NHAMINH':o.campaign_name;
    return `<article class="adm-order" data-order="${id}" tabindex="-1">
      <div class="adm-head"><h3>${id}</h3>${badge(o)}</div>
      <div class="adm-head"><span>${esc(dateLabel(o.created))} · ${esc(delivery[o.delivery])}</span>
        <strong>${amount(o.total)} · Chưa thu tiền</strong></div>
      <details${orderId||expanded.has(o.id)?' open':''}><summary>${fmt(sum(o.lines,'qty'))} món · Xem chi tiết<span class="sr-only"> đơn ${id}</span></summary>
        <div class="adm-detail"><ul>${items}</ul><div>
          <p class="adm-head">Tiền hàng ${amount(o.subtotal)}</p>
          ${o.discount?`<p class="adm-head"><span>Giảm · ${esc(promo)}</span>${amount(o.discount)}</p>`:''}
          <p class="adm-head">Phí giao thử ${amount(o.shipping)}</p>
          <strong class="adm-head">Tổng khi đặt ${amount(o.total)}</strong>
        </div></div></details>
      ${actions?'<div class="adm-actions">'+actions+'</div>':''}
    </article>`;
  }
  function orders(s) {
    const rows=s.orders.filter(o=>(!orderFilter||o.status===orderFilter)&&(!orderId||o.id===orderId));
    const pages=Math.ceil(rows.length/10);
    page=Math.max(1,Math.min(page,pages));
    const filter=`<label class="field">Trạng thái<select data-admin-filter="orders">
      ${option('','Tất cả ('+s.orders.length+')',orderFilter)}
      ${Object.entries(statuses).map(([k,v])=>option(k,v+' ('+s.orders.filter(o=>o.status===k).length+')',orderFilter)).join('')}</select></label>`;
    return `<section class="panel adm-wide">${panelHead(orderId?'Chi tiết đơn':'Xử lý đơn',filter)}
      ${orderId||orderFilter?action('clear-orders','Xem tất cả đơn'):''}
      ${rows.slice((page-1)*10,page*10).map(orderCard).join('')||empty('Không có đơn phù hợp.')}
      ${pages>1?`<div class="adm-actions">
        ${page>1?action('page','Trang trước','data-page="'+(page-1)+'"'):''}
        <span>Trang ${page} / ${pages}</span>
        ${page<pages?action('page','Trang sau','data-page="'+(page+1)+'"'):''}</div>`:''}
    </section>`;
  }
  function editor(v,kind,held) {
    const price=kind==='price',key=kind+'-'+v.sku,current=v[kind],draft=drafts.get(key);
    const title=price?'Giá bán (đ)':'Tồn khả dụng';
    if(!owner)return `<div>${title}<br><strong>${price?amount(current):fmt(current)}</strong></div>`;
    return `<form data-admin-form="${kind}" data-sku="${esc(v.sku)}" data-base="${current}">
      <label for="${esc(key)}">${title}<span class="sr-only"> ${esc(v.sku)}</span></label>
      <div class="adm-input"><input id="${esc(key)}" type="number" inputmode="numeric" name="value" required
        min="${price?1000:0}" max="${price?100000000:9999}" step="1" value="${esc(draft?.raw??current)}">
        <button type="submit" class="btn btn-secondary" aria-label="Lưu ${title} ${esc(v.sku)}">Lưu</button></div>
      ${draft&&draft.base!==current?'<small role="alert">Đã đổi ở tab khác, hiện là '+(price?amount(current):fmt(current))+'.</small>':''}
      ${!price&&held?'<small>Đơn đang giữ '+fmt(held)+' món</small>':''}</form>`;
  }
  function inventory(s) {
    const held=new Map();
    valid(s).forEach(o=>o.lines.forEach(l=>held.set(l.sku,(held.get(l.sku)||0)+l.qty)));
    const needle=norm(productSearch);
    const list=s.products.map(p=>{
      if(productFilter&&p.category!==productFilter)return '';
      const archived=p.status==='archived';
      const matches=p.variants.filter(v=>(stockFilter!=='low'||(!archived&&v.stock<=3))&&norm([p.name,v.label,v.sku,p.id].join(' ')).includes(needle));
      if(!matches.length)return '';
      const toggle=owner?action('product-status',archived?'Mở bán lại':'Lưu trữ',`data-id="${esc(p.id)}" data-next="${archived?'active':'archived'}"`,archived?'btn-primary':'adm-danger'):'';
      return `<section class="panel adm-wide"><div class="adm-head">
        <div class="adm-identity">${image(p)}<div><h2>${esc(p.name)}</h2>
        <small>${esc(s.categories[p.category])} · ${archived?'Đã lưu trữ':'Đang bán'}</small></div></div>${toggle}</div>
        ${matches.map(v=>`<div class="adm-variant"><div><strong>${esc(v.label)}</strong><small>${esc(v.sku)}${v.stock?'':' · Hết hàng'}</small></div>
          ${editor(v,'price')}${editor(v,'stock',held.get(v.sku))}</div>`).join('')}
      </section>`;
    }).join('');
    return `<section class="panel adm-wide"><form data-admin-form="search" class="toolbar">
      <label class="field">Tìm tên, men hoặc mã<input name="q" type="search" maxlength="80" autocomplete="off" value="${esc(productSearch)}" placeholder="Ví dụ Ly Sương"></label>
      <label class="field">Danh mục<select name="category">${Object.entries(s.categories).map(([k,v])=>option(k,v,productFilter)).join('')}</select></label>
      <label class="field">Tồn kho<select name="stock">${option('','Tất cả',stockFilter)}${option('low','Còn 0–3 món',stockFilter)}</select></label>
      <button type="submit" class="btn btn-primary">Tìm</button>
      ${productSearch||productFilter||stockFilter?action('clear-products','Bỏ lọc'):''}
      </form><p>${owner?'Lưu từng ô riêng. Giá mới chỉ áp dụng cho đơn sau.':'Chế độ xem kho. Chỉ chủ cửa hàng được sửa giá và tồn.'}</p>
      ${owner?`<p class="adm-draft" data-drafts${drafts.size?'':' hidden'}>Có thay đổi chưa lưu. Tải lại trang sẽ mất bản nháp.</p>`:''}
      </section>${list||empty('Không có biến thể phù hợp.')}`;
  }
  function promotion(s){
    const p=s.promo;
    const quota=(title,used,max,left)=>`<div class="adm-quota"><div class="adm-head"><strong>${title}</strong><span>Đã dùng ${used}/${max} · Còn ${left}</span></div>
      <progress aria-label="${title} đã dùng" value="${used}" max="${max}"></progress></div>`;
    return `<section class="panel">
      <p class="eyebrow">Nhập mã</p><h2>NHAMINH</h2>
      <p>Giảm 15% cho đơn từ ${amount(300000)}, tối đa ${amount(100000)}. Mỗi trình duyệt dùng cho một đơn chưa hủy.</p>
      ${quota('Đơn',p.usedOrders,p.maxOrders,p.remainingOrders)}
      ${quota('Món',p.usedUnits,p.maxUnits,p.remainingUnits)}
      <p class="inline-notice">${p.perCustomerUsed?'Trình duyệt này đã dùng mã. Hủy đơn dùng mã để thử lại.':p.remainingOrders&&p.remainingUnits?'Còn một lượt trên trình duyệt này.':'Đã hết hạn mức.'}</p>
    </section>
    <section class="panel">
      <p class="eyebrow">Tự động</p><h2>Sắc men bữa cơm</h2>
      <p>Giảm 10% cho đĩa khi không áp dụng NHAMINH. Món giá cao hơn được tính trước.</p>
      ${quota('Món',p.plateUsedUnits,p.plateMaxUnits,p.plateRemainingUnits)}
      <p>Hai ưu đãi không cộng dồn. Hủy đơn trả lại hạn mức đã dùng, tách riêng với tồn kho.</p>
      <a class="btn btn-secondary" href="#catalog?category=dia">Xem đĩa</a>
    </section>`;
  }
  function reports(s){
    const rows=valid(s);
    return `<div class="metric-grid">
      ${metric('Đơn đã tạo',fmt(s.orders.length),'Gồm cả đơn mẫu')}
      ${metric('Đơn chưa hủy',fmt(rows.length),'Đang giữ hàng')}
      ${metric('Đơn đã hủy',fmt(s.orders.length-rows.length),'Đã hoàn tồn kho')}
      ${metric('Giá trị đơn thử',money(sum(rows,'total')),'Trừ đơn hủy · Chưa thu')}
    </div>
    <section class="panel">${panelHead('Theo trạng thái',action('export','Tải báo cáo CSV','','btn-primary'))}
      ${Object.entries(statuses).map(([k,label])=>`<a class="adm-row" href="#admin?tab=orders&amp;status=${k}">${label}<strong>${s.orders.filter(o=>o.status===k).length} đơn</strong></a>`).join('')}
      <p>CSV gồm tất cả đơn mẫu, kể cả đơn đã hủy.</p>
    </section><section class="panel">${panelHead('Hoạt động gần đây')}
      ${s.events.slice(0,6).map(e=>`<div class="adm-event"><strong>${esc(e.ref)}</strong> · ${esc(dateLabel(e.created))}<small>${esc(e.description)}</small></div>`).join('')||empty('Chưa có điều chỉnh.')}</section>`;
  }
  function render(params=new URLSearchParams()){
    const s=api().getState();
    const choice=(key,options)=>Object.hasOwn(options,params.get(key))?params.get(key):'';
    selected=choice('tab',views)||'overview';
    if(!owner&&selected==='reports')selected='overview';
    orderFilter=choice('status',statuses);
    orderId=params.get('id')||'';
    page=parseInt(params.get('page'),10)||1;
    productFilter=choice('category',s.categories);
    productSearch=(params.get('q')||'').slice(0,80);
    stockFilter=params.get('stock')==='low'?'low':'';
    const body=({overview,orders,inventory,promo:promotion,reports})[selected](s);
    return `<section class="admin-layout" data-revision="${s.revision}">
      <nav class="admin-nav" aria-label="Quản trị mô phỏng">
        <p class="eyebrow">Quản trị cửa hàng</p>
        ${Object.entries(views).filter(([k])=>owner||k!=='reports').map(([k,title])=>action('tab',title,`data-tab="${k}"${k===selected?' aria-current="page"':''}`,'btn-ghost')).join('')}
        <a class="btn" href="#home">Về cửa hàng</a>
      </nav>
      <div class="admin-grid">
        <div class="adm-head adm-wide">
          <div><h1 tabindex="-1">${views[selected]}</h1><p>Vai trò mô phỏng, không đăng nhập. Dữ liệu riêng trên trình duyệt này.</p></div>
          <label class="field">Thử vai trò<select data-admin-role>
            ${option('owner','Chủ cửa hàng',owner?'owner':'staff')}${option('staff','Nhân viên soạn đơn',owner?'owner':'staff')}
          </select></label>
        </div>
        ${body}
        ${owner?`<div class="adm-end adm-wide">${action('reset','Đặt lại dữ liệu mẫu')}</div>`:''}
      </div></section>`;
  }
  function csvCell(value) {
    let v=String(value??'');
    if (/^[\s]*[=+\-@\t\r]/.test(v)) v="'"+v;
    return '"'+v.replace(/"/g,'""')+'"';
  }
  function exportCSV(s) {
    const rows=[['Mã đơn','Thời gian','Trạng thái','Tạm tính','Giảm giá','Phí giao thử','Tổng tiền','Thanh toán'],...s.orders.map(o=>[o.id,dateLabel(o.created),orderLabel(o),o.subtotal,o.discount,o.shipping,o.total,'Chưa thu tiền (mô phỏng)'])];
    const blob=new Blob(['\uFEFF',rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a'); a.href=url; a.download='nuong-don-thu.csv'; a.hidden=true;
    document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function bind(root,helpers){
    const layout=root.querySelector('.admin-layout');
    if(!layout)return;
    const rev=layout.dataset.revision;
    const {toast,confirm}=helpers;
    function refresh({filters,focus='h1',message,replace=false}={}){
      if(filters){
        const params=new URLSearchParams();
        for(const [key,v] of Object.entries(filters))if(v)params.set(key,v);
        const hash='#admin'+(params.size?'?'+params:'');
        if(hash!==location.hash)history[replace?'replaceState':'pushState'](history.state,'',hash);
      }
      helpers.syncHeader?.();
      const next=document.createElement('template');
      next.innerHTML=render(new URLSearchParams(location.hash.split('?')[1]));
      layout.replaceWith(next.content);
      bind(root,helpers);
      requestAnimationFrame(()=>{
        const el=root.querySelector(focus)||root.querySelector('.admin-grid h1');
        if(!el)return;
        el.focus({preventScroll:true});
        const rect=el.getBoundingClientRect();
        if(rect.top<0||rect.top>=innerHeight)el.scrollIntoView({block:'nearest'});
      });
      if(message)toast(message);
    }
    const actionSelector=(key,id)=>`[data-admin-action="${key}"]${id?'[data-id="'+CSS.escape(id)+'"]':''}`;
    layout.addEventListener('toggle',e=>{
      const id=e.target.closest('[data-order]')?.dataset.order;
      if(id)e.target.open?expanded.add(id):expanded.delete(id);
    },true);
    layout.addEventListener('click',e=>{
      const btn=e.target.closest('[data-admin-action]');
      if(!btn)return;
      const {adminAction:key,tab,next,id,stock}=btn.dataset;
      if(key==='tab'&&Object.hasOwn(views,tab)&&(owner||tab!=='reports')){
        refresh({filters:{tab,stock},focus:btn.closest('.admin-nav')?`.admin-nav [data-tab="${tab}"]`:'h1'});return;
      }
      if(key==='page'){refresh({filters:{tab:selected,status:orderFilter,page:btn.dataset.page}});return;}
      if(key==='clear-orders'||key==='clear-products'){refresh({filters:{tab:selected}});return;}
      if(key==='transition'||key==='cancel'){
        const cancel=key==='cancel';
        if(cancel&&!owner)return;
        const o=api().getState().orders.find(o=>o.id===id);
        if(!o||o.status==='cancelled'||(!cancel&&next!==nextStatus[o.status])){
          toast('Trạng thái đã thay đổi. Hãy kiểm tra lại đơn.','warning');return;
        }
        const quota=o.promoUnits?' và trả lại suất giảm cho '+fmt(o.promoUnits)+' món':'';
        confirm({title:cancel?'Hủy đơn thử?':'Cập nhật trạng thái đơn',
          message:cancel?`Hủy đơn ${id} trị giá ${money(o.total)}? Hoàn ${sum(o.lines,'qty')} món vào kho${quota}. Không thể mở lại đơn này.`:`Chuyển đơn ${id} sang “${orderLabel(o,next)}”?`,
          label:cancel?'Hủy đơn':'Cập nhật',danger:cancel,action:()=>{
            if(cancel)api().cancelOrder(id,true,rev);else api().updateOrderStatus(id,next,true,rev);
            refresh({focus:'[data-order="'+CSS.escape(id)+'"]',message:cancel?'Đã hủy đơn '+id+' và hoàn lại tồn kho.':'Đã cập nhật đơn '+id+' · '+orderLabel(o,next)+'.'});
          }});
        return;
      }
      if(!owner)return;
      if(key==='product-status'){
        const p=api().getState().products.find(p=>p.id===id);
        if(!p)return;
        const archive=next==='archived';
        confirm({title:archive?'Lưu trữ sản phẩm?':'Mở bán lại?',message:archive?`Ẩn ${p.name} khỏi bộ sưu tập. Lịch sử đơn vẫn được giữ.`:`Hiển thị lại ${p.name} trong bộ sưu tập.`,
          label:archive?'Lưu trữ':'Mở bán lại',danger:archive,action:()=>{
            api().updateProductStatus(id,next,true,rev);
            refresh({message:(archive?'Đã lưu trữ ':'Đã mở bán lại ')+p.name+'.',focus:actionSelector(key,id)});
          }});
      }else if(key==='reset'){
        confirm({title:'Đặt lại dữ liệu mẫu?',message:'Giỏ, đơn, bản nháp và các điều chỉnh giá, tồn trên trình duyệt này sẽ trở về dữ liệu ban đầu.',label:'Đặt lại',danger:true,action:()=>{
          api().reset(rev);drafts.clear();expanded.clear();
          refresh({filters:{tab:selected},replace:true,message:'Đã đặt lại dữ liệu mẫu.',focus:actionSelector(key)});
        }});
      }else if(key==='export'){
        try{exportCSV(api().getState());toast('Đã tạo báo cáo CSV.');}
        catch{toast('Chưa tạo được báo cáo. Hãy thử lại.','error');}
      }
    });
    layout.addEventListener('change',e=>{
      if(e.target.matches('[data-admin-filter="orders"]'))refresh({filters:{tab:selected,status:e.target.value},focus:'[data-admin-filter="orders"]'});
      if(e.target.matches('[data-admin-role]')){
        owner=e.target.value==='owner';
        try{sessionStorage.setItem(roleKey,e.target.value)}catch{}
        refresh({filters:!owner&&selected==='reports'?{tab:'overview'}:null,replace:true,focus:'[data-admin-role]'});
        toast(owner?'Đang thử vai trò chủ cửa hàng.':'Đang thử vai trò soạn đơn. Chỉ được cập nhật bước chuẩn bị.','info');
      }
    });
    layout.addEventListener('input',e=>{
      const input=e.target,form=input.closest('form[data-sku]');
      if(!form||!owner)return;
      const old=drafts.get(input.id);
      if(input.value===form.dataset.base)drafts.delete(input.id);
      else drafts.set(input.id,{base:old?.base??Number(form.dataset.base),raw:input.value});
      layout.querySelector('[data-drafts]').hidden=!drafts.size;
    });
    layout.addEventListener('submit',e=>{
      const form=e.target;
      e.preventDefault();
      const {adminForm:kind,sku}=form.dataset;
      if(kind==='search'){
        refresh({filters:{tab:selected,...Object.fromEntries(new FormData(form))},focus:'[data-admin-form=search] input'});return;
      }
      if(!owner||!['price','stock'].includes(kind))return;
      const input=form.elements.value,raw=input.value.trim(),val=Number(raw);
      if(!/^\d+$/.test(raw)||!Number.isSafeInteger(val)||!input.checkValidity()){
        toast('Nhập số nguyên từ '+fmt(input.min)+' đến '+fmt(input.max)+'.','error');input.focus();return;
      }
      const saved=Number(form.dataset.base);
      if(val===saved){drafts.delete(input.id);layout.querySelector('[data-drafts]').hidden=!drafts.size;toast('Chưa có thay đổi cần lưu.','info');return;}
      const conflict=drafts.has(input.id)&&drafts.get(input.id).base!==saved;
      const isPrice=kind==='price',label=isPrice?'giá bán':'tồn khả dụng',show=isPrice?money:fmt;
      const save=()=>{
        api()[isPrice?'updatePrice':'updateStock'](sku,val,rev);
        drafts.delete(input.id);
        refresh({focus:'#'+CSS.escape(input.id),message:'Đã cập nhật '+label+' của '+sku+'.'});
      };
      if(conflict||(!isPrice&&val<saved)){
        confirm({title:conflict?'Ghi đè thay đổi ở tab khác?':'Giảm tồn khả dụng?',
          message:`Đổi ${label} của ${sku} từ ${show(saved)} thành ${show(val)}. Giỏ đang có món này có thể cần kiểm tra lại.`,
          label:conflict?'Ghi đè':'Cập nhật tồn',danger:conflict,action:save});
      }else try{save()}catch(error){toast(error.message,'error')}
    });
  }
  window.addEventListener('beforeunload',e=>{if(drafts.size){e.preventDefault();e.returnValue=true;}});
  window.NuongAdmin={render,bind};
})();
