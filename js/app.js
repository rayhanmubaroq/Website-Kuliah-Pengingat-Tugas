/* Academic Planner – logika antarmuka. Data dari API PHP (lihat js/api.js). */
const HARI=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const BULAN=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const parse=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=new Date();today.setHours(0,0,0,0);
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const fmt=s=>{const d=parse(s);return d.getDate()+' '+BULAN[d.getMonth()].slice(0,3)+' '+d.getFullYear()};
const longDate=d=>HARI[d.getDay()]+', '+d.getDate()+' '+BULAN[d.getMonth()]+' '+d.getFullYear();
const $=id=>document.getElementById(id);
const LOADING='<p class="mut">Memuat data…</p>';

/* Warna & label deadline: 'alert' dan 'sisa_hari' dihitung server (tasks.php) */
const CLS={merah:'red',kuning:'yel',hijau:'grn',netral:'gry',selesai:'gry'};
function label(t){
  if(t.status==='Selesai')return'Selesai';
  const d=Number(t.sisa_hari);
  return d<0?'Terlambat '+(-d)+' hari':d===0?'Hari ini':'H-'+d;
}

/* State UI */
let cur={m:today.getMonth(),y:today.getFullYear()};
let view='kalender',activityPeriod='week',selDate=null,byDate={},dueByDate={};
let editId=null,editTid=null,taskCache=[];

async function guard(fn){try{return await fn()}catch(e){alert(e.message||e)}}
function fail(e){
  app.innerHTML=`<div class="card"><b>Gagal memuat data</b><p class="mut">${esc(e.message)}</p>
  <p class="mut">Pastikan Apache dan MySQL aktif, <code>schema.sql</code> sudah di-import, dan halaman dibuka lewat <code>http://localhost/...</code> (bukan file://).</p></div>`;
}

/* ===== ROUTER ===== */
async function route(){
  const p=(location.hash||'#dashboard').slice(1);
  document.querySelectorAll('.nav a').forEach(a=>a.classList.toggle('on',a.dataset.p===p));
  app.innerHTML=LOADING;
  try{await ({dashboard:rDash,courses:rCourses,tasks:rTasks}[p]||rDash)()}catch(e){fail(e)}
  rBell();
}
addEventListener('hashchange',()=>{editId=null;editTid=null;route()});

/* ===== DASHBOARD ===== */
async function rDash(){
  const first=new Date(cur.y,cur.m,1),start=addDays(first,-first.getDay()),end=addDays(start,41);
  const [sm,activity,body]=await Promise.all([
    API.summary(),API.activity(activityPeriod),view==='kalender'?calHtml(start,end):tableHtml()
  ]);
  app.innerHTML=`<div class="ph"><h1>Dashboard</h1><span class="mut">${longDate(today)}</span></div>
   ${statsHtml(sm)}
   ${activityHtml(activity)}
   <div class="bar">
    <div class="seg">
      <button class="${view==='kalender'?'on':''}" onclick="setView('kalender')">${ic('calendar-days',16)}Kalender</button>
      <button class="${view==='tabel'?'on':''}" onclick="setView('tabel')">${ic('table',16)}Tabel jadwal</button>
    </div>
    ${view==='kalender'?`<div class="mn">
      <button class="ib" onclick="mon(-1)" aria-label="Bulan sebelumnya">${ic('chevron-left')}</button>
      <b>${BULAN[cur.m]} ${cur.y}</b>
      <button class="ib" onclick="mon(1)" aria-label="Bulan berikutnya">${ic('chevron-right')}</button>
      <button class="b g s" onclick="goToday()">Hari ini</button></div>`:''}
   </div>${body}`;
}
const reload=()=>{app.innerHTML=LOADING;rDash().catch(fail)};
function setView(v){view=v;reload()}
function mon(n){cur.m+=n;if(cur.m<0){cur.m=11;cur.y--}if(cur.m>11){cur.m=0;cur.y++}reload()}
function goToday(){cur={m:today.getMonth(),y:today.getFullYear()};reload()}

