{
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.round(n).toLocaleString('id-ID');
const silver=n=>(n<0?'−':'')+fmt(Math.abs(n));
const pct=n=>(isFinite(n)?(n*100).toLocaleString('id-ID',{maximumFractionDigits:1}):'–')+'%';
const CITIES=['Caerleon','Bridgewatch','Fort Sterling','Lymhurst','Martlock','Thetford','Brecilien','Black Market'];
const CATS=['Semua','Weapons','Off-Hand','Helmets','Armor','Shoes','Accessories','Mounts','Consumables','Raw Resources','Refined Materials','Artifacts','Crafting','Gathering','Farming','Furniture','Lainnya'];
const TIERC={1:'#8d8d8d',2:'#9a9a9a',3:'#6bb35a',4:'#4b8fd6',5:'#d24b4b',6:'#e28b2f',7:'#e5c547',8:'#e8e8e8'};
const ENC={1:'#4fd06b',2:'#4ba3f0',3:'#b07cf0',4:'#f2cf5b'};
const TAX={sales:{p:.04,n:.08},setup:.025};
const API='https://east.albion-online-data.com/api/v2/stats/prices/';
const RENDER='https://render.albiononline.com/v1/item/';

/* ---------- storage ---------- */
const store={get(k,d){try{const v=localStorage.getItem('acc.'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('acc.'+k,JSON.stringify(v))}catch(e){}}};
const DEF_SET={autoFetch:true,premium:true,method:'instant',focus:false,rrrMode:'bonus',bBase:18,bCity:15,bFocus:59,bExtra:0,hasCity:false,mNo:15.2,mYes:43.5,city:'Caerleon'};
let S=Object.assign({},DEF_SET,store.get('settings',{}));
let P=store.get('prices',{});      // matId -> {buy,sell,bs,bt,ss,st}
let SP=store.get('sellp',{});      // itemId -> {price,src,ts,city}
let H=store.get('history',[]);
let C={id:null,ri:0,crafts:1,sellQty:'',station:'',extra:'',noMarket:false};
const saveS=()=>store.set('settings',S),saveP=()=>store.set('prices',P),saveSP=()=>store.set('sellp',SP);

/* ---------- number parsing ---------- */
function num(s){
  if(s==null)return NaN; s=String(s).trim().toLowerCase().replace(/\s/g,'');
  if(!s)return NaN;
  const m=s.match(/^([\d.,]+)([km]?)$/); if(!m)return NaN;
  if(m[2]){const v=parseFloat(m[1].replace(',','.'));return v*(m[2]==='k'?1e3:1e6)}
  return parseFloat(m[1].replace(/[.,](?=\d{3}(\D|$))/g,'').replace(',','.'));
}
const pnum=s=>{const v=num(s);return isFinite(v)?v:NaN};

/* ---------- data ---------- */
let DB=null,IDX={},FAM={},MN={};
const PREFIX=/^(Beginner's|Novice's|Journeyman's|Adept's|Expert's|Master's|Grandmaster's|Elder's) /;
const famKey=id=>id.split('@')[0].replace(/^T\d_/,'').replace(/_LEVEL\d$/,'');
const norm=s=>s.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const nameOf=id=>(IDX[id]&&IDX[id].n)||MN[id]||id;
const tierOf=id=>{const m=id.match(/^T(\d)_/);return m?+m[1]:0};
const encOf=id=>{const m=id.match(/@(\d)$/);return m?+m[1]:0};

function icon(id,big){
  const t=tierOf(id),e=encOf(id);
  const st=`--tc:${TIERC[t]||'#777'};${e?`--ec:${ENC[e]}`:''}`;
  const img=iconOK!==false?`<img alt="" loading="lazy" src="${RENDER}${encodeURIComponent(id)}.png?size=${big?128:64}" onerror="window.__iconFail(this)">`:'';
  return `<span class="ico${big?' big':''}" style="${st}" aria-hidden="true">${t?'T'+t:'·'}${img}${e?`<span class="en">.${e}</span>`:''}</span>`;
}
let iconOK=null;
window.__iconFail=el=>{el.remove();if(iconOK!==true){iconOK=false;document.querySelectorAll('.ico img').forEach(i=>i.remove())}};
document.addEventListener('load',e=>{if(e.target.tagName==='IMG'&&e.target.closest('.ico'))iconOK=true},true);

async function load(){
  const msg=$('loadMsg');
  try{
    const r=await fetch('items.json');
    const total=+r.headers.get('content-length')||0;
    const rd=r.body.getReader();let got=0,parts=[];
    for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;msg.textContent=`Memuat database item… ${(got/1e6).toFixed(1)} MB${total?' / '+(total/1e6).toFixed(1)+' MB':''}`}
    const blob=new Blob(parts);DB=JSON.parse(await blob.text());
  }catch(e){msg.textContent='Gagal memuat database item. Muat ulang halaman.';return}
  MN=DB.mn;
  for(const it of DB.items){IDX[it.id]=it;const k=famKey(it.id);(FAM[k]||(FAM[k]={k,items:[],cat:it.c})).items.push(it);it._s=norm(it.n+' '+it.id.replace(/_/g,' ')+' t'+it.t+(it.e?' '+it.t+'.'+it.e:''))}
  for(const f of Object.values(FAM)){const b=f.items.find(i=>!i.e)||f.items[0];f.label=b.n.replace(PREFIX,'');f._s=norm(f.label)}
  $('foot').innerHTML=`Data item &amp; resep: ${esc(DB.meta.source)}, ${esc(DB.meta.commit)} · ${fmt(DB.meta.count)} item. Harga market: Albion Online Data Project (crowdsource, bisa tertinggal). Bukan produk resmi Sandbox Interactive.`;
  search();
  const last=store.get('current',null);
  if(last&&IDX[last.id]){Object.assign(C,last);renderItem()}
  render();
}

/* ---------- browse & search ---------- */
let cat='Semua',fam=null;
const FAMNAME={arcanestaff:'Arcane Staff',cursestaff:'Cursed Staff',firestaff:'Fire Staff',froststaff:'Frost Staff',holystaff:'Holy Staff',naturestaff:'Nature Staff',shapeshifterstaff:'Shapeshifter Staff',quarterstaff:'Quarterstaff',knuckles:'War Gloves',crossbow:'Crossbow',bow:'Bow',sword:'Sword',axe:'Axe',mace:'Mace',hammer:'Hammer',spear:'Spear',dagger:'Dagger',
 shieldtype:'Shield',torchtype:'Torch',booktype:'Book / Tome',cloth_armor:'Cloth Armor',leather_armor:'Leather Armor',plate_armor:'Plate Armor',cloth_helmet:'Cloth Helmet',leather_helmet:'Leather Helmet',plate_helmet:'Plate Helmet',cloth_shoes:'Cloth Shoes',leather_shoes:'Leather Shoes',plate_shoes:'Plate Shoes',
 capes:'Capes',bags:'Bags',basemounts:'Mount dasar',raremounts:'Mount langka',battle_mount:'Battle Mount',potions:'Potion',food:'Food',tomes:'Tome',silverbag:'Silver Bag',other:'Lainnya',
 wood:'Wood / Logs',rock:'Rock / Stone',ore:'Ore',hide:'Hide',fiber:'Fiber',planks:'Planks',stoneblock:'Stone Block',metalbars:'Metal Bar',leather:'Leather',cloth:'Cloth',fish:'Fishing',
 favor:'Favor token',runes:'Rune',souls:'Soul',relics:'Relic',avalonianshards:'Avalonian Shard',crystalshards:'Crystal Shard',dragonshards:'Dragon Shard',labourers:'Laborer & Journal',lootitem:'Loot item',maps:'Map',luxurygoods:'Luxury goods',questitems:'Quest item',tokens:'Token',guilds:'Guild',
 common:'Ikan biasa',rare:'Ikan langka',essence:'Essence',extract:'Extract',dragonblood:'Dragon blood',mountupgrades:'Mount upgrade',royalsigils:'Royal Sigil',farm:'Farm',herbgarden:'Herb garden',kennel:'Kennel',pasture:'Pasture',farmingproducts:'Hasil farm',repairkit:'Repair kit',world:'World',chest:'Chest',island:'Island'};
const famName=k=>FAMNAME[k]||(k.startsWith('tokens_capes_')?'Cape token: '+k.slice(13):k.startsWith('remains')?'Remains'+(k.includes('_')?': '+k.split('_')[1]:''):k).replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
const baseOf=f=>f.items.find(i=>!i.e&&i.t===4)||f.items.find(i=>!i.e)||f.items[0];
function famList(c,fk){const seen=new Map();for(const it of DB.items){if(it.c!==c||(fk&&it.f!==fk))continue;const k=famKey(it.id);if(!seen.has(k))seen.set(k,FAM[k])}return [...seen.values()]}
function setCat(c,f){cat=c;fam=f||null;search()}
$('crumb').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;const g=b.dataset.go;g==='all'?setCat('Semua'):setCat(cat)});
let qt;$('q').addEventListener('input',()=>{clearTimeout(qt);qt=setTimeout(search,120)});
const resBtn=(it,label)=>{const f=FAM[famKey(it.id)];const ts=[...new Set(f.items.map(i=>i.t))].sort((a,b)=>a-b);return `<button class="res" data-id="${esc(it.id)}">${icon(it.id)}<span><b>${esc(label||it.n)}</b>${it.e?' .'+it.e:''}<br><span class="sm mut">${esc(it.c)}${it.f?' · '+esc(famName(it.f)):''} · T${ts[0]}${ts.length>1?'–T'+ts[ts.length-1]:''}${it.r.length?'':' · resep belum tersedia'}</span></span></button>`};
function crumb(){
  const parts=[];if(cat!=='Semua')parts.push(`<button data-go="all">Semua</button>›<button data-go="cat">${esc(cat)}</button>`);if(fam)parts.push(`›<b>${esc(famName(fam))}</b>`);
  $('crumb').innerHTML=parts.join('');
}
function search(){
  if(!DB)return;crumb();
  const raw=$('q').value;let ft=0,fe=-1;const words=[];
  for(const tok of raw.toLowerCase().split(/\s+/).filter(Boolean)){
    let m=tok.match(/^t?([1-8])\.([0-4])$/);if(m){ft=+m[1];fe=+m[2];continue}
    m=tok.match(/^t([1-8])$/);if(m){ft=+m[1];continue}
    words.push(...norm(tok).split(' ').filter(Boolean));
  }
  const R=$('results');
  if(!words.length&&!ft){
    if(cat==='Semua'){R.innerHTML=`<div class="hint">Pilih kategori, lalu family, lalu item. Atau ketik nama item di kotak pencarian.</div><div class="tiles">${CATS.slice(1).map(c=>`<button class="tile" data-cat="${esc(c)}"><span>${esc(c)}</span><small>${famList(c).length} item</small></button>`).join('')}</div>`;return}
    if(!fam){const cnt={};for(const f of famList(cat)){const k=baseOf(f).f;cnt[k]=(cnt[k]||0)+1}
      const keys=Object.keys(cnt).sort((a,b)=>famName(a).localeCompare(famName(b)));
      R.innerHTML=`<div class="hint">Pilih family ${esc(cat)}:</div><div class="tiles">${keys.map(k=>`<button class="tile" data-fam="${esc(k)}"><span>${esc(famName(k))}</span><small>${cnt[k]} item</small></button>`).join('')}</div>`;return}
    const fs=famList(cat,fam).map(baseOf).sort((a,b)=>(a.r.length?0:1)-(b.r.length?0:1)||a.n.replace(PREFIX,'').localeCompare(b.n.replace(PREFIX,'')));
    R.innerHTML=`<div class="hint">${fs.length} item di ${esc(famName(fam))}. Tier &amp; enchant dipilih setelah item dibuka.</div>`+fs.map(it=>resBtn(it,it.n.replace(PREFIX,''))).join('');return;
  }
  const out=[];
  for(const it of DB.items){
    if(cat!=='Semua'&&it.c!==cat)continue;if(fam&&it.f!==fam)continue;
    if(ft&&it.t!==ft)continue;if(fe>=0&&it.e!==fe)continue;
    if(words.length&&!words.every(w=>it._s.includes(w)))continue;
    out.push(it);
  }
  const seen=new Map();
  for(const it of out){const k=famKey(it.id);const cur=seen.get(k);if(!cur||(it.e<cur.e)||(it.e===cur.e&&!ft&&it.t===4&&cur.t!==4))seen.set(k,it)}
  let list=[...seen.values()];
  const qn=words.join(' ');
  list.sort((a,b)=>(norm(b.n).startsWith(qn)-norm(a.n).startsWith(qn))||(b.r.length>0)-(a.r.length>0)||a.n.length-b.n.length);
  const total=list.length;list=list.slice(0,40);
  R.innerHTML=list.length?list.map(it=>resBtn(it)).join('')+(total>40?`<div class="sm mut">${total-40} hasil lain, persempit pencarian.</div>`:''):'<div class="empty">Tidak ada item yang cocok.</div>';
}
$('results').addEventListener('click',e=>{const c=e.target.closest('[data-cat]'),f=e.target.closest('[data-fam]');if(c){setCat(c.dataset.cat);return}if(f){fam=f.dataset.fam;search();return}});
$('results').addEventListener('click',e=>{const b=e.target.closest('.res');if(!b)return;selectItem(b.dataset.id);if(innerWidth<1000)$('secItem').scrollIntoView({behavior:'smooth',block:'start'})});

