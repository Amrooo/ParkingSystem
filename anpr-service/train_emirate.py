"""Train the SAAED emirate classifier from the plates people confirmed (taught) in the system.

Small image model (MobileNetV3-Small, ImageNet start) that looks at the whole plate crop - logo, colours, band, layout -
and says which emirate issued it. Used by the engine only when it is very sure; the text reading of the emirate name wins.
Called by retrain.py; can run alone:  .venv/bin/python train_emirate.py [--force]
"""
import csv
import datetime as dt
import hashlib
import json
import os
import shutil
import sys

import cv2
import numpy as np

BASE = os.path.dirname(os.path.abspath(__file__))
TRAIN = os.path.join(BASE, 'training')
ACTIVE = os.path.join(BASE, 'models', 'active')
H, W = 96, 224
MIN_PER_CLASS = int(os.environ.get('EMIRATE_MIN_PER_CLASS', 8))
SURE = 0.90


def holdout(rel):
    return int(hashlib.md5(rel.encode()).hexdigest(), 16) % 5 == 0


def prep(img):
    img = cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA)
    return cv2.cvtColor(img, cv2.COLOR_BGR2RGB).astype(np.float32)


def load_rows():
    lab = os.path.join(TRAIN, 'labels.csv')
    out = []
    for r in csv.DictReader(open(lab, encoding='utf-8')) if os.path.exists(lab) else []:
        rel = r['image_path'].replace('\\', '/')
        img = cv2.imdecode(np.fromfile(os.path.join(TRAIN, rel), np.uint8), cv2.IMREAD_COLOR)
        if img is not None and r.get('emirate'):
            out.append((rel, r['emirate'], prep(img)))
    return out


def score(predict, X, y):
    if not len(y):
        return 0.0, 0.0, 0.0
    p = predict(X)
    top, conf = p.argmax(1), p.max(1)
    acc = float((top == y).mean())
    sure = conf >= SURE
    cov = float(sure.mean())
    sure_acc = float((top[sure] == y[sure]).mean()) if sure.any() else 0.0
    return round(acc * 100, 1), round(cov * 100, 1), round(sure_acc * 100, 1)


def onnx_predict(path):
    import onnxruntime as ort
    s = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
    name = s.get_inputs()[0].name
    return lambda X: np.concatenate([s.run(None, {name: X[i:i + 64]})[0] for i in range(0, len(X), 64)])


