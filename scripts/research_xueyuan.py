"""Small, cached Baidu panorama survey. Credentials and images stay local-only.
Run explicitly; city builds never perform API requests.
"""
import argparse
import datetime
import hashlib
import json
import math
import os
from pathlib import Path
import sys
import tomllib
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'local-only/xueyuan-reference'

def read_key():
    key=os.environ.get('BAIDU_MAPS_API_KEY') or os.environ.get('BAIDU_MAP_API_KEY')
    if key:return key
    config=Path(os.environ.get('CODEX_HOME') or Path.home()/'.codex')/'config.toml'
    data=tomllib.loads(config.read_text(encoding='utf-8-sig'))
    url=data.get('mcp_servers',{}).get('baidu-maps',{}).get('url','')
    key=urllib.parse.parse_qs(urllib.parse.urlsplit(url).query).get('ak',[''])[0]
    if not key:raise RuntimeError('Set BAIDU_MAPS_API_KEY or configure the official baidu-maps MCP first.')
    return key


def bd_to_wgs(lng, lat):
    x, y = lng - .0065, lat - .006
    z = math.hypot(x, y) - .00002 * math.sin(y * math.pi * 3000 / 180)
    angle = math.atan2(y, x) - .000003 * math.cos(x * math.pi * 3000 / 180)
    gx, gy = z * math.cos(angle), z * math.sin(angle)
    def delta(lon, la):
        x, y = lon - 105, la - 35
        a, ee = 6378245., .00669342162296594323
        dy = -100 + 2*x + 3*y + .2*y*y + .1*x*y + .2*math.sqrt(abs(x))
        dy += (20*math.sin(6*x*math.pi)+20*math.sin(2*x*math.pi))*2/3
        dy += (20*math.sin(y*math.pi)+40*math.sin(y/3*math.pi))*2/3
        dy += (160*math.sin(y/12*math.pi)+320*math.sin(y/30*math.pi))*2/3
        dx = 300+x+2*y+.1*x*x+.1*x*y+.1*math.sqrt(abs(x))
        dx += (20*math.sin(6*x*math.pi)+20*math.sin(2*x*math.pi))*2/3
        dx += (20*math.sin(x*math.pi)+40*math.sin(x/3*math.pi))*2/3
        dx += (150*math.sin(x/12*math.pi)+300*math.sin(x/30*math.pi))*2/3
        r = la*math.pi/180; magic = 1-ee*math.sin(r)**2
        return dx*180/(a/math.sqrt(magic)*math.cos(r)*math.pi), dy*180/((a*(1-ee))/(magic*math.sqrt(magic))*math.pi)
    wx, wy = gx, gy
    for _ in range(5):
        dx, dy = delta(wx, wy)
        wx, wy = gx-dx, gy-dy
    return [round(wx, 8), round(wy, 8)]


def local(wgs):
    return [round((wgs[0]-106.273)*89990, 2), round((wgs[1]-36.020)*111320, 2)]


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser()
    parser.add_argument('--fetch', action='store_true')
    args = parser.parse_args()
    route = json.loads((CACHE/'route.json').read_text(encoding='utf-8'))['result']['routes'][0]
    points = []
    for step in route['steps']:
        points.extend([list(map(float, pair.split(','))) for pair in step['path'].split(';')])
    sampled = [points[0]]
    for p in points[1:]:
        q = sampled[-1]
        if math.hypot((p[0]-q[0])*89990, (p[1]-q[1])*111320) > 320:
            sampled.append(p)
    sampled.append(points[-1])
    pois = json.loads((CACHE/'pois.json').read_text(encoding='utf-8'))
    named = ['固原市人民政府', '宁夏固原第一中学', '宁夏师范大学(古雁校区)', '华祺公馆',
             '宁夏师范大学(古雁校区)-逸夫楼', '固原农村商业银行(学院路支行)', '栖岸酒店(固原第一中学店)']
    survey = [{'id':f'route-{i:02}', 'bd09':p} for i,p in enumerate(sampled)]
    selected = []
    for poi in pois:
        if poi['name'] in named and poi['name'] not in [p['name'] for p in selected]:
            selected.append(poi)
            survey.append({'id':f'place-{len(selected):02}', 'name':poi['name'],
                           'bd09':[poi['location']['lng'],poi['location']['lat']]})
    # Two additional views along the western Xueyuan Road segment.
    survey.extend([{'id':'xueyuan-west', 'bd09':[106.2417218279,36.0295936088]},
                   {'id':'xueyuan-central', 'bd09':[106.2459955,36.0253272]}])
    key = read_key() if args.fetch else ''
    old = json.loads((CACHE/'survey.json').read_text(encoding='utf-8')) if (CACHE/'survey.json').exists() else {}
    old = {p['id']:p for p in old.get('samples',[])}
    for item in survey:
        item['wgs84'] = bd_to_wgs(*item['bd09'])
        item['local'] = local(item['wgs84'])
        file = CACHE/(item['id']+'.jpg')
        if file.exists() and old.get(item['id'],{}).get('bd09')==item['bd09']:
            item.update({k:v for k,v in old[item['id']].items() if k in ['sha256','bytes','status','capturedAt']})
        elif args.fetch:
            params = {'ak':key,'location':','.join(map(str,item['bd09'])),'coordtype':'bd09ll',
                      'width':1024,'height':512,'fov':360,'heading':0,'pitch':0}
            try:
                with urllib.request.urlopen('https://api.map.baidu.com/panorama/v2?'+urllib.parse.urlencode(params),timeout=20) as r:
                    body = r.read(8*1024*1024)
                if body.startswith(b'\xff\xd8\xff'):
                    file.write_bytes(body)
                    item.update(status='image',bytes=len(body),sha256=hashlib.sha256(body).hexdigest(),capturedAt=datetime.datetime.now().isoformat())
                else:
                    item.update(status='unavailable',error=json.loads(body))
            except Exception as e:
                item.update(status='request-failed',error=type(e).__name__)
        print(item['id'],item.get('name',''),item.get('status','not-fetched'),item['local'],flush=True)
    out={'date':'2026-12-04','source':'Baidu Maps official panorama/v2 and place API',
         'routeDistance':route['distance'],'crs':'BD09 converted approximately through GCJ02 to WGS84; not survey precision',
         'routeLocal':[local(bd_to_wgs(*p)) for p in points], 'samples':survey,
         'places':[{'id':p['uid'],'name':p['name'],'address':p['address'],'bd09':[p['location']['lng'],p['location']['lat']],
                    'wgs84':bd_to_wgs(p['location']['lng'],p['location']['lat']),
                    'local':local(bd_to_wgs(p['location']['lng'],p['location']['lat']))} for p in selected]}
    (CACHE/'survey.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8')


if __name__=='__main__':
    main()
