import json, sys
import os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sources import SOURCES
from zones import ZONES
from soils import SOILS, IRRIGATION
from crops import CROPS
import extras as X
OUT=os.path.join(HERE, '..', '..', 'src', 'data', '')
KC={"very_low":0.1,"low":0.25,"medium":0.5,"high":0.8}
IRR={"D":"drip","P":"deep_pipe","M":"micro_catchment","B":"basin","R":"rainfed","S":"subsurface_drip","T":"tidal","F":"furrow"}
TEX={"s":"sandy","l":"loamy","c":"clayey","r":"rocky"}
zone_ids={z["id"] for z in ZONES}
species=[]
lines=[l for fn in ('species.txt','cultivated.txt') for l in open(os.path.join(HERE, fn),encoding='utf-8') if l.strip()]
for line in lines:
    f=line.rstrip('\n').split('|')
    assert len(f)==28,(f[0],len(f))
    (id_,sci,fam,fa,en,form,habit,zones,status,H,D,growth,water,minT,heat,salt,wind,tex,ph,depth,shade,irr,crop,conf,de,dfa,ne,nfa)=f
    zs=zones.split(',')
    assert all(z in zone_ids for z in zs),(id_,zs)
    lo,hi=ph.split('-')
    crop = crop or X.CROP_LINKS.get(id_, "")
    if status=="cultivated" or form=="crop": src=["ecocrop","cropestimates"]
    else: src=["sabeti1994","rechinger","mozaffarian1996","wucols"] if form!="groundcover" else ["rechinger","mozaffarian1996","wucols"]
    if crop:
        for c in CROPS[crop]["sources"]:
            if c not in src: src.append(c)
    if ("hyrcanian" in zs or "zagros" in zs) and status!="cultivated" and form!="crop": src.append("sagheb2014")
    species.append(dict(id=id_,scientificName=sci,family=fam,names=dict(fa=fa,en=en),form=form,leafHabit=habit,zones=zs,status=status,
      matureHeightM=float(H),canopyDiameterM=float(D),growthRate=growth,waterNeed=water,cropCoefficient=KC[water],minTempC=int(minT),
      heatTolerance=heat,salinityTolerance=salt,windTolerance=wind,soilTextures=[TEX[c] for c in tex],phRange=[float(lo),float(hi)],
      minSoilDepthCm=int(depth),shadeValue=shade,irrigation=[IRR[c] for c in irr],crop=crop or None,plannerEligible="T" not in irr,
      distribution=dict(en=de,fa=dfa),notes=dict(en=ne,fa=nfa),sources=src,confidence=conf,verified=False))
    sp=species[-1]
    shape=next((k for k,v in X.SHAPES.items() if id_ in v), "crop" if form=="crop" else ("shrub" if form!="tree" else "round"))
    bl=X.BLOSSOM.get(id_); fr=X.FRUIT.get(id_)
    sp["phenology"]=dict(shape=shape, blossom=bl[0] if bl else [], blossomColor=bl[1] if bl else None,
      fruit=fr[0] if fr else [], fruitColor=fr[1] if fr else None,
      autumnColor=(X.AUTUMN.get(id_,"#c9952f") if habit=="deciduous" else None))
    ptype=next((k for k,v in X.PLANTING.items() if id_ in v), None)
    if ptype is None: ptype = "dormant" if habit=="deciduous" and form!="crop" else "spring_autumn"
    sp["planting"]=dict(type=ptype, seasonMonths=X.SEASON_MONTHS.get(id_))
    sp["annual"]= habit=="annual"
    sp["grafted"]= id_ in X.GRAFTED
    sp["varieties"]=X.VARIETIES.get(id_, [])
    sp["spacingM"]=float(D)
ids={s["id"] for s in species}
assert len(ids)==len(species)
for s in SOILS:
    for p in s["plants"]: assert p in ids,(s["id"],p)
    for m in s["irrigation"]: assert m in IRRIGATION
for k,c in CROPS.items():
    assert c["species"] in ids,k
    sp=next(x for x in species if x["id"]==c["species"])
    assert sp["crop"]==k,(k,sp["crop"])
    if "from_ha" in c:
        ha=sp["canopyDiameterM"]**2/10000
        lo,li,hi=c.pop("from_ha")
        c["min"],c["likely"],c["max"]=[round(v*1000*ha,1) for v in (lo,li,hi)]
    assert c["min"]<c["likely"]<c["max"],k
    for src in c["sources"]: assert src in SOURCES,(k,src)
for sp in species:
    if sp["crop"]: assert sp["crop"] in CROPS,sp["id"]
for tbl in (X.BLOSSOM,X.FRUIT,X.AUTUMN,X.VARIETIES,X.SEASON_MONTHS,X.CROP_LINKS):
    for k in tbl: assert k in ids,k
for v in list(X.SHAPES.values())+list(X.PLANTING.values()):
    for k in v: assert k in ids,k
for z in ZONES:
    for so in z["soils"]: assert so in {s["id"] for s in SOILS},so
    z["cities"]=[dict(name=dict(en=a,fa=b),lat=la,lon=lo) for a,b,la,lo in z["cities"]]
dump=lambda name,obj: json.dump(obj,open(OUT+name,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
dump('species.json',dict(status="Compiled from published floras and horticultural references; not yet field-verified.",species=species))
dump('zones.json',ZONES)
dump('soils.json',SOILS)
dump('irrigation.json',IRRIGATION)
dump('crops.json',CROPS)
dump('sources.json',SOURCES)
from collections import Counter
print(len(species), Counter(z for s in species for z in s["zones"]))
