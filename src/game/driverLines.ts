// Text-only grotesque horror driver caption pools (NO voice audio!).
// Each of the 6 selectable pixel horror drivers has 32 distinct, personality-matched Turkish lines
// across all gameplay states (192 unique lines total) with anti-repeat memory.
import type { DriverId } from './drivers';

export type DriverLineCategory =
  | 'start'
  | 'cruising'
  | 'kill'
  | 'multi_kill'
  | 'building_smash'
  | 'ramp_jump'
  | 'police_chase'
  | 'police_kill'
  | 'heavy_damage'
  | 'low_hp'
  | 'drift'
  | 'nitro'
  | 'heal';

type LineBank = Record<DriverLineCategory, readonly string[]>;

export const DRIVER_LINE_BANKS: Record<DriverId, LineBank> = {
  butcher: {
    start: [
      'ÖNLÜĞÜMÜ TAKTIM... SOKAKLAR KIRMIZIYA BOYANACAK!',
      'SATIR YERİNE TAMPON! ET PAZARI AÇILDI!',
      'MOTOR ISINDI... BU GECE KİMSE KURTULAMAZ!',
    ],
    cruising: [
      'KALDIRIMLAR DOLU... İŞTAHIM KABARIYOR.',
      'TAZE ET KOKUSU ALIYORUM...',
      'KİMSE KAÇAMAZ, ASFALT BENİM TEZGAHIM.',
      'LASTİKLER KAN İSTİYOR...',
    ],
    kill: [
      'TAM İSABET! TAMPONDA İZİ KALDI!',
      'KEMİK SESİ MÜZİK GİBİ!',
      'BİR PARÇA DAHA ASFALTA YAPIŞTI!',
    ],
    multi_kill: [
      'KATLİAM! KIYMA MAKİNESİ GİBİ GEÇTİM!',
      'TOPLU KESİM! ASFALT KANA DOYDU!',
      'ÜST ÜSTE EZİLDİLER! MUHTEŞEM!',
    ],
    building_smash: [
      'BETONU BİLE PARÇALARIM! TAŞ ÜSTÜNDE TAŞ KALMASIN!',
      'DUVARLAR ÇÖKSÜN, HERKES ENKAZ ALTINDA KALSIN!',
      'BİNANIN İÇİNDEN GEÇTİM! HAHAHA!',
    ],
    ramp_jump: [
      'HAVADAN ÜSTLERİNE İNECEĞİM!',
      'UÇAN KASAP GELİYOR! KAÇIN!',
    ],
    police_chase: [
      'SİRENLER ÇALIYOR... KASAP DÜKKANINA HOŞ GELDİNİZ!',
      'POLİSLER DE SIRAYA GİRSİN!',
    ],
    police_kill: [
      'POLİS ARACI HURDAYA ÇIKTI! SIRADAKİ!',
      'SİRENİ SUSTURDUM! PARÇALARI UÇTU!',
    ],
    heavy_damage: [
      'KAPORTA EZİLDİ AMA DURMAM!',
      'SADECE BİR ÇİZİK... KAN DÖKMEYE DEVAM!',
    ],
    low_hp: [
      'MOTOR DUMAN ATIYOR! TAMİR BULMALIYIM!',
      'ARABA DAĞILIYOR... AMA ÖLMEM!',
    ],
    drift: [
      'KANLI LASTİK İZİ BIRAKTIM!',
      'YANLAYARAK BİÇTİM GEÇTİM!',
    ],
    nitro: [
      'NİTRO! CEHENNEME SON SÜRAT!',
      'HIZLANDIKÇA PARÇALANMALARI DAHA GÜZEL!',
    ],
    heal: [
      'TAMPON YENİLENDİ! KESİM DEVAM EDİYOR!',
      'OH BE... DAHA ÇOK CAN ALACAĞIM!',
    ],
  },

  rotskull: {
    start: [
      'MEZARDAN ÇIKTIM... ŞEHİR DE BENİMLE ÇÜRÜYECEK!',
      'KEMİKLERİM TİTRİYOR... SÜRÜŞ BAŞLASIN!',
      'ÖLÜM KONVOYU HAREKETE GEÇTİ!',
    ],
    cruising: [
      'BU ŞEHİR ZATEN BİR MEZARLIK...',
      'HERKESİN ALTINDA BİR İSKELET VAR. ÇIKARALIM.',
      'NEFES ALANLARI SEVMİYORUM.',
      'KÜL VE KEMİK... EN SEVDİĞİM MANZARA.',
    ],
    kill: [
      'BİR RUH DAHA ÇUKURA İNDİ!',
      'KEMİKLERİ ÇITIR ÇITIR KIRILDI!',
      'ARAMA HOŞ GELDİN, ÖLÜ!',
    ],
    multi_kill: [
      'TOPLU MEZAR AÇTIM! HEPSİ BİRDEN GİTTİ!',
      'ÖLÜM BİÇERDÖVERİ DURMUYOR!',
      'MEZARLIK YETMEYECEK BU GECE!',
    ],
    building_smash: [
      'TAŞLAR TOZ OLDU! HER ŞEY ÇÜRÜR!',
      'GÖKDELENİ MEZAR TAŞINA ÇEVİRDİM!',
      'YIKILIN! KÜLLERİN ÜSTÜNDEN GEÇERİM!',
    ],
    ramp_jump: [
      'YERÇEKİMİ ÖLÜLERİ TUTAMAZ!',
      'CEHENNEMDEN GÖĞE FIRLADIK!',
    ],
    police_chase: [
      'ÖLÜYÜ TUTUKLAYAMAZSINIZ!',
      'SİRENLERİNİZ KULAĞIMI TIRMALIYOR, MEMUR!',
    ],
    police_kill: [
      'DEMİR TABUTU PATLADI!',
      'BİR DEVRIYE DAHA KÜL OLDU!',
    ],
    heavy_damage: [
      'ETİM YOK Kİ ACISIN... DEVAM!',
      'ÇENEM DÜŞTÜ GALİBA! UMURUMDA DEĞİL!',
    ],
    low_hp: [
      'BU HURDA İSKELET DAĞILMAK ÜZERE!',
      'PARÇALANIYORUZ! TAMİR KİTİ BUL!',
    ],
    drift: [
      'ÖLÜM VİRAJI! KEMİKLER SARSILDI!',
      'LASTİKLER KÜL SAÇIYOR!',
    ],
    nitro: [
      'CEHENNEM ATEŞİ EGZOZDAN ÇIKIYOR!',
      'ÖLÜM HIZINDA SÜRÜŞ!',
    ],
    heal: [
      'ÇÜRÜKLER ONARILDI! DAHA ÇOK KURBAN!',
      'KEMİKLER YERİNE OTURDU!',
    ],
  },

  psycho: {
    start: [
      'DİKİŞLERİM GERİLİYOR... HİHİHİ! BAŞLAYALIM!',
      'AMELİYAT MASASI DEĞİL, OTOBAN LAZIM BANA!',
      'KAFAMDAKİ SESLER GAZLA DİYOR!',
    ],
    cruising: [
      'HİHİHİ... NE GÜZEL KAÇIŞIYORLAR!',
      'BAKIN ŞU KALABALIĞA... HEPSİ PARÇA PARÇA OLACAK!',
      'DİKİŞ İPİM YETECEK Mİ ACABA?',
      'FREN PEDALINI SÖKTÜM ZATEN, HİHİ!',
    ],
    kill: [
      'ÇAT! İKİYE BÖLÜNDÜ! NEŞTER GİBİ!',
      'CAMI SİLMEYECEĞİM, KIRMIZI DAHA GÜZEL!',
      'ÇIĞLIĞI HARİKAYDI! BİR DAHA!',
    ],
    multi_kill: [
      'HAHAHAHA! HEPSİ HAVAYA UÇTU!',
      'KADRO TAMAM! SOKAK KIRMIZI HALİ OLDU!',
      'DURAMIYORUM! ÇOK EĞLENCELİ!',
    ],
    building_smash: [
      'BİNAYI AÇTIM! İÇİNE BAKALIM! HİHİ!',
      'DUVARLAR BANA DAR GELİYORDU ZATEN!',
      'TUĞLALAR YAĞIYOR! HARİKA!',
    ],
    ramp_jump: [
      'UÇUYORUZ! KAFAM ZATEN BULUTLARDA!',
      'İNİŞTE KİMİN ÜSTÜNE DÜŞECEĞİZ ACABA?',
    ],
    police_chase: [
      'DELİ GÖMLEĞİ Mİ GETİRDİNİZ? YETİŞİN BAKALIM!',
      'POLİSLER OYUNA KATILDI! HİHİHİ!',
    ],
    police_kill: [
      'BOOM! IŞIKLARI SÖNDÜ!',
      'BİR POLİS DAHA PARÇALANDI! YAŞASIN!',
    ],
    heavy_damage: [
      'AH! DİKİŞLERİM PATLADI! DAHA İYİ!',
      'ACISI HOŞUMA GİTTİ! DAHA SERT VURUN!',
    ],
    low_hp: [
      'ARABA ÇIĞLIK ATIYOR! TAMİR LAZIM!',
      'DUMANLAR GÖZÜME GİRİYOR! YETİŞİN!',
    ],
    drift: [
      'YANLAYINCA KAFAM DÖNÜYOR! HİHİ!',
      'KAYDIR! KALDIRIMI SÜPÜR!',
    ],
    nitro: [
      'ROKET GİBİ! BEYNİM YANIYOR!',
      'NİTRO AÇILDI! KAÇAN KURTULAMAZ!',
    ],
    heal: [
      'YENİ DİKİŞLER! TAZE BAŞLANGIÇ!',
      'ÇOK GÜZEL... ŞİMDİ TEKRAR BOZALIM!',
    ],
  },

  clown: {
    start: [
      'GÖSTERİ BAŞLIYOR! BİLETLER KANDAN!',
      'SİRK KASABAYA GELDİ! HAHAHAHA!',
      'KIRMIZI BURUN, KIRMIZI ASFALT! HADİ OYNAYALIM!',
    ],
    cruising: [
      'NEDEN KİMSE GÜLMÜYOR? ÇOK CİDDİLER!',
      'ŞU KALABALIK ALKIŞLAYACAK... EZİLİRKEN!',
      'BALON YOK, SADECE PATLAYAN ARAÇLAR VAR!',
      'PALYAÇO ARABASI HİÇ BU KADAR ÖLÜMCÜL OLMADI!',
    ],
    kill: [
      'SÜRPRİZ! KIRMIZI KONFETİ PATLADI!',
      'GÜLÜMSE! TAMPONLA FOTOĞRAF ÇEKİYORUZ!',
      'ŞAKA GİBİ UÇTU! HAHAHA!',
    ],
    multi_kill: [
      'BÜYÜK FİNAL! HERKES HAVADA TAKLA ATTI!',
      'SİRK GÖSTERİSİ! ON KİŞİ BİRDEN!',
      'ALKIŞLAR! KIRMIZI BOYAMIZ HİÇ BİTMİYOR!',
    ],
    building_smash: [
      'ÇADIR YIKILDI! BİNA DA YIKILDI! HAHA!',
      'BÜYÜK SİHİRBAZLIK: KOCA BİNA YOK OLDU!',
      'TUĞLA YAĞMURU! ŞEMSİYENİZİ AÇIN!',
    ],
    ramp_jump: [
      'UÇAN TRAPEZ! HEM DE DÖRT TEKERLEKLE!',
      'YUKARIDAN HERKES KARINCA GİBİ!',
    ],
    police_chase: [
      'MAVİ KIRMIZI IŞIKLAR! PARTİ BAŞLADI!',
      'POLİSLER DE SİRKE KATILMAK İSTİYOR!',
    ],
    police_kill: [
      'PALYAÇO KAZANDI! SİREN BİTTİ!',
      'HAVAYA UÇTU! EN KOMİK ŞAKA BUYDU!',
    ],
    heavy_damage: [
      'MAKYAJIM BOZULDU! BUNU ÖDEYECEKSİNİZ!',
      'OUCH! BU ŞAKA HİÇ KOMİK DEĞİLDİ!',
    ],
    low_hp: [
      'ARABA AĞLIYOR! PALYAÇO HİÇ AĞLAMAZ!',
      'MOTOR PATLAYACAK! TAMİR BULUN!',
    ],
    drift: [
      'DÖN DÖN DÖN! KARNAVAL BAŞLADI!',
      'LASTİKLER GÜLÜYOR, ASFALT YANIYOR!',
    ],
    nitro: [
      'SİRK TOPUNDAN FIRLADIK! HAHAHA!',
      'ROKET PALYAÇO DURDURULAMAZ!',
    ],
    heal: [
      'YENİ BOYA, YENİ ŞAKALAR! DEVAM!',
      'GÖSTERİ DEVAM ETMEK ZORUNDA!',
    ],
  },

  plague: {
    start: [
      'KARANTİNA BAŞLADI... ŞEHİR TEMİZLENECEK.',
      'HASTALIK HER YERDE. TEK ÇARE EZMEK.',
      'MASKE TAKILI. TEDAVİ BAŞLASIN.',
    ],
    cruising: [
      'KALABALIKLAR ENFEKSİYON KAYNAĞI...',
      'TEŞHİS KESİN: BU SOKAKLAR KURTARILAMAZ.',
      'SESSİZ VE ÖLÜMCÜL... İLAÇ YAKLAŞIYOR.',
      'HEPSİ HASTA. HEPSİ TEMİZLENECEK.',
    ],
    kill: [
      'VAKA SONLANDIRILDI.',
      'HASTALIKLI BİR BEDEN DAHA ELENDİ.',
      'REÇETE UYGULANDI. TAM DOZ.',
    ],
    multi_kill: [
      'TOPLU ARINDIRMA TAMAMLANDI!',
      'SALGIN ODAĞI YOK EDİLDİ!',
      'KARANTİNA İHLALİ... HEPSİ İMHA EDİLDİ!',
    ],
    building_smash: [
      'ENFEKTE YAPI YIKILDI! TEMİZLİK SÜRÜYOR!',
      'BU BİNA ÇÜRÜMÜŞTÜ. YERLE BİR ETTİM.',
      'KARANTİNA DUVARI BİLE DAYANAMADI!',
    ],
    ramp_jump: [
      'GÖKTEN İNEN VEBA!',
      'YÜKSEKTEN GÖZLEM VE İMHA!',
    ],
    police_chase: [
      'YETKİLİLER TEDAVİYE ENGEL OLUYOR!',
      'SİRENLER SALGINI DURDURAMAZ.',
    ],
    police_kill: [
      'ENGEL ORTADAN KALDIRILDI.',
      'DEVRIYE ARACI STERİLİZE EDİLDİ!',
    ],
    heavy_damage: [
      'ZIRH HASAR ALDI. HESAPLAR GÜNCELLENİYOR.',
      'MASKE ÇATLADI... AMA GÖREV BİTMEDİ.',
    ],
    low_hp: [
      'KRİTİK HASAR! ACİL ONARIM GEREKLİ!',
      'ARAÇ ÇÖKÜYOR! TAMİR KİTİ BUL!',
    ],
    drift: [
      'HASSAS MANEVRA... KALDIRIM TEMİZLENDİ.',
      'KARA DUMAN VE KIRMIZI İZLER...',
    ],
    nitro: [
      'MAKSİMUM DOZ! NİTRO ENJEKTE EDİLDİ!',
      'SALGIN HIZINDA İLERLİYORUZ!',
    ],
    heal: [
      'ARAÇ ONARILDI. OPERASYON DEVAM EDİYOR.',
      'STERİL VE HAZIR.',
    ],
  },

  revenant: {
    start: [
      'KARANLIKTAN GELDİM... KANINIZI İÇMEYE!',
      'AV BAŞLADI! KAÇABİLİYORSANIZ KAÇIN!',
      'GECENİN HORTLAĞI DİREKSİYONDA!',
    ],
    cruising: [
      'KORKU KOKUSUNU TA BURADAN ALIYORUM...',
      'GÖLGELERİN İÇİNDEN ÇIKIP EZECEĞİM.',
      'AÇIM... DAHA ÇOK KURBAN LAZIM.',
      'SOKAK LAMBALARI SÖNÜYOR, AV YAKLAŞIYOR.',
    ],
    kill: [
      'AV YAKALANDI! PARÇALANDI!',
      'KAN TADI! DAHA FAZLA!',
      'KAÇAMADIN! KARANLIK SENİ YUTTU!',
    ],
    multi_kill: [
      'SÜRÜ HALİNDE AVLANDILAR! MUHTEŞEM!',
      'GECE KATLİAMI! HİÇBİRİ KURTULAMADI!',
      'KAN SELİ! ÖFKEM DİNMİYOR!',
    ],
    building_smash: [
      'SAKLANACAK DUVARINIZ KALMADI!',
      'BETONU PARÇALAYIP İÇİNE DALDIM!',
      'HER SIĞINAĞI BAŞINIZA YIKARIM!',
    ],
    ramp_jump: [
      'KARANLIK KANATLAR! ÜSTLERİNE ATLIYORUM!',
      'GECENİN İÇİNDEN UÇUYORUM!',
    ],
    police_chase: [
      'AVCILARI AVLAMAK EN SEVDİĞİM!',
      'SİRENLERİNİZ BENİ SADECE ÖFKELENDİRİYOR!',
    ],
    police_kill: [
      'METAL PARÇALANDI! AVCI AV OLDU!',
      'KÜLE DÖNDÜLER! SIRADAKİ GELSİN!',
    ],
    heavy_damage: [
      'ÖFKEM DAHA DA BÜYÜYOR!',
      'BENİ DURDURAMAZSINIZ! SADECE KIZDIRDINIZ!',
    ],
    low_hp: [
      'ARAÇ PARÇALANIYOR... AMA RUHUM YANMAYA DEVAM EDİYOR!',
      'KAN KAYBEDİYORUM... TAMİR LAZIM!',
    ],
    drift: [
      'KARANLIK GÖLGE GİBİ KAYDIM!',
      'PENÇE GİBİ ASFALTI YIRTTIM!',
    ],
    nitro: [
      'CEHENNEM RÜZGARI! ÖNÜMDEN ÇEKİLİN!',
      'VAHŞİ HIZ! KİMSE KURTULAMAZ!',
    ],
    heal: [
      'GÜCÜM GERİ GELDİ! AVA DEVAM!',
      'YENİDEN DİRİLDİM!',
    ],
  },
};

