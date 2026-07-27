// ================================================================
// JS Bilardo — Talha (@TalhaPriemhex)
// Endüstri Mühendisliği Öğrencisi
// GitHub/LinkedIn: TalhaPriemhex
// ================================================================

/**
 * bilardo/server/index.js
 * Express + Socket.IO tabanlı bilardo çok oyunculu sunucusu.
 * 
 * Başlatmak için:
 *   cd server
 *   npm install
 *   node index.js
 * 
 * İstemci bağlantısı: ws://localhost:3000
 */

const express  = require('express');
const http     = require('http');
const { Server } = require('socket.io');
const path     = require('path');
const { v4: uuidv4 } = require('uuid');
const { ServerGame } = require('./game');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] }
});

const PORT = process.env.PORT || 3000;

// Statik dosyaları sun (public/ klasöründen)
// bilardo.html'yi public/index.html olarak koyabilirsiniz
app.use(express.static(path.join(__dirname, '..', 'public')));
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ─── VERİ YAPILARI ───────────────────────────────────────────────
const waitingQueue = [];          // Eşleşme bekleyen socket id'leri
const rooms        = new Map();   // roomId → ServerGame
const playerRooms  = new Map();   // socketId → roomId
const playerNames  = new Map();   // socketId → name

// ─── ZAMANAŞIMI KONTROLÜ ─────────────────────────────────────────
setInterval(() => {
    rooms.forEach((game, roomId) => {
        if (game.gameState === 'GAMEOVER') return;
        const result = game.checkTimeout();
        if (result) {
            io.to(roomId).emit('turn_result', result);
            if (result.type === 'GAMEOVER') {
                io.to(roomId).emit('game_over', { winner: result.winner });
            }
        }
    });
}, 2000);

