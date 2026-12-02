// Arşiv: baştan sona bütün çalışmalar, gizli sayfa /arsiv/ için. Kaynaklar tasarım klasöründe; bu araç web
// kopyalarını public/arsiv altına yazar ve src/data/arsiv.json'u üretir.
//   görsel: <bölüm>/<ad>.webp (uzun kenar en çok 1600) ve <ad>-k.webp (ızgara, yükseklik 360)
//   dönüş:  donus/<ad>.webp (24 ya da 48 karelik şerit, saydam) ve <ad>-k.webp (ilk kare)
//   film:   film/<ad>.mp4 ve <ad>-k.webp (afiş)
// Bölümler kategorilere ayrılır (KATEGORILER); sayfada bu sırayla, kategori başlıkları altında durur.
// Yeni işlerde klasör taranmaz, açık liste verilir ([dosya, başlık]): yanlarında referans fotoğrafları ve
// karşılaştırmalar duruyor, onlar arşive girmez.
// Yalnız kaynağı yeni olanlar yeniden yazılır; artık kaynağı olmayan çıktılar silinir.
// kullanım: node tools/arsiv.mjs        (kök değişirse: TASARIM_KOK=... PROJE_KOK=... node tools/arsiv.mjs)
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const T = process.env.TASARIM_KOK ?? 'C:/projects/beton-obje/tasarim';
const R = `${T}/renderlar`, G = `${T}/giyim`, K = `${T}/arsiv-kaynak`, KL = `${T}/kalip`;
const P = process.env.PROJE_KOK ?? 'C:/projects';
const KM = `${P}/kemik-mikrofon`, KK = `${P}/motive-mikrofon`;
const CIKTI = 'public/arsiv';
const DONEM = '21 Kasım – 1 Aralık 2026';
// giris-tablo ve giris-*-son: girişteki 19. yüzyıl tablosu (bizim işimiz değil)
// karsilastir/olcum/ust_uste/analiz/ref_: referans fotoğrafı içeren karşılaştırma ve ölçüm görselleri
const HARIC = [/-4k$/, /^giris-tablo/, /^giris-(yatay|dikey)-son$/, /onizleme/, /@2x$/, /-maske$/,
  /karsilastir|olcum|ust_uste|analiz|^ref_/];
// Rötuş: bazı görsellerde model köşeye uydurma marka yazısı koymuş; çevresindeki zeminle doldurulur.
// [yön, x0, y0, x1, y1] (0-1). dikey: üst ve alt komşu satır arası, yatay: sol ve sağ komşu sütun arası.
const ROTUS = {
  'giris/t7-v2-dalgakiran-1': [['dikey', 0.30, 0.95, 0.70, 0.978]],
  'giris/t7-v2-dalgakiran-2': [['dikey', 0.80, 0.972, 0.992, 0.993]],
  'giris/t7-v2-keson-1': [['dikey', 0.30, 0.95, 0.70, 0.978]],
  'giris/t7-v2-rihtim-1': [['dikey', 0.30, 0.95, 0.70, 0.978]],
  'atolye/donati-2': [['yatay', 0.48, 0.924, 0.531, 0.946], ['yatay', 0.60, 0.906, 0.646, 0.931]],
};

const KATEGORILER = [
  { id: 'k-beton', ad: 'Beton objeler', not: 'Tepsi, tabla ve küllük. 3B baskı modelden silikon kalıp, kalıptan beton.' },
  { id: 'k-mikrofon', ad: 'Mikrofon tutucular', not: 'Mikrofona takılan bayraklar: 3B baskı plaka ve yarık bilezik.' },
  { id: 'k-koleksiyon', ad: 'Koleksiyon 01', not: 'Liman, Katedral ve Fabrika. İlk çizimlerden vizyona.' },
  { id: 'k-giyim', ad: 'Giyim', not: 'Desenler, çizimler, fotoğraflar ve Seri 2.' },
  { id: 'k-giris', ad: 'Giriş ve mühür', not: 'Sitenin giriş sahnesi, mühür ve giriş filmi.' },
];

