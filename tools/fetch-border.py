"""Save Lebanon's outline from the public Overture Maps release.

python3 tools/fetch-border.py OUTPUT_DIR [RELEASE]   (needs pyarrow, no account)
"""
import json,os,pathlib,struct,sys
import pyarrow.compute as pc,pyarrow.fs as fs,pyarrow.parquet as pq
from concurrent.futures import ThreadPoolExecutor
out=pathlib.Path(sys.argv[1]);release=sys.argv[2] if len(sys.argv)>2 else '2026-12-16.0'
options={k:v for k,v in dict(proxy_options=os.environ.get('HTTPS_PROXY'),tls_ca_file_path=os.environ.get('SSL_CERT_FILE')).items() if v}
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',**options)
root='overturemaps-us-west-2/release/'+release+'/theme=divisions/type=division_area'
def scan(path):
    f=pq.ParquetFile(s3.open_input_file(path));rows=[]
    for g in range(f.metadata.num_row_groups):
        t=f.read_row_group(g,columns=['country','subtype'])
        if pc.any(pc.and_(pc.equal(t['country'],'LB'),pc.equal(t['subtype'],'country'))).as_py():
            t=f.read_row_group(g,columns=['country','subtype','class','geometry'])
            rows+=t.filter(pc.and_(pc.equal(t['country'],'LB'),pc.equal(t['subtype'],'country'))).to_pylist()
    return rows
def polygons(w,o=0):
    e='<' if w[o] else '>';kind,n=struct.unpack_from(e+'II',w,o+1);o+=9;found=[]
    if kind!=3:
        for _ in range(n):
            more,o=polygons(w,o);found+=more
        return found,o
    for _ in range(n):
        k=struct.unpack_from(e+'I',w,o)[0];f=struct.unpack_from(e+str(2*k)+'d',w,o+4);o+=4+16*k;found.append(list(zip(f[::2],f[1::2])))
    return [found],o
files=[f.path for f in s3.get_file_info(fs.FileSelector(root)) if f.path.endswith('.parquet')]
with ThreadPoolExecutor(6) as pool:rows=sum(pool.map(scan,files),[])
(out/'lebanon-border.json').write_text(json.dumps([dict(cls=r['class'],polys=polygons(r['geometry'])[0]) for r in rows]))
print(release,[r['class'] for r in rows])
