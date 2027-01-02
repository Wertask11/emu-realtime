from pathlib import Path
import json,gzip,struct
from geometry import *
from rpcoords import convert
keys={p.name for f in ['bld','rds'] for p in Path(f).iterdir()}
def read(f):
 return f.read_bytes() if f.exists() else b''
for key in sorted(keys):
 b=read(Path('bld')/key);r=read(Path('rds')/key)
 Path(f'atlas/{key}.bin').write_bytes(gzip.compress(struct.pack('<I',len(b))+b+r,compresslevel=5,mtime=0))
# name, ward, lon, lat
places=[('天神・警固公園',3,130.39935,33.58765),('博多駅前',2,130.41902,33.59014),('香椎駅',1,130.4430,33.6591),('大橋駅',4,130.4264,33.5586),('姪浜駅',5,130.3250,33.5834),('別府駅',6,130.3699,33.5746),('西新駅',7,130.3594,33.5836),('百道浜',7,130.3516,33.5928),('大濠公園',3,130.3789,33.5901),('中洲川端',2,130.4056,33.5947),('六本松',3,130.3778,33.5778),('箱崎駅',1,130.4261,33.6188),('志賀島',1,130.3121,33.6639),('能古島',5,130.302,33.6204),('九大学研都市',5,130.2594,33.5784),('七隈駅',6,130.3618,33.5528),('高宮駅',4,130.4146,33.5674),('福岡空港',2,130.4476,33.5972),('海の中道',1,130.3617,33.6612)]
for p,(x,z) in zip(places,convert(*np.array([p[2:] for p in places]).T)):
 print(p[0],round(x),round(z))
json.dump({'tiles':sorted(keys),'wards':json.load(open('wards.json')),'places':[[p[0],p[1],int(round(x)),int(round(z))] for p,(x,z) in zip(places,convert(*np.array([p[2:] for p in places]).T))]},open('atlas/index.json','w'),ensure_ascii=False,separators=(',',':'))
