// Build: node build/build.js  → writes "<name>.html" (name & version from version.json; large updates: node build/bump.js "notes")
const fs=require("fs"),path=require("path");
const ROOT=__dirname, RAW=path.join(ROOT,"raw"), SRC=path.join(ROOT,"src");
const VER=JSON.parse(fs.readFileSync(path.join(ROOT,"version.json"),"utf8"));
const OUT=path.join(ROOT,"..",VER.name+".html");
const warn=[];
// formatting (refactor plan A3): the sheet's code (build/src, not the data DSL in build/src/data) is kept in Prettier's layout
// (.prettierrc.json at the project root); a build reformats any file that drifted. Skipped without node_modules (npm install).
{ const P=path.join(ROOT,"..","node_modules","prettier","bin","prettier.cjs"); if(fs.existsSync(P)){ const r=require("child_process").spawnSync(process.execPath,[P,"--write","--log-level","warn","build/src/**/*.js"],{cwd:path.join(ROOT,".."),encoding:"utf8"}); if(r.status){ console.error("✕ Build stopped: Prettier couldn't format build/src:\n"+(r.stderr||r.stdout)); process.exit(1); } } else console.log("formatting: skipped (npm install for Prettier)"); }

// ---------- raw text ----------
const rawCache={};
function raw(file){ if(!rawCache[file]) rawCache[file]=fs.readFileSync(path.join(RAW,file+".norm.txt"),"utf8").replace(/\r/g,"").split("\n"); return rawCache[file]; }
// the source audit (build/test/source-audit.js): which rulebook lines the importer read, and which lines start something it read
// OWNERS: which entry, preset, template, modification or seal owns which rulebook lines (0-based, inclusive); claims.js reads it
const READ={}, HEADS={}, OWNERS=[]; const own=(f,a,b,n,kind)=>OWNERS.push({f,a,b,n,kind}); const readMark=(f,a,b)=>{ const R=READ[f]||(READ[f]=new Uint8Array(raw(f).length)); for(let i=Math.max(0,a);i<=b&&i<R.length;i++) R[i]=1; }, headMark=(f,i,n)=>(HEADS[f]||(HEADS[f]=new Map())).set(i,n||raw(f)[i].trim());
const norm=s=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g," ").trim();
const LABELS=new Set(["blessing trait","curse trait","curse counterpart","blessing counterpart","- ","effects","description"]);
// Items text landmarks, found by their text (the line numbers differ between rulebook versions): the clothing preset chapter and its
// three layers, the end of the presets (Armor Piece), the modifications list, the Ars Goetia section
function itemsAt(){ const L=raw("Items").map(l=>l.trim()), nx=i=>{ for(let j=i+1;j<L.length;j++) if(L[j]) return L[j]; return ""; }, f=(t,from)=>{ const i=L.findIndex((l,k)=>k>(from||0)&&t(l,k)); if(i<0) throw new Error("Items text: landmark not found after line "+from); return i; };
  const cloth=f((l,i)=>l==="Underclothes"&&nx(i)==="- Underpants"), outer=f((l,i)=>l==="Outerwear"&&nx(i).startsWith("- "),cloth), over=f((l,i)=>l==="Overwear"&&nx(i).startsWith("- "),outer), armor=f((l,i)=>l==="Armor Piece"&&/^Passive | Equipped To: Varies/.test(nx(i)),over);
  return {cloth,outer,over,armor,mods:f(l=>l==="- Material Means",armor),goetia:f(l=>/^Skip to High Tech$/i.test(l),armor)}; }
function headOf(line){ return norm(line.split(/ \| |\s{2,}/)[0]); }

// ---------- DSL ----------
const entries=[]; let cur={book:"",file:"",g:"",sub:"",max:0,from:null};
const DSL={
  BOOK(book,file){cur={book,file,g:"",sub:"",max:0,from:null};},
  G(g,sub,max){cur.g=g;cur.sub=sub||"";cur.max=max||0;cur.from=null;},
  FROM(anchor){cur.from=anchor;},
  X(name,mods,opts){entries.push(Object.assign({b:cur.book,file:cur.file,g:cur.g,s:cur.sub,max:cur.max,n:name,m:mods||{},_from:cur.from},opts||{}));},
  N(...names){names.forEach(n=>DSL.X(n,{}));},
  GOETIA(){entries.push({b:cur.book,file:cur.file,g:cur.g,s:"Ars Goetia Demons",n:"__GOETIA__",m:{}});}
};
for(const f of ["body1","body2","body3","soul","physical","magic","items","curses"]){
  const code=fs.readFileSync(path.join(SRC,"data",f+".js"),"utf8");
  new Function(...Object.keys(DSL),code)(...Object.values(DSL));
}

// ---------- slice text ----------
const cursor={};
// entries whose name was cut where the PDF wrapped it: the name (and so the saved key) stays, the rulebook heading is longer
const HEAD_ALIAS={"C.O.N.D.O.M.S. (Compact Omnidirectional Non-Euclidean Dome Oscillating Molecular":"C.O.N.D.O.M.S. (Compact Omnidirectional Non-Euclidean Dome Oscillating Molecular Shield)"};
function findStart(e){
  const L=raw(e.file), key=norm(HEAD_ALIAS[e.n]||e.n), ck=e.b+"|"+e.file;
  const tryFrom=(from)=>{
    for(let i=from;i<L.length;i++){
      const s=L[i].trim(); if(!s) continue;
      if(headOf(s)!==key && norm(s)!==key) continue;
      // a table row ("Name | value") is a heading only when what follows the bar is a meta line (Toxicology's row naming Shinobi No Jutsu);
      // entries with their own description (d: the Form, Lips, Breast … tables) are table rows in the rulebook, so theirs count
      if(!e.d && norm(s)!==key && / \| /.test(s) && !isMetaLine(s.split(/ \| /).slice(1).join(" | ").trim())) continue;
      // previous non-empty line must not be a link label
      let j=i-1; while(j>=0&&!L[j].trim()) j--;
      const prev=j>=0?norm(L[j]):"";
      if(LABELS.has(prev)) continue;
      if(prev.startsWith("- ")&&false) continue;
      // skip table-of-contents bullets ("- Name")
      return i;
    }
    return -1;
  };
  if(e._from){ const a=L.findIndex(l=>l.trim()===e._from); if(a>=0&&(cursor[ck]||0)<a) cursor[ck]=a; }
  let i=tryFrom(cursor[ck]||0);
  if(i<0) i=tryFrom(0);
  // a sub-heading of another entry can have the name too (One Spell Pony has a part "Mana Barrier"): the line that opens a section
  // ("~~~~" above it) is the entry
  const opens=q=>{ let j=q-1; while(j>=0&&!L[j].trim()) j--; return j>=0&&L[j].trim()==="~~~~"; };
  if(i>=0&&!opens(i)){ const q=L.findIndex((l,n)=>norm(l)===key&&opens(n)); if(q>=0) i=q; }
  if(i>=0) cursor[ck]=i+1;
  return i;
}
function isMetaLine(s){ return /^(Active|Passive|Corruption Stage|Requires|Cost:|Neutral Action|Villain|Heroine|Enemy Only|Corruption Points Earned|Unique \|)/i.test(s); }