function statsHtml(m){
  return `<div class="stats">
   <div class="stat"><span class="si">${ic('calendar-check')}</span><div><div class="v">${m.matkul_hari_ini}</div><div class="l">Mata kuliah hari ini</div></div></div>
   <div class="stat${m.tugas_mendesak?' hot':''}"><span class="si">${ic('triangle-alert')}</span><div><div class="v">${m.tugas_mendesak}</div><div class="l">Tugas mendesak (H-3 atau terlambat)</div></div></div>
   <div class="stat"><span class="si">${ic('file-text')}</span><div><div class="v">${m.total_catatan}</div><div class="l">Catatan kuliah tersimpan</div></div></div></div>`;
}
function activityHtml(data){
  const attendance=chartPanelHtml(data.attendance,data.start,data.end,data.period,'Grafik kehadiran','Presensi pertama kali disimpan','attendance');
  const tasks=chartPanelHtml(data.tasks,data.start,data.end,data.period,'Grafik pengerjaan tugas','Tugas diubah menjadi Selesai','tasks');
  return `<section class="card activity-card" aria-labelledby="activity-title">
    <div class="activity-head">
      <div><h2 id="activity-title">Ringkasan aktivitas mahasiswa</h2>
        <p class="mut activity-range">${data.title} · ${fmt(data.start)} – ${fmt(data.end)}</p></div>
      <div class="activity-period"><label for="activity-period">Periode</label>
        <select id="activity-period" onchange="setActivityPeriod(this.value)">
          <option value="week"${data.period==='week'?' selected':''}>Mingguan</option>
          <option value="month"${data.period==='month'?' selected':''}>Bulanan</option>
          <option value="semester"${data.period==='semester'?' selected':''}>Semester (16 minggu)</option>
        </select></div>
    </div>
    <div class="activity-panels">${attendance}${tasks}</div>
    <p class="mut activity-foot">Kehadiran dihitung saat presensi pertama kali disimpan; tugas dihitung saat status diubah menjadi Selesai.</p>
  </section>`;
}
function chartPanelHtml(data,startDate,endDate,period,title,description,barClass){
  const entries=new Map(data.series.map(x=>[x.date,Number(x.total)]));
  const start=parse(startDate),end=parse(endDate),buckets=[];
  for(let cursor=start;cursor<=end;){
    let last=cursor;
    if(period==='month')last=addDays(cursor,(7-cursor.getDay())%7);
    if(period==='semester')last=new Date(cursor.getFullYear(),cursor.getMonth()+1,0);
    if(last>end)last=end;
    let total=0;
    for(let d=cursor;d<=last;d=addDays(d,1))total+=entries.get(ymd(d))||0;
    const label=period==='week'
      ?HARI[cursor.getDay()].slice(0,3)+' '+cursor.getDate()
      :period==='month'
        ?cursor.getDate()+'–'+last.getDate()
        :BULAN[cursor.getMonth()].slice(0,3)+' '+cursor.getFullYear();
    buckets.push({label,total});
    cursor=addDays(last,1);
  }

  const width=720,height=220,left=38,right=12,top=18,bottom=34;
  const plotWidth=width-left-right,plotHeight=height-top-bottom;
  const max=Math.max(1,...buckets.map(x=>x.total));
  const ticks=[...new Set([max,Math.ceil(max/2),0])];
  const grid=ticks.map(value=>{
    const y=top+plotHeight-(value/max)*plotHeight;
    return `<line x1="${left}" y1="${y}" x2="${width-right}" y2="${y}" class="activity-grid"/>
      <text x="${left-8}" y="${y+4}" text-anchor="end" class="activity-axis">${value}</text>`;
  }).join('');
  const step=plotWidth/buckets.length;
  const bars=buckets.map((bucket,i)=>{
    const barHeight=(bucket.total/max)*plotHeight;
    const barWidth=Math.min(48,step*.56);
    const x=left+i*step+(step-barWidth)/2;
    const y=top+plotHeight-barHeight;
    return `${bucket.total?`<rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="4" class="activity-bar ${barClass}"/>`:''}
      <text x="${x+barWidth/2}" y="${Math.max(top+12,y-6)}" text-anchor="middle" class="activity-value">${bucket.total||''}</text>
      <text x="${x+barWidth/2}" y="${height-8}" text-anchor="middle" class="activity-axis">${bucket.label}</text>`;
  }).join('');

  const positive=data.change_percent>0,negative=data.change_percent<0;
  const changeClass=positive?'up':negative?'down':'neutral';
  const changeLabel=data.change_percent===null?'Baru'
    :(positive?'+':'')+Number(data.change_percent).toLocaleString('id-ID')+'%';
  const comparison=data.change_percent===null
    ?'Belum ada data pada periode pembanding'
    :`dibandingkan ${data.previous_total} pada periode sebelumnya`;
  return `<section class="activity-panel">
    <h3>${title}</h3>
    <p class="mut activity-description">${description}</p>
    <div class="activity-summary">
      <div><div class="activity-total">${data.total}</div><div class="mut">aktivitas tercatat</div></div>
      <div class="activity-change ${changeClass}" aria-live="polite">
        <strong>${changeLabel}</strong><span>${comparison}</span>
      </div>
    </div>
    <div class="activity-chart-wrap">
      <svg class="activity-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}">
        ${grid}${bars}
      </svg>
    </div>
    ${data.total===0?'<p class="mut activity-empty">Belum ada data pada rentang ini.</p>':''}
  </section>`;
}
function setActivityPeriod(period){
  activityPeriod=period;
  reload();
}

