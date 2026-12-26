"""Append the South Lebanon towns to src/lebanon.json. The first 17 stay as they are.

python3 tools/south.py INPUT_DIR   (needs pyarrow, lebanon-roads.parquet and N33E035.hgt.gz)
"""
import gzip,json,math,pathlib,struct,sys
import pyarrow.parquet as pq
root=pathlib.Path(sys.argv[1])
# Town positions and names from Overture divisions, before snapping to the streets.
towns=[
 ('Nabatieh','النبطية',33.3812,35.48253,'stone'),
 ('Jezzine','جزين',33.54393,35.58439,'ridge'),
 ('Marjayoun','مرجعيون',33.35925,35.59021,'valley'),
 ('Khiam','الخيام',33.32722,35.60897,'valley'),
 ('Bint Jbeil','بنت جبيل',33.12119,35.42888,'stone'),
 ('Tibnine','تبنين',33.19326,35.4118,'stone'),
 ('Naqoura','الناقورة',33.11827,35.12982,'coast'),
 ('Hasbaya','حاصبيا',33.39647,35.68117,'ridge'),
 ('Qana','قانا',33.20895,35.29846,'stone'),
 ('Sarafand','الصرفند',33.44922,35.29769,'coast')]
classes='motorway trunk primary secondary tertiary residential unclassified living_street pedestrian'.split()
hgt=gzip.open(root/'N33E035.hgt.gz').read()
def elevation(lat,lon):
    v=struct.unpack_from('>h',hgt,2*(3601*round((1-lat%1)*3600)+round(lon%1*3600)))[0]
    if -5000<v<0 and lon<35.6:v=0
    assert -20<=v<=3200,(lat,lon,v)
    return v
def points(wkb):
    order='<' if wkb[0] else '>'
    assert struct.unpack_from(order+'I',wkb,1)[0]==2
    n=struct.unpack_from(order+'I',wkb,5)[0]
    flat=struct.unpack_from(order+str(2*n)+'d',wkb,9)
    return list(zip(flat[::2],flat[1::2]))
def grade(flags):
    for f in flags or []:
        a,b=f['between'] or (0,1)
        if b-a>.5:
            if 'is_bridge' in f['values']:return 1
            if 'is_tunnel' in f['values']:return -1
    return 0
roads=[]
for r in pq.read_table(root/'lebanon-roads.parquet').to_pylist():
    if r['class'] not in classes or r['bbox']['ymin']>33.6:continue
    source=next(s for s in r['sources'] if s['dataset']=='OpenStreetMap')
    roads.append((int(source['record_id'][1:].split('@')[0]),classes.index(r['class']),grade(r['road_flags']),points(r['geometry']),r['bbox']))
def near(lat,lon,dlat,dlon):
    return [r for r in roads if r[4]['xmin']<=lon+dlon and r[4]['xmax']>=lon-dlon and r[4]['ymin']<=lat+dlat and r[4]['ymax']>=lat-dlat]
def snap(lat,lon):
    """Densest streets within 1.2 km, preferring the recorded position."""
    mx,mz=111320*math.cos(math.radians(lat)),110920
    mids=[]
    for _,_,_,pts,_ in near(lat,lon,.015,.018):
        for (u,v),(a,b) in zip(pts,pts[1:]):
            mids.append((((u+a)/2-lon)*mx,(lat-(v+b)/2)*mz,math.hypot((a-u)*mx,(b-v)*mz)))
    best=(-1,0,0)
    for x in range(-1200,1201,100):
        for z in range(-1200,1201,100):
            d=math.hypot(x,z)
            if d>1200:continue
            total=sum(n for u,v,n in mids if abs(u-x)<230 and abs(v-z)<230)
            best=max(best,(total*(1-.3*d/1200),x,z))
    return round(lat-best[2]/mz,5),round(lon+best[1]/mx,5)
def patch(lat,lon):
    mx,mz=111320*math.cos(math.radians(lat)),110920
    ways=[]
    for way_id,kind,level,pts,_ in near(lat,lon,.003,.0036):
        way=[]
        for (u,v),(a,b) in zip(pts,pts[1:]):
            x,z,xx,zz=(u-lon)*mx,(lat-v)*mz,(a-lon)*mx,(lat-b)*mz
            if min(x,xx)>288 or max(x,xx)<-288 or min(z,zz)>288 or max(z,zz)<-288:
                if way:ways.append(way)
                way=[];continue
            if not way:way=[way_id,kind,level,round(x*10),round(z*10)]
            if way[-2:]!=[round(xx*10),round(zz*10)]:way.extend([round(xx*10),round(zz*10)])
        if way:ways.append(way)
    heights=[elevation(lat-z/mz,lon+x/mx) for z in range(-288,289,32) for x in range(-288,289,32)]
    return heights,sorted(w for w in ways if len(w)>=7)
path=pathlib.Path('src/lebanon.json');atlas=json.loads(path.read_text())
base=atlas['places'][:17]
# Rebuild Sidon from this source and compare it with the original extract.
sidon=base[9];heights,ways=patch(sidon['lat'],sidon['lon'])
old={(w[i],w[i+1]) for w in sidon['ways'] for i in range(3,len(w),2)}
new={(w[i],w[i+1]) for w in ways for i in range(3,len(w),2)}
shared=len({p for p in old if any((p[0]+i,p[1]+j) in new for i in(-1,0,1) for j in(-1,0,1))})/len(old)
print('Sidon check: heights equal',heights==sidon['heights'],'road nodes shared %.1f%%'%(100*shared))
assert heights==sidon['heights'] and shared>.9
for name,ar,lat,lon,style in towns:
    at=snap(lat,lon);heights,ways=patch(*at)
    print(name,at,len(ways),'ways',min(heights),max(heights),'m')
    base.append(dict(name=name,ar=ar,lat=at[0],lon=at[1],style=style,heights=heights,ways=ways))
atlas['places']=base
path.write_text(json.dumps(atlas,ensure_ascii=False,separators=(',',':'))+'\n')