def main(force=False):
    rows = load_rows()
    counts = {}
    for _, e, _ in rows:
        counts[e] = counts.get(e, 0) + 1
    classes = sorted(e for e, n in counts.items() if n >= MIN_PER_CLASS)
    if len(classes) < 2 and not force:
        return {'emirate_status': 'waiting', 'emirate_message': f'needs {MIN_PER_CLASS}+ lessons for at least 2 emirates', 'emirate_counts': counts}
    rows = [r for r in rows if r[1] in classes]
    idx = {c: i for i, c in enumerate(classes)}
    tr = [r for r in rows if not holdout(r[0])]
    ex = [r for r in rows if holdout(r[0])]
    if len(ex) < 5 or len(tr) < 15:
        return {'emirate_status': 'waiting', 'emirate_message': 'not enough lessons for a fair exam', 'emirate_counts': counts}
    Xtr, ytr = np.stack([r[2] for r in tr]), np.array([idx[r[1]] for r in tr])
    Xex, yex = np.stack([r[2] for r in ex]), np.array([idx[r[1]] for r in ex])

    os.environ.setdefault('KERAS_BACKEND', 'tensorflow')
    import keras
    from keras import layers
    keras.utils.set_random_seed(7)
    keras.config.disable_traceback_filtering()
    base = keras.applications.MobileNetV3Small(input_shape=(H, W, 3), include_top=False, weights='imagenet', include_preprocessing=True, minimalistic=False)
    base.trainable = False
    inp = keras.Input((H, W, 3))
    x = layers.RandomTranslation(0.06, 0.06, fill_mode='nearest')(inp)
    x = layers.RandomZoom(0.1, fill_mode='nearest')(x)
    x = layers.RandomContrast(0.3)(x)
    x = layers.RandomBrightness(0.25, value_range=(0, 255))(x)
    x = base(x)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.3)(x)
    out = layers.Dense(len(classes), activation='softmax')(x)
    model = keras.Model(inp, out)
    sw = np.array([len(ytr) / (len(classes) * max(1, (ytr == c).sum())) for c in ytr], np.float32)  # balance rare emirates
    ytr = ytr.astype(np.int32)
    yex = yex.astype(np.int32)
    model.compile(optimizer=keras.optimizers.Adam(1e-3), loss='sparse_categorical_crossentropy', metrics=['accuracy'])
    model.fit(Xtr, ytr, epochs=int(os.environ.get('EMIRATE_EPOCHS_HEAD', 12)), batch_size=16, sample_weight=sw, verbose=2)
    base.trainable = True
    for l in base.layers[:-30]:
        l.trainable = False
    model.compile(optimizer=keras.optimizers.Adam(1e-4), loss='sparse_categorical_crossentropy', metrics=['accuracy'])
    model.fit(Xtr, ytr, epochs=int(os.environ.get('EMIRATE_EPOCHS_TUNE', 10)), batch_size=16, sample_weight=sw, verbose=2)

    # Inference model without augmentation layers (they are no-ops at inference, but keep the graph clean).
    inf_in = keras.Input((H, W, 3))
    y = base(inf_in, training=False)
    y = model.layers[-3](y)
    y = model.layers[-1](y)
    inf = keras.Model(inf_in, y)
    new = score(lambda X: inf.predict(X, verbose=0), Xex, yex)

    import tensorflow as tf
    import tf2onnx
    tmp = os.path.join(TRAIN, 'emirate_new.onnx')
    tf2onnx.convert.from_keras(inf, input_signature=(tf.TensorSpec((None, H, W, 3), tf.float32, name='image'),), opset=13, output_path=tmp)
    check = score(onnx_predict(tmp), Xex, yex)

    cur_path = os.path.join(ACTIVE, 'emirate.onnx')
    cur_classes = json.load(open(os.path.join(ACTIVE, 'emirate_classes.json'))) if os.path.exists(os.path.join(ACTIVE, 'emirate_classes.json')) else None
    cur = (0.0, 0.0, 0.0)
    if os.path.exists(cur_path) and cur_classes:
        m = [i for i, r in enumerate(ex) if r[1] in cur_classes]
        if m:
            cp = onnx_predict(cur_path)
            cmap = {c: i for i, c in enumerate(cur_classes)}
            cur = score(cp, Xex[m], np.array([cmap[ex[i][1]] for i in m]))
    res = {'emirate_classes': classes, 'emirate_counts': counts, 'emirate_exam': len(ex), 'emirate_trained_on': len(tr),
           'emirate_acc_before': cur[0], 'emirate_acc_after': check[0], 'emirate_sure_share': check[1], 'emirate_sure_acc': check[2]}
    # Promote when it beats the current classifier and is reliable when it says it is sure.
    if check[0] > cur[0] and (check[2] >= 95.0 or check[1] == 0):
        os.makedirs(ACTIVE, exist_ok=True)
        shutil.move(tmp, cur_path)
        json.dump(classes, open(os.path.join(ACTIVE, 'emirate_classes.json'), 'w'))
        res['emirate_status'] = 'promoted'
        res['emirate_version'] = 'emirate-' + dt.datetime.now().strftime('%Y%m%d-%H%M')
    else:
        os.remove(tmp)
        res['emirate_status'] = 'kept_current'
    return res


if __name__ == '__main__':
    print(json.dumps(main('--force' in sys.argv)))