// tabla çekimleri: altı renk grubu, her renk açıdan ve tepeden, iki logo yakın çekimi, pano
const RENKLER = [['asfalt', 'Asfalt'], ['kaldirim', 'Kaldırım'], ['adacayi', 'Adaçayı'], ['bogaz', 'Boğaz'], ['simit', 'Simit'], ['zeytin', 'Zeytin']];
const cekimler = (kl) => [
  ['grup', 'Altı renk'],
  ...RENKLER.map(([r, a]) => [`aci_${r}`, `${a} · açı`]),
  ...RENKLER.map(([r, a]) => [`ust_${r}`, `${a} · tepeden`]),
  ['detay_asfalt', 'Asfalt · logo'], ['detay_kaldirim', 'Kaldırım · logo'], ['pano_son', 'Pano'],
].map(([d, b]) => [kl ? `${kl}/${d}.jpg` : `${d}.jpg`, b]);
const gorunus = (v, ekler = []) => [[`${v}_aci.png`, 'Açı'], [`${v}_ust.png`, 'Tepeden'], [`${v}_arka.png`, 'Arka'], ...ekler];

const BOLUMLER = [
  // ---- Beton objeler ----
  { id: 'karo', kat: 'k-beton', ad: 'Karo tepsi · kalıp', tarih: '25 Kasım 2026',
    not: 'Karo derzli tepsinin kalıbı, 203 × 165 × 38 mm. İlk sürüm doğrudan beton kalıbı; ikincisi 3B baskı ana model ve silikon kalıp.',
    gruplar: [
      { ad: 'Silikon ana kalıp', on: 'silikon', kaynak: `${KL}/karo-tepsi/cikti/onizleme`, dosyalar: [
        ['karo_silikon_ana_kalip_pano.png', 'Pano'], ['1_patlatilmis.png', 'Parçalar'], ['2_kesit.png', 'Kesit'],
        ['3_silikon_kalip.png', 'Silikon kalıp'], ['4_baski_yerlesimi.png', 'Baskı yerleşimi'], ['5_model_kose.png', 'Model · köşe'],
        ['6_beton_tepsi.png', 'Beton tepsi']] },
      { ad: 'İlk sürüm · beton kalıbı', on: 'v1', kaynak: `${KL}/karo-tepsi/arsiv/beton-kalibi-v1/cikti/onizleme`, dosyalar: [
        ['karo_tepsi_kalip_pano.png', 'Pano'], ['1_patlatilmis.png', 'Parçalar'], ['2_kesit.png', 'Kesit'], ['3_dokum_on.png', 'Döküm · ön'],
        ['4_dokum_ust.png', 'Döküm · üst'], ['5_baski_yerlesimi.png', 'Baskı yerleşimi'], ['6_kalip_ic_kose.png', 'Kalıp · iç köşe'],
        ['7_dokum_kose.png', 'Döküm · köşe']] },
    ] },
  { id: 'sokak', kat: 'k-beton', ad: 'Sokak tabla', tarih: '30 Kasım – 1 Aralık 2026',
    not: 'Karo derzli çakmak tablası, 178 × 127 × 38 mm. Altı renk; grafiti havuzun içinde, kemik logo alt sırada gömme.',
    gruplar: [
      { on: 'son', kaynak: `${KL}/sokak-tabla/renderlar/son`, dosyalar: cekimler() },
      { ad: 'Grafiti', on: 'grafiti', kaynak: `${KL}/sokak-tabla/grafiti`, dosyalar: [['pano.png', 'Grafiti panosu']] },
      { ad: 'İkinci tur · grafiti dış yüzde', on: 'tur2', kaynak: `${KL}/sokak-tabla/renderlar/onizleme`, dosyalar: [
        ['grup_on.png', 'Altı renk'], ['aci_bogaz_on.png', 'Boğaz · açı'], ['aci_simit_on.png', 'Simit · açı'], ['aci_zeytin_on.png', 'Zeytin · açı'],
        ['ust_asfalt_on.png', 'Asfalt · tepeden'], ['ust_kaldirim_on.png', 'Kaldırım · tepeden'], ['ust_adacayi_on.png', 'Adaçayı · tepeden'],
        ['detay_kaldirim_on.png', 'Kaldırım · logo'], ['pano_on.png', 'Pano'], ['pano_on2.png', 'Pano · 2']] },
      { ad: 'Şekil', on: 'sekil', kaynak: `${KL}/sokak-tabla/onizleme`, dosyalar: [['aci_acik.png', 'Açı'], ['ust_acik.png', 'Tepeden']] },
    ] },
  { id: 'meydan', kat: 'k-beton', ad: 'Meydan tabla', tarih: '1 Aralık 2026',
    not: 'Tek havuzlu karo derzli tabla, 203 × 165 × 38 mm. Sokak tablanın altı rengi ve grafiti dili.',
    gruplar: [
      { on: 'son', kaynak: `${KL}/meydan-tabla/renderlar/son`, dosyalar: cekimler() },
      { ad: 'Grafiti', on: 'grafiti', kaynak: `${KL}/meydan-tabla/grafiti`, dosyalar: [['pano.png', 'Grafiti panosu']] },
      { ad: 'Şekil', on: 'sekil', kaynak: `${KL}/meydan-tabla/cikti`, dosyalar: [['aci_gri.png', 'Açı'], ['ust_gri.png', 'Tepeden']] },
    ] },
  { id: 'rampa', kat: 'k-beton', ad: 'Rampa küllük', tarih: '1 Aralık 2026',
    not: 'Kaykay parkı küllük, 136 × 102 × 35 mm: merdiven, kaldırım, quarter pipe ve koping. Her ölçü 17 mm karonun katı. Prototip: önce şekil, renk sonra.',
    gruplar: [
      { ad: 'v5 · rampa ve gerçekçi bitişler', on: 'v5', kaynak: `${KL}/rampa-kul/onizleme`, dosyalar: gorunus('v5', [
        ['v5_yakin1.png', 'Yakın · merdiven'], ['v5_yakin2.png', 'Yakın · koping ucu'], ['v5_yakin3.png', 'Yakın · dış köşe']]) },
      { ad: 'v4 · 17 mm karo modülü', on: 'v4', kaynak: `${KL}/rampa-kul/onizleme`, dosyalar: gorunus('v4', [
        ['v4_yakin1.png', 'Yakın · merdiven'], ['v4_yakin2.png', 'Yakın · uç köşe ve yuva']]) },
      { ad: 'v3 · işçilik', on: 'v3', kaynak: `${KL}/rampa-kul/onizleme`, dosyalar: gorunus('v3', [
        ['v3_yakin1.png', 'Yakın · merdiven'], ['v3_yakin2.png', 'Yakın · uç köşe ve yuva']]) },
      { ad: 'v2 · sadeleşme', on: 'v2', kaynak: `${KL}/rampa-kul/onizleme`, dosyalar: gorunus('v2') },
      { ad: 'v1 · ilk şekil ve renk', on: 'v1', kaynak: `${KL}/rampa-kul`, dosyalar: [
        ['onizleme/aci_gri.png', 'Gri · açı'], ['onizleme/ust_gri.png', 'Gri · tepeden'], ...cekimler('renderlar/son'),
        ['grafiti/pano.png', 'Grafiti panosu']] },
      { ad: 'İlk öneri · Avlu', on: 'avlu', kaynak: `${KL}/avlu-tabla`, dosyalar: [
        ['onizleme/aci_gri.png', 'Açı'], ['onizleme/ust_gri.png', 'Tepeden'], ['eskiz/bobrek_eskiz.png', 'Havuz eskizi'],
        ['eskiz/bobrek_eskiz2.png', 'Havuz eskizi · 2']] },
    ] },
  // ---- Mikrofon tutucular ----
  { id: 'kemik-x', kat: 'k-mikrofon', ad: 'Kemik X', tarih: '30 Kasım 2026',
    not: 'Çapraz kemik plaka: SAVANA / SEASON, ortada yıldız, başlar 15° geride. Yarık bilezik mikrofona takılır, kama plakanın arkasına oturur. Bugünkü logo bu plakadan çıktı.',
    gruplar: [
      { on: 'son', kaynak: `${KM}/onizleme`, dosyalar: [['03_on_180.png', 'Ön'], ['04_montaj.png', 'Mikrofonda'],
        ['05_arka_bilezik.png', 'Arka · bilezik'], ['06_baski_yerlesimi.png', 'Baskı yerleşimi']] },
      { ad: 'Logo', on: 'logo', kaynak: KM, dosyalar: [['logo/pano-v10.png', 'Pano'], ['logo/savana-season-kemik-v10.png', 'Logo'],
        ['onizleme/08_logo_v9_v10.png', 'v9 ve v10']] },
    ] },
  { id: 'kalp', kat: 'k-mikrofon', ad: 'Kalp', tarih: '30 Kasım 2026',
    not: 'Kalp logolu plaka, iki renk baskı: siyah zemin, pembe logo. İkinci sürümde kırık kırmızı kalp ve mikrofonu saran 20° kıvrım.',
    gruplar: [
      { ad: 'İlk sürüm', on: 'v1', kaynak: `${KK}/onizleme`, dosyalar: [['00_pano.png', 'Pano'], ['03_on_180.png', 'Ön'],
        ['04_montaj.png', 'Mikrofonda'], ['05_arka_bilezik.png', 'Arka · bilezik'], ['06_baski_yerlesimi.png', 'Baskı yerleşimi']] },
      { ad: 'İkinci sürüm · kıvrık ve kırık kalp', on: 'v2', kaynak: `${KK}/onizleme`, dosyalar: [['13_pano_v2.png', 'Pano'],
        ['09_v1_egik_montaj.png', 'Kıvrık · mikrofonda'], ['10_v2_kirik_montaj.png', 'Kırık kalp · mikrofonda'],
        ['11_v2_kirik_on.png', 'Kırık kalp · ön'], ['12_ust_sarma.png', 'Üstten · kıvrım']] },
    ] },
  // ---- Koleksiyon 01 ----
  { id: 'liman', kat: 'k-koleksiyon', ad: 'Liman · ilk çizimler', tarih: '21 Kasım 2026',
    not: 'İlk modeller. Tetrapod, keson, iskele babası, silo, rıhtım, antifer ve fener.',
    gruplar: [{ kaynak: [R] }] },
  { id: 'beyaz-beton', kat: 'k-koleksiyon', ad: 'Beyaz beton', tarih: '21 Kasım 2026',
    not: 'Tuz beyazı beton, koyu harçlı karo derzi. Kaba beton zeminde stüdyo çekimleri.',
    gruplar: [{ kaynak: [`${R}/foto`] }] },
  { id: 'yuzeyler', kat: 'k-koleksiyon', ad: 'Yüzeyler', tarih: '21 Kasım 2026',
    not: 'Aynı parçalar, altı yüzey: Tuz, Tuz-biber, İşaret, Renk, Serpinti, Su hattı.',
    gruplar: [{ kaynak: [`${R}/kaplama`] }] },
  { id: 'ilk-vitrin', kat: 'k-koleksiyon', ad: 'İlk vitrin', tarih: '21 Kasım 2026',
    not: 'İlk vitrinin bütün görselleri: her parça, her yüzey, iki açıdan.',
    gruplar: [{ kaynak: [`${R}/site`] }] },
  { id: 'kullanim', kat: 'k-koleksiyon', ad: 'Kullanım', tarih: '21 Kasım 2026',
    not: 'Masada, rafta, gece ışığında. Her sahne başka bir zeminde.',
    gruplar: [{ kaynak: [`${R}/kullanim-web`] }] },
  { id: 'katedral', kat: 'k-koleksiyon', ad: 'Katedral ve Grafit', tarih: '22 Kasım 2026',
    not: 'Beş gotik parça ve Grafit: koyu, lüks gri beton.',
    gruplar: [{ kaynak: [`${R}/katedral-web`, `${R}/site2-web`] }] },
  { id: 'donus', kat: 'k-koleksiyon', ad: 'Stüdyo dönüşleri', tarih: '22 Kasım 2026', tur: 'donus',
    not: 'Her parça, her yüzey, kendi ekseninde. Sürükle, döndür.',
    gruplar: 'donus' },
  { id: 'renk-krom', kat: 'k-koleksiyon', ad: 'Renk ve Krom', tarih: '22 Kasım 2026',
    not: 'Her parçaya kendi rengi; lansman için Krom.',
    gruplar: [{ kaynak: [`${R}/site3-web`] }] },
  { id: 'atolye', kat: 'k-koleksiyon', ad: 'Atölye ve Fabrika', tarih: '22 Kasım 2026',
    not: 'Döküm, kesim, kazıma. Fabrika serisinin ilk taslakları.',
    gruplar: [{ kaynak: [`${R}/konsept`] }] },
  { id: 'vizyon', kat: 'k-koleksiyon', ad: 'Vizyon', tarih: '22 Kasım 2026',
    not: 'Yalnız beton, yalnız çelik. On yedi nesne ve üç kampanya.',
    gruplar: [{ kaynak: [`${R}/vizyon`] }] },
  { id: 'giris', kat: 'k-giris', ad: 'Giriş ve mühür', tarih: '22 Kasım 2026',
    not: 'Giriş sahnesi, yanan haç mührü ve V2 parçaları; bütün denemeler.',
    gruplar: [5, 6, 7, 8].map((n) => ({ ad: `${n}. tur`, on: `t${n}`, kaynak: [`${R}/tur${n}`] })) },
  { id: 'film', kat: 'k-giris', ad: 'Giriş filmi', tarih: '22 Kasım 2026', tur: 'film',
    not: 'Mum ışığında giriş döngüsü, ilk denemeden son hâline.',
    gruplar: 'film' },
  { id: 'giyim-cizim', kat: 'k-giyim', ad: 'Giyim · çizimler', tarih: '22 Kasım 2026',
    not: 'İlk desenler, çizimler ve ayrıntılar.',
    gruplar: [{ ad: 'Desenler', kaynak: [`${G}/desen`] }, { ad: 'Çizimler', kaynak: [`${G}/cizim`] }, { ad: 'Ayrıntılar', kaynak: [`${G}/detay`] }] },
  { id: 'giyim-foto', kat: 'k-giyim', ad: 'Giyim · fotoğraflar', tarih: '22 Kasım 2026',
    not: 'Boxer ve şortların ilk fotoğrafları, ardından ikinci seri.',
    gruplar: [{ kaynak: [`${G}/foto`] }] },
  { id: 'giyim-seri2', kat: 'k-giyim', ad: 'Giyim · Seri 2', tarih: '22 Kasım 2026',
    not: 'Boxer, şort, motokros forması ve arazi kaskı.',
    gruplar: [{ kaynak: [`${G}/seri2/foto`] }] },
];