/* Kalender: maks. 2 kuliah + 1 deadline per sel, sisanya "+n lagi" */
async function calHtml(start,end){
  const [rows,tasks]=await Promise.all([API.calendar(ymd(start),ymd(end)),API.tasks.list()]);
  byDate={};rows.forEach(r=>(byDate[r.tanggal]??=[]).push(r));
  dueByDate={};tasks.filter(t=>t.status!=='Selesai').forEach(t=>(dueByDate[t.deadline]??=[]).push(t));
  let h=`<div class="cal"><div class="dow">${HARI.map(x=>`<div>${x.slice(0,3)}</div>`).join('')}</div><div class="grid">`;
  for(let i=0;i<42;i++){
    const d=addDays(start,i),ds=ymd(d),L=byDate[ds]||[],T=dueByDate[ds]||[];
    const cls=['day',d.getMonth()!==cur.m&&'out',ds===ymd(today)&&'today',ds===selDate&&'sel'].filter(Boolean).join(' ');
    h+=`<button class="${cls}" data-d="${ds}" onclick="openDay('${ds}')" aria-label="${longDate(d)}"><span class="n">${d.getDate()}</span>`;
    L.slice(0,2).forEach(x=>h+=`<span class="chip"><b>${esc(x.jam.slice(0,5))}</b><span>${esc(x.nama_matkul)}</span></span>`);
    T.slice(0,1).forEach(t=>h+=`<span class="dl ${CLS[t.alert]||'gry'}">${esc(t.judul_tugas)}</span>`);
    const rest=Math.max(0,L.length-2)+Math.max(0,T.length-1);
    if(rest)h+=`<span class="more">+${rest} lagi</span>`;
    h+='</button>';
  }
  return h+`</div></div><div class="legend mut">Deadline tugas:
   <span class="pill red">H-1 atau terlambat</span><span class="pill yel">H-3</span><span class="pill grn">H-7</span></div>`;
}