function selectItem(id){
  const keepCrafts=C.crafts;
  C={id,ri:0,crafts:keepCrafts||1,sellQty:'',station:'',extra:'',noMarket:false};
  const sp=SP[id];$('sellPrice').value=sp&&isFinite(sp.price)?fmt(sp.price):'';
  renderItem();render();
  if(S.autoFetch&&recipe())fetchPrices();
}

/* ---------- item render ---------- */
function renderItem(){
  const it=IDX[C.id];if(!it)return;
  const f=FAM[famKey(it.id)];
  const tiers=[...new Set(f.items.map(i=>i.t))].sort((a,b)=>a-b);
  const encs=f.items.filter(i=>i.t===it.t).map(i=>i.e).sort();
  const rec=it.r[C.ri];
  const recBtns=it.r.length>1?`<div class="pick"><span class="lbl mut">Resep alternatif (${it.r.length})</span><div class="chips" id="recChips">${it.r.map((r,i)=>{const uniq=r.m.filter(m=>!it.r[0].m.some(x=>x[0]===m[0]&&x[1]===m[1])).map(m=>nameOf(m[0]));return `<button class="chip" data-ri="${i}" aria-pressed="${i===C.ri}">Resep ${i+1}${uniq.length?': '+esc(uniq.join(', ')):i?'':' (utama)'}</button>`}).join('')}</div></div>`:'';
  $('itemBox').innerHTML=`<div class="ihead">${icon(it.id,true)}<div><h3>${esc(it.n)}${it.e?' .'+it.e:''}</h3><div class="sm mut">${esc(it.id)}</div></div></div>
  <div class="kv"><div><span>Kategori</span>${esc(it.c)}</div><div><span>Tier</span>T${it.t}</div><div><span>Enchantment</span>.${it.e}</div><div><span>Output / crafting</span>${rec?rec.o:'–'}</div></div>
  <div class="pick"><span class="lbl mut">Tier</span><div class="chips" id="tierChips">${tiers.map(t=>`<button class="chip" data-t="${t}" aria-pressed="${t===it.t}">T${t}</button>`).join('')}</div></div>
  ${encs.length>1?`<div class="pick"><span class="lbl mut">Enchantment</span><div class="chips" id="encChips">${encs.map(e=>`<button class="chip" data-e="${e}" aria-pressed="${e===it.e}">.${e}</button>`).join('')}</div></div>`:''}
  ${recBtns}
  ${it.r.length?'':'<div class="empty" style="margin-top:20px">Recipe belum tersedia di data game untuk item ini (bisa jadi item drop, hasil quest, atau dibeli dari NPC).</div>'}`;
  $('crafts').value=C.crafts;$('sellQty').value=C.sellQty;$('station').value=C.station;$('extra').value=C.extra;$('noMarket').checked=!!C.noMarket;
  if(SP[C.id]&&isFinite(SP[C.id].price))$('sellPrice').value=fmt(SP[C.id].price);
}
$('itemBox').addEventListener('click',e=>{
  const it=IDX[C.id];if(!it)return;const f=FAM[famKey(it.id)];
  const t=e.target.closest('[data-t]'),en=e.target.closest('[data-e]'),r=e.target.closest('[data-ri]');
  if(t){const tt=+t.dataset.t;const n=f.items.find(i=>i.t===tt&&i.e===it.e)||f.items.find(i=>i.t===tt&&!i.e)||f.items.find(i=>i.t===tt);if(n)selectItem(n.id)}
  if(en){const n=f.items.find(i=>i.t===it.t&&i.e===+en.dataset.e);if(n)selectItem(n.id)}
  if(r){C.ri=+r.dataset.ri;renderItem();render()}
});