const books={}; let goetia=[];
const GROUPS=new Set(); entries.forEach(e=>{GROUPS.add(e.g);if(e.s)GROUPS.add(e.s);}); ["Pure","Corrupted","Combination","Defense","Power & Control","Spell Manipulation","Mana Manipulation","Bless General","Curse General","Righteous","Tainted","Main","Secondary","Unique","Lewd Focused","Grapple Focused","Violate Focused","Fantastical","Bestial","Non-Human Attributes","Lower Body Attributes","Upper Body Attributes","Koinos Kosmos"].forEach(x=>GROUPS.add(x));
for(const e of entries){
  if(e.n==="__GOETIA__") continue;
  const start=findStart(e);
  e._start=start;
  if(start<0){ if(!e.d) warn.push(`no text: [${e.b}] ${e.n}`); }
}
// end of each entry = next "~~~~" or next entry start in same file, whichever first
const byFile={};
for(const e of entries) if(e._start>=0){(byFile[e.file]=byFile[e.file]||[]).push(e._start);}
for(const f in byFile) byFile[f].sort((a,b)=>a-b);
const STARTAT={}; for(const e of entries) if(e._start>=0&&e.n!=="__GOETIA__") STARTAT[e.file+"|"+e._start]=STARTAT[e.file+"|"+e._start]||e;
for(const e of entries){
  if(e.n==="__GOETIA__"||e._start<0) continue;
  const L=raw(e.file), starts=byFile[e.file];
  let end=L.length;
  for(const s of starts) if(s>e._start){end=s;break;}
  for(let i=e._start+1;i<end;i++) if(L[i].trim()==="~~~~"){end=i;break;}
  if(end-e._start>1000) end=e._start+1000;   // a safety cap (the rulebook's longest tables, Scavenger's roll table, run past 400 lines)
  if(e.b==="Item"){ const H=new Set(["Apparel","Clothing","Accessories","Utility","Ordinary","Supernatural","High Tech","Pacification Equipment","Narrative","Modification","The 72 Ars Goetia Demons","Headwear","Collars","Gags","Vibrators","Dildos","Onaholes","Anal Toys","Ointments","Restraints","Impact","Expendable"]); for(let i=e._start+1;i<end;i++) if(H.has(L[i].trim())){end=i;break;} }
  else { const nx=STARTAT[e.file+"|"+end], H=new Set(nx?[nx.g,nx.s].filter(x=>x&&x!==nx.n):[]); for(let i=e._start+1;i<end;i++) if(H.has(L[i].trim())&&!L[i+1]?.trim()){end=i;break;} }   // the next entry's group heading and intro (Idealized Form ran into Lactokinesis)
  readMark(e.file,e._start,end-1); headMark(e.file,e._start,e.n); own(e.file,e._start,end-1,e.n,e.b);
  const first=L[e._start];
  let lines=L.slice(e._start+1,end);
  // inline meta on the heading line (e.g. "Professional Dom  Corruption Stage: ...")
  const rest=first.split(/ \| |\s{2,}/).slice(1).join(" | ").trim();
  if(rest && !/^一/.test(rest)) lines.unshift(rest);
  // meta lines at the top
  const meta=[]; let k=0;
  while(k<lines.length && (lines[k].trim()==="" || isMetaLine(lines[k].trim()) || (meta.length && /^\S.*\|/.test(lines[k].trim()) && meta[meta.length-1].endsWith("|")) || (meta.length && /^(or |Penetrated|Turns?(?:\s*\||[.,]|$)|Once|Removed|Ally|To |Shield\))/.test(lines[k].trim()) && !/[.!?]$/.test(meta[meta.length-1])))){
    const s=lines[k].trim(); if(s) meta.push(s); k++; if(meta.length>4) break;
  }
  // stat fragments that wrapped onto the next line (e.g. "| OD 3/3", "4 | OD 3/3", "Strength: 70 OD 20/20")
  while(meta.length && k<lines.length && lines[k].trim().length<60 && /^(\|\s*)?(\d+\s*\|\s*)?(Roll Strength:|Strength:|OD:? \d+\/\d+)/.test(lines[k].trim())){ meta.push(lines[k].trim()); k++; }
  e.meta=meta.join(" ").replace(/\s+/g," ").replace(/\|\s*\|/g,"|").replace(/Roll \| Strength/,"| Roll Strength").replace(/(Strength: \d+) (OD)/,"$1 | $2").replace(/([a-z]) (Roll Strength:)/,"$1 | $2");
  let txt=lines.slice(k).join("\n").replace(/\n{3,}/g,"\n\n").trim();
  txt=txt.replace(/一一一/g,"").replace(/\n~~~~\n/g,"\n");
  { let gl=txt.split("\n");
    if(e.b==="Body"||e.b==="Soul"){ const cut=gl.findIndex(l=>/^(Main|Secondary)$/.test(l.trim())||/^(Size )?Tier \|/.test(l.trim())||/^\(Choose (No More|Up To|Only)/.test(l.trim())); if(cut>0) gl=gl.slice(0,cut); }
    const prevLabel=()=>{ for(let q=gl.length-2;q>=0;q--){ if(gl[q].trim()) return LABELS.has(norm(gl[q])); } return false; };
    while(gl.length&&(!gl[gl.length-1].trim()||(GROUPS.has(gl[gl.length-1].trim())&&!prevLabel()))) gl.pop(); txt=gl.join("\n").trim(); }
  txt=txt.replace(/\n+- Chaste Blessings\n- Curse List\n[\s\S]*$/,"");   // the last Blessing Trait ran on into the Lewd Curses chapter
  if(!e.d) e._txt=txt;
}
// ---------- Goetia demons ----------
{
  const L=raw("Items"); let s=itemsAt().goetia; const end=L.findIndex((l,i)=>i>s&&l.trim()==="High Tech");
  const idx=[]; for(let i=s;i<end;i++) if(L[i].trim()==="Most Common Appearance"){ let j=i-1; while(!L[j].trim()) j--; idx.push(j); }
  readMark("Items",s,end-1); idx.forEach((st,n)=>{ const en=n+1<idx.length?idx[n+1]:end; headMark("Items",st); own("Items",st,en-1,L[st].trim(),"Seal"); const block=L.slice(st+1,en).join("\n").trim(); const auth=(block.match(/Authority: (.+)/)||[])[1]||"";
    goetia.push({b:"Item",file:"Items",g:"Utility",s:"Ars Goetia Demons",n:"Seal: "+L[st].trim()+(auth?" ("+auth.trim()+")":""),m:{},_txt:block,meta:"Passive | Weight: Light | Held | OD: 10/10 | Requires Otherworldly Entity"}); });
  if(goetia.length!==72) warn.push("goetia count "+goetia.length);
}
// ---------- an Item type's own OD and Weight, from its rulebook text ----------
// e.tn[k] = {od, w} for type k: the meta line under its heading ("Earmuffs" / "Passive | Outerwear | Weight: Feathery | OD: 5/5")
// or its row in the entry's table ("Boots | 40 | …" under "| OD | Effect"); itemProps uses it where the type's data has none
{ const WT={Feathery:0,Light:1,Medium:2,Heavy:4,Cumbersome:8,Leaden:16};
  for(const e of entries){ if(e.b!=="Item"||!e.t||!e.t.length||!e._txt) continue; const L=e._txt.split("\n").map(l=>l.trim()); let any=false;
    e.tn=e.t.map(t=>{ const nm=String(t[0]).replace(/\s*\(.*\)$/,""), o={}; const i=L.findIndex(l=>l===nm);
      if(i>=0){ const meta=L.slice(i+1,i+4).find(l=>/OD:? \d|Weight:/.test(l))||""; const m=meta.match(/OD:? (\d+)\/(\d+)/); if(m) o.od=+m[2]; const k=meta.match(/Weight: (\w+)/); if(k&&WT[k[1]]!=null) o.w=WT[k[1]]; }
      const r=L.findIndex(l=>l.startsWith(nm+" | ")); if(o.od==null&&r>=0){ let hd=-1; for(let j=r-1;j>=0;j--) if(L[j].startsWith("|")){ hd=j; break; } if(hd>=0){ const c=L[hd].split("|").map(x=>x.trim()).indexOf("OD"), v=(L[r].split("|").map(x=>x.trim())[c])||""; if(c>0&&/^\d+$/.test(v)) o.od=+v; } }
      if(Object.keys(o).length) any=true; return o; });
    if(!any) delete e.tn; } }