/* Tabel jadwal mingguan: per hari, urut jam masuk; hari ini disorot */
async function tableHtml(){
  const C=await API.courses.list();
  const order=['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'],nowH=HARI[today.getDay()];
  let h=`<div class="card flush tbl"><table><tr><th>Hari</th><th>Jam masuk</th><th>Mata kuliah</th><th>Ruangan</th><th>Dosen</th></tr>`;
  order.forEach(hr=>{
    const L=C.filter(c=>c.hari===hr).sort((a,b)=>a.jam.localeCompare(b.jam));
    if(!L.length&&hr==='Minggu')return;
    const cls=hr===nowH?' class="now"':'',tag=hr===nowH?'<span class="tag">Hari ini</span>':'';
    if(!L.length){h+=`<tr${cls}><td class="hari">${hr}${tag}</td><td colspan="4" class="mut">Tidak ada kuliah</td></tr>`;return}
    L.forEach((c,i)=>{h+=`<tr${cls}>${i?'':`<td class="hari" rowspan="${L.length}">${hr}${tag}</td>`}
      <td class="jam">${esc(c.jam.slice(0,5))}</td><td><b>${esc(c.nama_matkul)}</b> <span class="mut">${esc(c.kode_matkul)}</span></td>
      <td>${esc(c.ruangan)}</td><td>${esc(c.dosen)}</td></tr>`});
  });
  return h+'</table></div>';
}

/* ----- Modal hari: daftar kuliah -> catatan, + Tugas ----- */
function openDay(ds){
  selDate=ds;
  document.querySelectorAll('.day.sel').forEach(e=>e.classList.remove('sel'));
  document.querySelector(`.day[data-d="${ds}"]`)?.classList.add('sel');
  const L=byDate[ds]||[],T=dueByDate[ds]||[];
  let h=`<div class="mh"><div><h3>${longDate(parse(ds))}</h3><p class="mut" style="margin:0">${L.length?L.length+' mata kuliah':'Tidak ada jadwal kuliah'}</p></div>
    <button class="ib" onclick="closeM()" aria-label="Tutup">${ic('x')}</button></div>`;
  L.forEach(x=>h+=`<div class="li" onclick="openNote('${ds}',${x.session_id})">
    <div class="tm">${esc(x.jam.slice(0,5))}</div>
    <div class="bd"><div class="nm">${esc(x.nama_matkul)}</div>
     <div class="meta"><span>${ic('map-pin',13)}${esc(x.ruangan)}</span><span>${ic('user',13)}${esc(x.dosen)}</span><span>Pertemuan ${x.pertemuan_ke} dari 16</span></div>
     ${x.has_note?'<span class="pill pri" style="margin-top:6px">Ada catatan</span>':''}</div>
    <select class="attendance-select" aria-label="Presensi ${esc(x.nama_matkul)}" onclick="event.stopPropagation()"
      onchange="saveAttendance(${x.session_id},this.value,this)"${x.attendance_status?' disabled':''}>
      <option value="" disabled${x.attendance_status?'':' selected'}>Presensi</option>
      <option value="Hadir"${x.attendance_status==='Hadir'?' selected':''}>Hadir</option>
      <option value="Izin"${x.attendance_status==='Izin'?' selected':''}>Izin</option>
      <option value="Alpa"${x.attendance_status==='Alpa'?' selected':''}>Alpa</option>
    </select>
    <button class="b g s" onclick="event.stopPropagation();openTaskForm('${ds}',${x.course_id})">${ic('plus',14)}Tugas</button></div>`);
  if(T.length)h+=`<div class="sub">Deadline tugas pada tanggal ini</div>`+T.map(t=>`<div class="li static">
    <div class="bd"><div class="nm">${esc(t.judul_tugas)}</div><div class="meta"><span>${esc(t.nama_matkul)}</span></div></div>
    <span class="pill ${CLS[t.alert]||'gry'}">${label(t)}</span></div>`).join('');
  show(h);
}
async function openNote(ds,sid){
  const r=(byDate[ds]||[]).find(x=>x.session_id==sid);
  const n=await guard(()=>API.notes.get(sid));if(!n)return;
  show(`<div class="mh"><div><h3>Catatan kuliah</h3><p class="mut" style="margin:0">${esc(r.nama_matkul)}, ${fmt(ds)} (pertemuan ${r.pertemuan_ke})</p></div>
    <button class="ib" onclick="closeM()" aria-label="Tutup">${ic('x')}</button></div>
   <textarea id="nt" placeholder="Tulis catatan perkuliahan di sini...">${esc(n.isi_catatan)}</textarea>
   <div class="ok" id="ok"></div>
   <div class="actions"><button class="b" onclick="saveNote('${ds}',${sid})">Save Notes</button>
   <button class="b g" onclick="openDay('${ds}')">${ic('chevron-left',16)}Kembali</button></div>`);
}
async function saveNote(ds,sid){
  const v=$('nt').value;
  if(await guard(()=>API.notes.save(sid,v))){
    const r=byDate[ds].find(x=>x.session_id==sid);r.has_note=v.trim()!=='';
    $('ok').innerHTML=ic('check',16)+'Catatan tersimpan';
    rDash().catch(()=>{});                       // segarkan kartu ringkasan
  }
}
function openTaskForm(ds,cid){
  const r=Object.values(byDate).flat().find(x=>x.course_id==cid);
  show(`<div class="mh"><div><h3>Tugas baru</h3><p class="mut" style="margin:0">Mata kuliah: <b>${esc(r?r.nama_matkul:'')}</b> (terpilih otomatis)</p></div>
    <button class="ib" onclick="closeM()" aria-label="Tutup">${ic('x')}</button></div>
   <div class="fld"><label>Judul tugas</label><input id="q_j"></div>
   <div class="row fld"><div><label>Deadline</label><input type="date" id="q_d" value="${ymd(addDays(parse(ds),7))}"></div>
   <div><label>Prioritas</label><select id="q_p"><option>Tinggi</option><option selected>Sedang</option><option>Rendah</option></select></div></div>
   <div class="fld"><label>Deskripsi</label><input id="q_x"></div>
   <div class="actions"><button class="b" onclick="saveQuickTask('${ds}',${cid})">Simpan tugas</button>
   <button class="b g" onclick="openDay('${ds}')">${ic('chevron-left',16)}Kembali</button></div>`);
}
async function saveQuickTask(ds,cid){
  if(!$('q_j').value.trim()||!$('q_d').value){alert('Judul dan deadline wajib diisi.');return}
  const r=await guard(()=>API.tasks.create({course_id:cid,judul_tugas:$('q_j').value,deskripsi:$('q_x').value,deadline:$('q_d').value,prioritas:$('q_p').value}));
  if(r){await guard(()=>rDash());rBell();openDay(ds)}
}
async function saveAttendance(sid,status,control){
  if(!status)return;
  const row=Object.values(byDate).flat().find(x=>x.session_id==sid);
  const previous=row?row.attendance_status||'':'';
  control.disabled=true;
  const result=await guard(()=>API.attendance.set(sid,status));
  if(!result){control.value=previous;control.disabled=previous!=='';return}
  if(row)row.attendance_status=status;
  const activity=await guard(()=>API.activity(activityPeriod));
  const card=document.querySelector('.activity-card');
  if(activity&&card)card.outerHTML=activityHtml(activity);
}
function show(h){$('modal').innerHTML=h;ov.classList.add('open')}
function closeM(){ov.classList.remove('open')}
ov.addEventListener('click',e=>{if(e.target===ov)closeM()});
addEventListener('keydown',e=>{if(e.key==='Escape')closeM()});