/* ---------- settings UI ---------- */
function seg(a,b,on){$(a).setAttribute('aria-pressed',on);$(b).setAttribute('aria-pressed',!on)}
function syncSettings(){
  seg('premOn','premOff',S.premium);seg('mInst','mOrd',S.method==='instant');seg('fYes','fNo',S.focus);seg('rBonus','rMan',S.rrrMode==='bonus');
  $('rrrBonus').hidden=S.rrrMode!=='bonus';$('rrrMan').hidden=S.rrrMode==='bonus';
  for(const k of['bBase','bCity','bFocus','bExtra','mNo','mYes'])if(document.activeElement!==$(k))$(k).value=String(S[k]).replace('.',',');
  $('hasCity').checked=S.hasCity;$('autoFetch').checked=!!S.autoFetch;$('city').value=S.city;
}
$('city').innerHTML=CITIES.map(c=>`<option>${c}</option>`).join('');
const bindSeg=(id,fn)=>$(id).addEventListener('click',()=>{fn();saveS();syncSettings();render()});
bindSeg('premOn',()=>S.premium=true);bindSeg('premOff',()=>S.premium=false);
bindSeg('mInst',()=>S.method='instant');bindSeg('mOrd',()=>S.method='order');
bindSeg('fNo',()=>S.focus=false);bindSeg('fYes',()=>S.focus=true);
bindSeg('rBonus',()=>S.rrrMode='bonus');bindSeg('rMan',()=>S.rrrMode='manual');
for(const k of['bBase','bCity','bFocus','bExtra','mNo','mYes'])$(k).addEventListener('input',()=>{const v=pnum($(k).value);S[k]=isFinite(v)?v:0;saveS();render()});
$('hasCity').addEventListener('change',()=>{S.hasCity=$('hasCity').checked;saveS();render()});
$('city').addEventListener('change',()=>{S.city=$('city').value;saveS();render();if(S.autoFetch&&recipe())fetchPrices()});
const saveC=()=>store.set('current',C);
$('crafts').addEventListener('input',()=>{const v=Math.max(1,Math.floor(pnum($('crafts').value)||1));C.crafts=v;saveC();render()});
$('sellQty').addEventListener('input',()=>{C.sellQty=$('sellQty').value;saveC();render()});
$('station').addEventListener('input',()=>{C.station=$('station').value;saveC();render()});
$('extra').addEventListener('input',()=>{C.extra=$('extra').value;saveC();render()});
$('noMarket').addEventListener('change',()=>{C.noMarket=$('noMarket').checked;saveC();render()});
$('sellPrice').addEventListener('input',()=>{if(!C.id)return;const v=pnum($('sellPrice').value);if(isFinite(v))SP[C.id]={price:v,src:'manual',ts:Date.now(),city:S.city};else delete SP[C.id];saveSP();render()});

