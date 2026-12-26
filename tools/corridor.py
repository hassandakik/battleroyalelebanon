"""Sample the gap between the two existing city patches, using the same inputs."""
import pathlib,math,json,sys
exec(pathlib.Path('tools/districts.py').read_text().split('data=[]')[0])
lat,lon=33.896,35.50532
mx=111320*math.cos(math.radians(lat))
ox,oz=-30,-6
width=-(35.4812-lon)*mx-6+ox
dz=(lat-33.89565)*110920-30-oz
span=width-512
lines.SetSpatialFilterRect(35.48,33.893,35.506,33.899)
ways=[]
for f in lines:
    tags=f['other_tags'] or ''
    if '"tunnel"=>"yes"' in tags:continue
    line=[]
    for x,y in f.GetGeometryRef().GetPoints():
        u,v=round(((x-lon)*mx-ox)*10),round(((lat-y)*110920-oz)*10)
        line.extend([u,v])
    if max(line[::2])<-10*(width-256) or min(line[::2])>-2560 or max(line[1::2])<-2560 or min(line[1::2])>2750:continue
    ways.append([int(f['osm_id']),classes.index(f['highway'].split('_link')[0]),0,*line])
heights=[elevation(lat-(oz+j*32+i/52*dz)/110920,lon+(ox-256-i/52*span)/mx) for j in range(-8,9) for i in range(53)]
print(len(ways),width,dz,min(heights),max(heights))
pathlib.Path('src/corridor.json').write_text(json.dumps(dict(width=width,dz=dz,ways=ways,heights=heights),separators=(',',':'))+'\n')