/* ===== COURSES ===== */
async function rCourses(){
  const C=await API.courses.list();
  const e=C.find(c=>c.id==editId)||{kode_matkul:'',nama_matkul:'',dosen:'',hari:'Senin',jam:'08:00',ruangan:'',tanggal_mulai:ymd(today)};
  const days=HARI.slice(1).concat('Minggu');
  let h=`<div class="ph"><h1>Mata kuliah</h1></div>
   <div class="card"><h3 style="margin-bottom:12px">${editId?'Edit mata kuliah':'Tambah mata kuliah'}</h3>
   <div class="row fld"><div><label>Kode</label><input id="f_kode" value="${esc(e.kode_matkul)}"></div>
   <div style="flex:2 1 220px"><label>Nama mata kuliah</label><input id="f_nama" value="${esc(e.nama_matkul)}"></div>
   <div><label>Dosen</label><input id="f_dosen" value="${esc(e.dosen)}"></div></div>
   <div class="row fld">
   <div><label>Hari</label><select id="f_hari">${days.map(x=>`<option${x===e.hari?' selected':''}>${x}</option>`).join('')}</select></div>
   <div><label>Jam masuk</label><input type="time" id="f_jam" value="${e.jam.slice(0,5)}"></div>
   <div><label>Ruangan</label><input id="f_ruang" value="${esc(e.ruangan)}"></div>
   <div><label>Mulai semester</label><input type="date" id="f_mulai" value="${e.tanggal_mulai}"></div></div>
   <p class="mut">Sistem membuat 16 pertemuan mingguan (satu semester) otomatis di kalender.</p>
   <div class="actions"><button class="b" onclick="saveCourse()">${editId?'Simpan perubahan':'Tambah dan buat jadwal'}</button>
   ${editId?'<button class="b g" onclick="editId=null;route()">Batal</button>':''}</div></div>
   <div class="card flush tbl"><table><tr><th>Kode</th><th>Mata kuliah</th><th>Dosen</th><th>Jadwal</th><th>Pertemuan</th><th></th></tr>`;
  C.forEach(c=>{
    h+=`<tr><td>${esc(c.kode_matkul)}</td><td><b>${esc(c.nama_matkul)}</b></td><td>${esc(c.dosen)}</td>
    <td><span class="jam">${c.hari}, ${c.jam.slice(0,5)}</span><br><span class="mut">${esc(c.ruangan)}</span></td>
    <td class="mut">${fmt(c.pertemuan_pertama)} sampai ${fmt(c.pertemuan_terakhir)}</td>
    <td><div class="acts"><button class="b g s" onclick="editId=${c.id};route();scrollTo(0,0)">${ic('pencil',14)}Edit</button>
    <button class="b d s" onclick="delCourse(${c.id})">${ic('trash-2',14)}Hapus</button></div></td></tr>`});
  if(!C.length)h+='<tr><td colspan="6" class="mut">Belum ada mata kuliah. Isi formulir di atas untuk menambahkan yang pertama.</td></tr>';
  app.innerHTML=h+'</table></div>';
}
async function saveCourse(){
  const o={kode_matkul:$('f_kode').value,nama_matkul:$('f_nama').value,dosen:$('f_dosen').value,hari:$('f_hari').value,jam:$('f_jam').value,ruangan:$('f_ruang').value,tanggal_mulai:$('f_mulai').value};
  if(!o.nama_matkul.trim()||!o.tanggal_mulai||!o.jam){alert('Nama mata kuliah, jam, dan tanggal mulai wajib diisi.');return}
  const r=await guard(()=>editId?API.courses.update(editId,o):API.courses.create(o));
  if(r){editId=null;route()}
}
async function delCourse(id){
  if(!confirm('Hapus mata kuliah ini beserta jadwal, catatan, dan tugas terkait?'))return;
  if(await guard(()=>API.courses.remove(id)))route();
}

