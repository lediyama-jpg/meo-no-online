import { describe, expect, it } from 'vitest';
import {
  ALL_CARD_TYPES,
  applyAction,
  CARD_CATALOG,
  CardInstance,
  CardType,
  createInitialState,
  decideBotModalAction,
  decideBotNope,
  decideBotTurnAction,
  GameState,
  getPlayerView,
  Player,
  validatePlayCards,
} from '../index';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p_${i + 1}`,
    name: `Player ${i + 1}`,
    avatar: '🐱',
    isBot: i > 0,
    isHost: i === 0,
    isAlive: true,
    hand: [],
  }));
}

function makeCustomState(overrides: Partial<GameState> = {}): GameState {
  const base = createInitialState('P1', '😸', 1000, seededRng(1));
  return {
    ...base,
    phase: 'playing',
    settings: {
      enableNope: false,
      turnTimeSeconds: 30,
      maxPlayers: 7,
      nopeWindowMs: 4500,
    },
    players: [
      {
        id: 'p1',
        name: 'P1',
        avatar: '😸',
        isBot: false,
        isHost: true,
        isAlive: true,
        hand: [],
      },
      {
        id: 'p2',
        name: 'P2',
        avatar: '🐯',
        isBot: true,
        isHost: false,
        isAlive: true,
        hand: [],
      },
      {
        id: 'p3',
        name: 'P3',
        avatar: '🥷',
        isBot: true,
        isHost: false,
        isAlive: true,
        hand: [],
      },
    ],
    currentPlayerIndex: 0,
    turnsRemaining: 1,
    drawPile: [
      { id: 'd1', type: 'taco_cat' },
      { id: 'd2', type: 'skip' },
      { id: 'd3', type: 'shuffle' },
      { id: 'd4', type: 'exploding_kitten' },
    ],
    discardPile: [],
    ...overrides,
  };
}

const c = (id: string, type: CardType): CardInstance => ({ id, type });

describe('Card Catalog & Dynamic Deck Scaling', () => {
  it('defines all 19 card types in catalog', () => {
    expect(ALL_CARD_TYPES).toHaveLength(19);
    for (const t of ALL_CARD_TYPES) {
      expect(CARD_CATALOG[t]).toBeDefined();
      expect(CARD_CATALOG[t].nameVi.length).toBeGreaterThan(0);
    }
  });

  it.each([2, 3, 4, 5, 7, 10])(
    'deals 7 random + 1 Defuse (8 cards) per player and inserts (N+1) EK + 3 Defuse for %i players',
    (playerCount) => {
      const rng = seededRng(playerCount * 97);
      let state = createInitialState('Host', '😸', 1000, rng);
      state = applyAction(
        state,
        { type: 'UPDATE_SETTINGS', settings: { maxPlayers: 10 } },
        1000,
        rng
      );
      while (state.players.length < playerCount) {
        state = applyAction(state, { type: 'ADD_BOT' }, 1000, rng);
      }
      while (state.players.length > playerCount) {
        const lastBot = state.players[state.players.length - 1];
        state = applyAction(
          state,
          { type: 'REMOVE_PLAYER', playerId: lastBot.id },
          1000,
          rng
        );
      }

      const started = applyAction(state, { type: 'START_GAME' }, 2000, rng);
      expect(started.phase).toBe('playing');
      expect(started.players).toHaveLength(playerCount);

      for (const p of started.players) {
        expect(p.hand).toHaveLength(8);
        const defuses = p.hand.filter((x) => x.type === 'defuse');
        const eks = p.hand.filter((x) => x.type === 'exploding_kitten');
        expect(defuses.length).toBe(1);
        expect(eks.length).toBe(0);
      }

      const deckEks = started.drawPile.filter(
        (x) => x.type === 'exploding_kitten'
      );
      const deckDefuses = started.drawPile.filter((x) => x.type === 'defuse');
      expect(deckEks).toHaveLength(playerCount + 1);
      expect(deckDefuses).toHaveLength(3);
    }
  );

  it('omits Nope cards completely when enableNope is false', () => {
    const rng = seededRng(42);
    let state = createInitialState('Host', '/avatars/avatar_01.webp', 1000, rng);
    state = applyAction(state, { type: 'ADD_BOT' }, 1000, rng);
    state = applyAction(
      state,
      { type: 'UPDATE_SETTINGS', settings: { enableNope: false } },
      1000,
      rng
    );
    const started = applyAction(state, { type: 'START_GAME' }, 2000, rng);
    expect(started.phase).toBe('playing');
    const allCards = [
      ...started.drawPile,
      ...started.players.flatMap((p) => p.hand),
    ];
    expect(allCards.some((card) => card.type === 'nope')).toBe(false);
  });

  it('starts lobby with host only (0 bots), blocks start below 2 players, and resets bots on CREATE_ROOM', () => {
    const rng = seededRng(77);
    let state = createInitialState('Host', '/avatars/avatar_05.webp', 1000, rng);
    expect(state.players).toHaveLength(1);
    expect(state.players[0].isHost).toBe(true);

    // Cannot start game with < 2 players
    const blockedStart = applyAction(state, { type: 'START_GAME' }, 1100, rng);
    expect(blockedStart.phase).toBe('lobby');

    // Add a bot, then remove it back to 1 player (host protected)
    state = applyAction(state, { type: 'ADD_BOT' }, 1200, rng);
    expect(state.players).toHaveLength(2);
    const botId = state.players.find((p) => p.isBot)!.id;

    state = applyAction(state, { type: 'REMOVE_PLAYER', playerId: state.players[0].id }, 1250, rng);
    expect(state.players).toHaveLength(2);

    const afterRemoveBot = applyAction(state, { type: 'REMOVE_PLAYER', playerId: botId }, 1300, rng);
    expect(afterRemoveBot.players).toHaveLength(1);

    // CREATE_ROOM clears bots unless keepPlayers is true
    let withBots = applyAction(afterRemoveBot, { type: 'ADD_BOT' }, 1400, rng);
    withBots = applyAction(withBots, { type: 'ADD_BOT' }, 1450, rng);
    expect(withBots.players).toHaveLength(3);

    const kept = applyAction(withBots, { type: 'CREATE_ROOM', keepPlayers: true }, 1500, rng);
    expect(kept.players).toHaveLength(3);

    const freshRoom = applyAction(kept, { type: 'CREATE_ROOM' }, 1600, rng);
    expect(freshRoom.players).toHaveLength(1);
    expect(freshRoom.players[0].isHost).toBe(true);

    // Starting with 2 players never leaks /avatars/ path into logs
    let playable = applyAction(freshRoom, { type: 'ADD_BOT' }, 1700, rng);
    playable = applyAction(playable, { type: 'START_GAME' }, 1800, rng);
    expect(playable.phase).toBe('playing');
    expect(playable.logs.some((l) => l.message.includes('/avatars/'))).toBe(false);
  });

  it('defaults to empty host name and blocks CREATE_ROOM / JOIN_LOCAL_ROOM until a non-empty name is set', () => {
    const rng = seededRng(88);
    let state = createInitialState(undefined, undefined, 1000, rng);
    expect(state.players[0].name).toBe('');

    const blockedCreate = applyAction(
      state,
      { type: 'CREATE_ROOM', roomCode: 'ABCD' },
      1100,
      rng
    );
    expect(blockedCreate.roomCode).toBe(state.roomCode);

    const blockedJoin = applyAction(
      state,
      { type: 'JOIN_LOCAL_ROOM', roomCode: 'WXYZ' },
      1200,
      rng
    );
    expect(blockedJoin.roomCode).toBe(state.roomCode);

    state = applyAction(
      state,
      { type: 'UPDATE_PROFILE', playerId: 'human_1', name: 'Mèo Con', avatar: '' },
      1300,
      rng
    );
    expect(state.players[0].name).toBe('Mèo Con');

    const created = applyAction(
      state,
      { type: 'CREATE_ROOM', roomCode: 'ABCD' },
      1400,
      rng
    );
    expect(created.roomCode).toBe('ABCD');

    // Clearing name via UPDATE_PROFILE removes name and blocks creating rooms again
    const cleared = applyAction(
      created,
      { type: 'UPDATE_PROFILE', playerId: 'human_1', name: '   ', avatar: '' },
      1500,
      rng
    );
    expect(cleared.players[0].name).toBe('');
    const blockedAfterClear = applyAction(
      cleared,
      { type: 'CREATE_ROOM', roomCode: 'EFGH' },
      1600,
      rng
    );
    expect(blockedAfterClear.roomCode).toBe('ABCD');
  });
});

describe('Core Card Mechanics & Edge Cases', () => {
  it('handles Skip, Super Skip, Attack (2x) stacking, and Personal Attack (3x) -> Attack transfer', () => {
    let state = makeCustomState({
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [c('pa', 'personal_attack'), c('atk1', 'attack')] },
        { ...makePlayers(1)[0], id: 'p2', hand: [c('atk2', 'attack'), c('sk', 'skip')] },
        { ...makePlayers(1)[0], id: 'p3', hand: [c('ssk', 'super_skip')] },
      ],
    });

    // P1 plays Personal Attack -> P1 stays active with 3 turns
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['pa'],
    });
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.turnsRemaining).toBe(3);

    // P1 plays Attack -> pushes 3 + 2 = 5 turns to chosen target P2!
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['atk1'],
      targetId: 'p2',
    });
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.turnsRemaining).toBe(5);

    // P2 plays Skip -> reduces turnsRemaining from 5 to 4, still P2
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p2',
      cardIds: ['sk'],
    });
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.turnsRemaining).toBe(4);

    // P2 chains Attack -> pushes 4 + 2 = 6 turns to chosen target P3
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p2',
      cardIds: ['atk2'],
      targetId: 'p3',
    });
    expect(state.currentPlayerIndex).toBe(2);
    expect(state.turnsRemaining).toBe(6);

    // P3 plays Super Skip -> wipes all 6 turns, advances to P1 with 1 turn
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p3',
      cardIds: ['ssk'],
    });
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.turnsRemaining).toBe(1);
  });

  it('requires a valid alive opponent target for Attack and allows skipping next player or targeting 0-card opponent', () => {
    let state = makeCustomState({
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [c('atk1', 'attack')] },
        { ...makePlayers(1)[0], id: 'p2', hand: [c('t1', 'taco_cat')] },
        { ...makePlayers(1)[0], id: 'p3', hand: [] }, // 0 cards but alive!
        { ...makePlayers(1)[0], id: 'p4', isAlive: false, hand: [] }, // eliminated
      ],
    });

    // Reject missing target, self target, and dead target
    expect(validatePlayCards(state, 'p1', ['atk1']).valid).toBe(false);
    expect(validatePlayCards(state, 'p1', ['atk1'], 'p1').valid).toBe(false);
    expect(validatePlayCards(state, 'p1', ['atk1'], 'p4').valid).toBe(false);
    expect(
      applyAction(state, { type: 'PLAY_CARDS', playerId: 'p1', cardIds: ['atk1'] })
    ).toBe(state);

    // Allow targeting P3 (skipping P2 AND even though P3 holds 0 cards)
    expect(validatePlayCards(state, 'p1', ['atk1'], 'p3').valid).toBe(true);
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['atk1'],
      targetId: 'p3',
    });
    expect(state.currentPlayerIndex).toBe(2);
    expect(state.turnsRemaining).toBe(2);
  });

  it('handles Shuffle, See the Future (<3 cards edge case), Alter the Future (own turn only), and Share the Future', () => {
    const rng = seededRng(7);
    let state = makeCustomState({
      currentPlayerIndex: 0,
      turnsRemaining: 2,
      drawPile: [c('d1', 'exploding_kitten'), c('d2', 'skip')], // only 2 cards
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [c('see', 'see_the_future'), c('shf', 'shuffle'), c('share', 'share_the_future'), c('alt1', 'alter_the_future_now')] },
        { ...makePlayers(1)[0], id: 'p2', hand: [c('alt', 'alter_the_future_now')] },
        { ...makePlayers(1)[0], id: 'p3', hand: [] },
      ],
    });

    // P2 tries Alter the Future out-of-turn while it's P1's turn -> REJECTED
    const outOfTurn = validatePlayCards(state, 'p2', ['alt']);
    expect(outOfTurn.valid).toBe(false);
    const rejected = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p2',
      cardIds: ['alt'],
    });
    expect(rejected).toBe(state);
    expect(getPlayerView(state, 'p2').canViewerAlterNow).toBe(false);
    expect(getPlayerView(state, 'p1').canViewerAlterNow).toBe(true);

    // P1 plays Alter the Future on own turn -> turn order + turnsRemaining preserved
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['alt1'],
    });
    expect(state.phase).toBe('resolving_alter_future');
    expect(state.resolution?.type).toBe('alter_future');
    state = applyAction(state, {
      type: 'CONFIRM_ALTER_FUTURE',
      playerId: 'p1',
      orderedCardIds: ['d2', 'd1'],
    });
    expect(state.phase).toBe('playing');
    expect(state.currentPlayerIndex).toBe(0); // Still P1's turn!
    expect(state.turnsRemaining).toBe(2); // Stacked turns untouched
    expect(state.drawPile.map((x) => x.id)).toEqual(['d2', 'd1']);

    // P1 plays See the Future with only 2 cards in deck
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['see'],
    });
    expect(state.phase).toBe('resolving_see_future');
    if (state.resolution?.type === 'see_future') {
      expect(state.resolution.cards).toHaveLength(2);
    }
    state = applyAction(state, {
      type: 'CONFIRM_SEE_FUTURE',
      playerId: 'p1',
    });
    expect(state.phase).toBe('playing');

    // P1 plays Share the Future -> arranges -> reveals to P2
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['share'],
    });
    expect(state.phase).toBe('resolving_share_future');
    state = applyAction(state, {
      type: 'CONFIRM_SHARE_FUTURE_ARRANGE',
      playerId: 'p1',
      orderedCardIds: ['d1', 'd2'],
    });
    expect(state.resolution?.type).toBe('share_future');
    if (state.resolution?.type === 'share_future') {
      expect(state.resolution.step).toBe('reveal_to_next');
      expect(state.resolution.nextPlayerId).toBe('p2');
    }
    // Check selector hides from P3, shows to P2
    const p3View = getPlayerView(state, 'p3');
    const p2View = getPlayerView(state, 'p2');
    expect(
      p3View.resolution?.type === 'share_future' ? p3View.resolution.cards : null
    ).toEqual([]);
    expect(
      p2View.resolution?.type === 'share_future' ? p2View.resolution.cards : null
    ).toHaveLength(2);

    state = applyAction(state, {
      type: 'CONFIRM_SHARE_FUTURE_VIEW',
      playerId: 'p2',
    });
    expect(state.phase).toBe('playing');

    // Shuffle clears private knowledge
    state = applyAction(
      state,
      { type: 'PLAY_CARDS', playerId: 'p1', cardIds: ['shf'] },
      1000,
      rng
    );
    expect(state.privateKnowledge).toEqual({});
  });

  it('allows Bury to draw an Exploding Kitten without exploding and place it at chosen index', () => {
    let state = makeCustomState({
      drawPile: [c('ek1', 'exploding_kitten'), c('s1', 'skip'), c('s2', 'favor')],
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [c('b1', 'bury')] },
        { ...makePlayers(1)[0], id: 'p2', hand: [] },
      ],
    });

    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['b1'],
    });
    expect(state.phase).toBe('resolving_bury');
    expect(state.players[0].isAlive).toBe(true);

    // Bury at index 1 (second from top)
    state = applyAction(state, {
      type: 'CONFIRM_INSERT_CARD',
      playerId: 'p1',
      position: 1,
    });
    expect(state.phase).toBe('playing');
    expect(state.currentPlayerIndex).toBe(1); // Turn ended cleanly
    expect(state.drawPile.map((x) => x.id)).toEqual(['s1', 'ek1', 's2']);
  });

  it('handles Favor validation against 0-card opponents and transfers chosen card', () => {
    let state = makeCustomState({
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [c('fav', 'favor')] },
        { ...makePlayers(1)[0], id: 'p2', hand: [] }, // 0 cards!
        { ...makePlayers(1)[0], id: 'p3', hand: [c('t1', 'taco_cat'), c('s1', 'skip')] },
      ],
    });

    // Reject 0-card target
    const bad = validatePlayCards(state, 'p1', ['fav'], 'p2');
    expect(bad.valid).toBe(false);

    // Valid target p3
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['fav'],
      targetId: 'p3',
    });
    expect(state.phase).toBe('resolving_favor');

    state = applyAction(state, {
      type: 'CONFIRM_GIVE_CARD',
      playerId: 'p3',
      cardId: 't1',
    });
    expect(state.phase).toBe('playing');
    expect(state.players[0].hand.map((x) => x.id)).toContain('t1');
    expect(state.players[2].hand.map((x) => x.id)).toEqual(['s1']);
  });

  it('handles Potluck clockwise order, skips 0-card players, and puts last card on top (index 0)', () => {
    let state = makeCustomState({
      drawPile: [c('orig', 'shuffle')],
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [c('pot', 'potluck'), c('c1', 'taco_cat')] },
        { ...makePlayers(1)[0], id: 'p2', hand: [] }, // 0 cards -> skipped
        { ...makePlayers(1)[0], id: 'p3', hand: [c('c3', 'skip')] },
      ],
    });

    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['pot'],
    });
    expect(state.phase).toBe('resolving_potluck');
    if (state.resolution?.type === 'potluck') {
      expect(state.resolution.queue).toEqual(['p1', 'p3']);
    }

    // P1 places c1 on top
    state = applyAction(state, {
      type: 'CONFIRM_GIVE_CARD',
      playerId: 'p1',
      cardId: 'c1',
    });
    expect(state.phase).toBe('resolving_potluck');

    // P3 places c3 on top -> c3 should now be index 0!
    state = applyAction(state, {
      type: 'CONFIRM_GIVE_CARD',
      playerId: 'p3',
      cardId: 'c3',
    });
    expect(state.phase).toBe('playing');
    expect(state.drawPile.map((x) => x.id)).toEqual(['c3', 'c1', 'orig']);
  });

  it('handles Combo 2 ordered face-down fan steal (anti-cheat view + timeout) and Combo 3 post-Nope naming (hit/miss/timeout)', () => {
    let state = makeCustomState({
      players: [
        {
          ...makePlayers(1)[0],
          id: 'p1',
          hand: [
            c('tc1', 'taco_cat'),
            c('tc2', 'taco_cat'),
            c('bc1', 'beard_cat'),
            c('bc2', 'beard_cat'),
            c('bc3', 'beard_cat'),
            c('cc1', 'cattermelon'),
            c('cc2', 'cattermelon'),
            c('cc3', 'cattermelon'),
          ],
        },
        {
          ...makePlayers(1)[0],
          id: 'p2',
          hand: [c('def2', 'defuse'), c('sk2', 'skip'), c('fav2', 'favor')],
        },
      ],
    });

    // Combo 2 enters resolving_combo2_steal with ONLY targetCardCount visible
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['tc1', 'tc2'],
      targetId: 'p2',
    });
    expect(state.phase).toBe('resolving_combo2_steal');
    expect(state.resolution).toEqual({
      type: 'combo2_steal',
      actorId: 'p1',
      targetId: 'p2',
      targetCardCount: 3,
    });

    const p1View = getPlayerView(state, 'p1');
    const maskedTarget = p1View.players.find((p) => p.id === 'p2');
    expect(maskedTarget?.hand).toEqual([]);
    expect(maskedTarget?.cardCount).toBe(3);

    // Pick exact index 1 ('sk2')
    state = applyAction(state, {
      type: 'CONFIRM_STEAL_CARD',
      playerId: 'p1',
      cardIndex: 1,
    });
    expect(state.phase).toBe('playing');
    expect(state.players[0].hand.some((x) => x.id === 'sk2')).toBe(true);
    expect(state.players[1].hand.map((x) => x.id)).toEqual(['def2', 'fav2']);

    // Combo 3 without pre-specified requestedCardType enters resolving_combo3_name -> CONFIRM_NAME_CARD hit
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['bc1', 'bc2', 'bc3'],
      targetId: 'p2',
    });
    expect(state.phase).toBe('resolving_combo3_name');

    state = applyAction(state, {
      type: 'CONFIRM_NAME_CARD',
      playerId: 'p1',
      requestedCardType: 'favor',
    });
    expect(state.phase).toBe('playing');
    expect(state.players[0].hand.some((x) => x.id === 'fav2')).toBe(true);
    expect(state.players[1].hand.map((x) => x.id)).toEqual(['def2']);

    // Combo 3 HANDLE_TIMEOUT resolves safely using fallback without hanging
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['cc1', 'cc2', 'cc3'],
      targetId: 'p2',
    });
    expect(state.phase).toBe('resolving_combo3_name');
    state = applyAction(state, { type: 'HANDLE_TIMEOUT' }, 5000, seededRng(9));
    expect(state.phase).toBe('playing');
    expect(state.players[0].hand.some((x) => x.id === 'def2')).toBe(true);
    expect(state.players[1].hand).toHaveLength(0);
  });

  it('preserves turn order through Alter the Future + Nope window and timeout auto-confirm', () => {
    let state = makeCustomState({
      settings: {
        enableNope: true,
        turnTimeSeconds: 30,
        maxPlayers: 7,
        nopeWindowMs: 4500,
      },
      currentPlayerIndex: 1,
      turnsRemaining: 3,
      drawPile: [c('d1', 'skip'), c('d2', 'exploding_kitten'), c('d3', 'favor'), c('d4', 'shuffle')],
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [c('altA', 'alter_the_future_now')] },
        { ...makePlayers(1)[0], id: 'p2', hand: [c('altB', 'alter_the_future_now')] },
        { ...makePlayers(1)[0], id: 'p3', hand: [] },
      ],
    });

    // Out-of-turn P1 cannot hijack P2's turn
    expect(applyAction(state, { type: 'PLAY_CARDS', playerId: 'p1', cardIds: ['altA'] })).toBe(state);

    state = applyAction(state, { type: 'PLAY_CARDS', playerId: 'p2', cardIds: ['altB'] });
    expect(state.phase).toBe('nope_window');
    state = applyAction(state, { type: 'RESOLVE_NOPE_WINDOW' });
    expect(state.phase).toBe('resolving_alter_future');
    expect(state.currentPlayerIndex).toBe(1);

    // Timeout keeps original order and returns turn to P2 with 3 turns intact
    state = applyAction(state, { type: 'HANDLE_TIMEOUT' });
    expect(state.phase).toBe('playing');
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.turnsRemaining).toBe(3);
    expect(state.drawPile.map((x) => x.id)).toEqual(['d1', 'd2', 'd3', 'd4']);
  });

  it('handles Exploding Kitten + Defuse save vs Explosion + Winner detection', () => {
    let state = makeCustomState({
      drawPile: [c('ek1', 'exploding_kitten'), c('ek2', 'exploding_kitten')],
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [c('def1', 'defuse')] },
        { ...makePlayers(1)[0], id: 'p2', hand: [] }, // No defuse!
      ],
    });

    // P1 draws EK -> Defuses and inserts at top (index 0) -> kept SECRET from P2!
    state = applyAction(state, { type: 'DRAW_CARD', playerId: 'p1' });
    expect(state.phase).toBe('resolving_defuse');
    expect(state.lastEvent?.type).toBe('defused');
    expect(getPlayerView(state, 'p2').explodingKittensLeft).toBe(1);
    state = applyAction(state, {
      type: 'CONFIRM_INSERT_CARD',
      playerId: 'p1',
      position: 0,
    });
    expect(state.phase).toBe('playing');
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.lastEvent?.type).toBe('defused');
    const defuseLog = state.logs[state.logs.length - 1].message;
    expect(defuseLog).toContain('đã gỡ bom thành công');
    expect(defuseLog).not.toContain('#1');
    expect(defuseLog).not.toContain('trên cùng');
    expect(state.privateKnowledge['p1']?.knownTopCards).toEqual([
      'exploding_kitten',
    ]);
    expect(state.privateKnowledge['p2']).toBeUndefined();
    expect(getPlayerView(state, 'p2').explodingKittensLeft).toBe(2);

    // P2 draws EK with no Defuse (only 1 alive left) -> Explodes -> P1 wins immediately!
    state = applyAction(state, { type: 'DRAW_CARD', playerId: 'p2' });
    expect(state.players[1].isAlive).toBe(false);
    expect(state.phase).toBe('game_over');
    expect(state.winnerId).toBe('p1');
  });

  it('lets an eliminated player reinsert Exploding Kitten in 3+ player match secretly and advances turn cleanly', () => {
    let state = makeCustomState({
      currentPlayerIndex: 1,
      turnsRemaining: 3, // Stacked attacks on P2
      drawPile: [
        c('ek1', 'exploding_kitten'),
        c('s1', 'skip'),
        c('s2', 'favor'),
        c('ek2', 'exploding_kitten'),
      ],
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [c('t1', 'taco_cat')] },
        { ...makePlayers(1)[0], id: 'p2', hand: [c('t2', 'taco_cat')] }, // No defuse!
        { ...makePlayers(1)[0], id: 'p3', hand: [c('t3', 'taco_cat')] },
      ],
    });

    // P2 explodes -> eliminated, enters resolving_defuse with afterElimination: true
    state = applyAction(state, { type: 'DRAW_CARD', playerId: 'p2' });
    expect(state.players[1].isAlive).toBe(false);
    expect(state.players[1].hand).toEqual([]);
    expect(state.phase).toBe('resolving_defuse');
    expect(state.resolution).toEqual({
      type: 'defuse',
      playerId: 'p2',
      kittenCard: c('ek1', 'exploding_kitten'),
      afterElimination: true,
    });

    // Other players see afterElimination flag without leaking kittenCard.id,
    // and bomb count reflects EKs currently inside drawPile (1 while ek1 is being placed)
    const p1View = getPlayerView(state, 'p1');
    expect(p1View.explodingKittensLeft).toBe(1);
    expect(
      p1View.resolution?.type === 'defuse' ? p1View.resolution.afterElimination : false
    ).toBe(true);
    expect(
      p1View.resolution?.type === 'defuse' ? p1View.resolution.kittenCard.id : ''
    ).toBe('hidden');

    // P2 places EK back at position 1 -> stays SECRET from everyone & turn moves to P3 with 1 turn!
    state = applyAction(state, {
      type: 'CONFIRM_INSERT_CARD',
      playerId: 'p2',
      position: 1,
    });
    expect(state.phase).toBe('playing');
    expect(state.currentPlayerIndex).toBe(2); // Advances to P3 even though P2 had turnsRemaining=3
    expect(state.turnsRemaining).toBe(1);
    expect(state.drawPile.map((x) => x.id)).toEqual(['s1', 'ek1', 's2', 'ek2']);
    expect(state.lastEvent?.type).toBe('explosion');
    const elimInsertLog = state.logs[state.logs.length - 1].message;
    expect(elimInsertLog).toContain('bí mật');
    expect(elimInsertLog).not.toContain('#2');
    expect(getPlayerView(state, 'p1').explodingKittensLeft).toBe(2);

    // Timeout while another eliminated player is placing EK still resolves safely
    let state2 = makeCustomState({
      currentPlayerIndex: 0,
      drawPile: [c('ekA', 'exploding_kitten'), c('skA', 'skip'), c('ekB', 'exploding_kitten')],
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [] },
        { ...makePlayers(1)[0], id: 'p2', hand: [] },
        { ...makePlayers(1)[0], id: 'p3', hand: [] },
      ],
    });
    state2 = applyAction(state2, { type: 'DRAW_CARD', playerId: 'p1' });
    expect(state2.phase).toBe('resolving_defuse');
    state2 = applyAction(state2, { type: 'HANDLE_TIMEOUT' }, 5000, seededRng(3));
    expect(state2.phase).toBe('playing');
    expect(state2.currentPlayerIndex).toBe(1);
    expect(state2.turnsRemaining).toBe(1);
    expect(state2.drawPile).toHaveLength(3);
    expect(state2.lastEvent?.type).toBe('explosion');
  });

  it('handles Nope cancellation, Yup! chain, Nope x3, and concurrent stale Nope guard', () => {
    let state = makeCustomState({
      settings: {
        enableNope: true,
        turnTimeSeconds: 30,
        maxPlayers: 7,
        nopeWindowMs: 4500,
      },
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [c('atk', 'attack'), c('n1', 'nope')] },
        { ...makePlayers(1)[0], id: 'p2', hand: [c('n2', 'nope'), c('n3', 'nope')] },
      ],
    });

    // P1 plays Attack targeting P2 -> opens nope_window
    state = applyAction(state, {
      type: 'PLAY_CARDS',
      playerId: 'p1',
      cardIds: ['atk'],
      targetId: 'p2',
    });
    expect(state.phase).toBe('nope_window');
    expect(state.pendingAction?.nopeCount).toBe(0);

    // P2 Nopes (nopeCount becomes 1)
    state = applyAction(state, {
      type: 'PLAY_NOPE',
      playerId: 'p2',
      cardId: 'n2',
      expectedNopeCount: 0,
    });
    expect(state.pendingAction?.nopeCount).toBe(1);

    // Stale concurrent Nope expecting 0 is rejected
    const stale = applyAction(state, {
      type: 'PLAY_NOPE',
      playerId: 'p1',
      cardId: 'n1',
      expectedNopeCount: 0,
    });
    expect(stale.pendingAction?.nopeCount).toBe(1);

    // P1 counter-Nopes -> YUP! (nopeCount becomes 2)
    state = applyAction(state, {
      type: 'PLAY_NOPE',
      playerId: 'p1',
      cardId: 'n1',
      expectedNopeCount: 1,
    });
    expect(state.pendingAction?.nopeCount).toBe(2);

    // Resolve window with even count -> Attack executes!
    state = applyAction(state, { type: 'RESOLVE_NOPE_WINDOW' });
    expect(state.phase).toBe('playing');
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.turnsRemaining).toBe(2);
  });

  it('auto-resolves timeouts safely across phases and hides opponent secrets in getPlayerView', () => {
    let state = makeCustomState({
      players: [
        { ...makePlayers(1)[0], id: 'p1', hand: [c('see', 'see_the_future')] },
        { ...makePlayers(1)[0], id: 'p2', hand: [c('secret', 'defuse')] },
      ],
    });

    const p1View = getPlayerView(state, 'p1');
    expect(p1View.players[0].hand).toHaveLength(1);
    expect(p1View.players[1].hand).toEqual([]);
    expect(p1View.players[1].cardCount).toBe(1);

    // Timeout during playing draws a card
    state = applyAction(state, { type: 'HANDLE_TIMEOUT' });
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.players[0].hand).toHaveLength(2);
  });
});

describe('Bot AI Full-Game Stress Simulation', () => {
  const scenarios: Array<{ players: number; enableNope: boolean; seed: number }> =
    [];
  let seed = 101;
  for (const players of [2, 4, 7, 10]) {
    for (const enableNope of [true, false]) {
      for (let i = 0; i < 4; i++) {
        scenarios.push({ players, enableNope, seed: seed++ });
      }
    }
  }

  it.each(scenarios)(
    'completes full Bot-vs-Bot match ($players players, enableNope=$enableNope, seed=$seed)',
    ({ players, enableNope, seed: s }) => {
      const rng = seededRng(s);
      let state = createInitialState('BotHost', '🤖', 1000, rng);
      state = applyAction(
        state,
        {
          type: 'UPDATE_SETTINGS',
          settings: { enableNope, maxPlayers: 10 },
        },
        1000,
        rng
      );
      while (state.players.length < players) {
        state = applyAction(state, { type: 'ADD_BOT' }, 1000, rng);
      }
      while (state.players.length > players) {
        const last = state.players[state.players.length - 1];
        state = applyAction(
          state,
          { type: 'REMOVE_PLAYER', playerId: last.id },
          1000,
          rng
        );
      }

      state = applyAction(state, { type: 'START_GAME' }, 2000, rng);

      let steps = 0;
      let actionsInCurrentTurn = 0;
      let lastTurnKey = '';

      while (state.phase !== 'game_over' && steps < 2500) {
        steps++;
        const now = 2000 + steps * 500;

        if (state.phase === 'playing') {
          const turnKey = `${state.currentPlayerIndex}:${state.turnsRemaining}`;
          if (turnKey !== lastTurnKey) {
            lastTurnKey = turnKey;
            actionsInCurrentTurn = 0;
          }
          const active = state.players[state.currentPlayerIndex];
          const act = decideBotTurnAction(
            state,
            active.id,
            rng,
            actionsInCurrentTurn
          );
          if (act.type === 'PLAY_CARDS') actionsInCurrentTurn++;
          state = applyAction(state, act, now, rng);
        } else if (state.phase === 'nope_window') {
          let acted = false;
          for (const p of state.players) {
            const nopeAct = decideBotNope(state, p.id, rng);
            if (nopeAct) {
              state = applyAction(state, nopeAct, now, rng);
              acted = true;
              break;
            }
          }
          if (!acted) {
            state = applyAction(
              state,
              { type: 'RESOLVE_NOPE_WINDOW' },
              now,
              rng
            );
          }
        } else if (state.resolution) {
          let acted = false;
          for (const p of state.players) {
            const modalAct = decideBotModalAction(state, p.id, rng);
            if (modalAct) {
              state = applyAction(state, modalAct, now, rng);
              acted = true;
              break;
            }
          }
          if (!acted) {
            state = applyAction(state, { type: 'HANDLE_TIMEOUT' }, now, rng);
          }
        }
      }

      expect(state.phase).toBe('game_over');
      expect(state.winnerId).toBeTruthy();
      expect(state.players.filter((p) => p.isAlive)).toHaveLength(1);
    }
  );
});
