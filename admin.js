/* NƯƠNG — Quản lý mô phỏng, không có quyền quản trị thực. */
(() => {
  'use strict';
  const views = [
    ['overview', 'Tổng quan'],
    ['orders', 'Đơn hàng'],
    ['inventory', 'Sản phẩm & tồn kho'],
    ['promo', 'Khuyến mãi'],
    ['reports', 'Báo cáo']
  ];
  const orderStatus = {
    reserved:['Chờ xử lý','status-pending'],
    packing:['Đang soạn','status-pending'],
    ready:['Sẵn sàng giao','status-ready'],


    cancelled:['Đã hủy','status-cancelled']
  };
  const nextStatus = {reserved:'packing', packing:'ready'};
  let selected = 'overview';
  let orderFilter = '';
  let productFilter = '';
  let productSearch = '';
  let currentBinding;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeInt = value => Number.isSafeInteger(Number(value)) ? Number(value) : 0;
  const fmt = value => new Intl.NumberFormat('vi-VN').format(safeInt(value));
  const money = value => fmt(value)+' đ';
  const statusMarkup = status => {
    const label = orderStatus[status] || ['Không xác định',''];
    return `<span class="badge ${label[1]}">${label[0]}</span>`;
  };
  const empty = (msg, action = '') => `<div class="empty-state"><p>${esc(msg)}</p>${action}</div>`;
  const option = (val, label, current) => `<option value="${esc(val)}"${current === val ? ' selected' : ''}>${esc(label)}</option>`;
  const dateLabel = value => {
    if (value == null) return '—';
    const date = new Date(typeof value === 'number' && value < 100000000000 ? value*1000 : value);
    return Number.isNaN(date.valueOf()) ? '—' : date.toLocaleString('vi-VN', {dateStyle:'short', timeStyle:'short'});
  };
  const state = () => window.NuongDemo.getState();
  const categories = s => Array.isArray(s.categories)
    ? Object.fromEntries(s.categories.map(c => [c.id ?? c.key, c.name ?? c.label]))
    : s.categories || {};
  const productVariants = p => Array.isArray(p.variants) ? p.variants : [];
  const ordersOf = s => Array.isArray(s.orders) ? s.orders.slice().sort((a,b)=>new Date(b.created)-new Date(a.created)) : [];
  const validOrders = s => ordersOf(s).filter(o => o.status !== 'cancelled');
  const productsOf = s => Array.isArray(s.products) ? s.products : [];
  const metric = (label, value, hint = '') => `<div class="metric-card"><p>${esc(label)}</p><strong>${esc(value)}</strong>${hint ? `<small>${esc(hint)}</small>` : ''}</div>`;
  const panelHead = (title, action = '') => `<div class="toolbar"><h2>${esc(title)}</h2>${action}</div>`;
  const action = (name, text, attrs = '', cls = 'btn btn-secondary') => `<button type="button" class="${cls}" data-admin-action="${name}" ${attrs}>${esc(text)}</button>`;
  const table = (headers, rows, caption) => `<p class="scroll-hint">Cuộn ngang để xem các cột còn lại</p><div class="table-wrap" tabindex="0" role="region" aria-label="${esc(caption)}"><table class="data-table"><caption style="caption-side:bottom;text-align:left">${esc(caption)}</caption><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  const simpleOrders = orders => orders.map(o => `<tr><th scope="row">${esc(o.id)}</th><td>${esc(dateLabel(o.created))}</td><td>${statusMarkup(o.status)}</td><td>${money(o.total)}</td></tr>`).join('');
  function overview(s) {
    const orders = ordersOf(s);
    const products = productsOf(s);
    const active = products.filter(p=>p.status !== 'archived');
    const variants = active.flatMap(productVariants);
    const pending = orders.filter(o=>o.status==='reserved' || o.status==='packing').length;
    const available = variants.reduce((acc,v)=>acc+safeInt(v.stock),0);
    return `<div class="metric-grid">
      ${metric('Sản phẩm đang bán', fmt(active.length), fmt(variants.length)+' biến thể')}
      ${metric('Đơn cần xử lý', fmt(pending), 'Chờ xử lý hoặc đang soạn')}
      ${metric('Tồn khả dụng', fmt(available), 'Số món còn trong mẫu')}
      ${metric('Giá trị đơn thử', money(validOrders(s).reduce((n,o)=>n+safeInt(o.total),0)), 'Không phải doanh thu đã thu')}
    </div>
    <section class="panel">${panelHead('Đơn hàng gần đây', action('tab','Xem tất cả', 'data-tab="orders"'))}
      ${orders.length ? table(['Mã đơn','Thời gian','Trạng thái','Tổng tiền mô phỏng'],simpleOrders(orders.slice(0,6)), 'Danh sách đơn gần đây') : empty('Chưa phát sinh đơn thử. Đặt một đơn từ cửa hàng để xem tại đây.', '<a class="btn btn-primary" href="#catalog">Xem bộ sưu tập</a>')}
    </section>
    <section class="panel">${panelHead('Tồn kho cần chú ý',action('tab','Kiểm tra tồn kho','data-tab="inventory"'))}
      ${variants.some(v=>safeInt(v.stock)<=3) ? table(['Sản phẩm / biến thể','Màu men','Tồn khả dụng'],variants.filter(v=>safeInt(v.stock)<=3).map(v=>`<tr><th scope="row">${esc(v.sku || v.id)}</th><td>${esc(v.label)}</td><td>${fmt(v.stock)}${safeInt(v.stock)===0?' · Hết hàng':''}</td></tr>`).join(''),'Biến thể còn từ 0 đến 3 món') : empty('Chưa có biến thể sắp hết tồn.')}
    </section>`;
  }
  function orderRows(s) {
    const orders = ordersOf(s).filter(o=>!orderFilter || o.status===orderFilter);
    return orders.map(o=>{
      const id = esc(o.id);
      const next = nextStatus[o.status];
      const canCancel = ['reserved','packing','ready'].includes(o.status);
      const lines = (o.lines || []).map(l=>`<li>${esc(l.name || l.sku)}${l.label ? ' · '+esc(l.label):''} × ${fmt(l.qty)} — ${money(l.total ?? safeInt(l.qty)*safeInt(l.price))}</li>`).join('');
      const items = (o.lines||[]).reduce((n,l)=>n+safeInt(l.qty),0);
      return `<tr><th scope="row">${id}<br><small>${esc(dateLabel(o.created))}</small></th>
        <td><details><summary>${fmt(items)} món · Xem chi tiết</summary><ul>${lines}</ul><p>Tạm tính: ${money(o.subtotal)}<br>Giảm: ${money(o.discount)}<br>Giao thử: ${money(o.shipping)}</p></details></td>
        <td>${statusMarkup(o.status)}</td><td>${money(o.total)}<br><small>Chưa thu tiền</small></td>
        <td><div class="toolbar">${next ? action('transition',next==='packing'?'Bắt đầu soạn':'Sẵn sàng giao',`data-id="${id}" data-next="${next}"`,'btn btn-primary') : ''}
        ${canCancel ? action('cancel','Hủy đơn',`data-id="${id}"`,'btn btn-danger') : '<small>Không còn thao tác</small>'}</div></td></tr>`;
    }).join('');
  }
  function orders(s) {
    const filter = `<label class="field">Trạng thái <select data-admin-filter="orders">${option('','Tất cả',orderFilter)}${Object.entries(orderStatus).map(([k,v])=>option(k,v[0],orderFilter)).join('')}</select></label>`;
    const rows = orderRows(s);
    return `<section class="panel">${panelHead('Đơn hàng mô phỏng',filter)}<p>Đơn thử không giao hoặc thu tiền thật. Hủy một đơn phục hồi tồn khả dụng theo các món trong đơn.</p>
    ${rows ? table(['Mã đơn','Mặt hàng','Trạng thái','Tổng tiền','Thao tác'],rows,'Đơn hàng trên trình duyệt này') : empty(orderFilter?'Không có đơn ở trạng thái này.':'Chưa có đơn thử.',orderFilter?action('clear-orders','Bỏ lọc'):'<a class="btn btn-primary" href="#catalog">Tạo đơn thử từ cửa hàng</a>')}
    </section>`;
  }
  function inventory(s) {
    const cats = categories(s);
    const products = productsOf(s).filter(p=>{
      if(productFilter && (p.category!==productFilter)) return false;
      if(!productSearch.trim()) return true;
      const norm = x => String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d');
      const needle = norm(productSearch.trim());
      return norm([p.name,p.id,p.category,...productVariants(p).map(v=>v.sku)].join(' ')).includes(needle);
    });
    const form = (v,kind) => {
      const isPrice = kind==='price';
      const label = isPrice ? 'Giá bán' : 'Tồn khả dụng';
      const max = isPrice ? '100000000' : '9999';
      const min = isPrice ? '1000' : '0';
      return `<form data-admin-form="${kind}" data-sku="${esc(v.sku || v.id)}" class="toolbar"><input type="number" name="value" min="${min}" max="${max}" step="1" required inputmode="numeric" value="${safeInt(v[kind])}" aria-label="${esc(label+' '+(v.sku || v.id))}" style="width:8rem"><button class="btn btn-secondary" type="submit">Lưu</button></form>`;
    };
    const sections = products.map(p=>{
      const archived=p.status==='archived';
      const rows = productVariants(p).map(v=>`<tr><th scope="row">${esc(v.sku||v.id)}</th><td>${esc(v.label)}</td><td>${typeof window.NuongDemo.updatePrice==='function'?form(v,'price'):money(v.price)}</td><td>${form(v,'stock')}</td></tr>`).join('');
      const btn = action('product-status',archived?'Mở bán lại':'Lưu trữ',`data-id="${esc(p.id)}" data-next="${archived?'active':'archived'}"`,`btn ${archived?'btn-primary':'btn-danger'}`);
      return `<section class="panel"><div class="toolbar"><div><p>${esc(cats[p.category] || p.category)}</p><h3>${esc(p.name)}</h3><span class="badge ${archived?'status-cancelled':'status-ready'}">${archived?'Đã lưu trữ':'Đang bán'}</span></div>${btn}</div>
      ${rows ? table(['Mã biến thể','Màu men','Giá bán (đ)','Tồn khả dụng'],rows,'Các biến thể '+p.name) : empty('Chưa có biến thể.')}</section>`;
    }).join('');
    return `<section class="panel">${panelHead('Sản phẩm & tồn kho')}
      <p>Lưu giá hoặc tồn riêng từng biến thể. Giá mới chỉ áp dụng cho các đơn sau; đơn đã tạo giữ nguyên giá lúc đặt. Khi đổi tồn, giỏ thử có thể cần xem lại.</p>
      <form data-admin-form="search" class="toolbar"><label class="field">Tìm theo tên hoặc mã<input name="q" type="search" autocomplete="off" value="${esc(productSearch)}" placeholder="Ví dụ: Ly Sương"></label>
        <label class="field">Danh mục<select name="category">${option('','Tất cả',productFilter)}${Object.entries(cats).filter(([k])=>k).map(([k,v])=>option(k,v,productFilter)).join('')}</select></label>
        <button type="submit" class="btn btn-primary">Tìm</button>${productSearch||productFilter?action('clear-products','Bỏ lọc'):''}</form>
    </section>${sections || empty('Không tìm thấy sản phẩm phù hợp.',action('clear-products','Bỏ lọc'))}`;
  }
  function promotion(s) {
    const p=s.promo||{};
    return `<section class="panel">${panelHead('Khuyến mãi trong bản thử')}
      <div class="metric-grid">
        ${metric('Đơn đã dùng',fmt(p.usedOrders)+' / '+fmt(p.maxOrders),'Theo dữ liệu trên trình duyệt này')}
        ${metric('Món đã giảm',fmt(p.usedUnits)+' / '+fmt(p.maxUnits),'Tổng số món được giảm')}
        ${metric('Lượt còn lại',fmt(p.remainingOrders))}
        ${metric('Món còn đủ suất',fmt(p.remainingUnits))}
      </div><p><strong>NHAMINH</strong> · Mã khuyến mãi thử. Hạn sử dụng tính riêng trong phiên trình diễn này, không phải điều kiện kinh doanh.</p>
      <p>${p.perCustomerUsed?'Phiên này đã dùng mã theo giới hạn mẫu.':'Phiên này chưa dùng mã theo giới hạn mẫu.'} Dữ liệu cập nhật khi đặt hoặc hủy đơn.</p>
      <a class="btn btn-secondary" href="#catalog">Xem bộ sưu tập</a></section>`;
  }
  function reports(s) {
    const orders=ordersOf(s);
    const valid=validOrders(s);
    const rows=Object.entries(orderStatus).map(([key,v])=>`<tr><th scope="row">${esc(v[0])}</th><td>${fmt(orders.filter(o=>o.status===key).length)}</td></tr>`).join('');
    return `<section class="panel">${panelHead('Báo cáo mô phỏng',action('export','Tải CSV đơn thử','','btn btn-primary'))}
      <div class="metric-grid">
        ${metric('Đơn đã tạo',fmt(orders.length))}
        ${metric('Đơn chưa hủy',fmt(valid.length))}
        ${metric('Đơn đã hủy',fmt(orders.length-valid.length))}
        ${metric('Tổng giá trị đơn chưa hủy',money(valid.reduce((n,o)=>n+safeInt(o.total),0)),'Không phải doanh thu đã thu')}
      </div>
      ${table(['Trạng thái','Số đơn'],rows,'Thống kê theo trạng thái')}
      <p>CSV chỉ chứa số liệu mô phỏng của trình duyệt này: mã, thời gian, trạng thái, giá trị và phương thức. Không có thông tin cá nhân hoặc dữ liệu máy chủ.</p>
      ${orders.length?'':'<p>Chưa có đơn, CSV chỉ có tiêu đề cột.</p>'}</section>`;
  }
  function render(params) {
    if(params?.get) {
      const x=params.get('tab'); if(views.some(v=>v[0]===x)) selected=x;
    }
    if(!window.NuongDemo || typeof window.NuongDemo.getState!=='function') return empty('Không thể mở dữ liệu trình diễn. Hãy tải lại trang.');
    const s=state();
    const body=({overview,orders,inventory,promo:promotion,reports}[selected]||overview)(s);
    return `<section class="admin-layout" data-revision="${esc(s.revision)}"><aside class="admin-nav" aria-label="Điều hướng quản lý">
      <h2>Quản lý trình diễn</h2><p>Dữ liệu riêng của trình duyệt</p>
      ${views.map(([key,label])=>`<button type="button" class="btn ${selected===key?'btn-primary active':'btn-ghost'}" data-admin-action="tab" data-tab="${key}"${selected===key?' aria-current="page"':''}>${esc(label)}</button>`).join('')}
      <a class="btn btn-secondary" href="#home">Về cửa hàng</a></aside>
      <div class="admin-grid"><div class="toolbar"><div><p class="eyebrow">NƯƠNG / BẢN TRÌNH DIỄN</p><h1>${esc(views.find(v=>v[0]===selected)?.[1] || 'Tổng quan')}</h1><p>Chỉ mô phỏng quản lý, không có tài khoản quản trị hoặc nghiệp vụ thực.</p></div>
      ${action('reset','Đặt lại dữ liệu thử','','btn btn-secondary')}</div>
      ${body}</div></section>`;
  }
  function csvCell(value) {
    let v=String(value??'');
    if (/^[\s]*[=+\-@\t\r]/.test(v)) v="'"+v;
    return '"'+v.replace(/"/g,'""')+'"';
  }
  function exportCSV(s) {
    const rows=[['Mã đơn','Thời gian','Trạng thái','Tạm tính','Giảm giá','Phí giao thử','Tổng tiền','Thanh toán'],...ordersOf(s).map(o=>[o.id,dateLabel(o.created),(orderStatus[o.status]||['Không xác định'])[0],safeInt(o.subtotal),safeInt(o.discount),safeInt(o.shipping),safeInt(o.total),'Chưa thu tiền (mô phỏng)'])];
    const blob=new Blob(['\uFEFF',rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a'); a.href=url; a.download='nuong-don-thu.csv'; a.hidden=true;
    document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function bind(root, helpers) {
    if(!root) return;
    currentBinding?.abort();
    currentBinding = new AbortController();
    const listener={signal:currentBinding.signal};
    const {toast,rerender,confirm}=helpers; const expectedRevision=root.querySelector('.admin-layout')?.dataset.revision;
    const refresh = message => {toast(message,'success'); rerender();};
    const mutate = (fn,message) => {
      try {fn(); refresh(message);}
      catch(error) {toast(error?.message || 'Chưa thể cập nhật. Hãy thử lại.', 'error');}
    };
    root.addEventListener('click',e=>{
      const control=e.target.closest('[data-admin-action]');
      if(!control || !root.contains(control)) return;
      const key=control.dataset.adminAction;
      const id=control.dataset.id, next=control.dataset.next;
      if(key==='tab') {
        if(views.some(v=>v[0]===control.dataset.tab)) {selected=control.dataset.tab; rerender();}
      } else if(key==='clear-orders') {orderFilter=''; rerender();}
      else if(key==='clear-products') {productFilter='';productSearch='';rerender();}
      else if(key==='transition') {
        const o=ordersOf(state()).find(o=>String(o.id)===id);
        if(!o || nextStatus[o.status]!==next) {toast('Trạng thái đã thay đổi. Hãy mở lại danh sách đơn.','error');rerender();return;}
        const label=orderStatus[next][0];
        confirm({title:'Cập nhật trạng thái đơn',message:`Chuyển đơn ${id} sang “${label}”?`,label:'Cập nhật',action:()=>{window.NuongDemo.updateOrderStatus(id,next,true,expectedRevision);refresh('Đã cập nhật đơn '+id+'.');}});
      } else if(key==='cancel') {
        confirm({title:'Hủy đơn thử?',message:`Đơn ${id} sẽ được hủy và số món giữ cho đơn được trả lại tồn khả dụng.`,label:'Hủy đơn',danger:true,action:()=>{window.NuongDemo.cancelOrder(id,true,expectedRevision);refresh('Đã hủy đơn '+id+' và hoàn lại tồn kho.');}});
      } else if(key==='product-status') {
        const p=productsOf(state()).find(v=>String(v.id)===id);
        if(!p){toast('Sản phẩm này không còn tồn tại.','error');return;}
        const arch=next==='archived';
        confirm({title:arch?'Lưu trữ sản phẩm?':'Mở bán lại?',message:arch?`Ẩn ${p.name} khỏi bộ sưu tập thử mà không xóa lịch sử đơn.`:`Hiển thị lại ${p.name} trong bộ sưu tập thử.`,label:arch?'Lưu trữ':'Mở bán lại',danger:arch,action:()=>{window.NuongDemo.updateProductStatus(id,next,true,expectedRevision);refresh(arch?'Đã lưu trữ '+p.name+'.':'Đã mở bán lại '+p.name+'.');}});
      } else if(key==='reset') {
        confirm({title:'Đặt lại dữ liệu trình diễn?',message:'Giỏ, đơn và các điều chỉnh tồn/giá của NƯƠNG demo trong trình duyệt này sẽ về dữ liệu mẫu ban đầu.',label:'Đặt lại',danger:true,action:()=>{window.NuongDemo.reset();orderFilter='';productFilter='';productSearch='';refresh('Đã đặt lại dữ liệu NƯƠNG mẫu.');}});
      } else if(key==='export') {
        try {exportCSV(state());toast('Đã tạo CSV báo cáo thử.','success');}
        catch(error){toast(error?.message||'Chưa thể tạo báo cáo.','error');}
      }
    },listener);
    root.addEventListener('change',e=>{
      if(e.target.matches('[data-admin-filter="orders"]')){orderFilter=e.target.value;rerender();}
    },listener);
    root.addEventListener('submit',e=>{
      const f=e.target.closest('form[data-admin-form]');
      if(!f || !root.contains(f)) return;
      e.preventDefault();
      const kind=f.dataset.adminForm;
      const fd=new FormData(f);
      if(kind==='search'){productSearch=String(fd.get('q')||'');productFilter=String(fd.get('category')||'');rerender();return;}
      if(kind!=='price' && kind!=='stock') return;
      const raw=String(fd.get('value')??'').trim();
      const val=Number(raw);
      const min=kind==='price'?1000:0, max=kind==='price'?100000000:9999;
      if(!/^\d+$/.test(raw)||!Number.isSafeInteger(val)||val<min||val>max){toast('Nhập số nguyên từ '+fmt(min)+' đến '+fmt(max)+'.','error');return;}
      const sku=f.dataset.sku;
      const entry=productsOf(state()).flatMap(productVariants).find(v=>String(v.sku||v.id)===sku);
      if(!entry){toast('Biến thể không còn tồn tại.','error');return;}
      if(safeInt(entry[kind])===val){toast('Chưa có thay đổi cần lưu.','info');return;}
      const label=kind==='stock'?'tồn khả dụng':'giá bán';
      const run=()=>{const method=kind==='stock'?'updateStock':'updatePrice';window.NuongDemo[method](sku,val,expectedRevision);refresh('Đã cập nhật '+label+' của '+sku+'.');};
      if(kind==='stock' && val<safeInt(entry.stock)) {
        confirm({title:'Giảm tồn khả dụng?',message:`Chuyển tồn của ${sku} từ ${fmt(entry.stock)} xuống ${fmt(val)}. Giỏ thử đang có món đó có thể cần kiểm tra lại.`,label:'Cập nhật tồn',danger:false,action:run});
      } else mutate(()=>window.NuongDemo[kind==='stock'?'updateStock':'updatePrice'](sku,val,expectedRevision),'Đã cập nhật '+label+' của '+sku+'.');
    },listener);
  }
  window.NuongAdmin={render,bind};
})();