// ---------- Blessing/Curse links ----------
for(const e of entries){
  if(!e._txt) continue;
  // "Blessing Trait\n\nX" (the PDF) or "… Blessing Trait X Curse Counterpart Y" on one line (the Google Doc): up to the next label
  const lk=(lab)=>{ const m=e._txt.match(new RegExp(lab+"\\s+(.+?)(?=\\s+(?:Blessing Trait|Curse Trait|Curse Counterpart|Blessing Counterpart|Description|Activation|Effects)\\b|\\s*\\n|$)")); return m?m[1].trim():undefined; };
  if(e.b==="Blessing"){e.trait=lk("Blessing Trait");e.counter=lk("Curse Counterpart");}
  if(e.b==="Curse"){e.trait=lk("Curse Trait");e.counter=lk("Blessing Counterpart");}
  if(e.b==="Blessing"||e.b==="Curse"){ const a=e._txt.match(/Activation\s*\n+([\s\S]*?)\n\s*\n/); if(a) e.act=a[1].replace(/\s+/g," ").trim(); }
}
// ---------- Clothing presets ----------
const clothing=[], customCloth=[], seenAt=new Set();
// rules a clothing piece's text states (its own description and its group's rule text) → r:
// im: the wearer is immune to · imCov: the covered body parts are immune to · elHalf / elImm: Pure Damage and Corrupted Effects of these Elementals halved / ignored ·
// mrX: MR multiplied while worn · noOral: no Lewd or Violate against Oral · noAim: covered parts can't be targeted with Offensive Rolls · genPen: Lewd / Violate
// at the Genitalia under it · noTake: when it can't be Taken in battle
function clothRules(t){ const r={}, one=t.replace(/\n(?!- )/g," ");
  { const m=one.match(/Cost for Equipping and Unequipping is reduced to (\d) AP/i); if(m) r.eqAP=+m[1]; }
  const im=[], cov=[], cv=(src,m)=>/Covered Body Parts/.test(src.slice(Math.max(0,m.index-60),m.index+m[0].length))?cov:im;   // "All Covered Body Parts are Immune …"
  for(const m of t.matchAll(/Immun\w* (?:to|for) the following:?((?:\n- .+)+)/g)){ const L=cv(t,m); m[1].split("\n").filter(Boolean).forEach(x=>L.push(x.replace(/^- /,"").trim())); }
  for(const m of one.matchAll(/Immune to (?!Any |the following)([A-Z][\w ]*?(?:(?:, | and )[A-Z][\w ]*?)*)\./g)){ const L=cv(one,m); m[1].split(/, | and /).forEach(x=>L.push(x.trim())); }
  if(im.length) r.im=[...new Set(im)]; if(cov.length) r.imCov=[...new Set(cov)];
  const h=one.match(/Half \(Rounded Down\) ?Any Pure Damage and Corrupted Effects from Actions Imbued with ([\w ,]+?)\./); if(h) r.elHalf=h[1].split(/, | and /);
  const z=one.match(/Immune to Any Pure Damage and Corrupted Effects from Actions Imbued with ([\w ,]+?)\./); if(z) r.elImm=z[1].split(/, | and /);
  if(/Lewd and Violate Actions against Oral/.test(one)) r.noOral=1;
  if(/cannot be directly Targeted with Offensive Rolls/.test(one)) r.noAim=1;
  const g=one.match(/Target the Genitalia of the wearer with a Lewd or Violate Roll will be given a -(\d+) Penalty/); if(g) r.genPen=+g[1];
  const tk=one.match(/Cannot be Taken during Battle[^.]*\./); if(tk) r.noTake=tk[0];
  // take: when it can be Taken in battle. zero: these parts' CD at Zero ("the Shoulders and All Arm CD", "the Hips CD"; parts it
  // doesn't have count as Zero); half: its CD reduced by Half; free: these parts at Zero let it be Taken even with Evasion working
  { const z=one.match(/Cannot be Taken during Battle[^.]*?unless the ([\w ]+?) CD ha(?:ve|s) been reduced to Zero/); if(z) r.take={zero:z[1].split(/ and (?:All )?/).map(s=>s.trim())};
    if(/Cannot be Taken during Battle unless CD has been reduced by Half/.test(one)) r.take={half:1};
    const f=one.match(/Reducing ([\w ]+?) CD to Zero will allow it to be Taken during Battle even if their Evasion has/); if(f) r.take={zero:f[1].split(/ and (?:All )?/).map(s=>s.trim()),free:1}; }
  if(/Movement and Actions even under the influence of/.test(one)) r.moveFree=1;
  if(/MR is Doubled while Equipped/.test(one)) r.mrX=2;
  // Serpentine Creature: none of these at all (Pants, Shorts), or no Underwear on the Genitalia but the stated exceptions (Underpants)
  if(/Characters with Serpentine Creature cannot wear Any (?!Underwear)\w+\./.test(one)) r.serpNo=1;
  const su=one.match(/Serpentine Creature cannot wear Any Underwear on their Genitalia with the exception of ([^.]+)\./); if(su) r.serpUnder=su[1].split(/, | or /);
  if(/Multi-Breasted can wear Multiple \w+ for each pair of Breast/.test(one)) r.perPair=1;
  // items stored inside: not Targeted, Weight 0, up to Total Max CD ÷ n Weight
  const st=one.match(/Total Max CD ÷ (\d+) = Weight/); if(st&&/Items can be stored inside/.test(one)) r.storeDiv=+st[1];
  return r; }
