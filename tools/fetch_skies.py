"""Downloads the four CC0 skies (Poly Haven) and develops them into the game's panoramas.
python -I tools/fetch_skies.py <raw dir> <out dir>   (the raw 4k .hdr files stay outside the game)"""
import json, sys, pathlib, urllib.request, hashlib, concurrent.futures as cf
SKY = {'sunset': 'belfast_sunset_puresky', 'night': 'kloofendal_overcast_puresky', 'rain': 'kloofendal_overcast_puresky', 'fog': 'overcast_soil_puresky'}
UA = {'User-Agent': 'asset-fetcher'}
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read()
def one(k, n, raw):
    t = raw / f'{n}_4k.hdr'
    if not t.exists():
        d = json.loads(get(f'https://api.polyhaven.com/files/{n}'))['hdri']['4k']['hdr']; b = get(d['url'])
        if hashlib.md5(b).hexdigest() != d['md5']: raise RuntimeError('md5 ' + n)
        t.write_bytes(b)
    return k, t
if __name__ == '__main__':
    raw = pathlib.Path(sys.argv[1]); raw.mkdir(parents=True, exist_ok=True)
    with cf.ThreadPoolExecutor(4) as ex:
        for f in [ex.submit(one, k, n, raw) for k, n in SKY.items()]:
            try: k, t = f.result(); print(k, t.name, round(t.stat().st_size / 1e6, 1), 'MB')
            except Exception as e: print('HATA', repr(e))
