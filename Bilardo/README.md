# JS Bilardo — Gelişmiş Sürüm

**Geliştirici:** Talha ([@TalhaPriemhex](https://github.com/TalhaPriemhex)) — Endüstri Mühendisliği Öğrencisi

## Dosya Yapısı

```
bilardo/
├── bilardo.html          ← Tek dosya offline oyun (AI + Mağaza dahil)
├── public/
│   ├── index.html        ← Online mod için bilardo.html'in kopyası
│   ├── network.js        ← WebSocket istemci katmanı
│   └── onlineGame.js     ← Online mod entegrasyon köprüsü
└── server/
    ├── package.json
    ├── index.js          ← Express + Socket.IO sunucusu
    └── game.js           ← Sunucu taraflı oyun mantığı
```

---

## Offline Oyun (bilardo.html)

Direkt tarayıcıda açın. Sunucu gerekmez.

**Özellikler:**
- 2 Oyunculu yerel maç
- AI'ya karşı: Kolay / Orta / Zor
- PowerStroke vuruş sistemi (sürükle→güç çubuğu)
- Mağaza: ıstaka seçimi (localStorage)
- Düzeltilmiş 8-top kuralları
- Timer, faul, turn switch hepsi çalışır

---

## AI Modu

| Zorluk | Açı Hatası | Güç Hatası | Gecikme |
|--------|-----------|-----------|---------|
| Kolay  | ±21°      | ±50%      | 1200ms  |
| Orta   | ±8.6°     | ±25%      | 800ms   |
| Zor    | ±2.3°     | ±10%      | 500ms   |

AI mantığı:
1. Kendi grubundaki en yakın topu hedefler
2. Tüm topları soktuysa 8'i hedefler
3. Grup belirlenmemişse rastgele top seçer
4. Faul sonrası beyaz topu orta sahaya otomatik yerleştirir

---

## Mağaza

- **Klasik Maun** — Ücretsiz, varsayılan
- **Yıldırım Mavisi** — 100 puan (localStorage'da saklanır)

Puan kazanma mekanizması henüz aktif değil (konsol uyarısı verir).
Satın alınan ıstakalar localStorage'da kalıcı olarak saklanır.

---

## Online Mod Sunucusu

### Kurulum

```bash
cd server
npm install
node index.js
```

Sunucu `http://localhost:3000` üzerinde çalışır.

### public/ Klasörü Hazırlama

```bash
mkdir public
cp bilardo.html public/index.html
```

Ardından `public/index.html`'e Socket.IO ve network dosyalarını ekleyin:

```html
<!-- </body>'den önce ekleyin -->
<script src="https://cdn.socket.io/4.7.2/socket.io.min.js"></script>
<script src="network.js"></script>
<script src="onlineGame.js"></script>
```

### Socket.IO Olayları

| Olay (İstemci → Sunucu) | Açıklama |
|------------------------|---------|
| `find_match`           | Eşleşme iste |
| `cancel_match`         | Eşleşmeyi iptal et |
| `shoot`                | Vuruş: `{angle, power}` |
| `movement_ended`       | Fizik bitti: `{pottedNumbers}` |
| `place_white`          | Beyaz top: `{x, y}` |

| Olay (Sunucu → İstemci) | Açıklama |
|------------------------|---------|
| `match_found`          | Eşleşme bulundu |
| `waiting_for_opponent` | Rakip bekleniyor |
| `shot_fired`           | Rakibin vuruşu |
| `turn_result`          | Tur sonucu + kural değerlendirmesi |
| `white_placed`         | Beyaz top yerleştirildi |
| `game_over`            | Oyun bitti + kazanan |
| `opponent_disconnected`| Rakip ayrıldı |

---

## PowerStroke Vuruş Sistemi

1. **Nişan al**: Canvas'a tıkla/dokun → ıstaka fareyi takip eder
2. **Güç ver**: 12px'den fazla sürükle → güç modu aktif
3. **Vur**: Bırak → sürükleme mesafesine göre güç uygulanır

Ekranda yeşil→kırmızı güç çubuğu gösterilir.

---

## Düzeltilen Hatalar v4

- ✅ "Topları Yeniden Diz" artık tüm oyun durumunu sıfırlıyor
- ✅ Timer faul/tur değişiminde düzgün sıfırlanıyor
- ✅ AI sırasında timer sayılmıyor
- ✅ Beyaz top düşünce AI otomatik yerleştiriyor
- ✅ 8-top kuralı: grup bitmeden 8'i sokmak kaybettiriyor
- ✅ Touch olayları preventDefault ile düzgün çalışıyor