function clothRulesPass(L,A,clothing,groupText){
  clothing.sort((a,b)=>a._at-b._at||0);
  // a Suit with no text of its own shares the next piece's (its Helmet), when their names start alike
  const first=n=>n.split(" ").slice(0,-1).join(" ");
  clothing.forEach((c,i)=>{ const nx=clothing[i+1]; if(!c.d&&nx&&nx.d&&first(c.n.replace(/ \(.*\)$/,""))===first(nx.n.replace(/ \(.*\)$/,""))) c.d=nx.d; });
  // "All Helmets …" under a "Name & Helmet" heading
  const envAt=L.findIndex((l,i)=>i>A.cloth&&/ & Helmet$/.test(l.trim())); let envText="";
  if(envAt>0){ const g=[]; let q=envAt+1; for(;q<L.length;q++){ const t=L[q].trim(); if(!t) continue; if((L[q+1]||"").trim()===""&&/^(Equipped To:)/.test((L[q+2]||"").trim())) break; if(/^Equipped To:/.test((L[q+1]||"").trim())) break; g.push(t); } envText=g.join("\n"); readMark("Items",envAt,q-1); headMark("Items",envAt); }
  // variant paragraphs ("Traditional Pouchos are …", "Rain Pouchos are …"): one preset per variant
  for(let i=clothing.length-1;i>=0;i--){ const c=clothing[i]; const ps=c.d.split("\n"), V=ps.filter(p=>{ const m=p.match(/^([A-Z]\w+) (\w+)s are /); return m&&m[2][0]===c.n[0]; });
    if(V.length<2) continue; const base=ps.filter(p=>!V.includes(p)).join("\n");
    clothing.splice(i,1,...V.map(v=>Object.assign({},c,{n:c.n+" ("+v.split(" ")[0]+")",d:base+"\n"+v}))); }
  clothing.forEach(c=>{ const gt=groupText[c.group]||""; const r=clothRules(gt+"\n"+c.d);
    if(envText&&envAt>0&&c._at>envAt&&c._at<A.armor&&/Helmet/.test(c.n)) Object.assign(r,clothRules(envText));
    if(Object.keys(r).length) c.r=r; if(gt) c.gt=gt; delete c._at; });
  // a Custom template's piece follows its group's rules (Custom Pants store items, Custom Panties are a Serpentine exception)
  customCloth.forEach(t=>{ const r=clothRules(groupText[t.group]||""); if(Object.keys(r).length) t.r=r; });
}
{
  const L=raw("Items"), A=itemsAt();
  const layerAt=i=> i<A.outer?"Underwear":i<A.over?"Outerwear":"Overwear";
  let groupW="Feathery", group="";
  const groupText={};   // a clothing group's own rule text (Skirts, Dresses, Coat …), read once
  const GROUP_UNPARSED=new Set();   // group text with rules clothRules doesn't read (none left)
  const presetAt=q=>{ const n=(L[q+1]||"").trim()?L[q+1].trim():(L[q+2]||"").trim(); return /^(Equipped To:|Total Max CD:|Protects:|\[.*\] \| Total Max CD:)/.test(n); };
  // a preset's description: its paragraphs up to the next preset name, "~~~~", a group heading or a "Name & Helmet" heading
  const descAt=k=>{ const d=[]; let de=k-1; for(let q=k;q<L.length&&q<k+40;q++){ if(q===A.outer||q===A.over||q>=A.armor) break; const t=L[q].trim(); if(!t) continue; if(t==="~~~~"||presetAt(q)||/^Passive \| Equipped To:/.test((L[q+1]||"").trim()+(L[q+2]||"").trim())||/ & Helmet$/.test(t)) break; d.push(t); de=q; } return [d.join("\n"),de]; };
  const PARTMAP={"Head":["Head"],"Shoulders":["Shoulders"],"Upper Arm":["R Upper Arm","L Upper Arm"],"Lower Arm":["R Lower Arm","L Lower Arm"],"Chest":["Chest"],"Stomach":["Stomach"],"Hips":["Hips"],"Ass":["Ass"],"Genitalia":["Genitalia"],"Upper Leg":["R Upper Leg","L Upper Leg"],"Lower Leg":["R Lower Leg","L Lower Leg"]};
  for(let i=A.cloth+1;i<A.armor;i++){
    const s=L[i].trim();
    const gm=s.match(/^Passive \| Equipped To: .*\| Weight: (\w+)/); if(gm){ groupW=gm[1]; let j=i-1; while(!L[j].trim()) j--; group=L[j].trim();
      const g=[]; let q=i+1; for(;q<L.length;q++){ const t=L[q].trim(); if(t&&presetAt(q)) break; if(t&&!/[.:]$/.test(t)&&!/^- /.test(t)){ let n=q+1; while(n<L.length&&!L[n].trim()) n++; if(presetAt(n)) break; } if(t) g.push(t); }   // stops before a sub-heading (Feminine)
      // group text with rules clothRules doesn't read stays unread, so the source audit keeps listing it
      if(g.length){ groupText[group]=g.join("\n"); if(!GROUP_UNPARSED.has(group)){ readMark("Items",j,q-1); headMark("Items",j); } } }
    const wm=s.match(/^Equipped To: .*\| Weight: (\w+)/);
    if(!/^Total Max CD:/.test(s)) continue;
    let j=i-1; while(j>0&&(!L[j].trim()||/^Equipped To:/.test(L[j].trim()))) j--;
    let w=groupW; for(let q=j;q<i;q++){const m=L[q].match(/Weight: (\w+)/); if(m) w=m[1];}
    const name=L[j].trim(); const parts={};
    let k=i+1; while(k<L.length && !/^Protects:/.test(L[k].trim()) && k<i+4) k++;
    k++;
    // a Custom template (user, 2026-10-28): not a preset; its cap and parts go to the Custom Clothing picker
    if(/^Custom /.test(name)){ const req=[], opt=[]; for(;k<L.length;k++){ const m=L[k].trim().match(/^- (.+?) \| (?:CD: )?(Required|Optional)/); if(!m){ if(!L[k].trim()&&!req.length&&!opt.length) continue; break; } (m[2]==="Required"?req:opt).push(m[1]); }
      headMark("Items",j); readMark("Items",j,k-1); own("Items",j,k-1,name,"Custom"); customCloth.push({n:name,layer:layerAt(i),group,w,max:+((s.match(/Total Max CD: (\d+)/)||[])[1]||0),req,opt}); seenAt.add(j); continue; }
    for(;k<L.length;k++){ let m=L[k].trim().match(/^- (.+?) \| CD: (\d+)\/(\d+)/); if(!m){const q=L[k].trim().match(/^- (.+?) \| CD: (\d+)$/); if(q){const d=q[2],h=d.length/2; m=[0,q[1],0,(d.length%2===0&&d.slice(0,h)===d.slice(h))?d.slice(0,h):d];}} if(!m){ if(L[k].trim()==="") { if(Object.keys(parts).length) break; else continue;} break;} const only=(L[k].match(/\((Left|Right) (?:Arm|Leg) Only\)/)||[])[1]; (PARTMAP[m[1]]||[m[1]]).filter(p=>!only||p.startsWith(only[0]+" ")).forEach(p=>parts[p]=+m[3]); }
    const [d,de]=descAt(k);
    clothing.push({n:name,layer:layerAt(i),group,w,parts,d,_at:j}); seenAt.add(j); headMark("Items",j); readMark("Items",j,de); own("Items",j,de,name,"Clothing");
  }
  // pieces written "Name / Equipped To: … / [ variant ] | Total Max CD" (Corset, Detachable Sleeve) or with no Total line (Gas Mask,
  // Fire Proximity Helmet): optional parts make variants (required parts alone, each optional part, everything)
  groupW="Feathery"; group="";
  for(let i=A.cloth+1;i<A.armor;i++){ const s=L[i].trim();
    const gm=s.match(/^Passive \| Equipped To: .*\| Weight: (\w+)/); if(gm){ groupW=gm[1]; let j=i-1; while(!L[j].trim()) j--; group=L[j].trim(); }
    if(s!=="Protects:") continue; let j=i-1; while(j>0&&(!L[j].trim()||/^Equipped To:/.test(L[j].trim())||/^\[.*\] \| Total Max CD:/.test(L[j].trim())||/^Total Max CD:/.test(L[j].trim()))) j--;
    if(seenAt.has(j)) continue; const name=L[j].trim(); if(/^Custom /.test(name)) continue;
    let w=groupW; for(let q=j;q<i;q++){ const m=L[q].match(/Weight: (\w+)/); if(m) w=m[1]; }
    const req={}, opt=[]; let k=i+1; for(;k<L.length;k++){ const m=L[k].trim().match(/^- (.+?) \| CD: (\d+)\/(\d+)( \(Optional\))?/); if(!m){ if(!L[k].trim()&&!Object.keys(req).length&&!opt.length) continue; break; } if(m[4]) opt.push([m[1],+m[3]]); else req[m[1]]=+m[3]; }
    const [d,de]=descAt(k); readMark("Items",j,de); own("Items",j,de,name,"Clothing");
    const mk=(sets,label)=>{ const parts={}; for(const [p,v] of sets) (PARTMAP[p]||[p]).forEach(x=>parts[x]=v); clothing.push({n:name+(label?" ("+label+")":""),layer:layerAt(i),group,w,parts,d,_at:j}); };
    const R=Object.entries(req); if(!opt.length) mk(R,""); else { if(R.length) mk(R,""); else opt.forEach(o=>mk([o],o[0])); mk(R.concat(opt),R.length?"With "+opt.map(o=>o[0]).join(", "):opt.map(o=>o[0]).join(" And ")); }
    seenAt.add(j); headMark("Items",j); }
  clothRulesPass(L,A,clothing,groupText);
  // every "Protects:" in the chapter belongs to a preset or a Custom template
  const missed=[]; for(let i=A.cloth+1;i<A.armor;i++) if(L[i].trim()==="Protects:"){ let j=i-1; while(j>0&&(!L[j].trim()||/^(Equipped To:|Total Max CD:|\[.*\] \| Total Max CD:)/.test(L[j].trim()))) j--; if(!seenAt.has(j)) missed.push(L[j].trim()); }
  if(missed.length) warn.push("clothing presets not read: "+missed.join(", "));
}
// ---------- Item modifications (text only) ----------
const MODCOST={"Material Means":10,"Stunning Style":2,"Size Matters":2,"Gemstone Accessory":20,"Enhanced Armory":40,"Malice Infused":2,"Profane":2,"Miracle Infused":40,"Sanctified":40,"Tsukumogami":10,"Deadly Shape":10,"Reload":10,"Sentimental Memento":2,"Magick Foci":20,"Power Armor Upgrade":2,"Artifact of Power":20};
const itemMods=[];
{
  const L=raw("Items"); const names=Object.keys(MODCOST); const starts=[];
  for(const n of names){ for(let i=itemsAt().mods+1;i<L.length;i++){ if(L[i].trim()===n){starts.push([n,i]);break;} } }
  starts.sort((a,b)=>a[1]-b[1]);
  starts.forEach(([n,s],q)=>{ const e=q+1<starts.length?starts[q+1][1]:L.length; readMark("Items",s,Math.min(e,(byFile.Items||[]).find(x=>x>s)??L.length)-1); own("Items",s,Math.min(e,(byFile.Items||[]).find(x=>x>s)??L.length)-1,n,"Modification"); headMark("Items",s); let t=L.slice(s+1,e).join("\n").replace(/~~~~/g,"").replace(/\n{3,}/g,"\n\n").trim(); itemMods.push({n,cost:MODCOST[n],t:t.slice(0,6000)}); });
}