// ── Shared grotesque phrase grammar: every category combines an opener with a reaction, plus each
// driver's own catch-phrase, giving every character hundreds of distinct lines without repeats.
const OPENERS: Record<DriverLineCategory, readonly string[]> = {
  start: ['MOTOR HIRLIYOR...', 'GECE BAŞLADI.', 'KAPILAR KİLİTLİ.', 'KOLTUK HÂLÂ ISLAK...', 'DİREKSİYON KAN KOKUYOR.', 'AÇLIK GERİ DÖNDÜ.'],
  cruising: ['KALDIRIMDA ET KALABALIĞI...', 'HAVADA DEMİR KOKUSU VAR.', 'ŞU KALABALIĞA BAK...', 'SOKAK ÇOK SESSİZ...', 'BİRİ BANA BAKIYOR...', 'CAMDA HÂLÂ SAÇ TELLERİ VAR.', 'TAMPONDA BİR DİŞ TAKILI KALMIŞ.', 'RADYODAN ÇIĞLIK GELİYOR...'],
  kill: ['ÇATIRDADI!', 'KAFATASI PATLADI!', 'KABURGALAR UN UFAK!', 'GÖZÜ CAMA YAPIŞTI!', 'BAĞIRSAKLARI TEKERDE!', 'KEMİK KIRILMA SESİ!', 'SICAK KAN CAMDA!', 'OMURGASI İKİYE AYRILDI!', 'DİŞLERİ ASFALTA SAÇILDI!', 'ÇENESİ KOPUP UÇTU!'],
  multi_kill: ['ÜST ÜSTE YIĞILDILAR!', 'ET YIĞINI!', 'TOPLU MEZAR AÇILDI!', 'KIYMA MAKİNESİ ÇALIŞIYOR!', 'UZUVLAR HER YERDE!', 'ASFALT KAN GÖLÜ OLDU!'],
  building_smash: ['BETON ÇÖKTÜ!', 'İÇİNDEKİLER EZİLDİ!', 'ENKAZ ALTINDA ÇIĞLIKLAR!', 'DUVARLAR KAN AĞLIYOR!', 'KOLONLAR KIRILDI!'],
  ramp_jump: ['UÇUYORUM!', 'YUKARIDAN İNİYORUM!', 'HAVADA KAN KOKUSU!', 'YER ÇEKİMİ KURBAN İSTİYOR!'],
  police_chase: ['SİRENLER YAKLAŞIYOR...', 'ÜNİFORMALI ET GELİYOR!', 'MAVİ IŞIKLAR, KIRMIZI SON!', 'PEŞİMDELER!'],
  police_kill: ['POLİS HURDA OLDU!', 'ROZETİ CAMA YAPIŞTI!', 'SİREN SUSTU!', 'ÜNİFORMA PARÇALANDI!'],
  heavy_damage: ['KAPUT EZİLDİ!', 'CAM PATLADI!', 'KAFAM DİREKSİYONA ÇARPTI!', 'AĞZIMDA KAN TADI!', 'KABURGAM ÇATLADI!'],
  low_hp: ['MOTOR ÖKSÜRÜYOR...', 'KAN KAYBEDİYORUM...', 'GÖZÜM KARARIYOR...', 'ARAÇ DAĞILIYOR...', 'NEFES ALAMIYORUM...'],
  drift: ['LASTİKLER ÇIĞLIK ATIYOR!', 'YAN YAN KAYIYORUM!', 'ASFALTI YIRTIYORUM!', 'KAN İZİYLE ÇİZİYORUM!'],
  nitro: ['NİTRO!', 'CEHENNEM AÇILDI!', 'DAMARLARIM PATLIYOR!', 'HIZ! DAHA FAZLA HIZ!'],
  heal: ['YARALARIM KAPANDI.', 'TAMİR TAMAM.', 'YENİDEN AÇIM.', 'DİKİŞLER TUTTU.'],
};

