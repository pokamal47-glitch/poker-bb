const SUITS = ['h', 'd', 'c', 's'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const RANK_VALUES = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, 'T': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14 };

// Timer per giliran mengikuti standar umum poker online (15-30 detik) - gaya Zynga Poker:
// setiap pemain punya waktu pikir standar, ditambah "time bank" yang otomatis
// dipakai kalau waktu habis. Kalau time bank juga habis, sistem otomatis check/fold.
export const ACTION_TIME_MS = 20000; // 20 detik per giliran
export const TIME_BANK_INITIAL_MS = 45000; // bank waktu awal per pemain (per sesi)
export const TIME_BANK_EXTEND_MS = 15000; // tambahan waktu tiap kali bank dipakai
const BETTING_PHASES = ['preflop', 'flop', 'turn', 'river'];

export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit, code: `${rank}${suit}` });
    }
  }
  return shuffle(deck);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function evaluateHand(cards) {
  const combos = getCombinations(cards, 5);
  let best = null;
  for (const combo of combos) {
    const score = scoreFiveCards(combo);
    if (!best || compareScores(score, best) > 0) best = score;
  }
  return best;
}

function getCombinations(arr, k) {
  if (k === 0) return [[]];
  if (arr.length < k) return [];
  const [first, ...rest] = arr;
  const withFirst = getCombinations(rest, k - 1).map(c => [first, ...c]);
  const withoutFirst = getCombinations(rest, k);
  return [...withFirst, ...withoutFirst];
}

function scoreFiveCards(cards) {
  const values = cards.map(c => RANK_VALUES[c.rank]).sort((a, b) => b - a);
  const suits = cards.map(c => c.suit);
  const isFlush = suits.every(s => s === suits[0]);
  const isStraight = checkStraight(values);
  const counts = {};
  for (const v of values) counts[v] = (counts[v] || 0) + 1;
  const groups = Object.entries(counts)
    .map(([v, c]) => ({ value: +v, count: c }))
    .sort((a, b) => b.count - a.count || b.value - a.value);

  if (isFlush && isStraight) {
    const high = isStraight === true ? values[0] : isStraight;
    return { rank: 8, name: 'Straight Flush', kickers: [high] };
  }
  if (groups[0].count === 4) {
    return { rank: 7, name: 'Four of a Kind', kickers: [groups[0].value, groups[1].value] };
  }
  if (groups[0].count === 3 && groups[1].count === 2) {
    return { rank: 6, name: 'Full House', kickers: [groups[0].value, groups[1].value] };
  }
  if (isFlush) {
    return { rank: 5, name: 'Flush', kickers: values };
  }
  if (isStraight) {
    const high = isStraight === true ? values[0] : isStraight;
    return { rank: 4, name: 'Straight', kickers: [high] };
  }
  if (groups[0].count === 3) {
    const kickers = values.filter(v => v !== groups[0].value);
    return { rank: 3, name: 'Three of a Kind', kickers: [groups[0].value, ...kickers] };
  }
  if (groups[0].count === 2 && groups[1].count === 2) {
    const highPair = Math.max(groups[0].value, groups[1].value);
    const lowPair = Math.min(groups[0].value, groups[1].value);
    const kicker = values.find(v => v !== highPair && v !== lowPair);
    return { rank: 2, name: 'Two Pair', kickers: [highPair, lowPair, kicker] };
  }
  if (groups[0].count === 2) {
    const kickers = values.filter(v => v !== groups[0].value);
    return { rank: 1, name: 'One Pair', kickers: [groups[0].value, ...kickers] };
  }
  return { rank: 0, name: 'High Card', kickers: values };
}

function checkStraight(values) {
  const unique = [...new Set(values)].sort((a, b) => b - a);
  if (unique.length < 5) return false;
  for (let i = 0; i <= unique.length - 5; i++) {
    if (unique[i] - unique[i + 4] === 4) return unique[i];
  }
  if (unique.includes(14) && unique.includes(5) && unique.includes(4) && unique.includes(3) && unique.includes(2)) {
    return 5;
  }
  return false;
}