// ---------- source audit: every rulebook line read, or reviewed in build/test/source-skips.json ----------
fs.writeFileSync(path.join(__dirname,"test","last-owners.json"),JSON.stringify(OWNERS));
const SRCA=(()=>{ const files={}; ["BodyCharacteristics","SoulCharacteristics","PhysicalTraits","MagicTraits","Items","CursesandBlessings"].forEach(f=>files[f]=raw(f));
  const A=require("./test/source-audit.js").check(files,READ,HEADS);
  if(A.open.length){ console.error("✕ Build stopped: "+A.open.length+" rulebook findings aren't reviewed (lines the importer didn't read, or headings nothing starts at):\n"+A.open.map(x=>"  "+x.file+" line "+x.line+" ("+x.kind+"): "+x.text.slice(0,80)).join("\n")+"\nRead them in, or add them to build/test/source-skips.json with a reason (node build/test/source-audit.js --todo)."); process.exit(1); }
  return A; })();
// rule sources: every rules check names the rulebook text (or the user's ruling) its expected values come from
const RSRC=(()=>{ const R=require("./test/rule-sources.js").check();
  if(R.bad.length||R.unknown.length||R.rose){ console.error("✕ Build stopped: rule sources (build/test/rule-sources.json):"+(R.bad.length?"\n  quotes not in the rulebook (re-read the rule, then fix the check and its quote):\n    "+R.bad.join("\n    "):"")+(R.unknown.length?"\n  sources for checks that don't exist: "+R.unknown.join(", "):"")+(R.rose?"\n  "+R.none.length+" checks without a source (baseline "+R.base+"): give the new check its source":"")); process.exit(1); }
  return R; })();
