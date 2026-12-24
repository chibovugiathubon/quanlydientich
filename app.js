const $=id=>document.getElementById(id);
const DB_NAME='thuyloiai-area-manager', DB_VERSION=1;
let db, datasets=[], activeFeature=null, satOn=false, map, osm, sat, drawn=[];
const colors=['#0d9488','#2563eb','#d97706','#7c3aed','#c04f76'];
function toast(s){const t=$('toast');t.textContent=s;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)}
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=()=>r.result.createObjectStore('datasets',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function dbPut(x){return new Promise((resolve,reject)=>{const t=db.transaction('datasets','readwrite');t.objectStore('datasets').put(x);t.oncomplete=resolve;t.onerror=()=>reject(t.error)})}
function dbAll(){return new Promise((resolve,reject)=>{const r=db.transaction('datasets').objectStore('datasets').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function dbDelete(id){return new Promise((resolve,reject)=>{const t=db.transaction('datasets','readwrite');t.objectStore('datasets').delete(id);t.oncomplete=resolve;t.onerror=()=>reject(t.error)})}
function escapeHTML(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function prop(p,...keys){for(const k of keys)if(p[k]!==undefined&&p[k]!==null&&p[k]!=='')return p[k];return ''}
function parcelNo(f){return prop(f.properties||{},'so_thua','SO_THUA','ten_doi_tuong','name','Name')||'—'}
function sourceArea(f){const p=f.properties||{};const n=Number(prop(p,'dien_tich_nguon_m2','DIEN_TICH'));return Number.isFinite(n)?n:null}
function geomArea(g){if(!g)return 0;const R=6378137,ring=r=>{let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++){let x=r[j][0]*Math.PI/180,y=r[j][1]*Math.PI/180,X=r[i][0]*Math.PI/180,Y=r[i][1]*Math.PI/180;a+=(X-x)*(2+Math.sin(y)+Math.sin(Y))}return Math.abs(a*R*R/2)};let sum=0;if(g.type==='Polygon')g.coordinates.forEach((r,i)=>sum+=(i?-1:1)*ring(r));if(g.type==='MultiPolygon')g.coordinates.forEach(p=>p.forEach((r,i)=>sum+=(i?-1:1)*ring(r)));return Math.max(0,sum)}
function allFeatures(){return datasets.flatMap(d=>(d.geo.features||[]).map((f,i)=>f.geometry?({...f,properties:{...(f.properties||{}),_datasetId:d.id,_datasetName:d.name,_featureIndex:i}}):null).filter(Boolean))}
function fmt(n,d=2){return Number(n||0).toLocaleString('vi-VN',{minimumFractionDigits:d,maximumFractionDigits:d})}
function featureTitle(f){return parcelNo(f)!=='—'?'Thửa '+parcelNo(f):prop(f.properties||{},'name','Name','ten_doi_tuong')||'Đối tượng'}
function initMap(){map=L.map('map').setView([15.88,108.25],11);osm=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'© Esri'});renderMap()}
function clearMap(){drawn.forEach(x=>map.removeLayer(x));drawn=[]}
function filteredFeatures(){const q=($('mapSearch')?.value||'').toLowerCase(),purpose=$('mapPurpose')?.value||'';return allFeatures().filter(f=>{const p=f.properties||{},s=JSON.stringify(p).toLowerCase();return (!q||s.includes(q))&&(!purpose||String(prop(p,'muc_dich_su_dung','MDSD'))===purpose)})}

function parcelPopupHTML(f){
 const p=f.properties||{},src=sourceArea(f),geom=geomArea(f.geometry);
 const rows=[['Đơn vị / địa bàn',unitOfFeature(f)],['Tờ bản đồ',sheetOfFeature(f)],['Số thửa',parcelNo(f)],['Chủ sử dụng',prop(p,'chu_su_dung','HO_DN')||'Chưa có thông tin'],['Mục đích sử dụng',prop(p,'muc_dich_su_dung','MDSD')||'—']];
 return `<div class="parcel-popup"><div class="popup-kicker">THÔNG TIN THỬA ĐẤT</div><div class="popup-title">${escapeHTML(featureTitle(f))}</div>${rows.map(([k,v])=>`<div class="popup-row"><span>${escapeHTML(k)}</span><b>${escapeHTML(v)}</b></div>`).join('')}<div class="popup-area"><small>DIỆN TÍCH THEO HỒ SƠ</small><b>${src===null?'Chưa có':fmt(src,2)+' m²'}</b><small>DIỆN TÍCH HÌNH HỌC ƯỚC TÍNH</small><b>${fmt(geom,2)} m² · ${fmt(geom/10000,4)} ha</b></div></div>`;
}
function openParcelPopup(f,layer){
 if(!layer)return;
 layer.bindPopup(parcelPopupHTML(f),{maxWidth:300,minWidth:230,closeButton:true,autoPan:true,keepInView:true,className:'parcel-map-popup'});
 if(layer.getBounds&&layer.getBounds().isValid())layer.openPopup(layer.getBounds().getCenter());
 else if(layer.getLatLng)layer.openPopup();
}

function renderMap(){if(!map)return;clearMap();const fts=filteredFeatures();datasets.forEach((d,idx)=>{if(d.visible===false)return;const fs=fts.filter(f=>f.properties._datasetId===d.id);if(!fs.length)return;const color=colors[idx%colors.length],g=L.geoJSON({type:'FeatureCollection',features:fs},{style:{color,weight:1.5,fillColor:color,fillOpacity:.2},pointToLayer:(f,ll)=>L.circleMarker(ll,{radius:5,color,fillColor:color,fillOpacity:.9}),onEachFeature:(f,l)=>{l.bindTooltip(featureTitle(f));l.on('click',()=>{showDetail(f,l);openParcelPopup(f,l)});}}).addTo(map);drawn.push(g)})}
function showDetail(f,layer){activeFeature=f;$('selectedTag').textContent='ĐÃ CHỌN';const p=f.properties||{},src=sourceArea(f),geom=geomArea(f.geometry),name=featureTitle(f);$('detail').innerHTML=`<h2 style="font-size:17px;color:#102b46;margin:4px 0 10px">${escapeHTML(name)}</h2><div class="area-compare"><small>DIỆN TÍCH HÌNH HỌC ƯỚC TÍNH</small><b>${fmt(geom/10000,4)} ha</b><small>${fmt(geom,2)} m²</small></div><div class="prop"><small>Số tờ bản đồ</small><strong>${escapeHTML(prop(p,'so_to_ban_do','TO_BD')||'—')}</strong></div><div class="prop"><small>Số thửa</small><strong>${escapeHTML(parcelNo(f))}</strong></div><div class="prop"><small>Chủ sử dụng</small>${escapeHTML(prop(p,'chu_su_dung','HO_DN')||'Chưa có thông tin')}</div><div class="prop"><small>Diện tích theo nguồn</small>${src===null?'Chưa có':fmt(src,2)+' m² ('+fmt(src/10000,4)+' ha)'}</div><div class="prop"><small>Mục đích sử dụng</small>${escapeHTML(prop(p,'muc_dich_su_dung','MDSD')||'—')}</div><div class="prop"><small>Lớp dữ liệu</small>${escapeHTML(p._datasetName||'—')}</div><div class="prop"><small>Loại hình học</small>${escapeHTML(f.geometry.type)}</div><div style="margin-top:12px"><button class="btn btn-outline" id="zoomSelected">Định vị thửa</button></div><h4 style="font-size:10px;color:#718096;margin:16px 0 5px">THUỘC TÍNH GỐC</h4>${Object.entries(p).filter(([k,v])=>!k.startsWith('_')&&v!==null&&typeof v!=='object').slice(0,25).map(([k,v])=>`<div class="prop"><small>${escapeHTML(k)}</small>${escapeHTML(v)}</div>`).join('')}`;$('zoomSelected').onclick=()=>{if(layer&&layer.getBounds&&layer.getBounds().isValid())map.fitBounds(layer.getBounds(),{maxZoom:18});else if(layer&&layer.getLatLng)map.setView(layer.getLatLng(),18)}}
function stats(){const fs=allFeatures(),polys=fs.filter(f=>['Polygon','MultiPolygon'].includes(f.geometry.type));const src=polys.reduce((s,f)=>s+(sourceArea(f)||0),0),geom=polys.reduce((s,f)=>s+geomArea(f.geometry),0),uniq=new Set(polys.map(f=>String(prop(f.properties,'so_to_ban_do','TO_BD'))+'-'+String(parcelNo(f))));$('mSource').textContent=fmt(src/10000)+' ha';$('mGeom').textContent=fmt(geom/10000)+' ha';$('mCount').textContent=fs.length.toLocaleString('vi-VN');$('mUnique').textContent=uniq.size.toLocaleString('vi-VN');$('layerCount').textContent=fs.length+' đối tượng';}
function renderDatasets(){$('datasetList').innerHTML=datasets.map(d=>`<div class="dataset-item"><div><b>${escapeHTML(d.name)}</b><small>${(d.geo.features||[]).length.toLocaleString('vi-VN')} đối tượng · ${d.visible===false?'Đang ẩn':'Đang hiển thị'}</small></div><button data-del="${d.id}">Xóa</button></div>`).join('')||'<p class="small-note">Chưa có bộ dữ liệu.</p>';document.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{if(confirm('Xóa bộ dữ liệu này khỏi thiết bị?')){await dbDelete(b.dataset.del);await refresh();toast('Đã xóa bộ dữ liệu')}})}
function tableFeatures(){const q=$('tableSearch').value.toLowerCase(),purpose=$('tablePurpose').value;return allFeatures().filter(f=>['Polygon','MultiPolygon'].includes(f.geometry.type)).filter(f=>{const p=f.properties||{};return (!q||JSON.stringify(p).toLowerCase().includes(q))&&(!purpose||String(prop(p,'muc_dich_su_dung','MDSD'))===purpose)})}
function renderTable(){const fs=tableFeatures();$('tableCount').textContent=fs.length.toLocaleString('vi-VN')+' thửa / vùng';$('parcelRows').innerHTML=fs.slice(0,3000).map((f,i)=>{const p=f.properties||{},a=sourceArea(f),g=geomArea(f.geometry);return `<tr data-row="${i}"><td>${escapeHTML(prop(p,'so_to_ban_do','TO_BD')||'—')}</td><td><b>${escapeHTML(parcelNo(f))}</b></td><td>${escapeHTML(prop(p,'chu_su_dung','HO_DN')||'—')}</td><td>${escapeHTML(prop(p,'muc_dich_su_dung','MDSD')||'—')}</td><td class="num">${a===null?'—':fmt(a,2)}</td><td class="num">${fmt(g,2)}</td><td>⌖</td></tr>`}).join('');[...$('parcelRows').querySelectorAll('tr')].forEach((tr,i)=>tr.onclick=()=>{const f=fs[i];switchTab('overview');const layer=drawn.map(g=>g.getLayers()).flat().find(l=>l.feature&&l.feature.properties._datasetId===f.properties._datasetId&&parcelNo(l.feature)===parcelNo(f));showDetail(f,layer);if(layer?.getBounds?.().isValid())map.fitBounds(layer.getBounds(),{maxZoom:18})})}

function fieldValue(p,keys){for(const k of keys){if(p[k]!==undefined&&p[k]!==null&&p[k]!=='')return p[k]}return ''}
function auditDataset(d){
 const fs=(d.geo.features||[]), polys=fs.filter(f=>f.geometry&&f.geometry.type==='Polygon'),
 multi=fs.filter(f=>f.geometry&&f.geometry.type==='MultiPolygon'),
 other=fs.filter(f=>f.geometry&&!['Polygon','MultiPolygon'].includes(f.geometry.type)),
 missing=fs.filter(f=>!f.geometry);
 const areaFeatures=fs.filter(f=>f.geometry&&['Polygon','MultiPolygon'].includes(f.geometry.type));
 const srcVals=areaFeatures.map(f=>{const v=Number(fieldValue(f.properties||{},['dien_tich_nguon_m2','DIEN_TICH','dien_tich','AREA']));return Number.isFinite(v)&&v>0?v:0});
 const source=srcVals.reduce((a,b)=>a+b,0);
 const geom=areaFeatures.reduce((a,f)=>a+geomArea(f.geometry),0);
 const keys=areaFeatures.map(f=>{const p=f.properties||{};const sheet=fieldValue(p,['so_to_ban_do','TO_BD','so_to','SHT']);const parcel=fieldValue(p,['so_thua','SO_THUA','thua','PARCEL']);return (sheet!==''||parcel!=='')?String(sheet)+'|'+String(parcel):''}).filter(Boolean);
 const counts=new Map();keys.forEach(k=>counts.set(k,(counts.get(k)||0)+1));
 const dup=[...counts.values()].filter(n=>n>1).length;
 const unique=counts.size;
 const invalid=areaFeatures.filter(f=>{try{return !f.geometry.coordinates||!f.geometry.coordinates.length||geomArea(f.geometry)<=0}catch(e){return true}}).length;
 const checks=[];
 if(missing.length)checks.push(missing.length+' thiếu hình học');
 if(invalid)checks.push(invalid+' hình học cần rà soát');
 if(dup)checks.push(dup+' mã thửa lặp');
 if(!source)checks.push('chưa có diện tích nguồn');
 return {count:fs.length,poly:polys.length,multi:multi.length,other:other.length,missing,source,geom,unique,dup,invalid,status:checks.length?'Cần rà soát':'Đã kiểm tra sơ bộ',checks};
}
function renderAudit(){
 const reports=datasets.map(d=>({d,r:auditDataset(d)}));
 const sum=k=>reports.reduce((a,x)=>a+x.r[k],0);
 const totalAreaSource=sum('source'),totalAreaGeom=sum('geom');
 const set=(id,v)=>{const el=$(id);if(el)el.textContent=v};
 set('auditTotal',fmt(sum('count'),0));set('auditPolygon',fmt(sum('poly'),0));set('auditMulti',fmt(sum('multi'),0));set('auditOther',fmt(sum('other'),0));
 set('auditSource',fmt(totalAreaSource/10000,3)+' ha');set('auditGeometry',fmt(totalAreaGeom/10000,3)+' ha');
 const rows=$('auditRows');if(!rows)return;
 rows.innerHTML=reports.map(({d,r})=>`<tr>
 <td><b>${escapeHTML(d.name)}</b><small class="audit-file-id">${escapeHTML(d.id)}</small></td>
 <td class="num">${fmt(r.count,0)}</td><td class="num">${fmt(r.poly,0)}</td><td class="num">${fmt(r.multi,0)}</td>
 <td class="num">${fmt(r.unique,0)}</td><td class="num ${r.dup?'warn-text':''}">${fmt(r.dup,0)}</td>
 <td class="num">${r.source?fmt(r.source/10000,4):'—'}</td><td class="num">${r.geom?fmt(r.geom/10000,4):'—'}</td>
 <td><span class="audit-status ${r.checks.length?'needs-check':'ok'}">${r.status}</span>${r.checks.length?`<small class="audit-issues">${escapeHTML(r.checks.join(' · '))}</small>`:''}</td>
 </tr>`).join('')||'<tr><td colspan="9" class="empty-row">Chưa có dữ liệu GIS. Hãy nhập KMZ, KML hoặc GeoJSON.</td></tr>';
 const dupTotal=sum('dup'),missingTotal=sum('missing'),invalidTotal=sum('invalid');
 $('auditNote').textContent=`Đã tổng hợp ${reports.length} bộ dữ liệu. Có ${dupTotal} mã thửa lặp theo từng bộ dữ liệu, ${missingTotal} đối tượng thiếu hình học và ${invalidTotal} đối tượng cần rà soát hình học. Diện tích nguồn và diện tích hình học được giữ riêng; không tự động gộp đối tượng trùng số hiệu.`;
}


function unitOfFeature(f){
 const p=f.properties||{};
 const keys=['don_vi','DON_VI','ten_don_vi','TEN_DON_VI','xa','XA','ten_xa','TEN_XA','phuong','PHUONG','ten_phuong','TEN_PHUONG','dia_ban','DIA_BAN','commune','COMMUNE'];
 for(const k of keys)if(p[k]!==undefined&&p[k]!==null&&String(p[k]).trim())return String(p[k]).trim();
 const name=String(p._datasetName||'').replace(/\.(kmz|kml|geojson|json)$/i,'');
 // Infer locality label from common file naming convention: TO14_DIEN_THANG_Layer...
 let m=name.match(/(?:TỜ|TO|TỜ\s*)\s*\d+\s*[_\- ]+(.+?)(?:[_\- ]+Layer|$)/i);
 if(m)return m[1].replace(/[_\-]+/g,' ').trim();
 return name.replace(/^(?:TỜ|TO)\s*\d+[_\- ]*/i,'').replace(/[_\-]+/g,' ').trim()||'Chưa xác định đơn vị';
}
function sheetOfFeature(f){const p=f.properties||{};return String(prop(p,'so_to_ban_do','TO_BD','so_to','SOTO')||'Chưa rõ')}
function unitFeatures(){return allFeatures().filter(f=>['Polygon','MultiPolygon'].includes(f.geometry.type))}
function populateUnitSelect(){
 const sel=$('unitSelect');if(!sel)return;const current=sel.value,units=[...new Set(unitFeatures().map(unitOfFeature))].sort((a,b)=>a.localeCompare(b,'vi'));
 sel.innerHTML='<option value="">Tất cả đơn vị</option>'+units.map(u=>`<option value="${escapeHTML(u)}">${escapeHTML(u)}</option>`).join('');
 if(units.includes(current))sel.value=current;updateSheetSelect();
}
function updateSheetSelect(){
 const unit=$('unitSelect').value,fs=unitFeatures().filter(f=>!unit||unitOfFeature(f)===unit),sheets=[...new Set(fs.map(sheetOfFeature))].sort((a,b)=>a.localeCompare(b,'vi',{numeric:true}));
 const sel=$('sheetSelect');sel.disabled=!unit;sel.innerHTML=`<option value="">${unit?'Chọn tờ bản đồ':'Chọn đơn vị trước'}</option>`+sheets.map(s=>`<option value="${escapeHTML(s)}">${escapeHTML(s==='Chưa rõ'?s:'Tờ '+s)}</option>`).join('');
 $('parcelSelect').disabled=true;$('parcelSelect').innerHTML='<option value="">Chọn tờ bản đồ trước</option>';$('locateParcelBtn').disabled=true;$('selectorHint').textContent=unit?`Địa bàn ${unit}: ${sheets.length} tờ bản đồ.`:'Chọn lần lượt Đơn vị → Tờ → Thửa để tìm vị trí.';
}
function updateParcelSelect(){
 const unit=$('unitSelect').value,sheet=$('sheetSelect').value,fs=unitFeatures().filter(f=>(!unit||unitOfFeature(f)===unit)&&sheetOfFeature(f)===sheet);
 const sel=$('parcelSelect');sel.disabled=!sheet;sel.innerHTML='<option value="">Chọn số thửa</option>'+fs.map(f=>{
  const p=f.properties||{},idx=String(p._datasetId)+'::'+String(p._featureIndex),owner=prop(p,'chu_su_dung','HO_DN');
  return `<option value="${escapeHTML(idx)}">${escapeHTML('Thửa '+parcelNo(f)+(owner?' · '+owner:''))}</option>`;
 }).join('');
 $('locateParcelBtn').disabled=true;$('selectorHint').textContent=`Tờ ${sheet}: tìm thấy ${fs.length} đối tượng thửa.`;
}
function locateSelectedParcel(){
 const value=$('parcelSelect').value;if(!value)return;const [id,index]=value.split('::');
 const f=allFeatures().find(x=>x.properties._datasetId===id&&String(x.properties._featureIndex)===index);
 if(!f){toast('Không tìm thấy thửa trong dữ liệu đang nạp');return}
 switchTab('overview');
 // Ensure the containing dataset is visible
 const ds=datasets.find(d=>d.id===id);if(ds&&ds.visible===false){ds.visible=true;dbPut(ds).then(refresh)}
 renderMap();
 const layer=drawn.map(g=>g.getLayers()).flat().find(l=>l.feature&&l.feature.properties._datasetId===id&&String(l.feature.properties._featureIndex)===index);
 if(layer){showDetail(f,layer);if(layer.getBounds&&layer.getBounds().isValid())map.fitBounds(layer.getBounds(),{padding:[70,70],maxZoom:19});else if(layer.getLatLng)map.setView(layer.getLatLng(),19);setTimeout(()=>openParcelPopup(f,layer),250);$('selectorHint').textContent='Đã định vị: '+featureTitle(f)+' · '+unitOfFeature(f)+' · Tờ '+sheetOfFeature(f);}
 else toast('Không thể hiển thị hình học của thửa này');
}

function renderAll(){stats();renderMap();renderDatasets();renderTable();renderAudit();populateUnitSelect()}
async function refresh(){datasets=await dbAll();renderAll()}
function switchTab(id){document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===id));document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===id));if(id==='overview')setTimeout(()=>map.invalidateSize(),80)}
function download(data,type,name){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function exportGeo(){const fc={type:'FeatureCollection',features:allFeatures().map(f=>({type:'Feature',geometry:f.geometry,properties:Object.fromEntries(Object.entries(f.properties).filter(([k])=>!k.startsWith('_')))}))};download(JSON.stringify(fc),'application/geo+json','du-lieu-ban-do-dien-tich.geojson')}
function exportCsv(){const rows=[['so_to','so_thua','chu_su_dung','muc_dich','dien_tich_nguon_m2','dien_tich_hinh_hoc_m2','dien_tich_hinh_hoc_ha','bo_du_lieu']];tableFeatures().forEach(f=>{const p=f.properties||{},a=sourceArea(f),g=geomArea(f.geometry);rows.push([prop(p,'so_to_ban_do','TO_BD'),parcelNo(f),prop(p,'chu_su_dung','HO_DN'),prop(p,'muc_dich_su_dung','MDSD'),a??'',g,g/10000,p._datasetName])});download('\\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\\r\\n'),'text/csv;charset=utf-8','danh-sach-thua-dat.csv')}
async function parseFile(file){const n=file.name.toLowerCase();if(n.endsWith('.geojson')||n.endsWith('.json')){let j=JSON.parse(await file.text());if(j.type==='Feature')j={type:'FeatureCollection',features:[j]};return j}let kml;if(n.endsWith('.kmz')){const z=await JSZip.loadAsync(file),key=Object.keys(z.files).find(x=>x.toLowerCase().endsWith('.kml'));if(!key)throw Error('KMZ không chứa KML');kml=await z.files[key].async('text')}else kml=await file.text();return toGeoJSON.kml(new DOMParser().parseFromString(kml,'text/xml'))}
async function importFiles(files){for(const file of files){try{const geo=await parseFile(file);if(geo.type!=='FeatureCollection'||!Array.isArray(geo.features))throw Error('Cấu trúc GeoJSON không hợp lệ');const ds={id:crypto.randomUUID(),name:file.name,geo,visible:true,created:new Date().toISOString()};await dbPut(ds);toast('Đã nhập '+file.name)}catch(e){alert('Không thể nhập '+file.name+': '+e.message)}}await refresh()}
function fitAll(){const group=L.featureGroup(drawn);if(group.getLayers().length&&group.getBounds().isValid())map.fitBounds(group.getBounds(),{padding:[20,20]})}
async function start(){db=await openDB();datasets=await dbAll();if(!datasets.length){const r=await fetch('./TO14_DIEN_THANG.geojson');if(r.ok){const geo=await r.json();await dbPut({id:'sample-to14',name:'Tờ 14 – Điện Thắng (dữ liệu mẫu)',geo,visible:true,created:new Date().toISOString()});datasets=await dbAll()}}initMap();renderAll();$('saveState').textContent='● Đã bật lưu dữ liệu trên thiết bị';}
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
['importBtn','importBtn2','importBtn3'].forEach(id=>$(id).onclick=()=>$('fileInput').click());
$('fileInput').onchange=e=>{if(e.target.files.length)importFiles([...e.target.files]);e.target.value=''};
$('mapSearch').oninput=renderMap;$('mapPurpose').onchange=renderMap;$('tableSearch').oninput=renderTable;$('tablePurpose').onchange=renderTable;
$('sampleToggle').onchange=async e=>{const d=datasets.find(x=>x.id==='sample-to14');if(d){d.visible=e.target.checked;await dbPut(d);await refresh()}};
$('fitBtn').onclick=fitAll;$('baseBtn').onclick=()=>{satOn=!satOn;if(satOn){map.removeLayer(osm);sat.addTo(map);$('baseBtn').textContent='Bản đồ'}else{map.removeLayer(sat);osm.addTo(map);$('baseBtn').textContent='Vệ tinh'}};
$('exportGeo').onclick=exportGeo;$('exportAll').onclick=exportGeo;$('exportCsv').onclick=exportCsv;$('refreshAudit').onclick=()=>{renderAudit();toast('Đã cập nhật thống kê GIS')};
$('unitSelect').onchange=updateSheetSelect;
$('sheetSelect').onchange=updateParcelSelect;
$('parcelSelect').onchange=()=>{$('locateParcelBtn').disabled=!$('parcelSelect').value};
$('locateParcelBtn').onclick=locateSelectedParcel;
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
start().catch(e=>{console.error(e);toast('Không khởi tạo được dữ liệu: '+e.message)});