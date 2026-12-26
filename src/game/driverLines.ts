// What the driver mutters under the portrait (text only, no voice). Every line belongs to one concrete moment.
// Tokens: {n} = people hit this run, {v} = speed in km/h, {p} = police cars wrecked.
import { getLang } from '../i18n';
import type { DriverId } from './drivers';

export type DriverLineCategory =
  | 'start' | 'cruising' | 'idle' | 'kill' | 'gore' | 'multi_kill' | 'corpse' | 'crawler' | 'near_miss' | 'building_smash' | 'ramp_jump'
  | 'police_chase' | 'police_kill' | 'helicopter' | 'escaped' | 'heavy_damage' | 'low_hp' | 'drift' | 'nitro' | 'heal' | 'frenzy' | 'busted' | 'dead';

type Line = readonly [tr: string, en: string];
type LineBank = Record<DriverLineCategory, readonly Line[]>;

export const DRIVER_LINE_BANKS: Record<DriverId, LineBank> = {
  // Thirty years behind a counter. Talks about people the way he talks about stock.
  butcher: {
    start: [
      ['Önlüğüm hâlâ dünden ıslak. Boş ver, çıkıyoruz.', 'Apron is still wet from yesterday. Doesn\'t matter. We\'re open.'],
      ['Buzhane boşaldı. Bu gece dolduracağız.', 'The cold room is empty. Tonight we fill it.'],
      ['Tırnaklarımın altı hiç temizlenmiyor artık.', 'It never comes out from under my nails anymore.'],
    ],
    cruising: [
      ['Şuna bak. Kemiğinden kolay ayrılır o.', 'Look at that one. Comes off the bone easy.'],
      ['Kokuyu alıyor musun? Ilık. Demir gibi.', 'Smell that? Warm. Like iron.'],
      ['Dişimin arasında bir şey var. Dünden değil.', 'Something in my teeth. Not from yesterday.'],
      ['Acıktım. Böyle zamanlarda durmam gerekirdi.', 'I\'m hungry. This is when I should stop.'],
      ['Hayvan bağırmaz. İnsan bağırır. Tek farkı bu.', 'Animals don\'t beg. That\'s the only difference.'],
    ],
    idle: [
      ['Sen neye bakıyorsun? Kaç kilosun?', 'What are you looking at? How much do you weigh?'],
      ['Motor sussun. Damladığını duyuyorum.', 'Shut the engine. I can hear it dripping.'],
    ],
    kill: [
      ['Yumuşaktı. Gençmiş.', 'Soft. Must have been young.'],
      ['Kaburga sesi o. Bilirim ben.', 'That was ribs. I know that sound.'],
      ['Düzgün kesilmedi. Yazık oldu ete.', 'Messy cut. Waste of good meat.'],
      ['{n}. Tezgâhta yer kalmadı.', '{n}. I\'m out of counter space.'],
    ],
    gore: [
      ['Ağzıma geldi. ...Tuzlu.', 'Got in my mouth. ...Salty.'],
      ['Eklemden ayrıldı. Bıçakla bu kadar temiz olmaz.', 'Came off at the joint. A knife is never that clean.'],
      ['Cama yapışan ne o? Ciğer. Tanıdım.', 'What\'s that on the glass? Liver. I\'d know it anywhere.'],
    ],
    multi_kill: [
      ['Kıyma makinesinin sesi de böyledir. Önce tıkanır, sonra akar.', 'The grinder sounds like this too. It chokes first. Then it runs.'],
      ['Tekerler dönmüyor, aralarına saç dolandı.', 'Wheels won\'t turn. There\'s hair wrapped in them.'],
      ['Hangisi hangisinin, ben bile ayıramam artık.', 'Even I couldn\'t tell whose is whose now.'],
    ],
    corpse: [
      ['Bunu zaten geçmiştik. İyice açıldı.', 'We already did this one. It\'s opened right up.'],
      ['Döve döve yumuşar.', 'You tenderise it. That\'s all.'],
    ],
    crawler: [
      ['Sürünüyor hâlâ. Sinir o, can değil.', 'Still crawling. That\'s nerves, not life.'],
      ['Yarım bırakmam. Ayıptır.', 'I don\'t leave a job half done.'],
    ],
    near_miss: [
      ['Nefesini duydum camdan.', 'I heard it breathe through the window.'],
      ['Bıçak sırtı kadar. Güzel.', 'Thin as a blade. Nice.'],
    ],
    building_smash: [
      ['İçeride insan vardı. Vardı.', 'There were people in there. Were.'],
      ['Kolonlar kemik gibi. Aynı yerden kırılıyor.', 'Pillars are like bone. They snap in the same place.'],
    ],
    ramp_jump: [
      ['Midem ağzımda. Yediğimi geri istemiyorum.', 'Stomach\'s in my mouth. I don\'t want to see lunch again.'],
      ['Aşağıda kalabalık var. Tam altımızda.', 'There\'s a crowd down there. Right under us.'],
    ],
    police_chase: [
      ['Yine geldiler. Dükkânı aramak istiyorlar.', 'They\'re back. They want to search the shop.'],
      ['Bagajı açmasınlar da.', 'Just don\'t let them open the boot.'],
    ],
    police_kill: [
      ['Üniforma eti lekeler. Soymak lazım önce.', 'Uniform dye stains the meat. You have to skin it first.'],
      ['Sireni hâlâ çalıyor. Kendi susmuş.', 'His siren\'s still going. He isn\'t.'],
    ],
    helicopter: [
      ['Işığı kapatın. Et ışıkta çabuk bozulur.', 'Kill the light. Meat turns fast in the light.'],
      ['Tepemizde sinek gibi dönüyor.', 'Circling up there like a fly.'],
    ],
    escaped: [
      ['Gittiler. Elim ayağım titriyor, açlıktandır.', 'They\'re gone. My hands are shaking. Hunger, that\'s all.'],
      ['Kepenkleri indir. Bu gecelik.', 'Pull the shutters down. For tonight.'],
    ],
    heavy_damage: [
      ['Göğsüme bir şey battı. Çekersem açılır.', 'Something\'s in my chest. If I pull it, it opens.'],
      ['Dilimi ısırdım. Parçası ağzımda.', 'Bit my tongue. A piece came off.'],
    ],
    low_hp: [
      ['Kendi kokumu alıyorum. Aynı kokuyor.', 'I can smell myself. It\'s the same smell.'],
      ['Karnımı tutuyorum. Bırakırsam dökülür.', 'I\'m holding my belly shut. If I let go it all comes out.'],
    ],
    drift: [
      ['Yer kaygan. Yağ değil bu.', 'Road\'s slick. That isn\'t oil.'],
      ['Yanlaya yanlaya, bıçak biler gibi.', 'Sideways. Like honing a knife.'],
    ],
    nitro: [
      ['Yüzüm geriye kaçıyor. Dikiş atacak.', 'My face is sliding back. The stitches won\'t hold.'],
      ['{v}. Bu hızda hissetmezler. Ben hissederim.', '{v}. They won\'t feel it at this speed. I will.'],
    ],
    heal: [
      ['Zımbaladım. Tutar.', 'Stapled it. It\'ll hold.'],
      ['Kanama durdu. İştahım yerine geldi.', 'Bleeding\'s stopped. Appetite\'s back.'],
    ],
    frenzy: [
      ['Artık seçmiyorum. HEPSİ.', 'I\'m not choosing anymore. ALL OF THEM.'],
      ['Ağzım sulandı. DURDURAMIYORUM.', 'My mouth\'s watering. I CAN\'T STOP IT.'],
    ],
    busted: [
      ['Ellerim temiz. Bakın. ...Bakmayın.', 'My hands are clean. Look. ...Don\'t look.'],
      ['Buzluğu açmayın. Lütfen açmayın.', 'Don\'t open the freezer. Please. Don\'t open it.'],
    ],
    dead: [
      ['Beni... kancaya... asmayın...', 'Don\'t... hang me... on the hook...'],
      ['Ilık... kendi kanım... ılıkmış...', 'Warm... my own... it\'s warm...'],
    ],
  },

  // Half of him has already gone. Reports his own decay like the weather.
  rotskull: {
    start: [
      ['Çenemi telle tutturdum. Birkaç saat idare eder.', 'I wired my jaw shut. It\'ll last a few hours.'],
      ['Gözüm düştü yine. Kalsın, öbürü yeter.', 'The eye fell out again. Leave it. One is enough.'],
      ['İçimde bir şey kıpırdıyor. Sürünce uyuyorlar.', 'Something\'s moving inside me. They sleep when I drive.'],
    ],
    cruising: [
      ['Yanağımdan hava giriyor. Soğuk.', 'There\'s air coming in through my cheek. Cold.'],
      ['Kurtçuklar nazik. Sadece ölü yeri yiyorlar.', 'The maggots are polite. They only eat the dead part.'],
      ['Kokuyu sen de alıyorsun. Alışırsın.', 'You can smell it too. You get used to it.'],
      ['Kendi parmağımı buldum. Torpidoda.', 'Found my finger. Glove box.'],
      ['Dişlerimi sayıyorum. Dün daha fazlaydı.', 'I\'m counting my teeth. There were more yesterday.'],
    ],
    idle: [
      ['Yaklaşma. Göz çukurumdan sana bakıyorlar.', 'Don\'t come closer. They\'re looking at you out of the socket.'],
      ['Durunca hepsi uyanıyor. Yürü.', 'When we stop they all wake up. Drive.'],
    ],
    kill: [
      ['Taze. Bir haftaya bana benzer.', 'Fresh. Give it a week, it\'ll look like me.'],
      ['Kafatası çatladı. İçi hâlâ sıcak.', 'Skull cracked. Still warm inside.'],
      ['Bu ses... benimki de böyle kırılmıştı.', 'That sound... mine broke just like that.'],
      ['{n} oldu. Toprağa yer kalmayacak.', 'That\'s {n}. The ground is running out of room.'],
    ],
    gore: [
      ['Kolu kaldı bizde. Benimkinden iyi durumda.', 'We kept the arm. It\'s in better shape than mine.'],
      ['Yüzüme yapıştı. Dursun, eksik yeri kapatıyor.', 'It stuck to my face. Leave it. It covers the gap.'],
      ['Omurgası göründü. Beyazmış. Benimki kahverengi.', 'Saw his spine. White. Mine\'s gone brown.'],
    ],
    multi_kill: [
      ['Üst üste yığıldılar. En alttaki hâlâ nefes alıyor.', 'They\'re stacked up. The bottom one is still breathing.'],
      ['Sinekler geldi bile. Nereden biliyorlar?', 'The flies are here already. How do they always know?'],
      ['Toplu gömerler bunları. İsim yazmazlar.', 'They\'ll bury these together. No names.'],
    ],
    corpse: [
      ['Bir daha geçtik. Karnındaki gaz çıktı.', 'Went over it again. That was the gas coming out.'],
      ['Ölünce de acıyor. Kimse söylemez.', 'It still hurts after. Nobody tells you.'],
    ],
    crawler: [
      ['Ben de böyle süründüm. Üç gün.', 'I crawled like that. Three days.'],
      ['Arkasında iz bırakıyor. Bitince durur.', 'It\'s leaving a trail. It\'ll stop when it runs out.'],
    ],
    near_miss: [
      ['Rüzgârı kulağımı götürdü. Gerçekten götürdü.', 'The wind took my ear. I mean it. It\'s gone.'],
      ['Değmedi. Değseydi dağılırdım.', 'Missed. If it touched me I\'d fall apart.'],
    ],
    building_smash: [
      ['Toz ciğerime doldu. Hangi ciğer...', 'Dust in my lungs. What lungs...'],
      ['Enkazda üç gün yaşarlar. Dinlersen duyarsın.', 'They live three days under rubble. If you listen, you hear them.'],
    ],
    ramp_jump: [
      ['İçim yukarıda kaldı. Biz aşağı iniyoruz.', 'My insides stayed up there. We\'re coming down.'],
      ['İnince bir şey kopacak. Benden.', 'Something\'s coming off when we land. Off me.'],
    ],
    police_chase: [
      ['Beni bir kere gömdüler. Yine deneyecekler.', 'They buried me once. They want another go.'],
      ['Nabzıma bakacaklar. Bulamazlar.', 'They\'ll check for a pulse. Good luck.'],
    ],
    police_kill: [
      ['Kaskı dolu. İçindekiyle dolu.', 'His helmet\'s full. Full of what was in it.'],
      ['Telsizden annesini sayıklıyor.', 'He\'s asking for his mother on the radio.'],
    ],
    helicopter: [
      ['Işık derimi kurutuyor. Çatlıyorum.', 'The light\'s drying my skin. I\'m cracking.'],
      ['Akbaba gibi. Haklı da.', 'Like a vulture. Fair enough.'],
    ],
    escaped: [
      ['Kokumu kaybettiler. İnanılır gibi değil.', 'They lost the smell. Unbelievable.'],
      ['Sessizlik. Sadece kurtlar.', 'Quiet. Just the maggots.'],
    ],
    heavy_damage: [
      ['Dizim ters döndü. Zaten hissetmiyordum.', 'Knee\'s on backwards. Couldn\'t feel it anyway.'],
      ['Çenem kucağıma düştü. Bekle.', 'My jaw\'s in my lap. Hold on.'],
    ],
    low_hp: [
      ['Kaburgalarım direksiyona girdi. Ayrılamıyorum.', 'My ribs went into the wheel. We\'re attached now.'],
      ['Beni deri tutuyor sadece. O da gidiyor.', 'It\'s only skin holding me together. And it\'s going.'],
    ],
    drift: [
      ['Etim koltuğa yapıştı. Ben kaydım, o kalmış.', 'My flesh stuck to the seat. I slid. It didn\'t.'],
      ['Kemik asfalta sürtünce böyle kokar.', 'That\'s what bone smells like on asphalt.'],
    ],
    nitro: [
      ['Yüzümün yarısı uçtu. İyi olan yarısı.', 'Half my face blew off. The good half.'],
      ['Göz çukurumdan ıslık çalıyor rüzgâr.', 'The wind\'s whistling through the socket.'],
    ],
    heal: [
      ['Başkasının derisi. Rengi tutmadı.', 'Somebody else\'s skin. The colour doesn\'t match.'],
      ['Çivi çaktım. Tıkırdamıyor artık.', 'Put a nail in it. Stopped the rattling.'],
    ],
    frenzy: [
      ['HİSSEDİYORUM. Yıllar sonra. ACIYOR.', 'I FEEL IT. After all these years. IT HURTS.'],
      ['Hepiniz toprak kokuyorsunuz. HEPİNİZ.', 'You all smell of soil. ALL OF YOU.'],
    ],
    busted: [
      ['Kelepçe takmayın. Elim çıkar, sizde kalır.', 'Don\'t cuff me. The hand will come off and you\'ll have to keep it.'],
      ['Ölüyü hapse atamazsınız. Kokarım.', 'You can\'t jail a corpse. I\'ll stink the place out.'],
    ],
    dead: [
      ['Yine mi... yine o karanlık...', 'Again... that dark again...'],
      ['Bu sefer... derin gömün...', 'This time... bury me deep...'],
    ],
  },

  // Wears a face that is not his. Polite, childlike, listening to someone else in the car.
  psycho: {
    start: [
      ['Bu yüz bana biraz büyük. Terleyince kayıyor.', 'This face is a bit big on me. It slips when I sweat.'],
      ['Annem arkada oturuyor. Kemerini ben bağladım.', 'Mum\'s in the back. I did up her belt for her.'],
      ['Söz verdim, bu gece sadece bakacağım.', 'I promised. Tonight I only look.'],
    ],
    cruising: [
      ['Şşş. Bagajdaki uyandı.', 'Shh. The one in the boot woke up.'],
      ['Ne güzel yanağı var. Bende eksik o parça.', 'What a lovely cheek. That\'s the piece I\'m missing.'],
      ['Ağzımı diktim ki söylemeyeyim. Yine de söylüyorum.', 'I sewed my mouth so I wouldn\'t tell. I keep telling.'],
      ['Sen oynuyorsun ama tuşlara ben basıyorum.', 'You\'re playing. But I\'m the one pressing the keys.'],
      ['Maskenin altı kaşınıyor. Çıkarırsam küsersin.', 'It itches under the mask. You wouldn\'t like me without it.'],
    ],
    idle: [
      ['Arkana bakma. Bak, bakma dedim.', 'Don\'t look behind you. I said don\'t.'],
      ['Ekrana çok yakınsın. Kirpiklerini sayabiliyorum.', 'You\'re very close to the screen. I can count your lashes.'],
    ],
    kill: [
      ['Pardon! ...Pardon. Hihi.', 'Sorry! ...Sorry. Hee.'],
      ['Göz göze geldik. Son gördüğü ben oldum. Ne tatlı.', 'Our eyes met. I\'m the last thing it saw. That\'s sweet.'],
      ['Şimdi oynamıyor. Bozduk onu.', 'It stopped moving. We broke it.'],
      ['{n} tane saydım. Parmaklarım yetmedi, onlarınkini kullandım.', 'I counted {n}. Ran out of fingers. Used theirs.'],
    ],
    gore: [
      ['Bak, el sallıyor! Eli burada, kendi yok.', 'Look, it\'s waving! The hand is here. The rest isn\'t.'],
      ['Dilime değdi. Söylemeyeceğim tadını.', 'It touched my tongue. I won\'t tell you how it tastes.'],
      ['Bu parça tam oturur yüzüme. Durabilir miyiz?', 'That bit would fit my face. Can we stop?'],
    ],
    multi_kill: [
      ['Hepsi aynı anda sustu. Duydun mu? Hepsi.', 'They all went quiet at once. Did you hear? All of them.'],
      ['Gülmüyorum. Yüz gülüyor. Ben gülmüyorum.', 'I\'m not smiling. The face is. I\'m not.'],
      ['Daha. Bir tane daha. Son. Yemin ederim son.', 'More. One more. Last one. I swear, the last one.'],
    ],
    corpse: [
      ['Uyuyor sanmıştım. Kapağı açıkmış.', 'I thought it was asleep. The lid was open.'],
      ['Aynı yerden geçince ses değişiyor.', 'It makes a different sound the second time.'],
    ],
    crawler: [
      ['Bize doğru geliyor. Beni sevdi.', 'It\'s crawling to us. It likes me.'],
      ['Bacaklarını unuttun! ...Duymuyor.', 'You forgot your legs! ...It can\'t hear me.'],
    ],
    near_miss: [
      ['Az kalsın! Az kalsın! Bir daha yapalım!', 'So close! So close! Do it again!'],
      ['Kalbim dikişten çıkacak.', 'My heart\'s going to pop the stitches.'],
    ],
    building_smash: [
      ['Bebek evi gibi. Hepsi içindeydi, akşam yemeği.', 'Like a doll\'s house. They were all inside. Dinner time.'],
      ['Duvarın arkasından ses geliyordu. Artık gelmiyor.', 'There was a voice behind that wall. Not anymore.'],
    ],
    ramp_jump: [
      ['Uçuyoruz anne! Anne? Kemerin açılmış.', 'We\'re flying, Mum! Mum? Your belt came off.'],
      ['Bırak düşelim. Lütfen düşelim.', 'Let\'s just fall. Please let\'s fall.'],
    ],
    police_chase: [
      ['Yüzü geri istiyorlar. Vermem, alıştım.', 'They want the face back. No. I\'m used to it.'],
      ['Ağlamıyorum. Sirenle birlikte ses çıkarıyorum.', 'I\'m not crying. I\'m singing with the siren.'],
    ],
    police_kill: [
      ['Üstünde isim yazıyordu. Artık benim ismim.', 'It had a name tag. That\'s my name now.'],
      ['Kelepçesi kaldı bende. Hatıra.', 'I kept his cuffs. A souvenir.'],
    ],
    helicopter: [
      ['Tanrı bize fener tutuyor. Yüzünü sakla!', 'God\'s shining a torch on us. Hide the face!'],
      ['Yukarıdaki beni tanıdı. Eskiden kim olduğumu.', 'The one up there knows me. Who I was before.'],
    ],
    escaped: [
      ['Gittiler... Artık yalnızız. Sen ve ben.', 'They left... It\'s just us now. You and me.'],
      ['Saklambaçta hep ben kazanırım. Kimse aramaz.', 'I always win hide and seek. Nobody ever looks.'],
    ],
    heavy_damage: [
      ['Yüz yırtıldı! Alttakini görme!', 'The face tore! Don\'t look at what\'s under it!'],
      ['Zımbalar fırladı. Birini yuttum.', 'The staples popped. I swallowed one.'],
    ],
    low_hp: [
      ['İpliklerim çözülüyor. İçimdekiler dışarı bakıyor.', 'My threads are coming loose. What\'s inside is looking out.'],
      ['Üşüyorum. Birinin derisini ödünç alabilir miyim?', 'I\'m cold. Can I borrow someone\'s skin?'],
    ],
    drift: [
      ['Döndükçe sesler susuyor. Dön, dön, dön.', 'The voices stop when we spin. Spin. Spin.'],
      ['Direksiyon ıslak. Benden mi, ondan mı?', 'The wheel\'s wet. Me, or him?'],
    ],
    nitro: [
      ['Maske arkaya kayıyor! Tut! TUT!', 'The mask is sliding off! Hold it! HOLD IT!'],
      ['{v}. Şimdi yetişemezler. Ne içimdekiler ne dışımdakiler.', '{v}. Nobody can catch me now. Not the ones inside either.'],
    ],
    heal: [
      ['Yeni dikiş attım. Aynasız. Eğri oldu.', 'New stitches. No mirror. They\'re crooked.'],
      ['Acıyınca güzel oluyor. Yanlış mı söyledim?', 'It\'s nice when it hurts. Did I say that wrong?'],
    ],
    frenzy: [
      ['SESLER SUSTU. ŞİMDİ BEN KONUŞUYORUM.', 'THE VOICES STOPPED. NOW IT\'S ME TALKING.'],
      ['İPLERİ KESTİM! AĞZIM AÇILDI!', 'I CUT THE THREADS! MY MOUTH IS OPEN!'],
    ],
    busted: [
      ['Maskeyi çıkarmayın. Altında kimse yok.', 'Don\'t take the mask off. There\'s nobody under it.'],
      ['Söyleyeceğim. Nerede olduklarını söyleyeceğim. Hepsini.', 'I\'ll tell you. I\'ll tell you where they are. All of them.'],
    ],
    dead: [
      ['Anne... yüzüm... düştü...', 'Mum... my face... fell off...'],
      ['Şşş... şimdi... uslu dururum...', 'Shh... I\'ll be... good now...'],
    ],
  },

  // The show must go on. Cheerful until the punchline.
  clown: {
    start: [
      ['Hoş geldiniz! Çıkış kapılarını kaynattık.', 'Welcome! We\'ve welded the exits shut.'],
      ['Boyam akmış mı? O boya değil zaten.', 'Is my make-up running? That\'s not make-up.'],
      ['Gülümsemem dikişli. Çıkarmak isteyen denesin.', 'The smile\'s stitched on. Go ahead, try and take it off.'],
    ],
    cruising: [
      ['Ön sıradakiler ıslanabilir.', 'The front row may get wet.'],
      ['Eskiden gülüyorlardı. Sonra yaklaştım.', 'They used to laugh. Then I got closer.'],
      ['Burnuma basınca ses çıkardı. Şimdi sızıyor.', 'My nose used to honk. Now it leaks.'],
      ['Şakam bitmedi. Neden herkes koşuyor?', 'I hadn\'t finished the joke. Why is everyone running?'],
      ['Balon şişirmek için ne kullandığımı sorma.', 'Don\'t ask what I use for balloons.'],
    ],
    idle: [
      ['Neden gülmüyorsun? ...Gül.', 'Why aren\'t you smiling? ...Smile.'],
      ['Seni izliyorum. Gösteri sensin.', 'I\'m watching you. You\'re the show.'],
    ],
    kill: [
      ['Tak tak! Kim o? ...Artık kimse.', 'Knock knock! Who\'s there? ...Nobody. Not anymore.'],
      ['Alkış yok mu? Eller dağılmış, doğru.', 'No applause? Right. The hands came off.'],
      ['Yüzünde şaşkın bir ifade kaldı. Donmuş.', 'It kept that surprised look. Frozen on.'],
      ['{n}. gönüllümüz! Bir alkış da ona!', 'Volunteer number {n}! Give it up!'],
    ],
    gore: [
      ['İkiye böldüm! Bu numarada kutu olur genelde.', 'Sawed in half! There\'s usually a box for this trick.'],
      ['Bağırsak hayvanı yapar mıyım? Zürafa ister misin?', 'Want a balloon animal? I\'ve got plenty of tube.'],
      ['Pastaya benzedi. Tadı benzemiyor.', 'Looks like pie. Doesn\'t taste like pie.'],
    ],
    multi_kill: [
      ['BÜTÜN SALON AYAKTA! Yani... değil artık.', 'THE WHOLE HOUSE IS ON ITS FEET! Well... it was.'],
      ['Durduramıyorum gülmeyi. Yardım edin. Hahaha. Yardım edin.', 'I can\'t stop laughing. Help me. Hahaha. Help me.'],
      ['Kahkahadan kırıldılar! Kelimenin tam anlamıyla!', 'They\'re in pieces! Literally!'],
    ],
    corpse: [
      ['Bis istediler!', 'They asked for an encore!'],
      ['İkinci gösteri hep daha sulu olur.', 'The second show is always wetter.'],
    ],
    crawler: [
      ['Sahneden inmek yok! Gel buraya!', 'Nobody leaves the stage! Get back here!'],
      ['Bacaksız akrobat! Bunu yeni gördüm.', 'A legless acrobat! That\'s a new one.'],
    ],
    near_miss: [
      ['Ta-daa! Kimse ölmedi! ...Neyse, baştan.', 'Ta-da! Nobody died! ...Fine. Again.'],
      ['Bıçak atma numarası. Bıçak biziz.', 'Knife-throwing act. We\'re the knife.'],
    ],
    building_smash: [
      ['Çadır çöktü! Kimse bilet parası istemesin.', 'The tent came down! No refunds.'],
      ['Seyirciler hâlâ içeride! Muhteşem final!', 'The audience is still inside! What a finale!'],
    ],
    ramp_jump: [
      ['Ağ yok! Ağı ben kestim!', 'No net! I cut the net!'],
      ['İnsan güllesi! Aşağısı da insan!', 'Human cannonball! Humans below too!'],
    ],
    police_chase: [
      ['Yeni palyaçolar geldi! Küçük arabadan kaç tane çıkacak?', 'New clowns! How many will fit in the little car?'],
      ['Beni güldüremezsiniz memur bey. Kimse güldüremedi.', 'You can\'t make me laugh, officer. Nobody could.'],
    ],
    police_kill: [
      ['Mavi balon patladı!', 'The blue balloon popped!'],
      ['Şapkası düştü. İçinden tavşan çıkmadı.', 'His hat fell off. No rabbit. Something else.'],
    ],
    helicopter: [
      ['SPOT IŞIĞI! Sonunda! Sonunda bana bakıyorlar!', 'A SPOTLIGHT! Finally! They\'re finally looking at me!'],
      ['Yukarıdaki balkon da doldu.', 'Even the balcony\'s full tonight.'],
    ],
    escaped: [
      ['Kayboldum! Puf! ...Kimse alkışlamadı.', 'Vanished! Poof! ...Nobody clapped.'],
      ['Perde indi. Makyajı silince ne kalıyor, bakmam.', 'Curtain. I don\'t look at what\'s left when the paint comes off.'],
    ],
    heavy_damage: [
      ['Gülüşüm yırtıldı. Kulağa kadar. Daha iyi.', 'My smile tore. Ear to ear. Better.'],
      ['Burnum koptu! Kırmızı olan mı? İkisi de.', 'My nose came off! The red one? Both.'],
    ],
    low_hp: [
      ['Gösteri bitmesin. Dışarısı çok sessiz.', 'Don\'t end the show. It\'s so quiet out there.'],
      ['Kustuğum konfeti değil.', 'What I\'m coughing up isn\'t confetti.'],
    ],
    drift: [
      ['Atlıkarınca! Kimse inemiyor!', 'Merry-go-round! Nobody gets off!'],
      ['Bir ileri, bir yana, bir ezik!', 'One step forward, one step side, one step squish!'],
    ],
    nitro: [
      ['Yanaklarım kulağımda! Bak! BAK!', 'My cheeks are round my ears! Look! LOOK!'],
      ['{v}! Kusarsanız önünüzdekine kusun!', '{v}! If you\'re sick, aim for the row in front!'],
    ],
    heal: [
      ['Makyaj tazelendi. Altı hâlâ çürük.', 'Fresh make-up. Still rotten underneath.'],
      ['Bir palyaço ölmez, sadece leke bırakır.', 'Clowns don\'t die. They just stain.'],
    ],
    frenzy: [
      ['GÜLÜN! GÜLÜN DEDİM! HEPİNİZ!', 'LAUGH! I SAID LAUGH! ALL OF YOU!'],
      ['FİNAL! KİMSE EVE GİTMİYOR!', 'GRAND FINALE! NOBODY GOES HOME!'],
    ],
    busted: [
      ['Son şaka: bagajı açın.', 'One last joke. Open the boot.'],
      ['Nezarette seyirci var mı? ...Var mı?', 'Is there an audience in the cells? ...Is there?'],
    ],
    dead: [
      ['Neden... kimse... gülmüyor...', 'Why... isn\'t anyone... laughing...'],
      ['Ta... daa...', 'Ta... da...'],
    ],
  },

  // Dictates a case file. The calmer he sounds, the worse it is.
  plague: {
    start: [
      ['Kayıt başlıyor. Hasta: şehir. Tedavi: kesme.', 'Recording. Patient: the city. Treatment: removal.'],
      ['Maskenin içi yine doldu. Boşaltmaya vaktim yok.', 'The mask has filled up again. No time to drain it.'],
      ['Eldivenleri değiştirmedim. Fark etmeyecek.', 'I did not change my gloves. It will make no difference.'],
    ],
    cruising: [
      ['Yirmi metreden irin kokusu. Sağ kaldırım.', 'Pus, twenty metres off. Right-hand pavement.'],
      ['Öksürüyor. Yarına kalmaz. Bugüne de.', 'That one is coughing. Won\'t see tomorrow. Or tonight.'],
      ['Gagamdaki otlar çürüdü. Artık kendimi kokluyorum.', 'The herbs in my beak have rotted. I am smelling myself now.'],
      ['Bezelerin şişmiş. Evet, seninkiler.', 'Your glands are swollen. Yes. Yours.'],
      ['Uyuşturucu kalmadı. Hiç olmamıştı.', 'We are out of anaesthetic. We never had any.'],
    ],
    idle: [
      ['Ağzını aç. Ekrana doğru. Daha geniş.', 'Open your mouth. Towards the screen. Wider.'],
      ['Nabzın hızlandı. Duyabiliyorum.', 'Your pulse has quickened. I can hear it.'],
    ],
    kill: [
      ['Ölüm saati: şimdi.', 'Time of death: now.'],
      ['Göğüs boşluğu çöktü. Beklenen sonuç.', 'Chest cavity collapsed. As expected.'],
      ['Hasta iyileşti. Artık öksürmüyor.', 'Patient cured. No more coughing.'],
      ['{n}. vaka kapandı. Aynı bulgu.', 'Case {n}, closed. Same findings.'],
    ],
    gore: [
      ['Ampütasyon başarılı. Kesi düzensiz.', 'Amputation successful. Ragged margin.'],
      ['Ön camda dalak. Büyümüş. Haklıymışım.', 'Spleen on the windscreen. Enlarged. I was right.'],
      ['Gözlüğüme sıçradı. Sarı. Bulaşıcı.', 'It got on my lenses. Yellow. Contagious.'],
    ],
    multi_kill: [
      ['Toplu karantina uygulandı. Kalıcı.', 'Mass quarantine in effect. Permanent.'],
      ['Koğuş boşaldı. Hepsi aynı dakikada.', 'The ward is empty. All in the same minute.'],
      ['Yakılmaları gerek. Kokusu sokağa siner.', 'They must be burned. It soaks into the street.'],
    ],
    corpse: [
      ['Otopsiye ikinci kez başlandı.', 'Autopsy resumed. Second pass.'],
      ['Doku dayanıksız. Parmakla ayrılır.', 'Tissue is soft. It parts under a finger.'],
    ],
    crawler: [
      ['Hasta kaçmaya çalışıyor. Bacaksız.', 'The patient is trying to leave. Without legs.'],
      ['Hâlâ bilinci açık. Not ediyorum: talihsizlik.', 'Still conscious. Noted: unfortunate.'],
    ],
    near_miss: [
      ['Temas yok. Yine de ellerimi yıkamalıyım.', 'No contact. I should still wash my hands.'],
      ['Üç santim. Neşterle daha hassasım.', 'Three centimetres. I am steadier with a scalpel.'],
    ],
    building_smash: [
      ['Hastane yıkıldı. Hastalar taburcu.', 'The hospital is down. Patients discharged.'],
      ['Enfekte yapı temizlendi. İçindekilerle.', 'Infected structure cleared. Occupants included.'],
    ],
    ramp_jump: [
      ['İç organlar yer değiştirdi. Benimkiler de.', 'Internal organs have shifted. Mine included.'],
      ['Düşüşte bilinç üç saniye sürer. Ölçtüm.', 'Consciousness lasts three seconds in a fall. I have timed it.'],
    ],
    police_chase: [
      ['Lisansımı soracaklar. 1656\'da doldu.', 'They will ask for my licence. It expired in 1656.'],
      ['Yaklaşmasınlar. Taşıyıcıyım.', 'They should keep back. I am a carrier.'],
    ],
    police_kill: [
      ['Memur ex. Yakasındaki kan karaciğerden.', 'Officer deceased. The blood on his collar is from the liver.'],
      ['Müdahaleye gerek kalmadı. Kapıdan sızıyor.', 'No intervention needed. He is leaking through the door.'],
    ],
    helicopter: [
      ['Ameliyat ışığı. Nihayet düzgün görüyorum.', 'A surgical lamp. At last I can see properly.'],
      ['Yukarıdan bakınca herkes karınca. Hastalıklı karınca.', 'From up there everyone is an ant. A sick ant.'],
    ],
    escaped: [
      ['Belirtiler geriledi. Hastalık değil, polis.', 'Symptoms have receded. The police, not the disease.'],
      ['İz kayboldu. Kuluçka dönemi başlıyor.', 'They lost the trail. Now it incubates.'],
    ],
    heavy_damage: [
      ['Maske çatladı. Artık siz de soluyorsunuz.', 'The mask has cracked. Now you are breathing it too.'],
      ['Sol akciğer söndü. Sağ zaten doluydu.', 'Left lung collapsed. The right was already full.'],
    ],
    low_hp: [
      ['Kendi teşhisim: geç kalınmış.', 'My own diagnosis: too late.'],
      ['Gagadan akıyor. Rengi siyah. İyi değil.', 'It is running out of the beak. Black. Not good.'],
    ],
    drift: [
      ['Kan yolda pıhtılaşıyor. Kaygan evre.', 'The blood is clotting on the road. Slippery stage.'],
      ['Yanal kuvvet. Midemdeki sıvı duvara vurdu.', 'Lateral force. The fluid in my stomach just hit the side.'],
    ],
    nitro: [
      ['Nabız {v}. Ölümcül doz.', 'Pulse {v}. Lethal dose.'],
      ['Adrenalin verildi. Rıza alınmadı.', 'Adrenaline administered. Consent not obtained.'],
    ],
    heal: [
      ['Yara dağlandı. Et kokusu normal.', 'Wound cauterised. The smell of meat is normal.'],
      ['Sülükler işini yaptı. Şiştiler.', 'The leeches did their work. They are full.'],
    ],
    frenzy: [
      ['TEDAVİ HERKESE UYGULANACAK. İSTİSNASIZ.', 'EVERYONE WILL BE TREATED. NO EXCEPTIONS.'],
      ['VEBA BEN İMİŞİM. HEP BENDİM.', 'IT WAS ME. THE PLAGUE WAS ALWAYS ME.'],
    ],
    busted: [
      ['Maskeyi çıkarırsanız hepimiz ölürüz. Çıkarın.', 'If you take off the mask we all die. Take it off.'],
      ['Notlarımı okumayın. İsimler var.', 'Do not read my notes. There are names.'],
    ],
    dead: [
      ['Ölüm saati... yazın... biri yazsın...', 'Time of death... write it... somebody...'],
      ['Kayıt... sona... erdi...', 'End... of... recording...'],
    ],
  },

  // Pulled out of a reservoir. Remembers water, cold, and who left the car.
  revenant: {
    start: [
      ['Ciğerlerim hâlâ su dolu. Konuşunca çıkıyor.', 'My lungs are still full of water. It comes out when I talk.'],
      ['Beni bu arabada buldular. Kapılar kilitliydi.', 'They found me in this car. The doors were locked.'],
      ['Üşüyorum. Siz neden üşümüyorsunuz?', 'I\'m cold. Why aren\'t you cold?'],
    ],
    cruising: [
      ['Saçım elimde kalıyor. Tutam tutam.', 'My hair is coming out. In handfuls.'],
      ['Suyun altı da böyle sessizdi.', 'It was quiet like this under the water.'],
      ['Balıklar gözlerden başlar.', 'Fish start with the eyes.'],
      ['Tırnaklarım camda kaldı. İçeriden çizmiştim.', 'I left my nails in the glass. I was scratching from the inside.'],
      ['O yolda duran... bana benziyor.', 'The one standing in the road... it looks like me.'],
    ],
    idle: [
      ['Durduk. O gece de böyle durmuştuk.', 'We stopped. We stopped like this that night too.'],
      ['Beni sen bıraktın. Hatırlamıyor musun?', 'You left me there. Don\'t you remember?'],
    ],
    kill: [
      ['Artık o da üşümüyor.', 'It isn\'t cold anymore.'],
      ['Son nefes. Ben kendiminkini yutmuştum.', 'Last breath. I swallowed mine.'],
      ['Gözleri açık kaldı. Kimse kapatmaz.', 'The eyes stayed open. Nobody ever closes them.'],
      ['{n} kişi. Hiçbiri o değil.', '{n} people. None of them is him.'],
    ],
    gore: [
      ['Dağıldı. Su da böyle dağıtır, ama yavaş.', 'It came apart. Water does that too. Slower.'],
      ['Sıcaktı. Sıcak neydi, unutmuşum.', 'It was warm. I\'d forgotten warm.'],
      ['Eli bileğimi tuttu. Kolu yoktu.', 'A hand grabbed my wrist. There was no arm on it.'],
    ],
    multi_kill: [
      ['Aşağıda yer çok. Hepsini alır.', 'There\'s plenty of room down there. It takes everyone.'],
      ['Ağızlarını açtılar. Ses çıkmadı. Bilirim.', 'Their mouths opened. No sound. I know that one.'],
      ['Kırmızı su. Yine kırmızı su.', 'Red water. Red water again.'],
    ],
    corpse: [
      ['Bırak yatsın. ...Bırakmadın.', 'Let it lie. ...You didn\'t.'],
      ['Şişmiş. Üç günlük gibi.', 'It\'s bloated. Like three days in.'],
    ],
    crawler: [
      ['Kıyıya sürünüyor. Kıyı yok.', 'It\'s crawling to the shore. There is no shore.'],
      ['Ben de bağırmıştım. Kimse durmadı.', 'I screamed too. Nobody stopped.'],
    ],
    near_miss: [
      ['İçimden geçti. Hissetmedim.', 'It went through me. I didn\'t feel it.'],
      ['Son gördüğüm de farlardı.', 'Headlights. That\'s the last thing I saw, too.'],
    ],
    building_smash: [
      ['Evlerin de boğulduğunu duyuyorum.', 'I can hear houses drown.'],
      ['Duvar içinden biri vuruyordu. Durdu.', 'Someone was knocking inside the wall. They stopped.'],
    ],
    ramp_jump: [
      ['Köprüden de böyle uçmuştuk.', 'This is how we left the bridge.'],
      ['Şimdi su gelecek. Nefesini tut.', 'Now comes the water. Hold your breath.'],
    ],
    police_chase: [
      ['O gece gelmediler. Şimdi mi geliyorlar?', 'They didn\'t come that night. They come now?'],
      ['Beni aramayı üçüncü gün bıraktınız.', 'You stopped looking for me on the third day.'],
    ],
    police_kill: [
      ['Dosyamı kapatan oydu.', 'He was the one who closed my file.'],
      ['Mavi ışık suyun altında da yanar.', 'Blue lights keep flashing under water.'],
    ],
    helicopter: [
      ['Arama ışığı. Çok geç kaldınız.', 'A search light. You\'re very late.'],
      ['Yukarıdan suya bakıyorlardı. Beni görmediler.', 'They looked down at the water. They didn\'t see me.'],
    ],
    escaped: [
      ['Yine unuttular beni.', 'They forgot me again.'],
      ['Sessiz. Dip gibi.', 'Quiet. Like the bottom.'],
    ],
    heavy_damage: [
      ['Çatladım. İçimden su geliyor. Siyah.', 'I\'ve cracked. There\'s water coming out. Black.'],
      ['Kaburgam açıldı. İçinde yosun var.', 'My ribs opened. There\'s weed in there.'],
    ],
    low_hp: [
      ['Yine dolmaya başladı araba.', 'The car\'s filling up again.'],
      ['Kapı açılmıyor. Kapı açılmıyor. Kapı açılmıyor.', 'The door won\'t open. The door won\'t open. The door won\'t open.'],
    ],
    drift: [
      ['O virajı da böyle almıştık.', 'We took that bend just like this.'],
      ['Tekerler tutmuyor. Tutmamıştı.', 'The tyres won\'t hold. They didn\'t hold.'],
    ],
    nitro: [
      ['Yavaşla dedim. O da dinlemedi.', 'I said slow down. He didn\'t listen either.'],
      ['{v}. Tam bu hızdaydık.', '{v}. That\'s exactly how fast we were going.'],
    ],
    heal: [
      ['Derimi geri diktiler. Islak dikiş tutmaz.', 'They sewed my skin back. Wet stitches don\'t hold.'],
      ['Isındım bir an. Kötü işaret.', 'I felt warm for a second. That\'s a bad sign.'],
    ],
    frenzy: [
      ['HEPİNİZ BENİMLE AŞAĞI GELİYORSUNUZ.', 'YOU ARE ALL COMING DOWN WITH ME.'],
      ['HATIRLADIM. YÜZÜNÜ HATIRLADIM.', 'I REMEMBER. I REMEMBER YOUR FACE.'],
    ],
    busted: [
      ['Adımı sorun. Bir kere sorun.', 'Ask my name. Just once. Ask.'],
      ['Beni kuru bir yere koyun. Lütfen.', 'Put me somewhere dry. Please.'],
    ],
    dead: [
      ['Yine... su...', 'Water... again...'],
      ['Bu sefer... tut elimi...', 'This time... hold my hand...'],
    ],
  },
};

const recent: string[] = [];

export interface LineContext {
  kills: number;
  police: number;
  speedKmh: number;
}

/** Picks a line that has not been heard lately. Lines with {n} only appear once the number means something. */
export function pickDriverLine(driverId: DriverId, category: DriverLineCategory, ctx: LineContext): { text: string; duration: number } {
  const bank = (DRIVER_LINE_BANKS[driverId] ?? DRIVER_LINE_BANKS.butcher)[category];
  const pool = bank.filter((l) => !l[0].includes('{n}') || ctx.kills >= 5);
  const fresh = pool.filter((l) => !recent.includes(l[0]));
  const from = fresh.length ? fresh : pool;
  const line = from[Math.floor(Math.random() * from.length)];
  recent.push(line[0]);
  if (recent.length > 24) recent.shift();
  const text = (getLang() === 'tr' ? line[0] : line[1])
    .replace('{n}', String(ctx.kills))
    .replace('{p}', String(ctx.police))
    .replace('{v}', String(Math.round(ctx.speedKmh)));
  // Reading time: slow enough to sink in while driving
  return { text, duration: Math.min(4.6, 1.6 + text.length * 0.045) };
}