// ---------- claims ledger: every rule the rulebook states has a status (build/test/claims.js; Base Mechanics so far) ----------
const CLM=(()=>{ const R=require("./test/claims.js").check();
  if(R.bad.length||R.rose||R.builtRose){ console.error("✕ Build stopped: claims ledger (build/test/claims.json):"+(R.bad.length?"\n  "+R.bad.join("\n  "):"")+(R.rose?"\n  "+R.open.length+" claims with no status (baseline "+R.base+"): node build/test/claims.js --todo":"")+(R.builtRose?"\n  "+R.built+" claims built with no check (baseline "+R.builtBase+"): a newly built rule needs a check that quotes it":"")); process.exit(1); }
  return R; })();
// ---------- Rules reference text ----------

// ---------- assemble ----------
const out=[];
for(const e of entries.concat(goetia)){
  if(e.n==="__GOETIA__") continue;
  const o={b:e.b,g:e.g,s:e.s,n:e.n};
  for(const k of ["m","t2","t","tn","c","f","fl","v","k","kAll","req","inc","cp","d","note","parts","dw","max","meta","trait","counter","act","enemy","gate","multi","holes","cat"]) if(e[k]!==undefined && !(k==="m"&&!Object.keys(e.m).length) && !(k==="max"&&!e.max)) o[k]=e[k];
  if(e._txt) o.x=e.file?require("./breaks.js")(e._txt,e.file):e._txt;
  out.push(o);
}
// "Requires X" on the meta line becomes the entry's req when every name in it is an entry ("A, B, or C" → A|B|C, "A & B" /
// "A and B" → A&B); the picker warns on Traits and Items and locks Characteristics by it (locks.js). A req written in the data wins
{ const N=new Set(out.map(o=>o.n)), cut=s=>s.replace(/^(the|a|an) /i,"").replace(/ Trait$/,"").trim();
  for(const o of out){ if(o.req) continue; const m=(o.meta||"").match(/Requires ([^|]+)/); if(!m) continue;
    const t=m[1].replace(/\.\s.*$|\.$/,"").replace(/ (Corruption Stage|Incompatible|Cannot be|Can only|Prevents|Corruption Points)\b.*$/,"").trim();
    const parts=t.split(/ & | and /).map(p=>p.split(/, or |, | or /i).map(cut));
    if(parts.every(p=>p.every(s=>N.has(s)))) o.req=parts.map(p=>p.join("|")).join("&"); } }
