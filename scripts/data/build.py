import json, sys
import os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sources import SOURCES
from zones import ZONES
from soils import SOILS, IRRIGATION, CROPS
OUT=os.path.join(HERE, '..', '..', 'src', 'data', '')
KC={"very_low":0.1,"low":0.25,"medium":0.5,"high":0.8}
IRR={"D":"drip","P":"deep_pipe","M":"micro_catchment","B":"basin","R":"rainfed","S":"subsurface_drip","T":"tidal","F":"furrow"}
TEX={"s":"sandy","l":"loamy","c":"clayey","r":"rocky"}
zone_ids={z["id"] for z in ZONES}
species=[]
for line in open(os.path.join(HERE, 'species.txt'),encoding='utf-8'):
    f=line.rstrip('\n').split('|')
    (id_,sci,fam,fa,en,form,habit,zones,status,H,D,growth,water,minT,heat,salt,wind,tex,ph,depth,shade,irr,crop,conf,de,dfa,ne,nfa)=f
    zs=zones.split(',')
    assert all(z in zone_ids for z in zs),(id_,zs)
    lo,hi=ph.split('-')
    src=["sabeti1994","rechinger","mozaffarian1996","wucols"] if form!="groundcover" else ["rechinger","mozaffarian1996","wucols"]
    if crop: src.append(CROPS[crop]["sources"][0])
    if "hyrcanian" in zs or "zagros" in zs: src.append("sagheb2014")
    species.append(dict(id=id_,scientificName=sci,family=fam,names=dict(fa=fa,en=en),form=form,leafHabit=habit,zones=zs,status=status,
      matureHeightM=float(H),canopyDiameterM=float(D),growthRate=growth,waterNeed=water,cropCoefficient=KC[water],minTempC=int(minT),
      heatTolerance=heat,salinityTolerance=salt,windTolerance=wind,soilTextures=[TEX[c] for c in tex],phRange=[float(lo),float(hi)],
      minSoilDepthCm=int(depth),shadeValue=shade,irrigation=[IRR[c] for c in irr],crop=crop or None,plannerEligible="T" not in irr,
      distribution=dict(en=de,fa=dfa),notes=dict(en=ne,fa=nfa),sources=src,confidence=conf,verified=False))
ids={s["id"] for s in species}
assert len(ids)==len(species)
for s in SOILS:
    for p in s["plants"]: assert p in ids,(s["id"],p)
    for m in s["irrigation"]: assert m in IRRIGATION
for c in CROPS.values(): assert c["species"] in ids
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