// ---- adlar ve sıralama ----
const URUN = {
  'bandana-boxer': 'Bandana Boxer', 'bandana-sort': 'Bandana Şort', 'kamuflaj-boxer': 'Kamuflaj Boxer',
  'kamuflaj-sort': 'Kamuflaj Şort', 'muhur-boxer': 'Mühür Boxer', 'muhur-sort': 'Mühür Şort', 'moto-forma': 'Moto Forma',
  'arazi-kaski': 'Arazi Kaskı', 'esofman-alt': 'Eşofman altı', 'esofman-ceket': 'Eşofman ceketi',
  forma: 'Yarış Forması', kapusonlu: 'Kapüşonlu', tisort: 'Tişört', sapka: 'Şapka', kargo: 'Kargo Pantolon', mont: 'Şişme Mont',
  bandana: 'Bandana', kamuflaj: 'Kamuflaj', paisley: 'Paisley',
};
const AD = {
  koleksiyon: 'Koleksiyon', katedral: 'Katedral', kapak: 'Kapak', kampanya: 'Kampanya', atolye: 'Atölye', dokum: 'Döküm',
  makro: 'Yakın plan', giris: 'Giriş', amblem: 'Mühür', muhur: 'Mühür', alev: 'Alev', kullanim: 'Kullanım',
  kemer: 'Kemer', payanda: 'Payanda', sapel: 'Şapel', gul: 'Gül', demet: 'Demet',
  dalgakiran: 'Dalgakıran', baba: 'Baba', keson: 'Keson', silo: 'Silo', rihtim: 'Rıhtım', antifer: 'Antifer', fener: 'Fener',
  kiris: 'Kiriş', somun: 'Somun', percin: 'Perçin', flans: 'Flanş', donati: 'Donatı', baca: 'Baca', kule: 'Kule', zincir: 'Zincir',
  detay: 'Ayrıntı', bel: 'bel', etiket: 'etiket', kordon: 'kordon', yama: 'yama',
  aci: 'açı', ust: 'üst', arka: 'arka', pano: 'pano', nis: 'niş', kab: 'kabartma', kabartma: 'kabartma',
  dikey: 'dikey', yatay: 'yatay', son: 'son', sb: 'kara-beyaz', celik: 'çelik', a: 'A', b: 'B', c: 'C',
  beyaz: 'Tuz', tuzbiber: 'Tuz-biber', isaret: 'İşaret', palet: 'Renk', serpinti: 'Serpinti', suhatti: 'Su hattı',
  grafit: 'Grafit', lansman: 'Krom', brut: 'Brüt', kara: 'Kara', kemik: 'Kemik', beton: 'Beton', savana: 'Savana',
  fabrika: 'Fabrika', liman: 'Liman', kaplama: 'Yüzey panosu',
};
const ALT = { detay: 'ayrıntı', kullanim: 'kullanım', kapak: 'kapak', koleksiyon: 'koleksiyon' }; // ilk sözcük değilse
const SIRA = ['koleksiyon', 'katedral', 'kapak', 'kampanya', 'atolye', 'dokum', 'makro', 'giris', 'amblem', 'muhur', 'alev',
  'kemer', 'payanda', 'sapel', 'gul', 'demet', 'dalgakiran', 'baba', 'keson', 'silo', 'rihtim', 'antifer', 'fener',
  'kiris', 'somun', 'percin', 'flans', 'donati', 'baca', 'kule', 'zincir', 'kullanim',
  'bandana', 'kamuflaj', 'paisley', 'bandana-boxer', 'bandana-sort', 'kamuflaj-boxer', 'kamuflaj-sort', 'muhur-boxer',
  'muhur-sort', 'moto-forma', 'arazi-kaski', 'forma', 'esofman-ceket', 'esofman-alt', 'kapusonlu', 'tisort', 'sapka',
  'kargo', 'mont', 'detay'];