const REACTIONS: Record<DriverLineCategory, readonly string[]> = {
  start: ['BUGÜN KİMSE EVİNE DÖNMEYECEK.', 'SAYMAYA BAŞLA.', 'SOKAKLAR KIRMIZI OLACAK.', 'HERKES KAÇSIN.'],
  cruising: ['BİRİNİ SEÇECEĞİM.', 'SABRIM TÜKENİYOR.', 'HADİ, BİRİ YOLA ÇIKSIN.', 'İÇİMDEKİ SES DAHA FAZLA İSTİYOR.', 'BEKLE BENİ.'],
  kill: ['DAHA FAZLA!', 'MÜKEMMEL SES!', 'SIRADAKİ!', 'TADI GÜZELDİ.', 'SİLECEKLER YETMİYOR!', 'BİR TANE DAHA!', 'HAHAHA!'],
  multi_kill: ['DURMA!', 'DOYMUYORUM!', 'HEPSİ BENİM!', 'BU BİR ŞÖLEN!', 'SAYAMIYORUM ARTIK!'],
  building_smash: ['TAŞ ÜSTÜNDE TAŞ KALMASIN!', 'SIRADAKİ BİNA!', 'HER ŞEY YIKILACAK!'],
  ramp_jump: ['ALTIMDAKİLER EZİLSİN!', 'İNİŞ SERT OLACAK!', 'YAKALAYIN BENİ!'],
  police_chase: ['GELİN BAKALIM!', 'HEPİNİZİ EZECEĞİM!', 'KAÇMIYORUM, AVLANIYORUM!'],
  police_kill: ['SIRADAKİ DEVRİYE!', 'ADALET BU!', 'DAHA FAZLA GÖNDERİN!'],
  heavy_damage: ['AMA DURMAYACAĞIM!', 'BU BENİ DAHA DA KIZDIRDI!', 'ACI GÜZEL!'],
  low_hp: ['TAMİR LAZIM...', 'HENÜZ ÖLMEDİM...', 'SON BİR KURBAN DAHA...'],
  drift: ['İZİMİ GÖRÜN!', 'KOKUYU ALIN!', 'DURDURULAMAM!'],
  nitro: ['ÖNÜMDEN ÇEKİLİN!', 'KİMSE KAÇAMAZ!', 'ET KIYMA HIZI!'],
  heal: ['AVA DEVAM.', 'DAHA FAZLA KAN.', 'TEKRAR BAŞLIYORUZ.'],
};

