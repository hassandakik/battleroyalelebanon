"""Build public/south.bin, the connected map of South Lebanon.

python3 tools/region.py INPUT_DIR   (needs pyarrow, pillow, lebanon-roads.parquet,
                                     lebanon-border.json and N33E035.hgt.gz)
Gzip of: u32 header length, JSON header, then unsigned varints.
Heights are whole metres, zigzag error against left+up-diagonal, row by row.
Mask runs alternate outside/inside per 96 m cell. Roads: class, points, then
zigzag metre deltas, the first point of a way relative to the last way's start.
"""
import gzip,json,math,pathlib,struct,sys
import pyarrow.parquet as pq
from PIL import Image,ImageDraw,ImageFilter
root=pathlib.Path(sys.argv[1])
north,west,cell,nx,nz,ref=33.61,35.085,96,625,610,33.35
mx,mz=111320*math.cos(math.radians(ref)),110920
classes='motorway trunk primary secondary tertiary residential unclassified living_street pedestrian'.split()
def flat(lon,lat):return (lon-west)*mx,(north-lat)*mz
hgt=gzip.open(root/'N33E035.hgt.gz').read()
def elevation(x,z):
    lat,lon=north-z/mz,west+x/mx
    if lon<35:lon=35
    v=struct.unpack_from('>h',hgt,2*(3601*round((1-lat%1)*3600)+round(lon%1*3600)))[0]
    return 0 if v<0 else v
mask=Image.new('1',(nx,nz))
for entry in json.load(open(root/'lebanon-border.json')):
    if entry['cls']!='land':continue
    for rings in entry['polys']:
        ImageDraw.Draw(mask).polygon([(x/cell,z/cell) for x,z in (flat(*p) for p in rings[0])],fill=1)
inside=mask.load();wide=mask.convert('L').filter(ImageFilter.MaxFilter(13)).load()
out=bytearray()
def put(n):
    while n>127:out.append(n&127|128);n>>=7
    out.append(n)
def signed(n):put(2*n if n>=0 else -2*n-1)
grid=[]
for j in range(nz):
    for i in range(nx):
        a=grid[-1] if i else 0;b=grid[-nx] if j else 0;c=grid[-nx-1] if i and j else 0
        guess=a+b-c if i and j else a or b
        # Terrain more than 600 m outside Lebanon is never seen.
        if not wide[i,j]:guess=max(0,min(3000,guess));grid.append(a if i else 0);signed(grid[-1]-(a+b-c if i and j else a or b));continue
        # Average the neighbourhood of each sample to remove rooftop returns.
        h=round(sum(elevation(i*cell+u*32,j*cell+v*32) for u in(-1,0,1) for v in(-1,0,1))/9)
        if elevation(i*cell,j*cell)==0:h=0
        grid.append(h);signed(h-(a+b-c if i and j else a or b))
split=[len(out)]
run=0;value=0
for j in range(nz):
    for i in range(nx):
        v=1 if inside[i,j] else 0
        if v!=value:put(run);run=0;value=v
        run+=1
put(run)
split.append(len(out))
def land(x,z):
    i,j=int(x//cell),int(z//cell)
    return 0<=i<nx and 0<=j<nz and inside[i,j]
def simplify(p,limit):
    keep={0,len(p)-1};stack=[(0,len(p)-1)]
    while stack:
        a,b=stack.pop();(x,z),(u,v)=p[a],p[b];n=math.hypot(u-x,v-z) or 1e-9;far=(limit,0)
        for k in range(a+1,b):
            if math.hypot(u-x,v-z)<1:d=math.hypot(p[k][0]-x,p[k][1]-z)
            else:d=abs((p[k][0]-x)*(v-z)-(p[k][1]-z)*(u-x))/n
            far=max(far,(d,k))
        if far[1]:keep.add(far[1]);stack+=[(a,far[1]),(far[1],b)]
    return [p[k] for k in sorted(keep)]
ways=[]
for r in pq.read_table(root/'lebanon-roads.parquet',columns=['class','bbox','geometry','road_flags']).to_pylist():
    b=r['bbox']
    if r['class'] not in classes or b['ymin']>north or b['xmin']>35.75:continue
    if any('is_tunnel' in f['values'] and (f['between'] or (0,1))[1]-(f['between'] or (0,1))[0]>.5 for f in r['road_flags'] or []):continue
    w=r['geometry'];o='<' if w[0] else '>';n=struct.unpack_from(o+'I',w,5)[0];f=struct.unpack_from(o+str(2*n)+'d',w,9)
    kind=classes.index(r['class']);part=[]
    for p in [flat(*q) for q in zip(f[::2],f[1::2])]+[None]:
        if p and land(*p):part.append(p);continue
        if len(part)>1:
            q=[(round(x),round(z)) for x,z in simplify(part,1.6 if kind<5 else 2.6)]
            q=[p for k,p in enumerate(q) if not k or p!=q[k-1]]
            if len(q)>1:ways.append((kind,q))
        part=[]
ways.sort(key=lambda w:(w[1][0][1]//1024,w[1][0][0]//1024,w[0]))
x=z=0
for kind,p in ways:
    put(kind);put(len(p));signed(p[0][0]-x);signed(p[0][1]-z);x,z=p[0]
    for a,b in zip(p,p[1:]):signed(b[0]-a[0]);signed(b[1]-a[1])
places=json.loads(pathlib.Path('src/lebanon.json').read_text())['places']
towns=[]
for i in [9,10,*range(17,27)]:
    x,z=flat(places[i]['lon'],places[i]['lat']);towns.append([i,round(x,1),round(z,1)])
head=json.dumps(dict(version=1,north=north,west=west,cell=cell,nx=nx,nz=nz,mx=mx,mz=mz,ways=len(ways),towns=towns,
    credit='© OpenStreetMap contributors via Overture Maps, ODbL. Terrain via Mapzen and USGS.'),ensure_ascii=False,separators=(',',':')).encode()
data=gzip.compress(struct.pack('<I',len(head))+head+bytes(out),9,mtime=0)
pathlib.Path('public/south.bin').write_bytes(data)
print(len(ways),'ways',sum(len(p) for _,p in ways),'points',split,len(out),'raw',len(data),'gzip',max(grid),'m')