const GORUNUS = ['', 'ana', 'aci', 'ust', 'arka', 'detay', 'kullanim', 'kapak', 'pano'];
const YUZEY = ['beyaz', 'tuzbiber', 'isaret', 'palet', 'serpinti', 'suhatti', 'grafit', 'brut', 'kara', 'lansman',
  'kemik', 'savana', 'beton'];

// kaynak adından tohum ve deneme eklerini atar: amblem-sb-5012 → amblem-sb, giris-kab-s800-9401 → giris-kab
const kok = (ad) => ad.replace(/\.(png|jpe?g|webp|mp4)$/i, '').replace(/-\d{2,4}$/, '').replace(/-[sg]\d{2,3}$/, '');
const parcala = (k) => {
  const t = k.split('-');
  const v2 = t[0] === 'v2' ? t.shift() : null;
  const urun = URUN[`${t[0]}-${t[1]}`] ? `${t.shift()}-${t.shift()}` : t.shift();
  return { v2, urun, geri: t };
};
const sira = (liste, x) => { const i = liste.indexOf(x); return i < 0 ? 99 : i; };
function anahtar(k) {
  const { urun, geri } = parcala(k);
  const g = geri.map((x) => sira(GORUNUS, x)).filter((x) => x < 99);
  const y = geri.map((x) => sira(YUZEY, x)).filter((x) => x < 99);
  return [sira(SIRA, urun), g.length ? Math.min(...g) : 0, y.length ? Math.min(...y) : 0, k];
}
function karsilastir(a, b) {
  const x = anahtar(a.kok), y = anahtar(b.kok);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x[3] < y[3] ? -1 : x[3] > y[3] ? 1 : a.dosya.localeCompare(b.dosya);
}
function etiket(k) {
  const { v2, urun, geri } = parcala(k);
  const bas = URUN[urun] ?? AD[urun] ?? urun;
  return [v2 ? `${bas} V2` : bas, ...geri.filter((x) => x !== 'ana').map((x) => ALT[x] ?? AD[x] ?? x)].join(' · ');
}

