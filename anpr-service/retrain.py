"""Nightly retraining of the SAAED character model from the plates people confirmed or corrected.

1. Takes every lesson in training/labels.csv (crops saved by the engine's /learn).
2. Keeps a fixed 20 % aside as an exam the model never trains on.
3. Fine-tunes the current model (first time: the public base model) on the rest.
4. Promotes the new model ONLY if it scores higher on the exam than the model in use; otherwise it is thrown away.
5. Writes training/last_retrain.json (shown on the admin Teach page) and restarts the engine when promoted.

Run:  .venv/bin/python retrain.py            (the parking scheduler runs it nightly)
      .venv/bin/python retrain.py --force    (ignore the "enough new lessons" rule)
"""
import csv
import datetime as dt
import hashlib
import json
import os
import shutil
import subprocess
import sys
import urllib.request

import cv2
import numpy as np

BASE = os.path.dirname(os.path.abspath(__file__))
TRAIN = os.path.join(BASE, 'training')
MODELS = os.path.join(BASE, 'models')
ACTIVE = os.path.join(MODELS, 'active')
BASEM = os.path.join(MODELS, 'base')
REPORT = os.path.join(TRAIN, 'last_retrain.json')
MIN_TOTAL = int(os.environ.get('RETRAIN_MIN_TOTAL', 150))   # lessons needed before the first retrain
MIN_NEW = int(os.environ.get('RETRAIN_MIN_NEW', 50))        # new lessons needed since the last retrain
EPOCHS = int(os.environ.get('RETRAIN_EPOCHS', 30))
REL = 'https://github.com/ankandrew/fast-plate-ocr/releases/download/arg-plates/'
RAW = 'https://raw.githubusercontent.com/ankandrew/fast-plate-ocr/master/'


def report(**kw):
    kw['at'] = dt.datetime.now().isoformat(timespec='seconds')
    os.makedirs(TRAIN, exist_ok=True)
    json.dump(kw, open(REPORT, 'w'), indent=1)
    print(json.dumps(kw))


def fetch(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        urllib.request.urlretrieve(url, path + '.part')
        os.replace(path + '.part', path)


def holdout(rel):  # fixed exam set: same plate photo always lands on the same side
    return int(hashlib.md5(rel.encode()).hexdigest(), 16) % 5 == 0


def accuracy(onnx, cfg, rows):
    from fast_plate_ocr import LicensePlateRecognizer
    ocr = LicensePlateRecognizer(onnx_model_path=onnx, plate_config_path=cfg) if onnx else LicensePlateRecognizer('cct-s-v2-global-model')
    ok = 0
    for r in rows:
        img = cv2.imdecode(np.fromfile(os.path.join(TRAIN, r['image_path']), np.uint8), cv2.IMREAD_COLOR)
        pred = ocr.run(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))[0]
        text = (pred.plate if hasattr(pred, 'plate') else str(pred)).replace('_', '')
        ok += text == r['plate_text']
    return round(ok / max(len(rows), 1) * 100, 2)


