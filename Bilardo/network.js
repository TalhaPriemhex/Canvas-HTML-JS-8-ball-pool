// ================================================================
// JS Bilardo — Talha (@TalhaPriemhex)
// Endüstri Mühendisliği Öğrencisi
// GitHub/LinkedIn: TalhaPriemhex
// ================================================================

/**
 * bilardo/public/network.js
 * İstemci tarafı WebSocket / Socket.IO bağlantı katmanı.
 * 
 * Kullanım:
 *   const net = new BilardoNetwork('http://localhost:3000', 'OyuncuAdı');
 *   net.on('match_found', (data) => { ... });
 *   net.findMatch();
 *   net.shoot(angle, power);
 */

class BilardoNetwork {
    constructor(serverUrl, playerName) {
        this.serverUrl  = serverUrl;
        this.playerName = playerName;
        this.socket     = null;
        this.roomId     = null;
        this.myNumber   = null;   // 1 veya 2
        this._handlers  = {};

        this._connect();
    }

    _connect() {
        // Socket.IO CDN'den yüklü olmalı:
        // <script src="https://cdn.socket.io/4.7.2/socket.io.min.js"></script>
        if (typeof io === 'undefined') {
            console.error('[Network] Socket.IO yüklü değil!');
            return;
        }

        this.socket = io(this.serverUrl, { transports: ['websocket', 'polling'] });

        this.socket.on('connect', () => {
            console.log('[Network] Sunucuya bağlandı:', this.socket.id);
            this._emit('connected', { id: this.socket.id });
        });

        this.socket.on('disconnect', (reason) => {
            console.warn('[Network] Bağlantı kesildi:', reason);
            this._emit('disconnected', { reason });
        });

        // ── Sunucu olaylarını yönlendir ──
        const events = [
            'waiting_for_opponent',
            'match_found',
            'match_cancelled',
            'shot_fired',
            'shot_rejected',
            'movement_ended',
            'turn_result',
            'white_placed',
            'placement_rejected',
            'game_over',
            'opponent_disconnected',
            'room_state'
        ];

        events.forEach(ev => {
            this.socket.on(ev, (data) => {
                console.log(`[Network] ← ${ev}`, data);
                this._emit(ev, data);
            });
        });

        // match_found'da oda ve numara bilgisini sakla
        this.socket.on('match_found', (data) => {
            this.roomId   = data.roomId;
            this.myNumber = data.yourNumber;
            console.log(`[Network] Oda: ${this.roomId}, Numaram: ${this.myNumber}`);
        });
    }

    // ── Dinleyici kayıt ──
    on(event, callback) {
        if (!this._handlers[event]) this._handlers[event] = [];
        this._handlers[event].push(callback);
        return this; // zincirleme için
    }

    off(event, callback) {
        if (!this._handlers[event]) return;
        this._handlers[event] = this._handlers[event].filter(cb => cb !== callback);
    }

    _emit(event, data) {
        (this._handlers[event] || []).forEach(cb => cb(data));
    }

    // ── Sunucuya gönder ──
    findMatch() {
        if (!this.socket) return;
        this.socket.emit('find_match', { name: this.playerName });
    }

    cancelMatch() {
        if (!this.socket) return;
        this.socket.emit('cancel_match');
    }

    shoot(angle, power) {
        if (!this.socket || !this.roomId) return;
        console.log(`[Network] → shoot angle=${angle.toFixed(3)} power=${power.toFixed(2)}`);
        this.socket.emit('shoot', { angle, power });
    }

    movementEnded(pottedNumbers) {
        if (!this.socket || !this.roomId) return;
        this.socket.emit('movement_ended', { pottedNumbers });
    }

    placeWhite(x, y) {
        if (!this.socket || !this.roomId) return;
        this.socket.emit('place_white', { x, y });
    }

    pingRoom() {
        if (!this.socket) return;
        this.socket.emit('ping_room');
    }

    get isMyTurn() {
        // Bu değer game state'e göre onlineGame.js'te yönetilir
        return this._isMyTurn || false;
    }

    set isMyTurn(v) { this._isMyTurn = v; }

    disconnect() {
        if (this.socket) this.socket.disconnect();
    }
}

// Modül olarak da kullanılabilir
if (typeof module !== 'undefined') module.exports = { BilardoNetwork };