// ---- dosya işleri ----
const yazilan = new Set();
let yeni = 0;
const eski = (kaynak, hedef) => !existsSync(hedef) || statSync(hedef).mtimeMs < statSync(kaynak).mtimeMs;
const gorselMi = (f) => /\.(png|jpe?g|webp)$/i.test(f);
function liste(klasor, uzanti = gorselMi) {
  if (!existsSync(klasor)) { console.warn('YOK', klasor); return []; }
  return readdirSync(klasor).filter((f) => uzanti(f) && statSync(join(klasor, f)).isFile());
}
// açık liste: [dosya, başlık]; dosya grubun kaynak klasörüne göre ya da tam yol. HARIC burada da geçerli.
function acikListe(g) {
  return g.dosyalar.flatMap(([yol, baslik]) => {
    const tam = /^[A-Za-z]:\//.test(yol) ? yol : `${g.kaynak}/${yol}`;
    const i = tam.lastIndexOf('/');
    const d = { kl: tam.slice(0, i), dosya: tam.slice(i + 1), baslik };
    d.kok = kok(d.dosya);
    if (!existsSync(tam)) { console.warn('YOK', tam); return []; }
    if (HARIC.some((r) => r.test(d.kok))) { console.warn('HARİÇ', tam); return []; }
    return [d];
  });
}
function hedefYol(...p) {
  const y = join(CIKTI, ...p).replace(/\\/g, '/');
  mkdirSync(y.slice(0, y.lastIndexOf('/')), { recursive: true });
  yazilan.add(y);
  return y;
}
const webYol = (y) => y.replace(/^public\//, '');

async function kaynakAc(kaynak, rotus) {
  const m = await sharp(kaynak).metadata();
  const duz = () => (m.hasAlpha ? sharp(kaynak).flatten({ background: '#f2f1ee' }) : sharp(kaynak));
  if (!rotus) return duz;
  const { data, info } = await duz().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, C = info.channels;
  let tohum = 7;
  const gurultu = () => ((tohum = (tohum * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5) * 6;
  for (const [yon, x0, y0, x1, y1] of rotus) {
    const X0 = Math.round(x0 * W), X1 = Math.min(W - 2, Math.round(x1 * W)), Y0 = Math.round(y0 * H), Y1 = Math.min(H - 2, Math.round(y1 * H));
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const [a, b, t] = yon === 'dikey'
        ? [(Y0 - 1) * W + x, (Y1 + 1) * W + x, (y - Y0 + 1) / (Y1 - Y0 + 2)]
        : [y * W + X0 - 1, y * W + X1 + 1, (x - X0 + 1) / (X1 - X0 + 2)];
      const n = gurultu();
      for (let c = 0; c < C; c++) {
        const v = data[a * C + c] * (1 - t) + data[b * C + c] * t;
        data[(y * W + x) * C + c] = Math.max(0, Math.min(255, Math.round(v + n * Math.min(1, v / 60)))); // karanlıkta doku yok
      }
    }
  }
  return () => sharp(data, { raw: { width: W, height: H, channels: C } });
}

async function durgun(kaynak, bolum, ad) {
  const b = hedefYol(bolum, `${ad}.webp`), k = hedefYol(bolum, `${ad}-k.webp`);
  const ac = await kaynakAc(kaynak, ROTUS[`${bolum}/${ad}`]);
  if (eski(kaynak, b)) { await ac().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 74, effort: 5 }).toFile(b); yeni++; }
  if (eski(kaynak, k)) await ac().resize({ height: 360, withoutEnlargement: true }).webp({ quality: 70, effort: 5 }).toFile(k);
  const [mb, mk] = await Promise.all([sharp(b).metadata(), sharp(k).metadata()]);
  return { b: webYol(b), k: webYol(k), w: mb.width, h: mb.height, kw: mk.width, kh: mk.height };
}