function compareScores(a, b) {
  if (a.rank !== b.rank) return a.rank - b.rank;
  for (let i = 0; i < Math.max(a.kickers.length, b.kickers.length); i++) {
    const diff = (a.kickers[i] || 0) - (b.kickers[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function determineWinners(players, communityCards) {
  const active = players.filter(p => !p.folded && p.cards?.length === 2);
  if (active.length === 0) return [];
  if (active.length === 1) return [active[0]];

  const scored = active.map(p => ({
    player: p,
    score: evaluateHand([...p.cards, ...communityCards]),
  }));

  scored.sort((a, b) => compareScores(b.score, a.score));
  const best = scored[0].score;
  return scored.filter(s => compareScores(s.score, best) === 0).map(s => s.player);
}

export class PokerGame {
  constructor(roomCode, settings = {}) {
    this.roomCode = roomCode;
    this.smallBlind = settings.smallBlind || 50;
    this.bigBlind = settings.bigBlind || 100;
    this.maxPlayers = settings.maxPlayers || 6;
    this.players = [];
    this.deck = [];
    this.communityCards = [];
    this.pot = 0;
    this.currentBet = 0;
    this.phase = 'waiting';
    this.dealerIndex = -1;
    this.currentPlayerIndex = -1;
    this.roundBets = {};
    this.lastRaise = 0;
    this.winners = [];
    this.winningHand = null;
    this.message = '';
    this.handNumber = 0;
    this.turnStartedAt = null;
    this.turnDurationMs = ACTION_TIME_MS;
  }

  addPlayer(userId, username, chips, socketId) {
    if (this.players.length >= this.maxPlayers) return { error: 'Ruangan penuh' };
    if (this.players.find(p => p.userId === userId)) return { error: 'Sudah di ruangan' };
    if (this.phase !== 'waiting' && this.phase !== 'finished') return { error: 'Game sedang berjalan' };

    this.players.push({
      userId,
      username,
      chips,
      socketId,
      cards: [],
      bet: 0,
      totalBet: 0,
      folded: false,
      allIn: false,
      isReady: false,
      isDealer: false,
      isSmallBlind: false,
      isBigBlind: false,
      timeBank: TIME_BANK_INITIAL_MS,
    });
    return { success: true };
  }

  removePlayer(userId) {
    const idx = this.players.findIndex(p => p.userId === userId);
    if (idx === -1) return;
    const player = this.players[idx];
    if (this.phase === 'waiting' || this.phase === 'finished') {
      this.players.splice(idx, 1);
    } else {
      player.folded = true;
      player.socketId = null;
      this.checkRoundComplete();
    }
  }

  reconnectPlayer(userId, socketId) {
    const player = this.players.find(p => p.userId === userId);
    if (player) player.socketId = socketId;
  }

  setReady(userId, ready) {
    const player = this.players.find(p => p.userId === userId);
    if (!player) return { error: 'Player tidak ditemukan' };
    player.isReady = ready;
    return { success: true };
  }

  canStart() {
    const ready = this.players.filter(p => p.isReady && p.chips >= this.bigBlind);
    return ready.length >= 2 && this.phase === 'waiting';
  }

  startGame() {
    if (!this.canStart()) return { error: 'Minimal 2 pemain siap dengan chip cukup' };

    this.players = this.players.filter(p => p.isReady && p.chips >= this.bigBlind);
    this.handNumber++;
    this.deck = createDeck();
    this.communityCards = [];
    this.pot = 0;
    this.currentBet = 0;
    this.winners = [];
    this.winningHand = null;
    this.roundBets = {};

    this.dealerIndex = this.dealerIndex < 0 ? 0 : (this.dealerIndex + 1) % this.players.length;

    for (const p of this.players) {
      p.cards = [];
      p.bet = 0;
      p.totalBet = 0;
      p.folded = false;
      p.allIn = false;
      p.isDealer = false;
      p.isSmallBlind = false;
      p.isBigBlind = false;
    }

    const n = this.players.length;
    const sbIndex = (this.dealerIndex + 1) % n;
    const bbIndex = (this.dealerIndex + 2) % n;

    this.players[this.dealerIndex].isDealer = true;
    this.players[sbIndex].isSmallBlind = true;
    this.players[bbIndex].isBigBlind = true;

    this.postBlind(sbIndex, this.smallBlind);
    this.postBlind(bbIndex, this.bigBlind);
    this.currentBet = this.bigBlind;
    this.lastRaise = this.bigBlind;

    for (const p of this.players) {
      p.cards = [this.deck.pop(), this.deck.pop()];
    }

    this.phase = 'preflop';
    this.currentPlayerIndex = (bbIndex + 1) % n;
    this.turnStartedAt = Date.now();
    this.turnDurationMs = ACTION_TIME_MS;
    this.message = `Hand baru dimulai - giliran ${this.getCurrentPlayer().username}`;

    if (this.getActivePlayers().length <= 1) {
      this.endHand();
    }
    return { success: true };
  }

  postBlind(index, amount) {
    const player = this.players[index];
    const bet = Math.min(amount, player.chips);
    player.chips -= bet;
    player.bet = bet;
    player.totalBet = bet;
    this.pot += bet;
    this.roundBets[player.userId] = bet;
    if (player.chips === 0) player.allIn = true;
  }

  getActivePlayers() {
    return this.players.filter(p => !p.folded && !p.allIn);
  }

  getPlayersInHand() {
    return this.players.filter(p => !p.folded);
  }

  getCurrentPlayer() {
    return this.players[this.currentPlayerIndex];
  }

  isPlayerTurn(userId) {
    if (!BETTING_PHASES.includes(this.phase)) return false;
    const current = this.getCurrentPlayer();
    return current && current.userId === userId && !current.folded && !current.allIn;
  }

  // Dipanggil pemain untuk memakai time bank secara sukarela sebelum waktu habis.
  useTimeBank(userId) {
    if (!BETTING_PHASES.includes(this.phase)) return { error: 'Tidak ada giliran aktif' };
    const current = this.getCurrentPlayer();
    if (!current || current.userId !== userId) return { error: 'Bukan giliranmu' };
    if (current.timeBank <= 0) return { error: 'Time bank sudah habis' };

    const chunk = Math.min(TIME_BANK_EXTEND_MS, current.timeBank);
    current.timeBank -= chunk;

    const now = Date.now();
    const remaining = Math.max(0, (this.turnStartedAt || now) + this.turnDurationMs - now);
    this.turnStartedAt = now;
    this.turnDurationMs = remaining + chunk;
    this.message = `${current.username} menggunakan time bank (+${Math.round(chunk / 1000)}s)`;
    return { success: true };
  }

  // Dipanggil server saat timer habis. Kalau masih ada time bank, dipakai otomatis
  // (mirip Zynga Poker). Kalau bank juga habis, sistem auto-play: check kalau bisa, else fold.
  performTimeoutAction() {
    if (!BETTING_PHASES.includes(this.phase)) return { skipped: true };
    const player = this.getCurrentPlayer();
    if (!player) return { skipped: true };

    if (player.timeBank > 0) {
      const chunk = Math.min(TIME_BANK_EXTEND_MS, player.timeBank);
      player.timeBank -= chunk;
      this.turnStartedAt = Date.now();
      this.turnDurationMs = chunk;
      this.message = `${player.username} kehabisan waktu - time bank otomatis dipakai (+${Math.round(chunk / 1000)}s)`;
      return { timeBankUsed: true };
    }

    const toCall = this.currentBet - player.bet;
    const action = toCall === 0 ? 'check' : 'fold';
    this.playerAction(player.userId, action);
    this.message = `${player.username} kehabisan waktu - otomatis ${action === 'check' ? 'check' : 'fold'}`;
    return { timeBankUsed: false, action };
  }

  playerAction(userId, action, amount = 0) {
    if (!this.isPlayerTurn(userId)) return { error: 'Bukan giliranmu' };

    const player = this.getCurrentPlayer();
    const toCall = this.currentBet - player.bet;

    switch (action) {
      case 'fold':
        player.folded = true;
        this.message = `${player.username} fold`;
        break;

      case 'check':
        if (toCall > 0) return { error: 'Tidak bisa check, harus call atau raise' };
        this.message = `${player.username} check`;
        break;

      case 'call': {
        const callAmount = Math.min(toCall, player.chips);
        if (callAmount < toCall && callAmount < player.chips) return { error: 'Chip tidak cukup' };
        this.placeBet(player, callAmount);
        this.message = `${player.username} call ${callAmount}`;
        break;
      }

      case 'raise': {
        const minRaise = this.currentBet + this.lastRaise;
        const raiseTotal = Math.max(amount, minRaise);
        const additional = raiseTotal - player.bet;
        if (additional > player.chips) return { error: 'Chip tidak cukup untuk raise' };
        if (raiseTotal <= this.currentBet) return { error: `Raise minimal ${minRaise}` };
        this.lastRaise = raiseTotal - this.currentBet;
        this.currentBet = raiseTotal;
        this.placeBet(player, additional);
        this.message = `${player.username} raise ke ${raiseTotal}`;
        break;
      }

      case 'allin': {
        const allInAmount = player.chips;
        if (allInAmount === 0) return { error: 'Tidak ada chip' };
        const newTotal = player.bet + allInAmount;
        if (newTotal > this.currentBet) {
          this.lastRaise = newTotal - this.currentBet;
          this.currentBet = newTotal;
        }
        this.placeBet(player, allInAmount);
        this.message = `${player.username} ALL IN ${allInAmount}!`;
        break;
      }

      default:
        return { error: 'Aksi tidak valid' };
    }

    this.advanceTurn();
    return { success: true };
  }

  placeBet(player, amount) {
    player.chips -= amount;
    player.bet += amount;
    player.totalBet += amount;
    this.pot += amount;
    this.roundBets[player.userId] = player.bet;
    if (player.chips === 0) player.allIn = true;
  }

  advanceTurn() {
    const inHand = this.getPlayersInHand();
    if (inHand.length === 1) {
      this.endHand();
      return;
    }

    if (this.checkRoundComplete()) return;

    const n = this.players.length;
    let next = (this.currentPlayerIndex + 1) % n;
    let attempts = 0;
    while (attempts < n) {
      const p = this.players[next];
      if (!p.folded && !p.allIn) {
        this.currentPlayerIndex = next;
        this.turnStartedAt = Date.now();
        this.turnDurationMs = ACTION_TIME_MS;
        return;
      }
      next = (next + 1) % n;
      attempts++;
    }
    this.nextPhase();
  }

  checkRoundComplete() {
    const active = this.getActivePlayers();
    const inHand = this.getPlayersInHand();

    if (inHand.length === 1) {
      this.endHand();
      return true;
    }

    if (active.length === 0) {
      this.runOutBoard();
      return true;
    }

    const allMatched = active.every(p => p.bet === this.currentBet || p.allIn);
    const allActed = active.every(p => {
      const rb = this.roundBets[p.userId] || 0;
      return rb === p.bet && (p.bet === this.currentBet || p.allIn);
    });

    if (allMatched && allActed) {
      const onlyAllIn = active.length === 0 && inHand.length > 1;
      if (onlyAllIn) {
        this.runOutBoard();
      } else {
        this.nextPhase();
      }
      return true;
    }
    return false;
  }

  nextPhase() {
    if (!['preflop', 'flop', 'turn', 'river'].includes(this.phase)) return;

    for (const p of this.players) {
      p.bet = 0;
    }
    this.roundBets = {};
    this.currentBet = 0;
    this.lastRaise = this.bigBlind;

    if (this.phase === 'preflop') {
      this.communityCards.push(this.deck.pop(), this.deck.pop(), this.deck.pop());
      this.phase = 'flop';
      this.message = 'Flop dibuka';
    } else if (this.phase === 'flop') {
      this.communityCards.push(this.deck.pop());
      this.phase = 'turn';
      this.message = 'Turn dibuka';
    } else if (this.phase === 'turn') {
      this.communityCards.push(this.deck.pop());
      this.phase = 'river';
      this.message = 'River dibuka';
    } else if (this.phase === 'river') {
      this.phase = 'showdown';
      this.endHand();
      return;
    }

    const active = this.getActivePlayers();
    if (active.length === 0) {
      this.runOutBoard();
      return;
    }

    let start = (this.dealerIndex + 1) % this.players.length;
    while (this.players[start].folded || this.players[start].allIn) {
      start = (start + 1) % this.players.length;
    }
    this.currentPlayerIndex = start;
    this.turnStartedAt = Date.now();
    this.turnDurationMs = ACTION_TIME_MS;
  }

  runOutBoard() {
    while (this.communityCards.length < 5) {
      this.communityCards.push(this.deck.pop());
    }
    this.phase = 'showdown';
    this.endHand();
  }

  endHand() {
    this.turnStartedAt = null;
    const inHand = this.getPlayersInHand();

    if (inHand.length === 1) {
      this.winners = [inHand[0]];
      this.winningHand = 'Semua lawan fold';
    } else {
      this.winners = determineWinners(this.players, this.communityCards);
      if (this.winners.length === 1) {
        const allCards = [...this.winners[0].cards, ...this.communityCards];
        const score = evaluateHand(allCards);
        this.winningHand = score?.name || 'Unknown';
      } else {
        this.winningHand = 'Split pot';
      }
    }

    const share = Math.floor(this.pot / this.winners.length);
    for (const w of this.winners) {
      w.chips += share;
    }

    this.phase = 'finished';
    this.message = this.winners.map(w => w.username).join(', ') + ` menang ${share} chips!`;

    for (const p of this.players) {
      p.isReady = false;
    }

    return {
      winners: this.winners.map(w => ({ userId: w.userId, username: w.username, amount: share })),
      pot: this.pot,
      winningHand: this.winningHand,
    };
  }

  getPublicState(forUserId) {
    return {
      roomCode: this.roomCode,
      smallBlind: this.smallBlind,
      bigBlind: this.bigBlind,
      maxPlayers: this.maxPlayers,
      phase: this.phase,
      pot: this.pot,
      currentBet: this.currentBet,
      communityCards: this.communityCards,
      currentPlayerIndex: this.currentPlayerIndex,
      dealerIndex: this.dealerIndex,
      message: this.message,
      handNumber: this.handNumber,
      turnStartedAt: this.turnStartedAt,
      turnDurationMs: this.turnDurationMs,
      serverNow: Date.now(),
      winners: this.winners.map(w => ({ userId: w.userId, username: w.username })),
      winningHand: this.winningHand,
      players: this.players.map(p => ({
        userId: p.userId,
        username: p.username,
        chips: p.chips,
        bet: p.bet,
        totalBet: p.totalBet,
        folded: p.folded,
        allIn: p.allIn,
        isReady: p.isReady,
        isDealer: p.isDealer,
        isSmallBlind: p.isSmallBlind,
        isBigBlind: p.isBigBlind,
        timeBank: p.timeBank,
        cards: p.userId === forUserId
          ? p.cards
          : (this.phase === 'showdown' || this.phase === 'finished') && !p.folded
            ? p.cards
            : p.cards.map(() => ({ hidden: true })),
      })),
    };
  }
}

export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}
