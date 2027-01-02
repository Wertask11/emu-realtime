import json,struct,glob,math,os,sys,pickle,numpy as np,pyproj
RAW=os.environ.get('RAW','../raw/')
C=400 # 1区画の大きさ(m)
LNG,LAT=130.39935,33.58765
tf=pyproj.Transformer.from_crs(4979,4978,always_xy=True)
org=np.array(tf.transform(LNG,LAT,0))
s,t=np.sin(np.radians([LNG,LAT]));c,u=np.cos(np.radians([LNG,LAT]))
rot=np.array([[-s,c,0],[u*c,u*s,t],[t*c,t*s,-u]]) # 東・上・南
ZERO=33.2 # 海面のめやす（楕円体高）
def flat(p): # 地球の丸みを伸ばす
    p=p.copy();p[:,1]+=(p[:,0]**2+p[:,2]**2)/2/6371000-ZERO;return p
def ll(x,y):
    x=np.asarray(x,float);q=(np.array(tf.transform(x,np.asarray(y,float),np.zeros_like(x))).T-org)@rot.T;return q[:,[0,2]]
USE=['住宅','共同住宅','店舗等併用共同住宅','店舗等併用住宅','商業施設','業務施設','文教厚生施設','官公庁施設','宿泊施設','運輸倉庫施設','工場','供給処理施設','農林漁業用施設','不明','商業系複合施設','作業所併用住宅']
LU=[('水面',1),('公共空地',2),('ゴルフ',2),('山林',3),('田',4),('畑',4),('平面駐車場',5),('自然地',6),('商業用地',7),('住宅用地',8),('公益',9),('工業',10),('道路',11),('交通施設',12),('その他',13),('農林',4)]
def lu(n):
    for k,v in LU:
        if k in n[:12]:return v
    return 13
