# STACK DRIFT

Açık şehirde drift, yıkım ve polis kaçışı: tarayıcıda çalışan 3B araba oyunu (Three.js + React + TypeScript). Masaüstü ve mobilde oynanır.

**Oyna:** https://cayankuzu.github.io/stack-drift/

## Kontroller

| Tuş | İşlev |
|---|---|
| W / ↑ | Gaz |
| S / ↓ | Fren / geri |
| A D / ← → | Direksiyon |
| Space | El freni, drift başlat |
| Shift | Nitro |
| C | Kamera (2.5D, takip, kokpit) |

Drift: Space ile arkayı kaydır, gazı basılı tutarak kaymayı sürdür, direksiyonla açıyı ayarla, gazı kesince araba toparlanır.

## Geliştirme

```bash
npm install
npm run dev      # http://localhost:5178
npm test
npm run build
```

`main` dalına her push GitHub Actions ile GitHub Pages'e yayınlanır.
