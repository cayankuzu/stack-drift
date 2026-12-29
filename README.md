# STACK DRIFT

[![STACK DRIFT](public/og.jpg)](https://cayankuzu.github.io/stack-drift/)

Açık şehirde drift, yıkım ve polis kaçışı: tarayıcıda çalışan, korku tonunda 3B araba oyunu (Three.js + React + TypeScript). Masaüstü ve telefonda, Türkçe ve İngilizce oynanır.

**İndir (Windows ve Android):** [itch.io](https://memode.itch.io/stack-drift) (ücretsiz, bağış açık)

**Tarayıcıda oyna:** https://cayankuzu.github.io/stack-drift/ · [Game Jolt](https://gamejolt.com/games/stack-drift/1128266) (kan seviyesi hafif)

> Yoğun kan ve şiddet içerir. Kan seviyesi ayarlardan kapatılabilir.

| | |
|---|---|
| ![Gün batımında drift](docs/drift.jpg) | ![Neon gecede kalabalığa dalış](docs/rage.jpg) |
| ![Yağmurda polis helikopteri](docs/helicopter.jpg) | ![Garaj ve sürücü seçimi](docs/menu.jpg) |

**In English:** a free open-city drift, destruction and police-chase game that runs in the browser. Pick one of six unhinged drivers, chain near misses and drifts, survive five stars and send your score to a friend as a challenge. Contains intense blood, which can be turned off in settings.

## Oynanış

- **Skor** makas, drift, yıkım, polis ve kontrol noktasından gelir; kombo çarpanı büyütür. Boş durmak puan vermez, polis duran aracı kuşatıp yakalar.
- **Öfke modu**: göstergeyi doldurunca kısa süre hasar almazsın ve puan ikiye katlanır.
- **Güç kutuları**, tamir kitleri, 5 yıldızda helikopter.
- **Görevler ve rütbe**, araç başına motor/zırh/nitro yükseltmesi.
- **Günün Avı**: herkese aynı araç, aynı kural, 90 saniye.
- **Paylaşım**: her turun en iyi 12 saniyesi dikey klip olur; skor kartı ve arkadaşına meydan okuma bağlantısı (`?vs=skor&by=ad`).
- Türkçe ve İngilizce. Kan seviyesi ayarlardan değişir (Vahşet, Kanlı, Hafif, Kansız).

## Kontroller

| Tuş | İşlev |
|---|---|
| W / ↑ | Gaz |
| S / ↓ | Fren / geri |
| A D / ← → | Direksiyon |
| Space | El freni, drift başlat |
| Shift | Nitro |
| C | Kamera (takip, kokpit, kuşbakışı) |
| R | Baştan başla |
| Esc / P | Duraklat, ayarlar |

Oyun kolu: sol çubuk direksiyon, RT gaz, LT fren, A drift, X veya RB nitro, Y kamera, Start duraklat, Back baştan başla.

Telefonda yatay tut: solda kaydırmalı direksiyon, sağda drift, nitro ve fren; gaz otomatiktir.

## Geliştirme

```bash
npm install
npm run dev      # http://localhost:5178
npm test
npm run build
```

### İndirilebilir sürümler

İkisi de aynı oyunu kendi içinde taşır; tarayıcı ve internet gerekmez.

```bash
npm run win      # release/ içine Windows kurulumu ve taşınabilir zip (Electron)
npm run android  # android/ projesini günceller (Capacitor); sonra: cd android && ./gradlew assembleRelease
```

Bina cepheleri, ağaçlar ve bütün araçlar `tools/` içindeki Blender betikleriyle üretilir (`build_traffic.py`, `build_trees.py`, `bake_facades.py`).

`VITE_QA=1` ile alınan derleme, otomatik testler için oyun motorunu `window.__engine` olarak açar; yayın derlemesinde kapalıdır.

`main` dalına her push GitHub Actions ile GitHub Pages'e yayınlanır.