/* material price inputs (delegated) */
$('matBox').addEventListener('input',e=>{
  const i=e.target;if(!i.dataset.m)return;i.parentElement.querySelector('.age')?.remove();const m=i.dataset.m,k=i.dataset.k;const v=pnum(i.value);
  const p=P[m]||(P[m]={});if(isFinite(v)){p[k]=v;p[k[0]+'s']='manual';p[k[0]+'t']=Date.now()}else{delete p[k];delete p[k[0]+'s'];delete p[k[0]+'t']}
  saveP();render(true);
});
$('fillSell').addEventListener('click',()=>{const r=recipe();if(!r)return;for(const m of r.m){const p=P[m[0]];if(p&&isFinite(p.buy)){p.sell=p.buy;p.ss='= harga beli';p.st=Date.now()}}saveP();render()});

/* ---------- core calculation (pure) ---------- */
function rrr(){
  if(S.rrrMode==='manual')return Math.min(.99,Math.max(0,(S.focus?S.mYes:S.mNo)/100));
  const bonus=(S.bBase+(S.hasCity?S.bCity:0)+(S.focus?S.bFocus:0)+S.bExtra)/100;
  return bonus>0?1-1/(1+bonus):0;
}
const taxRate=()=>(S.premium?TAX.sales.p:TAX.sales.n)+(S.method==='order'?TAX.setup:0);
function recipe(){const it=IDX[C.id];return it&&it.r[C.ri]}
function calc(){
  const it=IDX[C.id],r=recipe();if(!r)return null;
  const R=rrr(),tx=taxRate(),crafts=C.crafts||1,out=r.o*crafts;
  const missBuy=[],missSell=[];
  const mats=r.m.map(([id,cnt,ret])=>{
    const p=P[id]||{},gross=cnt*crafts,back=ret?gross*R:0,used=gross-back;
    const buy=p.buy,sell=p.sell;
    if(!isFinite(buy))missBuy.push(nameOf(id));if(!isFinite(sell))missSell.push(nameOf(id));
    return {id,cnt,ret,gross,back,used,buy,sell,costGross:gross*buy,costEff:used*buy,sellVal:gross*sell};
  });
  const sum=k=>mats.reduce((a,m)=>a+m[k],0);
  const station=pnum(C.station)||0,extra=pnum(C.extra)||0;
  const sp=pnum($('sellPrice').value);
  let qty=pnum(C.sellQty);if(!isFinite(qty)||qty<=0)qty=out;
  const share=Math.min(1,qty/out);
  const matGross=sum('costGross'),matEff=sum('costEff');
  const craft={matGross,matEff,station,extra};
  craft.modal=(matEff+station+extra)*share;
  const ctx=C.noMarket?0:tx;
  craft.gross=sp*qty;craft.tax=craft.gross*ctx;craft.net=craft.gross-craft.tax;craft.profit=craft.net-craft.modal;
  craft.roi=craft.profit/craft.modal;craft.margin=craft.profit/craft.net;
  const sell={modal:matGross*share,gross:sum('sellVal')*share};
  sell.tax=sell.gross*tx;sell.net=sell.gross-sell.tax;sell.profit=sell.net-sell.modal;sell.roi=sell.profit/sell.modal;
  // opportunity cost: net sale value of materials actually consumed (+station/extra)
  const oppMat=mats.reduce((a,m)=>a+m.used*m.sell,0)*(1-tx)*share;
  craft.econ=craft.net-oppMat-(station+extra)*share;
  const okCraft=!missBuy.length&&isFinite(sp)&&sp>0;
  const okSell=!missBuy.length&&!missSell.length;
  return {it,r,R,tx,ctx,crafts,out,qty,share,mats,craft,sell,okCraft,okSell,missBuy,missSell,sp};
}
const THIN=.05;
function verdict(x){
  if(!x||!x.okCraft)return {k:'wait',t:'Lengkapi data'};
  if(!x.okSell){return x.craft.profit<=0?{k:'no',t:'NOT PROFITABLE'}:{k:'craft',t:'CRAFTING PROFITABLE',partial:true}}
  if(x.craft.profit<=0&&x.sell.profit<=0)return {k:'no',t:'NOT PROFITABLE'};
  return x.craft.profit>=x.sell.profit?{k:'craft',t:'CRAFTING MORE PROFITABLE'}:{k:'sell',t:'SELL MATERIALS MORE PROFITABLE'};
}
const cls=(v,m)=>!isFinite(v)?'':v<0?'neg':(m!=null&&m<THIN)?'warn':'pos';