// ─── SOCKET OLAYLARI ─────────────────────────────────────────────
io.on('connection', (socket) => {
    console.log(`[+] Bağlandı: ${socket.id}`);

    // ── Maç arama ──
    socket.on('find_match', ({ name }) => {
        const playerName = (name || 'Oyuncu').slice(0, 16);
        playerNames.set(socket.id, playerName);

        if (waitingQueue.length > 0 && waitingQueue[0] !== socket.id) {
            // Eşleşme bul
            const opponentId = waitingQueue.shift();
            const roomId     = uuidv4().slice(0, 8);

            const game = new ServerGame(roomId, opponentId, socket.id);
            game.names[opponentId] = playerNames.get(opponentId) || 'Oyuncu 1';
            game.names[socket.id]  = playerName;

            rooms.set(roomId, game);
            playerRooms.set(socket.id,   roomId);
            playerRooms.set(opponentId,  roomId);

            socket.join(roomId);
            io.sockets.sockets.get(opponentId)?.join(roomId);

            const state = game.getState();

            // Her iki oyuncuya oda bilgisini gönder
            io.to(opponentId).emit('match_found', {
                roomId,
                yourNumber: 1,
                opponentName: playerName,
                state
            });
            socket.emit('match_found', {
                roomId,
                yourNumber: 2,
                opponentName: playerNames.get(opponentId) || 'Oyuncu 1',
                state
            });

            console.log(`[Room ${roomId}] Maç başladı: ${game.names[opponentId]} vs ${playerName}`);
        } else {
            // Kuyruğa ekle
            if (!waitingQueue.includes(socket.id)) {
                waitingQueue.push(socket.id);
            }
            socket.emit('waiting_for_opponent');
            console.log(`[Queue] ${playerName} (${socket.id}) rakip bekliyor...`);
        }
    });

    // ── Maç iptali ──
    socket.on('cancel_match', () => {
        const idx = waitingQueue.indexOf(socket.id);
        if (idx !== -1) waitingQueue.splice(idx, 1);
        socket.emit('match_cancelled');
    });

    // ── Vuruş ──
    socket.on('shoot', ({ angle, power }) => {
        const roomId = playerRooms.get(socket.id);
        if (!roomId) return;
        const game = rooms.get(roomId);
        if (!game) return;

        const result = game.processShot(socket.id, angle, power);
        if (result.ok) {
            // Tüm odaya vuruş bilgisini yayınla
            io.to(roomId).emit('shot_fired', {
                angle:  result.angle,
                power:  result.power,
                byPlayer: game.getPlayerNumber(socket.id)
            });
        } else {
            socket.emit('shot_rejected', { reason: result.reason });
        }
    });

    // ── Hareket bitti (istemci fizik hesabını tamamladı) ──
    socket.on('movement_ended', ({ pottedNumbers }) => {
        const roomId = playerRooms.get(socket.id);
        if (!roomId) return;
        const game = rooms.get(roomId);
        if (!game || game.gameState !== 'MOVING') return;

        // Sadece vuruşu yapan oyuncu bu olayı gönderebilir
        const pNum = game.getPlayerNumber(socket.id);
        // Önceki currentPlayer'dan kontrol etmek yerine, MOVING'de kim vuruş yaptıysa kabul et
        const result = game.processMovementEnd(socket.id, pottedNumbers || []);
        if (result) {
            io.to(roomId).emit('turn_result', result);
            if (result.type === 'GAMEOVER') {
                io.to(roomId).emit('game_over', { winner: result.winner, winnerName: game.names[game.players[result.winner]] });
                console.log(`[Room ${roomId}] Oyun bitti. Kazanan: ${game.names[game.players[result.winner]]}`);
            }
        }
    });

    // ── Beyaz top yerleştirme ──
    socket.on('place_white', ({ x, y }) => {
        const roomId = playerRooms.get(socket.id);
        if (!roomId) return;
        const game = rooms.get(roomId);
        if (!game || !game.canPlace(socket.id)) return;

        // Koordinat doğrulama (basit sınır kontrolü)
        const PAX = 61, PAY = 61, PAW = 718, PAH = 358;
        if (x < PAX || x > PAX+PAW || y < PAY || y > PAY+PAH) {
            socket.emit('placement_rejected', { reason: 'Geçersiz konum.' });
            return;
        }

        game.gameState = 'AIMING';
        io.to(roomId).emit('white_placed', {
            x, y,
            byPlayer: game.getPlayerNumber(socket.id),
            state: game.getState()
        });
    });

    // ── Bağlantı kesildi ──
    socket.on('disconnect', () => {
        console.log(`[-] Ayrıldı: ${socket.id}`);

        // Kuyruktan çıkar
        const qi = waitingQueue.indexOf(socket.id);
        if (qi !== -1) waitingQueue.splice(qi, 1);

        // Odadan çıkar
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const game = rooms.get(roomId);
            if (game && game.gameState !== 'GAMEOVER') {
                // Rakibe bildir
                socket.to(roomId).emit('opponent_disconnected', {
                    message: `${playerNames.get(socket.id) || 'Rakip'} bağlantısı kesildi.`
                });
                game.gameState = 'GAMEOVER';
            }
            playerRooms.delete(socket.id);
            // 60 saniye sonra odayı temizle
            setTimeout(() => rooms.delete(roomId), 60000);
        }

        playerNames.delete(socket.id);
    });

    // ── Ping / durum ──
    socket.on('ping_room', () => {
        const roomId = playerRooms.get(socket.id);
        if (!roomId) return;
        const game = rooms.get(roomId);
        if (game) socket.emit('room_state', game.getState());
    });
});

// ─── SUNUCU BAŞLAT ───────────────────────────────────────────────
server.listen(PORT, () => {
    console.log(`\n🎱 JS Bilardo Sunucusu çalışıyor: http://localhost:${PORT}`);
    console.log(`   WebSocket: ws://localhost:${PORT}`);
    console.log(`   Statik dosyalar: ./public/\n`);
});

module.exports = { app, server };