const DATA={entries:out,clothing,itemMods,customCloth};
const json=JSON.stringify(DATA);
const css=fs.readFileSync(path.join(SRC,"style.css"),"utf8");
const app=["engine.js","itemmods.js","ui.js","ui-sheet.js","ui-raw.js","ui_items.js","clothaccess.js","advanced.js","advanced2.js","boosts.js","encounter.js","positions.js","take.js","holds.js","forms.js","locks.js","reactions.js","effects.js","specials.js","abilities.js","trackers.js","hooks.js","extras.js","bc.js","more.js","reg/core.js","reg/shared.js","reg/tech.js","reg/integ.js","reg/cymods.js",
  "reg/toolconv.js","reg/elevation.js","reg/body-a-e.js","reg/body-f-l.js","reg/body-m-r.js","reg/body-s-w.js","reg/soul-a-d.js","reg/soul-e-h.js","reg/soul-i-r.js","reg/soul-s.js","reg/soul-t-v.js","reg/physical.js","reg/magic-a-e.js","reg/magic-f-i.js","reg/magic-j-p.js","reg/magic-r-y.js","reg/elemental-tech.js","reg/terrain.js","reg/telepathy.js","reg/bctrait.js","reg/blessing.js","reg/curse.js","reg/item.js","reg/item-pacification.js","reg/item-expendables.js","reg/item-apparel.js","reg/item-combat.js","reg/item-seals.js","reg/item-followups.js","reg/custom.js","reg/custom-phys.js","reg/custom-combo.js","reg/dramatic-call.js", "reg/symbiont.js","reg/styles.js","reg/mods.js","reg/mods-blessed.js","reg/mods-items.js","reg/mods-tsuku.js","reg/mods-koinos.js","reg/toggles.js","reg/views.js","layout.js","compact.js","examples.js","charfile.js","rollgate.js","actions.js","actions-sens.js","actions-events.js","rollio.js","beta.js","beta-build.js","beta-browse.js","beta-gear.js","beta-body.js","beta-play.js","beta-dlg.js"].map(f=>fs.readFileSync(path.join(SRC,f),"utf8")).join("\n");
const shell=fs.readFileSync(path.join(SRC,"shell.html"),"utf8");
// every cur field's lifetime (build/test/state-cur.json): the Text Sheet writes the ones kept between battles (saved / rest),
// a State Sync sends all but the scratch ones
const curLife=(()=>{ try{ const F=JSON.parse(fs.readFileSync(path.join(ROOT,"test","state-cur.json"),"utf8")).fields; const o={}; Object.keys(F).sort().forEach(k=>o[k]=F[k].lifetime); return o; }catch(e){ return {}; } })();
const curSaved=Object.keys(curLife).filter(k=>curLife[k]==="saved"||curLife[k]==="rest");
const html=shell.replace("/*CSS*/",()=>css).replace("<title>Character Sheet</title>",()=>"<title>"+VER.name+" v"+VER.version+"</title>").replace("/*DATA*/",()=>"window.APP="+JSON.stringify(VER)+";window.CUR_SAVED="+JSON.stringify(curSaved)+";window.CUR_LIFE="+JSON.stringify(curLife)+";window.DB="+json.replace(/<\/script/gi,"<\\/script")+";").replace("/*APP*/",()=>app);
// the sheet's code parses as one script (a name declared twice in two files only fails when the page loads)
try{ new (require("vm").Script)(app,{filename:"sheet app"}); }catch(err){ console.error("✕ Build stopped: the sheet's code doesn't parse: "+err.message); process.exit(1); }
// registry plan, phase 0: the number of entry-name checks outside build/src/reg/ may only go down
{ const A=require("./test/audit.js").check(new Set(out.filter(e=>e.b!=="Item").map(e=>e.n)),new Set(out.filter(e=>e.b==="Item").map(e=>e.n))); if(A.rose){ console.error("✕ Build stopped: "+A.count+" entry-name checks (baseline "+A.baseline+") and "+A.items+" Item-name lines (baseline "+A.itemBaseline+") and "+A.mods+" modification / style lines (baseline "+A.modBaseline+") outside build/src/reg/. Move the new behaviour into a registry record, or run node build/test/audit.js --list to find it."); process.exit(1); } console.log("name checks "+A.count+" (baseline "+A.baseline+") · Item names "+A.items+" (baseline "+A.itemBaseline+") · modification / style names "+A.mods+" (baseline "+A.modBaseline+")"); }
// override guard (refactor plan A2): the number of top-level functions replaced by assignment may only go down (build/test/overrides.js)
const OVR=(()=>{ const O=require("./test/overrides.js"); const R=O.check(O.appFiles()); if(R.rose){ console.error("✕ Build stopped: "+R.count+" overrides of top-level functions (baseline "+R.baseline+"). Use a registry slot (reg/core.js) instead of assigning to a function's name; node build/test/overrides.js --list shows them."); process.exit(1); } return R; })();
// state schema (refactor plan B2): every field the code keeps in a character's cur must be declared with its lifetime (build/test/state-cur.json)
const STATE=(()=>{ const R=require("./test/state.js").check(); if(!R.skipped&&(R.undeclared.length||R.badLife.length)){ console.error("✕ Build stopped: state schema (build/test/state-cur.json):"+(R.undeclared.length?"\n  cur fields the code uses that aren't declared (add each with its lifetime: saved / battle / turn / rest / scratch): "+R.undeclared.join(", "):"")+(R.badLife.length?"\n  unknown lifetime: "+R.badLife.join(", "):"")); process.exit(1); } return R; })();
// name guard: every entry name the code or data looks up must be a real entry (build/test/names.js)
const NAMES=(()=>{ const N=require("./test/names.js").check(DATA); if(N.open.length){ console.error("✕ Build stopped: "+N.open.length+" lookups name something that isn't an entry (they never match). Fix the name, or review it in build/test/names-skips.json:\n"+N.open.map(h=>"  "+h.file+(h.line?":"+h.line:"")+"  "+JSON.stringify(h.name)+"  ("+h.how+")").join("\n")); process.exit(1); } return N; })();
// architecture guard: every source file and build script is named in ARCHITECTURE.md (so the map can't silently go stale)
{ const A=fs.readFileSync(path.join(ROOT,"..","ARCHITECTURE.md"),"utf8"); const ls=d=>fs.readdirSync(path.join(SRC,d)).filter(f=>/\.(js|html|css)$/.test(f));
  const want=[...ls("."),...ls("reg"),...ls("data"),...fs.readdirSync(ROOT).filter(f=>/\.js$/.test(f)),...fs.readdirSync(path.join(ROOT,"tools")).filter(f=>/\.js$/.test(f))];
  const miss=[...new Set(want)].filter(f=>!A.includes("`"+f+"`")&&!A.includes("/"+f+"`"));
  if(miss.length){ console.error("✕ Build stopped: files not named in ARCHITECTURE.md (add a line for each, in backticks): "+miss.join(", ")); process.exit(1); } }