/* ---------- render ---------- */
function render(fromInput){
  syncSettings();
  const R=rrr(),tx=taxRate();
  $('rrrOut').innerHTML=`<div><span>RRR aktif</span><b>${pct(R)}</b></div><div><span>Focus</span>${S.focus?'Ya':'Tidak'}</div>`+(C.id&&recipe()?(()=>{const x=calc();const g=x.mats.reduce((a,m)=>a+m.gross,0),b=x.mats.reduce((a,m)=>a+m.back,0);return `<div><span>Material awal</span>${fmt(g)} unit</div><div><span>Estimasi kembali</span>${b.toLocaleString('id-ID',{maximumFractionDigits:1})} unit</div><div><span>Benar-benar terpakai</span>${(g-b).toLocaleString('id-ID',{maximumFractionDigits:1})} unit</div><div><span>Biaya material efektif</span>${x.missBuy.length?'–':silver(x.craft.matEff)}</div>`})():'');
  $('taxInfo').textContent=`Pajak ${S.premium?'Premium':'Non-Premium'} · ${S.method==='instant'?'Instant Sell: sales tax '+pct(tx):'Sell Order: setup fee 2,5% + sales tax '+pct(tx-TAX.setup)+' = '+pct(tx)} dari harga jual bruto.`;
  const it=IDX[C.id];
  if(!it){$('dItem').textContent='Belum ada item.';return}
  $('dItem').innerHTML=`<b>${esc(it.n)}${it.e?' .'+it.e:''}</b> · T${it.t} · ${esc(S.city)}`;
  const x=calc();
  if(!x){$('matBox').innerHTML='<div class="empty">Recipe belum tersedia untuk item ini.</div>';$('outInfo').textContent='';clearOut('Recipe belum tersedia');return}
  $('outInfo').innerHTML=`Output: <b>${fmt(x.out)}</b> item (${x.r.o} per crafting)`;
  if(!fromInput){
    $('matBox').innerHTML=`<table class="mt"><thead><tr><th>Material</th><th class="r">Jumlah</th><th class="r">Kembali (RRR)</th><th class="r">Harga beli / unit</th><th class="r">Harga jual / unit</th><th class="r">Total efektif</th></tr></thead><tbody>${x.mats.map(m=>`<tr>
      <td class="mn"><div class="mname">${icon(m.id)}<div>${esc(nameOf(m.id))}<br><span class="sm mut">${m.cnt} × ${fmt(x.crafts)}</span> ${m.ret?'':'<span class="tag">tidak kembali lewat RRR</span>'}</div></div></td>
      <td class="r num" data-l="Jumlah">${fmt(m.gross)}</td>
      <td class="r num" data-l="Kembali (RRR)" data-mb="${esc(m.id)}">${m.back.toLocaleString('id-ID',{maximumFractionDigits:1})}</td>
      <td class="r" data-l="Harga beli / unit"><input inputmode="decimal" data-m="${esc(m.id)}" data-k="buy" value="${isFinite(m.buy)?fmt(m.buy):''}" placeholder="harga" class="${isFinite(m.buy)?'':'miss'}" aria-label="Harga beli ${esc(nameOf(m.id))}">${ageTag(P[m.id],'b')}</td>
      <td class="r" data-l="Harga jual / unit"><input inputmode="decimal" data-m="${esc(m.id)}" data-k="sell" value="${isFinite(m.sell)?fmt(m.sell):''}" placeholder="harga" aria-label="Harga jual ${esc(nameOf(m.id))}">${ageTag(P[m.id],'s')}</td>
      <td class="r num" data-l="Total efektif" data-mt="${esc(m.id)}"></td></tr>`).join('')}</tbody></table>`;
  }
  for(const m of x.mats){
    const td=$('matBox').querySelector(`[data-mt="${CSS.escape(m.id)}"]`);if(td)td.innerHTML=isFinite(m.buy)?silver(m.costEff)+(m.ret&&x.R?`<br><span class="sm mut">awal ${silver(m.costGross)}</span>`:''):'<span class="mut">–</span>';
    const inp=$('matBox').querySelector(`input[data-m="${CSS.escape(m.id)}"][data-k="buy"]`);if(inp)inp.classList.toggle('miss',!isFinite(m.buy));
  }
  const srcs=x.mats.map(m=>P[m.id]).filter(p=>p&&p.bs&&p.bs!=='manual');
  $('matSrc').textContent=srcs.length?'Label "API · x jam lalu" di bawah harga menunjukkan umur data market. Mengetik harga sendiri akan menggantinya.':'Harga bahan tersimpan per material dan otomatis terpakai di item lain yang memakai bahan sama.';
  const sp=SP[C.id];
  $('sellSrc').innerHTML=sp?`Sumber harga jual: ${esc(sp.src)}${sp.city?' · '+esc(sp.city):''} · ${sp.src==='manual'?'diinput':'data per'} ${esc(ago(sp.ts))}`:'';
  // calc table
  const c=x.craft,s=x.sell,ok=x.okCraft;
  const v=n=>ok?silver(n):'–';
  $('calcBody').innerHTML=[
    ['Total biaya seluruh material (awal)',x.missBuy.length?'–':silver(c.matGross)],
    ['Estimasi biaya material efektif (setelah RRR '+pct(x.R)+')',x.missBuy.length?'–':silver(c.matEff)],
    ['Biaya crafting station',silver(c.station)],
    ['Biaya tambahan',silver(c.extra)],
    [x.share<1?`Total modal (dialokasikan ${fmt(x.qty)}/${fmt(x.out)} item)`:'Total modal crafting',x.missBuy.length?'–':silver(c.modal),'tot'],
    ['Pendapatan kotor ('+fmt(x.qty)+' × harga jual)',v(c.gross)],
    ['Potongan pajak ('+pct(x.ctx)+')',ok?'−'+fmt(c.tax):'–'],
    ['Pendapatan bersih',v(c.net)],
    ['Keuntungan bersih',ok?`<span class="${cls(c.profit,c.margin)}">${silver(c.profit)}</span>`:'–','tot'],
    ['Profit margin',ok?`<span class="${cls(c.profit,c.margin)}">${pct(c.margin)}</span>`:'–'],
    ['ROI',ok?`<span class="${cls(c.profit,c.margin)}">${pct(c.roi)}</span>`:'–'],
  ].map(([a,b,k])=>`<tr class="${k||''}"><td>${a}</td><td class="num">${b}</td></tr>`).join('');
  // comparison
  const sv=n=>x.okSell?silver(n):'–';
  $('cmpBody').innerHTML=[
    ['Total modal',sv(s.modal),x.missBuy.length?'–':silver(c.modal)],
    ['Pendapatan kotor',sv(s.gross),v(c.gross)],
    ['Pajak',x.okSell?'−'+fmt(s.tax):'–',ok?'−'+fmt(c.tax):'–'],
    ['Pendapatan bersih',sv(s.net),v(c.net)],
    ['Net profit',x.okSell?`<span class="${cls(s.profit)}">${silver(s.profit)}</span>`:'–',ok?`<span class="${cls(c.profit,c.margin)}">${silver(c.profit)}</span>`:'–','tot'],
    ['ROI',x.okSell?pct(s.roi):'–',ok?pct(c.roi):'–'],
  ].map(([a,b,d,k])=>`<tr class="${k||''}"><td>${a}</td><td class="num">${b}</td><td class="num">${d}</td></tr>`).join('');
  // verdict & dashboard
  const V=verdict(x);
  const miss=[];if(x.missBuy.length)miss.push('harga beli: '+x.missBuy.join(', '));if(!(x.sp>0))miss.push('harga jual item');
  $('missing').innerHTML=miss.length?`<span class="warn">Belum lengkap — ${esc(miss.join(' · '))}. Profit tidak ditampilkan sampai data lengkap.</span>`:(x.missSell.length?`<span class="mut">Isi harga jual bahan (${esc(x.missSell.join(', '))}) untuk membandingkan dengan menjual bahan.</span>`:'');
  $('dModal').textContent=x.missBuy.length?'–':silver(c.modal);
  $('dNet').textContent=ok?silver(c.net):'–';
  $('dProfit').textContent=ok?silver(c.profit):'–';$('dProfit').className='num '+(ok?cls(c.profit,c.margin):'');
  $('dRoi').textContent=ok?pct(c.roi):'–';$('dRoi').className='num '+(ok?cls(c.profit,c.margin):'');
  for(const el of[$('dVerdict'),$('rVerdict')]){el.className='verdict v-'+V.k;el.textContent=V.t}
  $('bProfit').textContent=ok?silver(c.profit):'–';$('bProfit').className='num '+(ok?cls(c.profit,c.margin):'');
  $('bVerdict').textContent=V.t;$('bRoi').textContent=ok?'ROI '+pct(c.roi):'';$('bRoi').className='num '+(ok?cls(c.profit,c.margin):'');
  let txt='';
  if(ok&&x.okSell){
    const d=c.profit-s.profit;
    txt=`<p>Selisih keuntungan: <b class="num ${d>=0?'pos':'neg'}">${silver(Math.abs(d))} silver</b> ${d>=0?'lebih besar jika di-craft':'lebih besar jika bahan dijual langsung'}.</p>
    <p class="mut">Profit ekonomis crafting setelah memperhitungkan biaya peluang (nilai jual bersih bahan yang habis terpakai): <b class="num ${c.econ>=0?'pos':'neg'}">${silver(c.econ)}</b>. ${c.margin<THIN&&c.profit>0?'Margin di bawah 5%: tipis, rentan terhadap pergeseran harga.':''}</p>`;
  }else if(ok){txt='<p class="mut">Perbandingan dengan menjual bahan belum bisa dihitung karena harga jual sebagian bahan kosong.</p>'}
  if(ok&&x.ctx===0&&C.noMarket)txt+='<p class="mut">Item ditandai tidak bisa dijual di Marketplace: harga jual dianggap nilai estimasi tanpa pajak.</p>';
  $('rText').innerHTML=txt;
}
function clearOut(t){for(const id of['dModal','dNet','dProfit','dRoi','bProfit','bRoi'])$(id).textContent='–';for(const el of[$('dVerdict'),$('rVerdict')]){el.className='verdict v-wait';el.textContent=t}$('bVerdict').textContent=t;$('calcBody').innerHTML='';$('cmpBody').innerHTML='';$('rText').innerHTML='';$('missing').innerHTML=''}
function ageTag(p,k){if(!p||!p[k+'s']||p[k+'s']==='manual'||!p[k+'t'])return '';const h=(Date.now()-p[k+'t'])/36e5;return `<span class="age ${h>24?'warn':'mut'}">API · ${h<1?'<1 jam':h<48?Math.round(h)+' jam':Math.round(h/24)+' hari'} lalu</span>`}
function ago(ts){if(!ts)return '–';const d=new Date(ts);const h=(Date.now()-d)/36e5;const s=d.toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});return h<1?`${s} (<1 jam lalu)`:h<48?`${s} (${Math.round(h)} jam lalu)`:`${s} (${Math.round(h/24)} hari lalu)`}