/* ===== TASKS ===== */
async function rTasks(){
  const [L,C]=await Promise.all([API.tasks.list(),API.courses.list()]);
  taskCache=L;
  const e=L.find(t=>t.id==editTid)||{judul_tugas:'',course_id:null,deadline:ymd(addDays(today,7)),prioritas:'Sedang',deskripsi:''};
  let h=`<div class="ph"><h1>Tugas kuliah</h1></div>
   <div class="card"><h3 style="margin-bottom:12px">${editTid?'Edit tugas':'Tambah tugas'}</h3>
   <div class="row fld"><div style="flex:2 1 220px"><label>Judul tugas</label><input id="t_j" value="${esc(e.judul_tugas)}"></div>
   <div><label>Mata kuliah</label><select id="t_c">${C.map(c=>`<option value="${c.id}"${c.id==e.course_id?' selected':''}>${esc(c.nama_matkul)}</option>`).join('')}</select></div>
   <div><label>Deadline</label><input type="date" id="t_d" value="${e.deadline}"></div>
   <div><label>Prioritas</label><select id="t_p">${['Tinggi','Sedang','Rendah'].map(x=>`<option${x===e.prioritas?' selected':''}>${x}</option>`).join('')}</select></div></div>
   <div class="fld"><label>Deskripsi</label><input id="t_x" value="${esc(e.deskripsi)}"></div>
   <div class="actions"><button class="b" onclick="saveTask()">${editTid?'Simpan perubahan':'Tambah tugas'}</button>
   ${editTid?'<button class="b g" onclick="editTid=null;route()">Batal</button>':''}</div></div>
   <div class="legend mut" style="margin:0 2px 12px">Urgensi:
    <span class="pill red">H-1 atau terlambat</span><span class="pill yel">H-3</span><span class="pill grn">H-7</span></div>`;
  L.forEach(t=>{const c=CLS[t.alert]||'gry',done=t.status==='Selesai';
    h+=`<div class="task ${c}${done?' done':''}">
     <input type="checkbox" ${done?'checked':''} onchange="toggle(${t.id},this.checked)" aria-label="Tandai selesai">
     <div class="i"><div class="t"><b>${esc(t.judul_tugas)}</b></div>
      <div class="meta"><span>${esc(t.nama_matkul)}</span><span>${ic('calendar-days',13)}${fmt(t.deadline)}</span><span>Prioritas ${t.prioritas}</span>${t.deskripsi?`<span>${esc(t.deskripsi)}</span>`:''}</div></div>
     <span class="pill ${c}">${label(t)}</span>
     <button class="ib" onclick="editTid=${t.id};route();scrollTo(0,0)" aria-label="Edit tugas">${ic('pencil',16)}</button>
     <button class="ib dng" onclick="delTask(${t.id})" aria-label="Hapus tugas">${ic('trash-2',16)}</button></div>`});
  if(!L.length)h+='<p class="mut">Belum ada tugas. Tambahkan tugas pertama dari formulir di atas.</p>';
  app.innerHTML=h;
}
async function saveTask(){
  if(!$('t_j').value.trim()||!$('t_c').value||!$('t_d').value){alert('Judul, mata kuliah, dan deadline wajib diisi (tambahkan mata kuliah dulu).');return}
  const o={course_id:+$('t_c').value,judul_tugas:$('t_j').value,deskripsi:$('t_x').value,deadline:$('t_d').value,prioritas:$('t_p').value};
  if(editTid)o.status=taskCache.find(t=>t.id==editTid).status;   // PUT = data penuh; pertahankan status
  const r=await guard(()=>editTid?API.tasks.update(editTid,o):API.tasks.create(o));
  if(r){editTid=null;route()}
}
async function toggle(id,on){if(await guard(()=>API.tasks.setStatus(id,on?'Selesai':'Belum Selesai')))route()}
async function delTask(id){if(confirm('Hapus tugas ini?')&&await guard(()=>API.tasks.remove(id)))route()}

