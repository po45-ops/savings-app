const GAS_URL='https://script.google.com/macros/s/AKfycbwoUhTOiOG-ODdA87oFWs3rDo0_aF7my4YcLVgU7HiqQmGAVJN6Omj_pU0MD1_U-0uo/exec';
const CACHE_KEY='savings-app-v2-cache';
const LOGO_KEY='savings-app-v2-logo';
const DEFAULT_AVATAR='https://cdn-icons-png.flaticon.com/512/149/149071.png';

const $=(id)=>document.getElementById(id);
const money=(value)=>Number(value||0).toLocaleString('th-TH',{maximumFractionDigits:2});
const esc=(value)=>String(value??'').replace(/[&<>"']/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=esc;
const dateInput=(value=new Date())=>{
  const d=new Date(value);
  if(Number.isNaN(d.getTime())) return String(value||'').slice(0,10);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const thaiDate=(value)=>{
  const d=new Date(value);
  return Number.isNaN(d.getTime())?String(value||'-'):d.toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric'});
};

const app={
  students:[],transactions:[],mode:'viewer',query:'',selectedId:null,chart:null,saving:false,lastUpdated:null,

  async init(){
    this.bind();
    this.restoreLogo();
    this.loadCache();
    this.render();
    await this.loadRemote();
  },

  bind(){
    $('teacher-btn').onclick=()=>this.mode==='admin'?null:this.openLogin();
    $('viewer-btn').onclick=()=>{this.mode='viewer';this.render();this.toast('เปลี่ยนเป็นโหมดดูแล้ว');};
    $('add-btn').onclick=()=>this.openStudentForm();
    $('save-btn').onclick=()=>this.saveRemote(true);
    $('export-btn').onclick=()=>this.exportCSV();
    $('print-btn').onclick=()=>this.printReport();
    $('search').oninput=(e)=>{this.query=e.target.value.trim().toLowerCase();this.renderStudents();};
    $('student-list').onclick=(e)=>this.handleStudentAction(e);
    $('recent-more').onclick=()=>this.openAllTransactions();
    $('modal-close').onclick=()=>this.closeModal();
    $('modal-backdrop').onclick=(e)=>{if(e.target===$('modal-backdrop'))this.closeModal();};
    $('detail-close').onclick=()=>this.closeDetail();
    $('detail-backdrop').onclick=(e)=>{if(e.target===$('detail-backdrop'))this.closeDetail();};
    $('detail-edit').onclick=()=>{const s=this.student(this.selectedId);if(s)this.openStudentForm(s);};
    $('logo-box').onclick=()=>{if(this.mode==='admin')$('logo-file').click();};
    $('logo-file').onchange=(e)=>this.readImage(e,(url)=>{localStorage.setItem(LOGO_KEY,url);this.setLogo(url);this.toast('เปลี่ยนตราโรงเรียนแล้ว');},500);
    window.addEventListener('keydown',(e)=>{if(e.key==='Escape'){this.closeModal();this.closeDetail();}});
  },

  defaults(){
    return ['เด็กชายบัณฑิตวัฒน์ ทิศาครย์','เด็กหญิงรัชนก ทับทิม','เด็กหญิงธัญชนก ภัทรเคหะ','เด็กหญิงกานต์ธิดา แซ่เล้า','เด็กหญิงศิริรัศมี ระวังกัย','เด็กหญิงทิพย์รัตน์ แซ่เล้า']
      .map((name,i)=>({id:i+1,number:i+1,name,image:'',idCard:'',bankAccount:''}));
  },

  normalizeStudent(s,i){
    return {...s,id:s.id??Date.now()+i,number:Number(s.number)||i+1,name:String(s.name||`นักเรียน ${i+1}`),image:s.image||s.photo||'',idCard:s.idCard||'',bankAccount:s.bankAccount||''};
  },

  normalizeTx(t){
    const raw=Number(t.amount)||0;
    const type=t.type||(raw<0?'withdraw':'deposit');
    return {...t,id:t.id??Date.now()+Math.random(),studentId:t.studentId,type,amount:type==='withdraw'?-Math.abs(raw):Math.abs(raw),date:dateInput(t.date||new Date()),note:t.note??t.reason??'',reason:t.reason??t.note??''};
  },

  loadCache(){
    try{
      const data=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');
      if(Array.isArray(data?.students))this.students=data.students.map((s,i)=>this.normalizeStudent(s,i));
      if(Array.isArray(data?.transactions))this.transactions=data.transactions.map((t)=>this.normalizeTx(t));
      if(data?.lastUpdated)this.lastUpdated=new Date(data.lastUpdated);
    }catch(error){console.warn('cache',error);}
  },

  cache(){
    localStorage.setItem(CACHE_KEY,JSON.stringify({students:this.students,transactions:this.transactions,lastUpdated:(this.lastUpdated||new Date()).toISOString()}));
  },

  async loadRemote(){
    this.loading(true,'กำลังดึงข้อมูลจาก Google Sheets...');
    this.connection('loading','กำลังเชื่อมต่อข้อมูล');
    try{
      const response=await fetch(GAS_URL,{cache:'no-store'});
      if(!response.ok)throw new Error(`HTTP ${response.status}`);
      const data=await response.json();
      if(Array.isArray(data.students)&&data.students.length)this.students=data.students.map((s,i)=>this.normalizeStudent(s,i));
      if(Array.isArray(data.transactions)&&data.transactions.length)this.transactions=data.transactions.map((t)=>this.normalizeTx(t));
      if(!this.students.length)this.students=this.defaults();
      this.lastUpdated=new Date();
      this.cache();
      this.connection('online','เชื่อมต่อ Google Sheets แล้ว');
      this.render();
    }catch(error){
      console.error(error);
      if(!this.students.length)this.students=this.defaults();
      this.connection('offline','ใช้ข้อมูลสำรองในเครื่อง');
      this.toast('เชื่อมต่อ Google Sheets ไม่สำเร็จ กำลังใช้ข้อมูลสำรอง','warning');
      this.render();
    }finally{this.loading(false);}
  },

  async saveRemote(showSuccess=false){
    if(this.saving)return false;
    this.lastUpdated=new Date();
    this.cache();
    this.renderStatus();
    this.saving=true;
    this.loading(true,'กำลังบันทึกข้อมูลลง Google Sheets...');
    try{
      const response=await fetch(GAS_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({students:this.students,transactions:this.transactions})});
      if(!response.ok)throw new Error(`HTTP ${response.status}`);
      const result=await response.json();
      if(result.status&&result.status!=='success')throw new Error(result.message||'save failed');
      this.connection('online','บันทึกบน Google Sheets แล้ว');
      if(showSuccess)this.toast('บันทึกข้อมูลเรียบร้อยแล้ว');
      return true;
    }catch(error){
      console.error(error);
      this.connection('offline','มีข้อมูลรอบันทึกในเครื่อง');
      this.toast('บันทึกสำรองในเครื่องแล้ว แต่ส่งไป Google Sheets ไม่สำเร็จ','warning');
      return false;
    }finally{this.saving=false;this.loading(false);}
  },

  signed(t){
    const n=Number(t.amount)||0;
    return t.type==='withdraw'?-Math.abs(n):n;
  },

  student(id){return this.students.find((s)=>String(s.id)===String(id));},
  studentTx(id){return this.transactions.filter((t)=>String(t.studentId)===String(id));},
  balance(id){return this.studentTx(id).reduce((sum,t)=>sum+this.signed(t),0);},
  grand(){return this.students.reduce((sum,s)=>sum+this.balance(s.id),0);},
  deposits(list=this.transactions){return list.reduce((sum,t)=>this.signed(t)>0?sum+this.signed(t):sum,0);},
  withdrawals(list=this.transactions){return list.reduce((sum,t)=>this.signed(t)<0?sum+Math.abs(this.signed(t)):sum,0);},
  sortedTx(){return [...this.transactions].sort((a,b)=>new Date(b.date)-new Date(a.date)||Number(b.id)-Number(a.id));},

  render(){
    this.renderMode();this.renderStatus();this.renderSummary();this.renderStudents();this.renderRecent();
  },

  renderMode(){
    const admin=this.mode==='admin';
    $('teacher-actions').classList.toggle('hidden',!admin);
    $('teacher-actions').classList.toggle('flex',admin);
    $('teacher-btn').className=admin?'mode active':'mode';
    $('viewer-btn').className=!admin?'mode active':'mode';
    $('teacher-btn').innerHTML=admin?'<i class="fa-solid fa-unlock"></i> โหมดครู':'<i class="fa-solid fa-lock"></i> โหมดครู';
    $('logo-hint').classList.toggle('hidden',!admin);
  },

  renderStatus(){
    $('updated').textContent=this.lastUpdated?`อัปเดตล่าสุด ${this.lastUpdated.toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short'})} น.`:'อัปเดตล่าสุด -';
  },

  renderSummary(){
    $('grand-total').textContent=money(this.grand());
    $('student-count').textContent=this.students.length.toLocaleString('th-TH');
    $('deposit-total').textContent=money(this.deposits());
    $('withdraw-total').textContent=money(this.withdrawals());
    $('tx-count').textContent=this.transactions.length.toLocaleString('th-TH');
  },

  renderStudents(){
    const list=[...this.students]
      .filter((s)=>!this.query||s.name.toLowerCase().includes(this.query)||String(s.number).includes(this.query))
      .sort((a,b)=>this.balance(b.id)-this.balance(a.id)||a.number-b.number);
    if(!list.length){$('student-list').innerHTML='<div class="empty"><i class="fa-solid fa-user-slash"></i><p>ไม่พบข้อมูลนักเรียน</p></div>';return;}
    $('student-list').innerHTML=list.map((s,index)=>{
      const rank=index+1,b=this.balance(s.id),top=rank<=3&&b>0;
      const badge=rank===1&&top?'<i class="fa-solid fa-crown"></i>':rank<=3&&top?'<i class="fa-solid fa-medal"></i>':rank;
      return `<article class="student-card rank-${top?rank:0}">
        <button class="rank-badge" data-action="detail" data-id="${attr(s.id)}">${badge}</button>
        <button class="student-main" data-action="detail" data-id="${attr(s.id)}">
          <img src="${attr(s.image||DEFAULT_AVATAR)}" onerror="this.src='${DEFAULT_AVATAR}'" alt="${attr(s.name)}">
          <span><strong>${esc(s.name)}</strong><small>เลขที่ ${esc(s.number)}</small></span>
        </button>
        <button class="balance" data-action="detail" data-id="${attr(s.id)}"><small>ยอดเงินออม</small><strong class="${b<0?'negative':''}">${money(b)} <em>บาท</em></strong></button>
        ${this.mode==='admin'?`<div class="student-actions"><button class="deposit" data-action="deposit" data-id="${attr(s.id)}"><i class="fa-solid fa-arrow-down"></i><span>ฝาก</span></button><button class="withdraw" data-action="withdraw" data-id="${attr(s.id)}"><i class="fa-solid fa-arrow-up"></i><span>ถอน</span></button><button data-action="edit" data-id="${attr(s.id)}"><i class="fa-solid fa-pen"></i><span>แก้ไข</span></button></div>`:''}
      </article>`;
    }).join('');
  },

  txRow(t,allowDelete=false){
    const s=this.student(t.studentId),signed=this.signed(t),deposit=signed>=0;
    return `<div class="tx-row"><span class="tx-icon ${deposit?'deposit':'withdraw'}"><i class="fa-solid ${deposit?'fa-arrow-down':'fa-arrow-up'}"></i></span><span class="tx-info"><strong>${deposit?'ฝากเงิน':'ถอนเงิน'} · ${esc(s?.name||'นักเรียนที่ถูกลบ')}</strong><small>${thaiDate(t.date)}${t.note?` · ${esc(t.note)}`:''}</small></span><strong class="tx-money ${deposit?'deposit':'withdraw'}">${deposit?'+':'-'}${money(Math.abs(signed))}<em> บาท</em></strong>${allowDelete&&this.mode==='admin'?`<button class="trash" data-delete-tx="${attr(t.id)}"><i class="fa-solid fa-trash"></i></button>`:''}</div>`;
  },

  renderRecent(){
    const rows=this.sortedTx().slice(0,6);
    $('recent-list').innerHTML=rows.length?rows.map((t)=>this.txRow(t)).join(''):'<div class="empty"><i class="fa-solid fa-receipt"></i><p>ยังไม่มีประวัติการทำรายการ</p></div>';
  },

  handleStudentAction(e){
    const button=e.target.closest('[data-action]');
    if(!button)return;
    const s=this.student(button.dataset.id);if(!s)return;
    if(button.dataset.action==='detail')this.openDetail(s.id);
    if(button.dataset.action==='deposit')this.openTransaction(s,'deposit');
    if(button.dataset.action==='withdraw')this.openTransaction(s,'withdraw');
    if(button.dataset.action==='edit')this.openStudentForm(s);
  },

  openLogin(){
    this.openModal(`<div class="modal-head green"><h3><i class="fa-solid fa-lock"></i> ยืนยันตัวตนคุณครู</h3></div><form id="login-form" class="form"><p class="form-note">ระบุรหัสผ่าน 4 หลักเพื่อเข้าสู่โหมดจัดการ</p><input id="login-password" class="pin" type="password" inputmode="numeric" maxlength="4" required placeholder="••••"><p id="login-error" class="error hidden">รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่</p><button class="primary">ปลดล็อกระบบ</button></form>`);
    $('login-form').onsubmit=(e)=>{e.preventDefault();if($('login-password').value==='0000'){this.mode='admin';this.closeModal();this.render();this.toast('เข้าสู่โหมดครูแล้ว');}else{$('login-error').classList.remove('hidden');$('login-password').select();}};
    setTimeout(()=>$('login-password').focus(),30);
  },

  openStudentForm(s=null){
    if(this.mode!=='admin')return;
    const edit=Boolean(s);
    this.openModal(`<div class="modal-head"><h3><i class="fa-solid ${edit?'fa-user-pen':'fa-user-plus'}"></i> ${edit?'แก้ไขข้อมูลนักเรียน':'เพิ่มนักเรียน'}</h3></div><form id="student-form" class="form"><input id="student-id" type="hidden" value="${attr(s?.id??'')}"><button id="photo-button" type="button" class="photo-picker"><img id="photo-preview" src="${attr(s?.image||DEFAULT_AVATAR)}"><span><i class="fa-solid fa-camera"></i> เปลี่ยนรูป</span></button><input id="photo-file" class="hidden" type="file" accept="image/*"><input id="photo-data" type="hidden" value="${attr(s?.image||'')}"><div class="grid-form"><label>เลขที่<input id="student-number" type="number" min="1" required value="${attr(s?.number??(this.students.length?Math.max(...this.students.map(x=>Number(x.number)||0))+1:1))}"></label><label class="wide">ชื่อ-นามสกุล<input id="student-name" required value="${attr(s?.name||'')}"></label></div><label>เลขบัตรประชาชน <small>(เว้นว่างได้)</small><input id="student-id-card" maxlength="13" inputmode="numeric" value="${attr(s?.idCard||'')}"></label><label>เลขบัญชีธนาคาร <small>(เว้นว่างได้)</small><input id="student-bank" value="${attr(s?.bankAccount||'')}"></label><div class="form-actions">${edit?'<button id="delete-student" type="button" class="danger"><i class="fa-solid fa-trash"></i> ลบนักเรียน</button>':''}<button class="primary">บันทึกข้อมูลนักเรียน</button></div></form>`);
    $('photo-button').onclick=()=>$('photo-file').click();
    $('photo-file').onchange=(e)=>this.readImage(e,(url)=>{$('photo-data').value=url;$('photo-preview').src=url;});
    $('student-id-card').oninput=(e)=>e.target.value=e.target.value.replace(/\D/g,'').slice(0,13);
    if(edit)$('delete-student').onclick=()=>this.deleteStudent(s.id);
    $('student-form').onsubmit=(e)=>this.saveStudent(e);
  },

  async saveStudent(e){
    e.preventDefault();
    const id=$('student-id').value;
    const data={number:Number($('student-number').value),name:$('student-name').value.trim(),idCard:$('student-id-card').value.trim(),bankAccount:$('student-bank').value.trim(),image:$('photo-data').value};
    if(!data.number||!data.name)return;
    if(id){const s=this.student(id);if(s)Object.assign(s,data,{photo:data.image});}
    else this.students.push({id:Date.now(),...data,photo:data.image});
    this.closeModal();this.lastUpdated=new Date();this.cache();this.render();await this.saveRemote();this.toast(id?'แก้ไขข้อมูลนักเรียนแล้ว':'เพิ่มนักเรียนแล้ว');
  },

  openTransaction(s,type){
    if(this.mode!=='admin')return;
    const deposit=type==='deposit';
    this.openModal(`<div class="modal-head ${deposit?'green':'red'}"><h3><i class="fa-solid ${deposit?'fa-arrow-down':'fa-arrow-up'}"></i> ${deposit?'ฝากเงิน':'ถอนเงิน'}</h3></div><form id="tx-form" class="form"><div class="student-chip">${esc(s.name)}<small>ยอดคงเหลือ ${money(this.balance(s.id))} บาท</small></div><label>วันที่<input id="tx-date" type="date" required value="${dateInput()}"></label><label>จำนวนเงิน (บาท)<input id="tx-amount" class="amount" type="number" min="0.01" step="0.01" required></label><label>หมายเหตุ <small>(เว้นว่างได้)</small><input id="tx-note"></label><p id="tx-error" class="error hidden"></p><button class="primary ${deposit?'':'red-btn'}">ยืนยัน${deposit?'ฝาก':'ถอน'}เงิน</button></form>`);
    $('tx-form').onsubmit=(e)=>this.saveTransaction(e,s,type);
    setTimeout(()=>$('tx-amount').focus(),30);
  },

  async saveTransaction(e,s,type){
    e.preventDefault();
    const amount=Number($('tx-amount').value),note=$('tx-note').value.trim(),date=$('tx-date').value;
    if(!amount||amount<=0)return;
    if(type==='withdraw'&&this.balance(s.id)<amount){$('tx-error').textContent='ยอดเงินคงเหลือของนักเรียนไม่เพียงพอ';$('tx-error').classList.remove('hidden');return;}
    this.transactions.push({id:Date.now(),studentId:s.id,type,amount:type==='withdraw'?-Math.abs(amount):Math.abs(amount),date,note,reason:note});
    this.closeModal();this.lastUpdated=new Date();this.cache();this.render();await this.saveRemote();this.toast(type==='deposit'?'บันทึกการฝากเงินแล้ว':'บันทึกการถอนเงินแล้ว');
  },

  openDetail(id){
    const s=this.student(id);if(!s)return;
    this.selectedId=s.id;
    const tx=this.studentTx(s.id).sort((a,b)=>new Date(a.date)-new Date(b.date));
    $('detail-photo').src=s.image||DEFAULT_AVATAR;
    $('detail-name').textContent=s.name;
    $('detail-number').textContent=`เลขที่ ${s.number}`;
    $('detail-balance').textContent=money(this.balance(s.id));
    $('detail-deposits').textContent=money(this.deposits(tx));
    $('detail-withdrawals').textContent=money(this.withdrawals(tx));
    $('detail-count').textContent=`${tx.length} รายการ`;
    $('detail-sensitive').classList.toggle('hidden',this.mode!=='admin');
    $('detail-id-card').textContent=s.idCard||'-';
    $('detail-bank').textContent=s.bankAccount||'-';
    $('detail-edit').classList.toggle('hidden',this.mode!=='admin');
    $('detail-history').innerHTML=tx.length?[...tx].reverse().map((t)=>this.txRow(t,true)).join(''):'<div class="empty"><i class="fa-solid fa-receipt"></i><p>ยังไม่มีรายการ</p></div>';
    $('detail-history').onclick=(e)=>{const b=e.target.closest('[data-delete-tx]');if(b)this.deleteTx(b.dataset.deleteTx,true);};
    $('detail-backdrop').classList.remove('hidden');
    $('detail-backdrop').classList.add('flex');
    document.body.classList.add('locked');
    setTimeout(()=>this.drawChart(tx),40);
  },

  drawChart(tx){
    if(typeof Chart==='undefined')return;
    if(this.chart)this.chart.destroy();
    let running=0;
    const values=tx.map((t)=>{running+=this.signed(t);return running;});
    const labels=tx.map((t)=>new Date(t.date).toLocaleDateString('th-TH',{day:'numeric',month:'short'}));
    if(!values.length){values.push(0);labels.push('วันนี้');}
    this.chart=new Chart($('savings-chart'),{type:'line',data:{labels,datasets:[{data:values,borderColor:'#059669',backgroundColor:'rgba(16,185,129,.12)',fill:true,tension:.35,borderWidth:3,pointRadius:3,pointBackgroundColor:'#fff',pointBorderColor:'#059669',pointBorderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:(x)=>`ยอดคงเหลือ ${money(x.raw)} บาท`}}},scales:{x:{grid:{display:false}},y:{beginAtZero:true,ticks:{callback:(v)=>money(v)},grid:{color:'rgba(148,163,184,.18)'}}}}});
  },

  closeDetail(){
    $('detail-backdrop').classList.add('hidden');$('detail-backdrop').classList.remove('flex');if(this.chart){this.chart.destroy();this.chart=null;}this.unlockBody();
  },

  openAllTransactions(){
    const rows=this.sortedTx();
    this.openModal(`<div class="modal-head"><h3><i class="fa-solid fa-clock-rotate-left"></i> ประวัติทำรายการทั้งหมด</h3></div><div id="all-tx" class="all-transactions">${rows.length?rows.map((t)=>this.txRow(t,true)).join(''):'<div class="empty"><p>ยังไม่มีประวัติ</p></div>'}</div>`,'wide');
    $('all-tx').onclick=(e)=>{const b=e.target.closest('[data-delete-tx]');if(b)this.deleteTx(b.dataset.deleteTx,false);};
  },

  async deleteTx(id,reopen=false){
    if(this.mode!=='admin'||!confirm('ยืนยันลบรายการนี้ใช่หรือไม่?'))return;
    this.transactions=this.transactions.filter((t)=>String(t.id)!==String(id));
    this.lastUpdated=new Date();this.cache();this.render();await this.saveRemote();
    if(reopen)this.openDetail(this.selectedId);else this.openAllTransactions();
    this.toast('ลบรายการแล้ว');
  },

  async deleteStudent(id){
    const s=this.student(id);if(!s||!confirm(`ยืนยันลบข้อมูลของ ${s.name} และประวัติทั้งหมดใช่หรือไม่?`))return;
    this.students=this.students.filter((x)=>String(x.id)!==String(id));
    this.transactions=this.transactions.filter((t)=>String(t.studentId)!==String(id));
    this.closeModal();this.lastUpdated=new Date();this.cache();this.render();await this.saveRemote();this.toast('ลบข้อมูลนักเรียนแล้ว');
  },

  exportCSV(){
    const rows=[['เลขที่','ชื่อ-นามสกุล','เลขบัตรประชาชน','เลขบัญชีธนาคาร','ยอดเงินคงเหลือ (บาท)'],...[...this.students].sort((a,b)=>a.number-b.number).map((s)=>[s.number,s.name,s.idCard||'',s.bankAccount||'',this.balance(s.id)])];
    const csv='\uFEFF'+rows.map((r)=>r.map((v)=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\n');
    this.download(csv,`รายงานเงินออม_ป5_${dateInput()}.csv`,'text/csv;charset=utf-8');this.toast('ดาวน์โหลดไฟล์ Excel แล้ว');
  },

  printReport(){
    const students=[...this.students].sort((a,b)=>a.number-b.number);
    const rows=students.map((s)=>`<tr><td>${esc(s.number)}</td><td>${esc(s.name)}</td><td class="r">${money(this.balance(s.id))}</td></tr>`).join('');
    const w=window.open('','_blank','width=1000,height=800');if(!w){this.toast('กรุณาอนุญาต Pop-up เพื่อเปิดรายงาน','warning');return;}
    w.document.write(`<!doctype html><html lang="th"><meta charset="utf-8"><title>รายงานเงินออม</title><style>@page{size:A4;margin:16mm}body{font-family:Sarabun,Tahoma,sans-serif;color:#0f172a}h1{text-align:center;color:#047857;margin:0}.date{text-align:center;color:#64748b;margin:8px 0 20px}.sum{background:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;padding:14px;text-align:center;font-size:18px;margin-bottom:18px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:9px}th{background:#f1f5f9}.r{text-align:right}.total{font-weight:bold;background:#d1fae5}.btn{display:block;margin:0 auto 16px;border:0;background:#059669;color:#fff;padding:10px 18px;border-radius:10px;font-weight:bold}@media print{.btn{display:none}}</style><body><button class="btn" onclick="print()">พิมพ์ / บันทึกเป็น PDF</button><h1>รายงานสรุปยอดเงินออม ป.5</h1><div class="date">ข้อมูล ณ วันที่ ${new Date().toLocaleString('th-TH')} น.</div><div class="sum"><strong>ยอดเงินออมรวม ${money(this.grand())} บาท</strong><br>นักเรียนทั้งหมด ${students.length} คน</div><table><thead><tr><th>เลขที่</th><th>ชื่อ-นามสกุล</th><th>ยอดคงเหลือ (บาท)</th></tr></thead><tbody>${rows}<tr class="total"><td colspan="2" class="r">รวมยอดเงินทั้งห้อง</td><td class="r">${money(this.grand())}</td></tr></tbody></table></body></html>`);w.document.close();
  },

  openModal(html,size='normal'){$('modal-content').className=`modal ${size}`;$('modal-body').innerHTML=html;$('modal-backdrop').classList.remove('hidden');$('modal-backdrop').classList.add('flex');document.body.classList.add('locked');},
  closeModal(){$('modal-backdrop').classList.add('hidden');$('modal-backdrop').classList.remove('flex');$('modal-body').innerHTML='';this.unlockBody();},
  unlockBody(){
    const modalOpen=$('modal-backdrop').classList.contains('flex');
    const detailOpen=$('detail-backdrop').classList.contains('flex');
    if(!modalOpen&&!detailOpen)document.body.classList.remove('locked');
  },

  connection(status,text){$('connection-text').textContent=text;$('connection-dot').className=`dot ${status}`;},
  loading(show,text='กำลังดำเนินการ...'){$('loading-text').textContent=text;$('loading').classList.toggle('hidden',!show);$('loading').classList.toggle('flex',show);},
  toast(text,type='success'){$('toast-text').textContent=text;$('toast-icon').className=`fa-solid ${type==='warning'?'fa-triangle-exclamation warning':'fa-circle-check'}`;$('toast').classList.add('show');clearTimeout(this.toastTimer);this.toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3200);},

  readImage(e,callback,max=400){
    const file=e.target.files?.[0];if(!file)return;if(!file.type.startsWith('image/')){this.toast('กรุณาเลือกไฟล์รูปภาพ','warning');return;}
    const reader=new FileReader();reader.onload=()=>{const img=new Image();img.onload=()=>{const ratio=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));c.getContext('2d').drawImage(img,0,0,c.width,c.height);callback(c.toDataURL('image/jpeg',.78));};img.src=reader.result;};reader.readAsDataURL(file);e.target.value='';
  },

  restoreLogo(){const logo=localStorage.getItem(LOGO_KEY);if(logo)this.setLogo(logo);},
  setLogo(url){$('school-logo').src=url;$('school-logo').classList.remove('hidden');$('default-logo').classList.add('hidden');},
  download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);}
};

app.init();
