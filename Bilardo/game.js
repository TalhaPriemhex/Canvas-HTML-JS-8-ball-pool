// ================================================================
// JS Bilardo — Talha (@TalhaPriemhex)
// Endüstri Mühendisliği Öğrencisi
// GitHub/LinkedIn: TalhaPriemhex
// ================================================================

/**
 * bilardo/server/game.js
 * Sunucu taraflı oyun durumu ve fizik kurallari.
 * Fizik hesabi istemcide yapilir; sunucu kural otoritesidir.
 */

const BALL_RADIUS = 8.5;

function getBallGroup(number) {
    if (number >= 1 && number <= 7)  return 'DUZ';
    if (number >= 9 && number <= 15) return 'CIZGILI';
    return null;
}

class ServerGame {
    constructor(roomId, player1Id, player2Id) {
        this.roomId    = roomId;
        this.players   = { 1: player1Id, 2: player2Id };
        this.names     = { [player1Id]: 'Oyuncu 1', [player2Id]: 'Oyuncu 2' };

        this.currentPlayer  = 1;
        this.player1Group   = null;
        this.player2Group   = null;
        this.isBreakShot    = true;
        this.foulThisTurn   = false;
        this.ballsPottedThisTurn = [];
        this.gameState      = 'PLACING'; // PLACING | AIMING | MOVING | GAMEOVER
        this.winner         = null;
        this.turnStartTime  = Date.now();
        this.TURN_TIMEOUT   = 35000; // 35 saniye
    }

    /** Oyuncunun ID'sini döner (1 veya 2) */
    getPlayerNumber(socketId) {
        if (this.players[1] === socketId) return 1;
        if (this.players[2] === socketId) return 2;
        return null;
    }

    /** Vuruş yetkisi var mı? */
    canShoot(socketId) {
        const pNum = this.getPlayerNumber(socketId);
        return pNum === this.currentPlayer &&
               (this.gameState === 'AIMING' || this.gameState === 'PLACING');
    }

    /** Beyaz top yerleştirme yetkisi */
    canPlace(socketId) {
        const pNum = this.getPlayerNumber(socketId);
        return pNum === this.currentPlayer && this.gameState === 'PLACING';
    }

    /** Vuruş işle: {açı, güç} */
    processShot(socketId, angle, power) {
        if (!this.canShoot(socketId)) return { ok: false, reason: 'Sıra sende değil.' };
        if (this.gameState === 'PLACING') return { ok: false, reason: 'Önce beyaz topu yerleştir.' };

        power = Math.max(0.5, Math.min(16, power));
        this.gameState  = 'MOVING';
        this.turnStartTime = Date.now();

        return {
            ok: true,
            angle,
            power,
            currentPlayer: this.currentPlayer
        };
    }

    /** İstemciden gelen "hareket bitti" bildirimi + potted listesi */
    processMovementEnd(socketId, pottedNumbers) {
        if (this.gameState !== 'MOVING') return null;

        // pottedNumbers: [0, 3, 9, ...] (düşen topların numaraları)
        const potted = pottedNumbers.map(n => ({ number: n }));
        this.ballsPottedThisTurn = potted;
        return this.evaluateTurn();
    }

    evaluateTurn(timeOut = false) {
        if (timeOut) this.foulThisTurn = true;

        let switchTurn = true, pottedOwn = false;
        let myGroup = this.currentPlayer === 1 ? this.player1Group : this.player2Group;

        // Siyah top düştü mü?
        const eightPotted = this.ballsPottedThisTurn.find(b => b.number === 8);
        if (eightPotted) {
            this.gameState = 'GAMEOVER';
            // Tüm kendi toplarını sokmuş ve faul yok → kazandı
            // (istemci top sayısını bildirir; burada basit kural)
            if (myGroup !== null && !this.foulThisTurn) {
                this.winner = this.currentPlayer;
            } else {
                this.winner = this.currentPlayer === 1 ? 2 : 1;
            }
            this.ballsPottedThisTurn = [];
            return { type: 'GAMEOVER', winner: this.winner, foul: this.foulThisTurn };
        }

        const cuePotted = this.ballsPottedThisTurn.find(b => b.number === 0);
        if (cuePotted) this.foulThisTurn = true;

        if (!this.foulThisTurn && this.ballsPottedThisTurn.length > 0) {
            if (this.player1Group === null) {
                const firstValid = this.ballsPottedThisTurn.find(b => b.number !== 0 && b.number !== 8);
                if (firstValid) {
                    const group = getBallGroup(firstValid.number);
                    if (this.currentPlayer === 1) {
                        this.player1Group = group;
                        this.player2Group = group === 'DUZ' ? 'CIZGILI' : 'DUZ';
                    } else {
                        this.player2Group = group;
                        this.player1Group = group === 'DUZ' ? 'CIZGILI' : 'DUZ';
                    }
                    pottedOwn = true; myGroup = group;
                }
            } else {
                if (this.ballsPottedThisTurn.some(b => getBallGroup(b.number) === myGroup)) {
                    pottedOwn = true;
                }
            }
        }

        switchTurn = !(pottedOwn && !this.foulThisTurn);
        const wasFoul = this.foulThisTurn;
        if (switchTurn) this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;

        this.ballsPottedThisTurn = [];
        this.gameState = wasFoul ? 'PLACING' : 'AIMING';
        this.foulThisTurn = false;
        this.isBreakShot  = false;
        this.turnStartTime = Date.now();

        return {
            type: 'TURN_END',
            currentPlayer: this.currentPlayer,
            switchTurn,
            foul: wasFoul,
            player1Group: this.player1Group,
            player2Group: this.player2Group,
            gameState: this.gameState,
            activePlayerId: this.players[this.currentPlayer]
        };
    }

    /** Tur zaman aşımı kontrolü */
    checkTimeout() {
        if (this.gameState === 'AIMING' || this.gameState === 'PLACING') {
            if (Date.now() - this.turnStartTime > this.TURN_TIMEOUT) {
                this.foulThisTurn = true;
                return this.evaluateTurn(true);
            }
        }
        return null;
    }

    getState() {
        return {
            roomId:        this.roomId,
            currentPlayer: this.currentPlayer,
            player1Group:  this.player1Group,
            player2Group:  this.player2Group,
            isBreakShot:   this.isBreakShot,
            gameState:     this.gameState,
            winner:        this.winner,
            players:       this.players,
            names:         this.names,
            activePlayerId: this.players[this.currentPlayer]
        };
    }
}

module.exports = { ServerGame, getBallGroup };
