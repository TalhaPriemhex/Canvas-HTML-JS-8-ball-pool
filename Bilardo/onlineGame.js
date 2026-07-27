// ================================================================
// JS Bilardo — Talha (@TalhaPriemhex)
// Endüstri Mühendisliği Öğrencisi
// GitHub/LinkedIn: TalhaPriemhex
// ================================================================

/**
 * bilardo/public/onlineGame.js
 * Online modda bilardo.html ile network.js arasındaki köprü.
 *
 * bilardo.html'de bu dosyayı yükleyin:
 *   <script src="https://cdn.socket.io/4.7.2/socket.io.min.js"></script>
 *   <script src="network.js"></script>
 *   <script src="onlineGame.js"></script>
 *
 * Ardından online mod başlatma:
 *   OnlineGame.start('http://localhost:3000', playerName);
 */

const OnlineGame = (() => {
    let net       = null;
    let myNumber  = null;    // 1 veya 2
    let isMyTurn  = false;

    // bilardo.html'deki global fonksiyonlara erişim
    // (bu dosya bilardo.html'in <script> bloğundan sonra yüklenmeli)

    function updateOnlineStatus(state, text) {
        const el = document.getElementById('online-status');
        if (!el) return;
        el.classList.remove('hidden');
        const dotClass = { connected:'dot-green', waiting:'dot-yellow', disconnected:'dot-red' }[state] || 'dot-red';
        el.innerHTML = `<div class="${dotClass}"></div><span>${text}</span>`;
    }

    function start(serverUrl, playerName) {
        updateOnlineStatus('waiting', 'Bağlanıyor...');
        net = new BilardoNetwork(serverUrl, playerName);

        net.on('connected', () => {
            updateOnlineStatus('waiting', 'Rakip aranıyor...');
            net.findMatch();
        });

        net.on('waiting_for_opponent', () => {
            updateOnlineStatus('waiting', 'Rakip bekleniyor...');
        });

        net.on('match_found', (data) => {
            myNumber = data.yourNumber;
            isMyTurn = (myNumber === 1); // İlk atış oyuncu 1'de

            updateOnlineStatus('connected', `Oda: ${data.roomId} | Sen: P${myNumber}`);

            // Oyunu başlat
            document.getElementById('online-modal')?.classList.add('hidden-view');
            // bilardo.html'deki startGame fonksiyonunu çağır
            if (typeof startGame === 'function') {
                // gameMode'u 'online' olarak ayarla
                window.gameMode = 'online';
                window.onlineMyNumber = myNumber;
                startGame('pvp'); // Fizik aynı, sadece kontrol katmanı değişir
            }

            showAnnouncement?.(`Maç Bulundu!`, `${data.opponentName}'e karşı oynuyorsun.`);
        });

        net.on('shot_fired', (data) => {
            // Rakibin vuruşunu uygula
            if (data.byPlayer !== myNumber) {
                applyRemoteShot(data.angle, data.power);
            }
        });

        net.on('turn_result', (data) => {
            isMyTurn = (data.activePlayerId === net.socket?.id);
            // HUD güncelleme bilardo.html'deki evaluateTurn sonrası yapılır
        });

        net.on('white_placed', (data) => {
            if (data.byPlayer !== myNumber) {
                applyRemotePlacement(data.x, data.y);
            }
        });

        net.on('game_over', (data) => {
            const wonText = data.winner === myNumber ? 'KAZANDIN! 🏆' : 'KAYBETTİN 😢';
            showAnnouncement?.(wonText, `${data.winnerName} kazandı.`);
            updateOnlineStatus('disconnected', 'Oyun bitti');
        });

        net.on('opponent_disconnected', (data) => {
            updateOnlineStatus('disconnected', 'Rakip ayrıldı');
            showAnnouncement?.('RAKİP AYRILDI', 'Otomatik galibiyet!');
        });

        net.on('disconnected', () => {
            updateOnlineStatus('disconnected', 'Bağlantı kesildi');
        });
    }

    /** Rakibin vuruşunu sahneye uygula */
    function applyRemoteShot(angle, power) {
        const wb = balls?.find(b => b.number === 0);
        if (!wb || !wb.active) return;
        window.cueAngle = angle;
        wb.vx = Math.cos(angle) * power;
        wb.vy = Math.sin(angle) * power;
        if (typeof playSound === 'function') playSound('cue', Math.min(1, power/16 + 0.3));
        window.gameState = 'MOVING';
        window.isBreakShot = false;
        updateHUD?.();
    }

    /** Rakibin beyaz top yerleştirmesini uygula */
    function applyRemotePlacement(x, y) {
        const wb = balls?.find(b => b.number === 0);
        if (!wb) return;
        wb.x = x; wb.y = y;
        wb.active = true; wb.scale = 1; wb.vx = 0; wb.vy = 0; wb.pocketing = null;
        window.gameState = 'AIMING';
        updateHUD?.();
    }

    /** İnsan oyuncu vuruş yaptığında çağır */
    function onShoot(angle, power) {
        if (!net || !isMyTurn) return;
        net.shoot(angle, power);
    }

    /** Beyaz top yerleştirirken çağır */
    function onPlaceWhite(x, y) {
        if (!net || !isMyTurn) return;
        net.placeWhite(x, y);
    }

    /** Fizik hareketi bittiğinde çağır (pottedNumbers: düşen top numaraları) */
    function onMovementEnd(pottedNumbers) {
        if (!net) return;
        net.movementEnded(pottedNumbers);
    }

    function getMyNumber()  { return myNumber; }
    function getIsMyTurn()  { return isMyTurn; }
    function getNetwork()   { return net; }

    return { start, onShoot, onPlaceWhite, onMovementEnd, getMyNumber, getIsMyTurn, getNetwork };
})();

if (typeof module !== 'undefined') module.exports = { OnlineGame };
