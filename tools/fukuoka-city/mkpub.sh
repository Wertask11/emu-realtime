set -e
cd "$(dirname "$0")"; rm -rf pub.new; cp -r app/dist pub.new; rm -rf pub.new/d
python3 - <<'P'
import os,base64,json
d='pub.new/p/'
for f in os.listdir(d):
    if f.endswith('.bin'):json.dump({'b':base64.b64encode(open(d+f,'rb').read()).decode()},open(d+f[:-4]+'.json','w'),separators=(',',':'));os.remove(d+f)
p='pub.new/index.html';s=open(p).read();assert '<body data-mode="night">' in s;open(p,'w').write(s.replace('<body data-mode="night">','<body data-mode="night" data-pv="1">',1))
P
rm -rf pub.old; [ -d pub ] && mv pub pub.old; mv pub.new pub; ls pub; du -sh pub; find pub -type f | wc -l