function kopya(kaynak, ...p) {
  const h = hedefYol(...p);
  if (eski(kaynak, h)) { copyFileSync(kaynak, h); yeni++; }
  return h;
}

async function havuz(isler, n) {
  const sonuc = new Array(isler.length);
  let sira = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (sira < isler.length) { const i = sira++; sonuc[i] = await isler[i](); } }));
  return sonuc;
}

// ---- bölümleri kur ----
const sonuc = [];
for (const bol of BOLUMLER) {
  let gruplar = [];
  if (bol.gruplar === 'donus') {
    // kapak dönüşleri (48 kare) önde, sonra parça parça; her grubun içinde yüzey sırası
    const kl = `${K}/donus`;
    const adlar = liste(kl, (f) => /\.webp$/.test(f) && !f.endsWith('-k.webp')).map((f) => f.replace(/\.webp$/, ''));
    const kume = new Map();
    for (const ad of adlar) {
      const k48 = ad.endsWith('-48');
      const [urun, yuzey] = ad.replace(/-48$/, '').split('-');
      const g = k48 ? 'Kapak dönüşleri · 48 kare' : AD[urun];
      if (!kume.has(g)) kume.set(g, { ad: g, s: k48 ? -1 : sira(SIRA, urun), ogeler: [] });
      kume.get(g).ogeler.push({
        id: `${bol.id}-${ad}`, tur: 'donus', ad: `${AD[urun]} · ${AD[yuzey]}`, kare: k48 ? 48 : 24, sutun: k48 ? 8 : 6,
        b: webYol(kopya(`${kl}/${ad}.webp`, 'donus', `${ad}.webp`)),
        k: webYol(kopya(`${kl}/${ad}-k.webp`, 'donus', `${ad}-k.webp`)),
        w: 480, h: 600, kw: 288, kh: 360, s: sira(YUZEY, yuzey),
      });
    }
    gruplar = [...kume.values()].sort((a, b) => a.s - b.s).map((g) => ({ ad: g.ad, ogeler: g.ogeler.sort((a, b) => a.s - b.s) }));
  } else if (bol.gruplar === 'film') {
    const FILM = [
      ['giris-3cbc5ab-yatay', 'İlk döngü · yatay'], ['giris-3cbc5ab-dikey', 'İlk döngü · dikey'],
      ['giris-cbc574e-yatay', 'Seçilen sahne · yatay'], ['giris-cbc574e-dikey', 'Seçilen sahne · dikey'],
      ['ham-deneme-yatay', 'Hareket denemesi · ham'], ['ham-yatay-sakin', 'Sakin hareket · ham'],
      ['giris-7f9c99b-yatay', 'Alev, duman ve ışık · yatay'], ['giris-7f9c99b-dikey', 'Alev, duman ve ışık · dikey'],
    ];
    const ogeler = [];
    for (const [ad, baslik] of FILM) {
      const kaynak = `${K}/film/${ad}.mp4`;
      if (!existsSync(kaynak)) { console.warn('YOK', kaynak); continue; }
      const temiz = ad.replace('3cbc5ab', '1').replace('cbc574e', '2').replace('7f9c99b', '3'); // sürüm sırası
      const v = kopya(kaynak, 'film', `${temiz}.mp4`);
      const k = hedefYol('film', `${temiz}-k.webp`);
      if (eski(kaynak, k)) {
        const gecici = join(tmpdir(), `arsiv-${temiz}.png`);
        execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', '1', '-i', kaynak, '-frames:v', '1', gecici]);
        await sharp(gecici).resize({ height: 360 }).webp({ quality: 72 }).toFile(k);
        rmSync(gecici);
      }
      const mk = await sharp(k).metadata();
      const [w, h] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', kaynak]).toString().trim().split(',').map(Number);
      ogeler.push({ id: `${bol.id}-${temiz}`, tur: 'film', ad: baslik, b: webYol(v), k: webYol(k), w, h, kw: mk.width, kh: mk.height });
    }
    gruplar = [{ ad: null, ogeler }];
  } else {
    for (const g of bol.gruplar) {
      const acik = Array.isArray(g.dosyalar);
      const dosyalar = acik ? acikListe(g) : g.kaynak.flatMap((kl) => liste(kl).map((f) => ({ kl, dosya: f, kok: kok(f) })))
        .filter((d) => !HARIC.some((r) => r.test(d.kok)))
        .sort(karsilastir);
      const say = new Map();
      for (const d of dosyalar) say.set(d.kok, (say.get(d.kok) ?? 0) + 1);
      const sayac = new Map();
      const isler = [];
      for (const d of dosyalar) {
        let ad = acik ? d.kok.toLowerCase().replace(/[^a-z0-9]+/g, '-') : d.kok, baslik = d.baslik ?? etiket(d.kok);
        if (say.get(d.kok) > 1) {
          const n = (sayac.get(d.kok) ?? 0) + 1;
          sayac.set(d.kok, n);
          ad += `-${n}`;
          baslik += ` · ${n}`;
        }
        if (g.on) ad = `${g.on}-${ad}`;
        isler.push(async () => ({ id: `${bol.id}-${ad}`, tur: 'resim', ad: baslik, ...(await durgun(`${d.kl}/${d.dosya}`, bol.id, ad)) }));
      }
      const ogeler = await havuz(isler, 6);
      gruplar.push({ ad: g.ad ?? null, ogeler });
    }
  }
  const sayi = gruplar.reduce((t, g) => t + g.ogeler.length, 0);
  for (const g of gruplar) for (const o of g.ogeler) delete o.s;
  sonuc.push({ id: bol.id, kat: bol.kat, ad: bol.ad, tarih: bol.tarih, not: bol.not, tur: bol.tur ?? 'resim', sayi, gruplar });
  console.log(`${bol.kat} · ${bol.ad}: ${sayi}`);
}