/* ---------- market prices ---------- */
function apiUrl(){const r=recipe();if(!C.id)return '';const ids=[C.id,...(r?r.m.map(m=>m[0]):[])];return `${API}${ids.join(',')}.json?locations=${encodeURIComponent(S.city)}&qualities=1`}
function refreshUrl(){$('apiUrl').textContent=apiUrl()||'Pilih item dulu.'}
const good=d=>d&&!d.startsWith('0001');
function applyPrices(rows){
  if(!Array.isArray(rows))throw new Error('Format bukan array JSON');
  const r=recipe();if(!r)throw new Error('Pilih item dulu');
  const byId={};for(const x of rows){if(x.city&&x.city!==S.city)continue;const cur=byId[x.item_id];if(!cur||(x.quality===1&&cur.quality!==1))byId[x.item_id]=x}
  let n=0,stale=0;const src='AODP Asia · '+S.city;
  const take=(x,k)=>{const v=x[k],d=x[k+'_date'];if(v>0&&good(d)){const t=Date.parse(d+'Z');if(Date.now()-t>864e5)stale++;return {v,t}}return null};
  const sk=S.method==='instant'?'buy_price_max':'sell_price_min';
  for(const [id] of r.m){const x=byId[id];if(!x)continue;const p=P[id]||(P[id]={});
    const b=take(x,'sell_price_min');if(b){p.buy=b.v;p.bs=src;p.bt=b.t;n++}
    const s=take(x,sk);if(s){p.sell=s.v;p.ss=src;p.st=s.t;n++}}
  const xi=byId[C.id];if(xi){const s=take(xi,sk);if(s){SP[C.id]={price:s.v,src:src+' ('+sk+')',ts:s.t,city:S.city};$('sellPrice').value=fmt(s.v);n++}}
  saveP();saveSP();render();
  return `${n} harga diterapkan dari ${S.city}${stale?`, ${stale} di antaranya lebih dari 24 jam`:''}. Kosong/0 di API dibiarkan untuk diisi manual.`;
}
function msg(t,c){$('impMsg').className='sm '+(c||'');$('impMsg').textContent=t}
let fetchSeq=0;
async function fetchPrices(){
  const u=apiUrl();if(!u||!recipe())return msg('Pilih item dengan resep dulu.','warn');
  const my=++fetchSeq;msg('Mengambil harga '+S.city+'…','mut');
  try{const ac=new AbortController();const to=setTimeout(()=>ac.abort(),10000);const r=await fetch(u,{signal:ac.signal});clearTimeout(to);if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();if(my!==fetchSeq)return;msg(applyPrices(j),'pos')}
  catch(e){if(my!==fetchSeq)return;msg(navigator.onLine===false?'Sedang offline. Harga terakhir tetap dipakai; isi manual bila perlu.':'Gagal mengambil harga ('+(e.name==='AbortError'?'timeout':e.message)+'). Coba lagi, atau pakai impor manual di bawah.','warn')}
}
$('btnFetch').addEventListener('click',fetchPrices);
$('autoFetch').addEventListener('change',()=>{S.autoFetch=$('autoFetch').checked;saveS()});
$('btnCopyUrl').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(apiUrl());toast('URL API disalin')}catch(e){toast('Salin manual dari kotak URL')}});
$('btnParse').addEventListener('click',()=>{try{msg(applyPrices(JSON.parse($('paste').value)),'pos');$('paste').value=''}catch(e){msg('JSON tidak bisa dibaca: '+e.message,'neg')}});

