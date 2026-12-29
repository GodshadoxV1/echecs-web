import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLACK,
  START_FEN,
  WHITE,
  createInitialState,
  getGameStatus,
  getLegalMoves,
  isInCheck,
  playMove,
  squareToCoords,
  stateFromFEN,
  toFEN
} from '../src/chess.js';

test('la position initiale propose 20 coups et fait un aller-retour FEN', () => {
  const state = createInitialState();
  assert.equal(getLegalMoves(state).length, 20);
  assert.equal(toFEN(state), START_FEN);
});

test('un pion peut avancer de deux cases et active la prise en passant', () => {
  const result = playMove(createInitialState(), 'e2', 'e4');
  assert.equal(result.state.turn, BLACK);
  assert.deepEqual(result.state.enPassant, squareToCoords('e3'));
  assert.equal(result.state.board[4][4].type, 'p');
  assert.equal(result.state.board[4][4].color, WHITE);
});

test('un coup illégal est refusé', () => {
  assert.throws(() => playMove(createInitialState(), 'e2', 'e5'), /Coup illégal/);
});

test('échec et mat détecté', () => {
  let state = createInitialState();
  for (const [from, to] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) {
    state = playMove(state, from, to).state;
  }
  const status = getGameStatus(state);
  assert.equal(status.type, 'checkmate');
  assert.equal(status.winner, BLACK);
  assert.equal(isInCheck(state), true);
});

test('le pat est détecté', () => {
  const state = stateFromFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(getGameStatus(state).type, 'stalemate');
});

test('le roque déplace la tour et retire les droits correspondants', () => {
  const state = stateFromFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const moves = getLegalMoves(state, squareToCoords('e1'));
  assert.ok(moves.some(move => move.to.row === 7 && move.to.col === 6));
  assert.ok(moves.some(move => move.to.row === 7 && move.to.col === 2));
  const result = playMove(state, 'e1', 'g1');
  assert.equal(result.state.board[7][6].type, 'k');
  assert.equal(result.state.board[7][5].type, 'r');
  assert.equal(result.state.board[7][7], null);
  assert.equal(result.state.castling.wK, false);
  assert.equal(result.state.castling.wQ, false);
});

test('on ne peut pas roquer à travers une case attaquée', () => {
  const state = stateFromFEN('k4r2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const moves = getLegalMoves(state, squareToCoords('e1'));
  assert.ok(!moves.some(move => move.to.row === 7 && move.to.col === 6));
});

test('la prise en passant retire le pion adverse', () => {
  const state = stateFromFEN('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2');
  const result = playMove(state, 'e5', 'd6');
  assert.equal(result.state.board[3][3], null);
  assert.equal(result.state.board[2][3].type, 'p');
  assert.equal(result.state.board[2][3].color, WHITE);
  assert.equal(result.state.enPassant, null);
});

test('la promotion propose les quatre pièces', () => {
  const state = stateFromFEN('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  const moves = getLegalMoves(state, squareToCoords('a7'));
  assert.equal(moves.filter(move => move.to.row === 0 && move.to.col === 0).length, 4);
  const result = playMove(state, 'a7', 'a8', 'n');
  assert.equal(result.state.board[0][0].type, 'n');
  assert.equal(result.state.board[0][0].color, WHITE);
});

test('une pièce clouée ne peut pas quitter la colonne du roi', () => {
  const state = stateFromFEN('k3r3/8/8/8/8/8/4R3/4K3 w - - 0 1');
  const moves = getLegalMoves(state, squareToCoords('e2'));
  assert.ok(moves.length > 0);
  assert.ok(moves.every(move => move.to.col === 4));
});

test('le matériel insuffisant et la règle des 50 coups sont détectés', () => {
  const bishop = stateFromFEN('4k3/8/8/8/8/8/8/4K2B w - - 0 1');
  assert.equal(getGameStatus(bishop).reason, 'material');
  const fiftyMoves = stateFromFEN('4k3/8/8/8/8/8/8/4K2R w - - 100 80');
  assert.equal(getGameStatus(fiftyMoves).reason, 'fifty-move');
});