def main():
    force = '--force' in sys.argv
    # Emirate classifier first (cheap, independent gate), then the character model.
    try:
        import train_emirate
        emi = train_emirate.main(force)
    except Exception as e:  # never block the character retrain
        emi = {'emirate_status': 'failed', 'emirate_message': str(e)[:200]}
    global report
    _report = report
    report = lambda **kw: _report(**{**emi, **kw})
    if emi.get('emirate_status') == 'promoted':
        try:
            subprocess.call(['pkill', '-f', '[u]vicorn server:app'])
        except FileNotFoundError:
            pass
    lab = os.path.join(TRAIN, 'labels.csv')
    rows = [r for r in csv.DictReader(open(lab, encoding='utf-8'))] if os.path.exists(lab) else []
    for r in rows:
        r['image_path'] = r['image_path'].replace('\\', '/')
    rows = [r for r in rows if os.path.exists(os.path.join(TRAIN, r['image_path'])) and r['plate_text']]
    prev = json.load(open(REPORT)) if os.path.exists(REPORT) else {}
    if len(rows) < MIN_TOTAL and not force:
        return report(status='waiting', lessons=len(rows), needed=MIN_TOTAL, message=f'{len(rows)}/{MIN_TOTAL} lessons collected before the first retrain')
    if len(rows) - int(prev.get('lessons_used', 0)) < MIN_NEW and not force and prev.get('status') in ('promoted', 'kept_current'):
        return report(**{**prev, 'status': prev['status'], 'checked': True, 'message': 'not enough new lessons since the last retrain'})

    exam = [r for r in rows if holdout(r['image_path'])]
    learn = [r for r in rows if not holdout(r['image_path'])]
    if len(exam) < 10 or len(learn) < 20:
        return report(status='waiting', lessons=len(rows), message='need at least 10 exam and 20 training lessons')

    # Base model files (public pretrained weights + architecture + alphabet).
    fetch(REL + 'cct_s_v2_global.keras', os.path.join(BASEM, 'model.keras'))
    fetch(RAW + 'models/cct_s_v2.yaml', os.path.join(BASEM, 'model_config.yaml'))
    cfg_src = os.path.join(os.path.expanduser('~'), '.cache', 'fast-plate-ocr', 'cct-s-v2-global-model', 'cct_s_v2_global_plate_config.yaml')
    if not os.path.exists(os.path.join(BASEM, 'plate_config.yaml')):
        shutil.copy(cfg_src, os.path.join(BASEM, 'plate_config.yaml'))
    plate_cfg = os.path.join(BASEM, 'plate_config.yaml')

    run = os.path.join(TRAIN, 'runs', dt.datetime.now().strftime('%Y%m%d-%H%M%S'))
    os.makedirs(run, exist_ok=True)
    for name, part in (('train.csv', learn), ('val.csv', exam)):
        with open(os.path.join(run, name), 'w', encoding='utf-8', newline='') as fh:
            w = csv.writer(fh)
            w.writerow(['image_path', 'plate_text', 'plate_region'])
            for r in part:
                w.writerow([os.path.relpath(os.path.join(TRAIN, r['image_path']), run).replace('\\', '/'), r['plate_text'], 'Unknown'])
    start = os.path.join(ACTIVE, 'model.keras') if os.path.exists(os.path.join(ACTIVE, 'model.keras')) else os.path.join(BASEM, 'model.keras')
    cli = os.path.join(os.path.dirname(sys.executable), 'fast-plate-ocr')
    cmd = [cli, 'train', '--model-config-file', os.path.join(BASEM, 'model_config.yaml'), '--plate-config-file', plate_cfg,
           '--annotations', os.path.join(run, 'train.csv'), '--val-annotations', os.path.join(run, 'val.csv'),
           '--weights-path', start, '--epochs', str(EPOCHS), '--batch-size', '16', '--lr', '0.0003', '--warmup-fraction', '0.1',
           '--region-loss-weight', '0.0', '--plate-loss-weight', '1.0', '--early-stopping-patience', '8', '--output-dir', run]
    log = open(os.path.join(run, 'train.log'), 'w')
    if subprocess.call(cmd, stdout=log, stderr=subprocess.STDOUT, env={**os.environ, 'KERAS_BACKEND': os.environ.get('KERAS_BACKEND', 'tensorflow')}) != 0:
        return report(status='failed', lessons=len(rows), message='training failed, see ' + os.path.join(run, 'train.log'))
    kerases = sorted((os.path.join(dp, f) for dp, _, fs in os.walk(run) for f in fs if f.endswith('.keras')), key=os.path.getmtime)
    if not kerases:
        return report(status='failed', lessons=len(rows), message='no model produced')
    best = kerases[-1]
    if subprocess.call([cli, 'export', '--model', best, '--plate-config-file', plate_cfg, '--format', 'onnx'], stdout=log, stderr=subprocess.STDOUT) != 0:
        return report(status='failed', lessons=len(rows), message='export failed')
    onnx = os.path.splitext(best)[0] + '.onnx'
    if not os.path.exists(onnx):
        cands = [os.path.join(dp, f) for dp, _, fs in os.walk(run) for f in fs if f.endswith('.onnx')]
        onnx = max(cands, key=os.path.getmtime) if cands else ''
    if not onnx:
        return report(status='failed', lessons=len(rows), message='no ONNX produced')

    cur_onnx = os.path.join(ACTIVE, 'model.onnx') if os.path.exists(os.path.join(ACTIVE, 'model.onnx')) else None
    cur_acc = accuracy(cur_onnx, os.path.join(ACTIVE, 'plate_config.yaml') if cur_onnx else None, exam)
    new_acc = accuracy(onnx, plate_cfg, exam)
    version = 'saaed-' + dt.datetime.now().strftime('%Y%m%d-%H%M')
    if new_acc > cur_acc:
        tmp = ACTIVE + '.new'
        shutil.rmtree(tmp, ignore_errors=True)
        os.makedirs(tmp)
        shutil.copy(onnx, os.path.join(tmp, 'model.onnx'))
        shutil.copy(best, os.path.join(tmp, 'model.keras'))
        shutil.copy(plate_cfg, os.path.join(tmp, 'plate_config.yaml'))
        open(os.path.join(tmp, 'VERSION'), 'w').write(version)
        if os.path.exists(ACTIVE):
            shutil.rmtree(ACTIVE + '.prev', ignore_errors=True)
            os.replace(ACTIVE, ACTIVE + '.prev')
        os.replace(tmp, ACTIVE)
        try:
            subprocess.call(['pkill', '-f', '[u]vicorn server:app'])   # keep-alive restarts it with the new model within a minute
        except FileNotFoundError:
            pass
        status = 'promoted'
    else:
        status = 'kept_current'
    shutil.rmtree(os.path.join(run), ignore_errors=True) if status == 'kept_current' else None
    report(status=status, lessons=len(rows), lessons_used=len(rows), exam=len(exam), trained_on=len(learn),
           exam_accuracy_before=cur_acc, exam_accuracy_after=new_acc, version=version if status == 'promoted' else (prev.get('version') or 'base'))


if __name__ == '__main__':
    main()