/* ---------- history ---------- */
function toast(t){const el=$('toast');el.textContent=t;el.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>el.style.display='none',1800)}
function renderHist(){
  $('hist').innerHTML=H.length?H.map((h,i)=>`<div class="hrow"><div><b>${esc(h.name)}</b><br><span class="sm mut">${esc(new Date(h.ts).toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))} · ${esc(h.verdict)} · profit <span class="${h.profit<0?'neg':'pos'}">${h.profit==null?'–':silver(h.profit)}</span></span></div><div class="row"><button data-load="${i}">Buka</button><button data-del="${i}" aria-label="Hapus">✕</button></div></div>`).join(''):'<div class="empty">Belum ada kalkulasi tersimpan.</div>';
}
$('btnSave').addEventListener('click',()=>{
  const x=calc();if(!x)return toast('Pilih item dengan resep dulu');
  const V=verdict(x);
  H.unshift({ts:Date.now(),id:C.id,name:x.it.n+(x.it.e?' .'+x.it.e:''),verdict:V.t,profit:x.okCraft?Math.round(x.craft.profit):null,C:Object.assign({},C),sell:$('sellPrice').value,S:Object.assign({},S),P:Object.fromEntries(x.mats.map(m=>[m.id,P[m.id]||{}]))});
  H=H.slice(0,100);store.set('history',H);renderHist();toast('Kalkulasi disimpan');
});
$('hist').addEventListener('click',e=>{
  const l=e.target.closest('[data-load]'),d=e.target.closest('[data-del]');
  if(l){const h=H[+l.dataset.load];if(!IDX[h.id])return;Object.assign(P,h.P);saveP();C=Object.assign({},h.C);S=Object.assign({},S,h.S);saveS();saveC();renderItem();$('sellPrice').value=h.sell;const v=pnum(h.sell);if(isFinite(v)){SP[C.id]={price:v,src:'riwayat',ts:h.ts,city:S.city};saveSP()}render();toast('Kalkulasi dimuat');scrollTo({top:0,behavior:'smooth'})}
  if(d){H.splice(+d.dataset.del,1);store.set('history',H);renderHist()}
});
let armed=0;
$('btnClearHist').addEventListener('click',()=>{if(Date.now()-armed>3000){armed=Date.now();toast('Tekan sekali lagi untuk menghapus riwayat');return}H=[];store.set('history',H);renderHist();toast('Riwayat dihapus')});
$('btnReset').addEventListener('click',()=>{C.crafts=1;C.sellQty='';C.station='';C.extra='';C.noMarket=false;if(C.id){delete SP[C.id];saveSP()}const r=recipe();if(r){for(const m of r.m)delete P[m[0]];saveP()}$('sellPrice').value='';saveC();renderItem();render();toast('Kalkulasi direset')});

