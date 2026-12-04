"""Reproduce the bounded north-gate reference survey; credentials/images stay local.
Without --fetch this only checks the existing cache. Never called by asset builds.
"""
import argparse
import datetime
import hashlib
import json
from pathlib import Path
import urllib.parse
import urllib.request
from research_xueyuan import read_key

ROOT = Path(__file__).resolve().parents[1]

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--fetch', action='store_true')
    args = parser.parse_args()
    evidence = json.loads((ROOT/'data/landmarks/no1-high-evidence.json').read_text(encoding='utf8'))
    out = ROOT/'local-only/school-reference'
    out.mkdir(parents=True, exist_ok=True)
    key = read_key() if args.fetch else None
    records = []
    for sample in evidence['samples']:
        item = dict(sample)
        file = out/(sample['id']+'.jpg')
        if args.fetch and not file.exists():
            q = dict(ak=key, location=','.join(map(str, sample['bd09'])), coordtype='bd09ll',
                     width=sample['width'], height=sample['height'], heading=sample['heading'],
                     pitch=0, fov=sample['fov'])
            try:
                with urllib.request.urlopen(evidence['endpoint']+'?'+urllib.parse.urlencode(q), timeout=20) as response:
                    body = response.read(4000000)
                if body.startswith(b'\xff\xd8'):
                    file.write_bytes(body)
                else:
                    item['status'] = 'unavailable'
                    item['response'] = json.loads(body)
            except Exception as error:
                # Do not log exception URLs, which can contain the access key.
                item.update(status='request-failed', error=type(error).__name__)
        if file.exists():
            digest = hashlib.sha256(file.read_bytes()).hexdigest()
            item.update(status='cached', currentSha256=digest, matchesReviewedReference=digest==sample['sha256'])
        elif not args.fetch:
            item['status'] = 'not-cached'
        print(item['id'], item['status'], flush=True)
        records.append(item)
    (out/'cache-check.json').write_text(json.dumps({'checkedAt':datetime.datetime.now().isoformat(),
        'samples':records}, ensure_ascii=False, indent=2), encoding='utf8')

if __name__ == '__main__':
    main()