/* ===== LONCENG ===== */
async function rBell(){
  let U=[];
  try{U=await API.tasks.upcoming(7)}catch(e){}
  const urgent=U.filter(t=>Number(t.sisa_hari)<=3).length;
  badge.textContent=urgent;badge.style.display=urgent?'grid':'none';
  drop.innerHTML='<h4>Deadline mendatang</h4>'+(U.length?U.map(t=>
    `<div class="ni"><div><b>${esc(t.judul_tugas)}</b><div class="meta"><span>${esc(t.nama_matkul)}</span><span>${fmt(t.deadline)}</span></div></div><span class="pill ${CLS[t.alert]||'gry'}">${label(t)}</span></div>`).join('')
    :'<div class="ni mut">Tidak ada deadline dalam 7 hari ke depan.</div>')
   +'<div class="ni"><a href="#tasks" onclick="drop.classList.remove(\'open\')" style="font-size:13px">Lihat semua tugas</a></div>';
}
bell.addEventListener('click',e=>{e.stopPropagation();drop.classList.toggle('open')});
document.addEventListener('click',e=>{if(!drop.contains(e.target))drop.classList.remove('open')});

/* ===== START ===== */
async function logout(){try{await API.auth.logout()}catch(e){}location.href='login.html'}
API.auth.me().then(u=>{$('usr').textContent=u.nama;route()}).catch(()=>{location.href='login.html'});