/* ---------- backup ---------- */
$('btnExport').addEventListener('click',()=>{
  const data={app:'albion-crafting-calculator',v:1,exported:new Date().toISOString(),settings:S,prices:P,sellp:SP,history:H,current:C};
  const blob=new Blob([JSON.stringify(data,null,1)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  const d=new Date();a.download=`albion-crafting-backup-${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}.json`;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);toast('Data diekspor');
});
$('impFile').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;
  try{const d=JSON.parse(await f.text());if(d.app!=='albion-crafting-calculator')throw new Error('bukan file backup kalkulator ini');
    S=Object.assign({},DEF_SET,d.settings||{});P=Object.assign(P,d.prices||{});SP=Object.assign(SP,d.sellp||{});
    const ids=new Set(H.map(h=>h.ts));H=[...H,...(d.history||[]).filter(h=>!ids.has(h.ts))].sort((a,b)=>b.ts-a.ts).slice(0,100);
    saveS();saveP();saveSP();store.set('history',H);renderHist();if(C.id){renderItem()}render();toast('Data diimpor');
  }catch(err){toast('Impor gagal: '+err.message)}
  e.target.value='';
});

/* ---------- boot ---------- */
const _render=render;render=function(f){_render(f);refreshUrl();saveC()};
syncSettings();renderHist();load();
if('serviceWorker' in navigator&&location.protocol==='https:')addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
