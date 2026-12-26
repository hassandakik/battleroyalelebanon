"""Save Lebanon's OpenStreetMap roads from the public Overture Maps release.

python3 tools/fetch-roads.py OUTPUT_DIR [RELEASE]   (needs pyarrow, no account)
Only the parts of the release that cover Lebanon are downloaded.
"""
import os,sys,pathlib
import pyarrow as pa,pyarrow.parquet as pq,pyarrow.compute as pc,pyarrow.fs as fs
from concurrent.futures import ThreadPoolExecutor
out=pathlib.Path(sys.argv[1]);release=sys.argv[2] if len(sys.argv)>2 else '2026-12-16.0'
options={k:v for k,v in dict(proxy_options=os.environ.get('HTTPS_PROXY'),tls_ca_file_path=os.environ.get('SSL_CERT_FILE')).items() if v}
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',**options)
west,east,south,north=35.09,36.64,33.04,34.70
root='overturemaps-us-west-2/release/'+release+'/theme=transportation/type=segment'
def scan(path):
    f=pq.ParquetFile(s3.open_input_file(path));m=f.metadata;groups=[]
    for g in range(m.num_row_groups):
        r=m.row_group(g);s={}
        for i in range(r.num_columns):
            c=r.column(i)
            if c.path_in_schema.startswith('bbox.'):s[c.path_in_schema[5:]]=c.statistics
        if s['xmin'].min<=east and s['xmax'].max>=west and s['ymin'].min<=north and s['ymax'].max>=south:groups.append(g)
    if not groups:return None
    t=f.read_row_groups(groups,columns=['id','bbox','geometry','subtype','class','road_flags','sources'])
    b=lambda n:pc.struct_field(t['bbox'],n)
    keep=pc.and_(pc.and_(pc.less_equal(b('xmin'),east),pc.greater_equal(b('xmax'),west)),pc.and_(pc.less_equal(b('ymin'),north),pc.greater_equal(b('ymax'),south)))
    return t.filter(pc.and_(keep,pc.equal(t['subtype'],'road')))
files=[f.path for f in s3.get_file_info(fs.FileSelector(root)) if f.path.endswith('.parquet')]
with ThreadPoolExecutor(8) as pool:parts=[t for t in pool.map(scan,files) if t is not None and len(t)]
table=pa.concat_tables(parts)
pq.write_table(table,out/'lebanon-roads.parquet');print(release,len(table),'road segments')
