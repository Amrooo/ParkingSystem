"""Measure the engine against the labelled test set. Prints per-field and full-plate accuracy."""
import csv
import json
import sys
import time

from engine import Engine, load

LAB = next((a for a in sys.argv[1:] if a.endswith('.csv')), 'dataset/labels.csv')
rows = list(csv.DictReader(open(LAB, encoding='utf-8')))
eng = Engine()
fields = ['number', 'code', 'emirate', 'country', 'category']
ok = {f: 0 for f in fields}
full = 0
out = []
t0 = time.time()
for r in rows:
    p = eng.read(load(('dataset/' if r['file'].startswith('real/') else 'dataset/raw/') + r['file']))
    got = p.as_dict() if p else {f: '' for f in fields}
    hit = {f: r[f] == '*' or (got.get(f) or '') == (r[f] or '') for f in fields}
    if r['country'] != 'UAE':
        hit['emirate'] = True
    for f in fields:
        ok[f] += hit[f]
    full += all(hit.values())
    out.append({'file': r['file'], 'expect': {f: r[f] for f in fields}, 'got': {f: got.get(f) for f in fields}, 'raw': got.get('text'), 'words': got.get('words'), 'ok': all(hit.values())})
n = len(rows)
print(json.dumps([o for o in out if not o['ok']], ensure_ascii=False, indent=1) if '-v' in sys.argv else '')
print(f'images: {n}  time/img: {(time.time() - t0) / max(n, 1):.2f}s')
for f in fields:
    print(f'{f:9s} {ok[f] / n * 100:6.2f}%  ({ok[f]}/{n})')
print(f'FULL PLATE {full / n * 100:6.2f}%  ({full}/{n})')
json.dump(out, open('dataset/last_eval.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