fs.writeFileSync(OUT,html);
// numbered backup of every version: "old versions/<name> v<version>.html" (a rebuild of the same version replaces its copy)
const OLD=path.join(ROOT,"..","old versions"); fs.mkdirSync(OLD,{recursive:true});
fs.writeFileSync(path.join(OLD,VER.name+" v"+VER.version+".html"),html);
const counts={}; out.forEach(e=>counts[e.b]=(counts[e.b]||0)+1);
console.log("entries",out.length,counts,"clothing",clothing.length,"mods",itemMods.length,"size",(html.length/1024|0)+"KB");
if(warn.length) console.log("WARN\n"+warn.join("\n"));
console.log("source audit: "+SRCA.all.length+" rulebook findings reviewed, "+SRCA.gaps.length+" gaps the sheet doesn't have yet (node build/test/source-audit.js)"+(SRCA.stale.length?"; "+SRCA.stale.length+" reviewed keys no longer in the rulebook: "+SRCA.stale.join(" · "):""));
console.log("rule sources: "+RSRC.quoted+" of "+RSRC.total+" rules checks name their source ("+RSRC.rulings.length+" rulings, "+RSRC.assumed.length+" assumptions waiting for a ruling; node build/test/rule-sources.js)");
{ const N=require("./test/notes.js").check(); console.log("note-only scan: "+N.all.length+" places that describe a rule instead of applying it, "+N.reviewed+" reviewed"+(N.fresh.length?", "+N.fresh.length+" NEW to review (node build/test/notes.js)":"")+(N.stale.length?"; "+N.stale.length+" stale reviews":"")); }
console.log("name guard: "+NAMES.hits+" entry-name lookups, "+NAMES.reviewed+" reviewed names that aren’t entries (build/test/names-skips.json)"+(NAMES.stale.length?"; stale reviews: "+NAMES.stale.join(" · "):"")+" (node build/test/names.js)");
console.log("state schema: "+(STATE.skipped?"skipped (npm i -D acorn acorn-walk)":STATE.used.length+" cur fields, all declared ("+Object.entries(STATE.by).map(([k,v])=>v+" "+k).join(", ")+"; node build/test/state.js)"));
console.log("override guard: "+(OVR.skipped?"skipped (npm i -D acorn acorn-walk)":OVR.count+" overrides of top-level functions (baseline "+OVR.baseline+"; node build/test/overrides.js)"));
{ const TH=require("./test/thin.js"), r=TH.check(CLM), p=TH.plays(); if(r.rose){ console.error("✕ Build stopped: "+r.thin.length+" checks quote more rules than they compare results (baseline "+r.base+"): node build/test/thin.js"); process.exit(1); }
  console.log("one rule, one result: "+p.filter(x=>!x.base).length+" entries played rule by rule ("+p.reduce((a,x)=>a+x.rules,0)+" rules; build/test/plays); "+r.thin.length+" older checks quote more rules than they compare (baseline "+r.base+"; node build/test/thin.js)"); }
console.log("claims ledger: "+CLM.all.length+" claims ("+CLM.books.join(", ")+"): "+Object.entries(CLM.count).map(([k,v])=>v+" "+require("./test/claims.js").LABEL(k)).join(", ")+(CLM.open.length?", "+CLM.open.length+" with no status":"")+"; "+CLM.entryReviewed+" reviewed by entry, not one by one (node build/test/claims.js)");
// the unimplemented-entries report, from the registry and the data just built
{ const r=require("./test/report.js").write(); console.log("report: "+r.D.built+" / "+r.D.total+" entries have behaviour, "+r.D.rows.length+" left");
  { const g=require("./test/gap-docs.js").write(CLM); console.log("gap documents: "+g.files.join(", ")+" ("+g.gaps+" gaps)"); }
  // the sheet's ⚠ advisories (window.IMPL, test/impl-notes.js): from the open entries, the partial table, manual-notes.json and the ledger
  const IN=require("./test/impl-notes.js").build(CLM,r.D,new Set(out.map(e=>e.n).concat(itemMods.map(m=>m.n)))), IMPL=IN.IMPL;
  const inj=h=>h.replace("window.APP=",()=>"window.IMPL="+JSON.stringify(IMPL).split("</script").join("<"+String.fromCharCode(92)+"/script")+";window.APP=");
  fs.writeFileSync(OUT,inj(html)); fs.writeFileSync(path.join(OLD,VER.name+" v"+VER.version+".html"),inj(html)); console.log("advisories: "+Object.keys(IMPL).length+" ("+IN.auto.length+" worded from the ledger"+(IN.auto.length?": "+IN.auto.join(", "):"")+")"+(IN.stale.length?"; manual-notes.json entries with nothing left in the ledger or the table (remove them, or keep: 1): "+IN.stale.join(", "):"")+(IN.unknown.length?"; names that aren\u2019t entries: "+IN.unknown.join(", "):"")); }
