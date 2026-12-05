"""Prepare a reproducible, bounded corridor from cached Overture footprints.
No network or credential access. Run with 64-bit Python and the local GIS runtime.
"""
import collections
import hashlib
import json
import math
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'local-only/gis-runtime64'))
from shapely.geometry import shape, Polygon, LineString, Point
from shapely.ops import unary_union


def read(p):
    return json.loads(p.read_text(encoding='utf-8'))


def local(pair):
    return [(pair[0]-106.273)*89990,(pair[1]-36.020)*111320]


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    cache=ROOT/'local-only/xueyuan-reference'
    survey=read(cache/'survey.json')
    source=cache/'overture-buildings.geojson'
    raw=read(source)
    state=read(source.with_suffix('.geojson.state'))
    city=read(ROOT/'public/city/city.json')
    route=LineString(survey['routeLocal'])
    xueyuan=[r for r in city['roads'] if r['name']=='学院路']
    axes=[route]+[LineString(r['points']) for r in xueyuan]
    campus={'gym_gov':Point(-3115.77,-422.34).buffer(155),
            'normal_univ':Point(-2639.51,193.27).buffer(280),
            'no1_high':Point(-516.91,1863.51).buffer(250)}
    roi=unary_union([a.buffer(170) for a in axes]+list(campus.values()))
    roads=[{'id':r['id'],'width':10.5 if r['name']=='北京路' else 7.0,
            'basis':'estimated from panorama lane count; not surveyed'}
           for r in city['roads'] if r['name'] in ['北京路','学院路'] or
             (r['name']=='高平街' and LineString(r['points']).intersects(roi))]
    widths={r['id']:r['width'] for r in roads}
    # Apply the same clear-road envelope to rendered and collidable footprints.
    road_mask=unary_union([LineString(r['points']).buffer(widths.get(r['id'],r['width'])/2+1.5)
                          for r in city['roads']])
    excluded=[]
    for b in city['buildings']:
        p=Polygon(b['rings'][0],b['rings'][1:])
        if p.is_valid and p.intersects(roi): excluded.append(b['id'])
    buildings=[]
    for f in raw['features']:
        if f['geometry']['type']!='Polygon':continue
        rings=[[local(p) for p in ring] for ring in f['geometry']['coordinates']]
        p=Polygon(rings[0],rings[1:])
        if not p.is_valid:p=p.buffer(0)
        if p.is_empty or not p.intersects(roi) or p.area<22:continue
        # Remove overlap with the source carriageway, without relocating buildings.
        clipped=p.difference(road_mask)
        polys=list(clipped.geoms) if clipped.geom_type=='MultiPolygon' else [clipped]
        for part,poly in enumerate(polys):
            if poly.geom_type!='Polygon' or poly.area<22:continue
            center=poly.centroid
            zone=next((name for name,boundary in campus.items() if boundary.contains(center)),None)
            minx,minz,maxx,maxz=poly.bounds
            if zone=='no1_high':floors=4;profile='school'
            elif zone=='normal_univ':floors=5;profile='campus'
            elif zone=='gym_gov':floors=6;profile='civic'
            elif poly.area<140:floors=2;profile='commercial'
            else:floors=6;profile='residential'
            # Explicit source evidence is retained; no source provides a measured height.
            buildings.append({'id':'overture:'+f['id']+f':{part}',
              'rings':[[[round(x,2),round(z,2)] for x,z in poly.exterior.coords]]+
                      [[[round(x,2),round(z,2)] for x,z in interior.coords] for interior in poly.interiors],
              'height':round(floors*(3.7 if profile in ['school','campus','civic'] else 3.1),2),
              'floors':floors,'profile':profile,'zone':zone,'name':'',
              'heightBasis':'estimated; regional typology guided by street panoramas, individual floor counts unverified',
              'footprintBasis':'reported Overture polygon; road overlap clipped, not field surveyed',
              'roadClipArea':round(p.area-poly.area,2),'sourceId':f['id'],
              'sources':f['properties'].get('sources',[])})
    # Assign only named objects with map-supported positions; no names on arbitrary infill.
    assignments=[]
    for poi in survey['places']:
        point=Point(poi['local'])
        candidates=[b for b in buildings if Polygon(b['rings'][0],b['rings'][1:]).distance(point)<110]
        if not candidates:
            assignments.append({'name':poi['name'],'status':'no-footprint-near-poi'});continue
        b=min(candidates,key=lambda b:Polygon(b['rings'][0],b['rings'][1:]).distance(point))
        if b['name']:
            assignments.append({'name':poi['name'],'status':'shared-footprint','buildingId':b['id']});continue
        b['name']=poi['name'];b['poiId']=poi['id']
        if poi['name']=='固原市人民政府':b.update(profile='government',floors=6,height=24)
        if poi['name'].startswith('栖岸酒店'):b.update(profile='commercial',floors=4,height=14)
        if poi['name']=='固原农村商业银行(学院路支行)':b.update(profile='tower',floors=16,height=49.6)
        assignments.append({'name':poi['name'],'status':'nearest-footprint-estimate','buildingId':b['id'],
                            'distance':round(Polygon(b['rings'][0],b['rings'][1:]).distance(point),2)})
    # The street panorama shows several towers near Xueyuan Road; only the POI-associated
    # tower gets a specific count estimate. Other buildings keep explicit unknown heights.
    samples=[{k:p[k] for k in ['id','local','wgs84','status','sha256','bytes'] if k in p} for p in survey['samples']]
    result={'schemaVersion':1,'id':'xueyuan-corridor','name':'学院路—市政府—固原一中',
       'createdAt':'2026-12-04','coordinateRevision':'guyuan-2026-09-12-v1',
       'scope':'Xueyuan Road and the Beijing Road corridor from municipal government to Guyuan No.1 High School; 170m street buffer plus campus envelopes',
       'originWGS84':[106.273,36.020],'factors':[89990,111320],
       'source':{'provider':'Overture Maps','release':state['last_release'],
                 'sha256':hashlib.sha256(source.read_bytes()).hexdigest(),
                 'bboxWGS84':[106.228,36.011,106.274,36.046],
                 'url':'https://docs.overturemaps.org/getting-data/overturemaps-py/',
                 'footprintSourceCounts':dict(collections.Counter(s.get('dataset') for b in buildings for s in b['sources']))},
       'limitations':['Street panorama capture dates unknown; visible construction may be historical.',
          'No surveyed building heights; all heights estimated, not measured.',
          'POI-to-footprint associations approximate; campus interior and unseen elevations incomplete.',
          'Panorama originals stay local-only, not used as distributed textures.'],
       'roadWidths':roads,'route':survey['routeLocal'],
       'detailReferences':[{'id':name,'sha256':hashlib.sha256((cache/(name+'.jpg')).read_bytes()).hexdigest(),
                            'note':'Official panorama/v2, fov=90; inspection only, not distributed as a texture'}
                           for name in ['gov-front','hotel-front','school-north','school-north-east'] if (cache/(name+'.jpg')).exists()],
       'observations':[
          {'object':'government','basis':'estimated','references':['place-07','gov-front','route-00'],
           'observed':'Tall pale vertical piers, dark recessed glazing, entry canopy, paved forecourt.',
           'unknown':'Unseen elevations, surveyed dimensions, present-day changes; six model storeys are an approximation.'},
          {'object':'school','basis':'estimated','references':['route-11','school-north'],
           'observed':'Pale multi-storey campus blocks and dark window bands near the north street.',
           'unknown':'Campus interiors, exact building identities and heights, full gate geometry.'},
          {'object':'street-frontages','basis':'estimated','references':['route-06','route-07','route-08','place-06'],
           'observed':'Multi-storey housing, low commercial frontages, taller towers at some junctions.',
           'unknown':'Per-building use, individual floor counts and present signage.'}],
       'baseBuildingIds':excluded,'buildings':buildings,'poiAssignments':assignments,'referenceSamples':samples}
    output=ROOT/'data/landmarks/xueyuan-corridor.json'
    output.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    print(json.dumps({'buildings':len(buildings),'excluded':len(excluded),'profiles':dict(collections.Counter(b['profile'] for b in buildings)),
                      'assignments':assignments},ensure_ascii=False,indent=2))


if __name__=='__main__':main()