const SIGNATURE: Record<DriverId, readonly string[]> = {
  butcher: ['TEZGAH HAZIR.', 'SATIRIMI BİLEDİM.', 'ET TAZE.'],
  rotskull: ['ÇÜRÜMEK GÜZEL.', 'KURTLAR AÇ.', 'KEMİKLERİM GICIRDIYOR.'],
  psycho: ['DİKİŞLERİM AÇILIYOR.', 'İPLİK KIRMIZI.', 'İĞNEM HAZIR.'],
  clown: ['GÜLÜN BAKALIM!', 'SİRK AÇILDI!', 'ŞAKA DEĞİL!'],
  plague: ['VEBA YAYILIYOR.', 'ÖKSÜRÜĞÜMDE KAN VAR.', 'HASTALIK BENİM.'],
  revenant: ['MEZARDAN DÖNDÜM.', 'ÖLÜM BENİ İSTEMEDİ.', 'SOĞUK... ÇOK SOĞUK.'],
};

const recentHistory: string[] = [];
const MAX_HISTORY = 24;

function rnd<T>(a: readonly T[]): T {
  return a[Math.floor(Math.random() * a.length)];
}

/**
 * Picks a non-repeating gritty Turkish caption matching the active horror pixel driver & gameplay event.
 * Strictly TEXT ONLY — plays zero audio/voice clips! Half the time it uses the driver's hand-written
 * bank, otherwise it composes a fresh line from the shared grammar + the driver's catch-phrase.
 */
export function pickDriverLine(driverId: DriverId, category: DriverLineCategory): { text: string; duration: number } {
  const bank = DRIVER_LINE_BANKS[driverId] ?? DRIVER_LINE_BANKS.butcher;
  const pool = bank[category] ?? bank.cruising;
  let text = '';
  for (let attempt = 0; attempt < 8; attempt++) {
    if (Math.random() < 0.45) {
      text = rnd(pool);
    } else {
      const o = rnd(OPENERS[category] ?? OPENERS.cruising);
      const r = Math.random() < 0.3 ? rnd(SIGNATURE[driverId] ?? SIGNATURE.butcher) : rnd(REACTIONS[category] ?? REACTIONS.cruising);
      text = `${o} ${r}`;
    }
    if (!recentHistory.includes(text)) break;
  }
  recentHistory.push(text);
  if (recentHistory.length > MAX_HISTORY) recentHistory.shift();
  const duration = Math.max(2.1, Math.min(3.6, 1.3 + text.length * 0.045));
  return { text, duration };
}
