import json, base64, urllib.request, concurrent.futures, time, sys, os

KEY = 'sk-teamo-8a5cb24b29413633c353d27985b1ebfb44895bf69c1ddda8'
HOST = sys.argv[1] if len(sys.argv) > 1 else 'api.teamorouter.com'
BASE = os.path.dirname(os.path.abspath(__file__))
b64 = open(os.path.join(BASE, 'red2x2.b64')).read().strip()
EXCLUDE = ('image', 'imagine', 'upscale')

req = urllib.request.Request(f"https://{HOST}/v1/models", headers={"Authorization": "Bearer " + KEY})
ids = json.loads(urllib.request.urlopen(req, timeout=30).read())['data']
models = sorted(m['id'] for m in ids if not any(k in m['id'].lower() for k in EXCLUDE))


def call(m):
    payload = {"model": m, "max_tokens": 200, "messages": [{"role": "user", "content": [
        {"type": "text", "text": "这张图是什么颜色？只答颜色。"},
        {"type": "image_url", "image_url": {"url": "data:image/png;base64," + b64}}]}]}
    r = urllib.request.Request(f"https://{HOST}/v1/chat/completions", data=json.dumps(payload).encode(),
                               headers={"Content-Type": "application/json", "Authorization": "Bearer " + KEY})
    t0 = time.time()
    try:
        with urllib.request.urlopen(r, timeout=90) as resp:
            http = resp.status
            d = json.loads(resp.read())
    except urllib.error.HTTPError as e:
        http = e.code
        try:
            d = json.loads(e.read())
        except Exception:
            d = {}
    except Exception as e:
        return {"model": m, "http": "ERR", "answer": str(e)[:100], "ms": int((time.time() - t0) * 1000)}
    msg = ''
    if d.get('error'):
        msg = 'ERR ' + str(d['error'].get('message', ''))[:120]
    else:
        ch = (d.get('choices') or [{}])[0]
        c = (ch.get('message') or {}).get('content')
        if isinstance(c, list):
            c = ' '.join(x.get('text', '') for x in c if isinstance(x, dict))
        msg = (c or '').strip().replace('\n', ' ')[:120]
        if not msg:
            rsn = ((ch.get('message') or {}).get('reasoning_content') or '').strip()
            msg = ('(空 content; reasoning=' + rsn[:40] + ')') if rsn else '(空回复)'
    return {"model": m, "http": http, "answer": msg, "ms": int((time.time() - t0) * 1000)}


res = []
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
    for r in ex.map(call, models):
        res.append(r)
        print(f"{str(r['http']):>4} {r['model']:<30} {r['answer'][:70]}", flush=True)

out = os.path.join(BASE, f'vision-{HOST}.json')
json.dump({"host": HOST, "image": "red2x2.png (2x2 纯红 PNG, 73 bytes)", "results": res},
          open(out, 'w'), ensure_ascii=False, indent=1)
print('saved', out)
