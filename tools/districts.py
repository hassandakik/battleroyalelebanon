"""Build with Python 3 and GDAL. Supply a directory with roads.gpkg and Skadi HGT tiles."""
from osgeo import ogr
import math,gzip,struct,json,sys,pathlib
ogr.UseExceptions()
root=pathlib.Path(sys.argv[1])
db=ogr.Open(str(root/'roads.gpkg'))
lines=db.GetLayer()
places=[
 ('Downtown','وسط بيروت',33.896,35.50532,'stone'),
 ('Hamra','الحمرا',33.89565,35.4812,'urban'),
 ('Achrafieh','الأشرفية',33.88896,35.5196,'stone'),
 ('Karantina','الكرنتينا',33.8982,35.5331,'port'),
 ('Dora','الدورة',33.8974,35.5488,'port'),
 ('Bourj Hammoud','برج حمود',33.8919,35.5415,'urban'),
 ('Jounieh','جونية',33.9806,35.6179,'coast'),
 ('Byblos','جبيل',34.121,35.6492,'stone'),
 ('Tripoli','طرابلس',34.4364,35.8382,'stone'),
 ('Sidon','صيدا',33.5619,35.3725,'coast'),
 ('Tyre','صور',33.2709,35.2027,'coast'),
 ('Zahle','زحلة',33.8471,35.9023,'valley'),
 ('Baalbek','بعلبك',34.0057,36.2071,'valley'),
 ('Bekaa · Chtaura','شتورا',33.818,35.8549,'valley'),
 ('Mount Lebanon · Bsharri','بشرّي',34.2507,36.0107,'ridge'),
 ('Faraya','فاريا',34.0094,35.8212,'ridge'),
 ('Beirut airport approach','طريق المطار',33.834,35.48454,'port')]
tiles={}
def elevation(lat,lon):
    key='N%dE%03d'%(lat,lon)
    if key not in tiles:tiles[key]=gzip.open(root/(key+'.hgt.gz')).read()
    row=round((1-lat%1)*3600)
    col=round(lon%1*3600)
    v=struct.unpack_from('>h',tiles[key],2*(3601*row+col))[0]
    if v<0 and lon<35.6 and v>-5000:v=0
    assert -20<=v<=3200,(lat,lon,v)
    return v
classes='motorway trunk primary secondary tertiary residential unclassified living_street pedestrian'.split()
data=[]
max_error=0
for name,ar,lat,lon,style in places:
    lines.SetSpatialFilterRect(lon-.0036,lat-.003,lon+.0036,lat+.003)
    mx=111320*math.cos(math.radians(lat))
    mz=110920
    heights=[elevation(lat-z/mz,lon+x/mx) for z in range(-288,289,32) for x in range(-288,289,32)]
    ways=[]
    for f in lines:
        tags=f['other_tags'] or ''
        grade=1 if '"bridge"=>"yes"' in tags else -1 if '"tunnel"=>"yes"' in tags else 0
        pts=f.GetGeometryRef().GetPoints()
        way=[]
        for (u,v),(a,b) in zip(pts,pts[1:]):
            x,z=(u-lon)*mx,(lat-v)*mz
            xx,zz=(a-lon)*mx,(lat-b)*mz
            for px,pz in ((x,z),(xx,zz)):
                max_error=max(max_error,math.hypot(round(px*10)/10-px,round(pz*10)/10-pz))
            if min(x,xx)>288 or max(x,xx)<-288 or min(z,zz)>288 or max(z,zz)<-288:
                if way:ways.append(way)
                way=[]
                continue
            if not way:way=[int(f['osm_id']),classes.index(f['highway'].split('_link')[0]),grade,round(x*10),round(z*10)]
            if way[-2:]!=[round(xx*10),round(zz*10)]:way.extend([round(xx*10),round(zz*10)])
        if way:ways.append(way)
    ways=[w for w in ways if len(w)>=7]
    print(name,len(ways),min(heights),max(heights),sum(w[1]<2 for w in ways))
    data.append(dict(name=name,ar=ar,lat=lat,lon=lon,style=style,heights=heights,ways=ways))
assert max_error<.1
print("Maximum projection rounding error in metres",max_error)
refs=[(34.30128,36.11513),(33.9,35.4)]
atlas=dict(places=data,checks=[[a,b,elevation(a,b)] for a,b in refs])
print(atlas['checks'])
pathlib.Path('src/lebanon.json').write_text(json.dumps(atlas,ensure_ascii=False,separators=(',',':'))+'\n')