// kategori sırasına diz (kategori içinde tanım sırası), sonra numarala
const ksira = (b) => {
  const i = KATEGORILER.findIndex((k) => k.id === b.kat);
  if (i < 0) throw new Error(`kategorisi olmayan bölüm: ${b.id}`);
  return i;
};
sonuc.sort((a, b) => ksira(a) - ksira(b));
sonuc.forEach((b, i) => { b.no = String(i + 1).padStart(2, '0'); });
const kategoriler = KATEGORILER.map((k) => {
  const bs = sonuc.filter((b) => b.kat === k.id);
  return { ...k, bolum: bs.length, sayi: bs.reduce((t, b) => t + b.sayi, 0) };
});

// artık kaynağı olmayan çıktıları sil
function supur(kl) {
  for (const f of readdirSync(kl)) {
    const y = `${kl}/${f}`;
    if (statSync(y).isDirectory()) supur(y);
    else if (!yazilan.has(y)) { rmSync(y); console.log('SİLİNDİ', y); }
  }
}
supur(CIKTI);

writeFileSync('src/data/arsiv.json', JSON.stringify({ donem: DONEM, kategoriler, bolumler: sonuc }));
const toplam = sonuc.reduce((t, b) => t + b.sayi, 0);
console.log(`ARŞİV ${toplam} öğe, ${yeni} yeni dosya`);
