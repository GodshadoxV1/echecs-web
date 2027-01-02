export const WHITE = 'w';
export const BLACK = 'b';
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const FILES = 'abcdefgh';
const PROMOTIONS = ['q', 'r', 'b', 'n'];
const KNIGHT_OFFSETS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_OFFSETS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const BISHOP_DIRECTIONS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRECTIONS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

const opposite = color => color === WHITE ? BLACK : WHITE;
const inside = (row, col) => row >= 0 && row < 8 && col >= 0 && col < 8;
const sameSquare = (a, b) => a.row === b.row && a.col === b.col;

const pieceFromChar = char => {
  const color = char === char.toUpperCase() ? WHITE : BLACK;
  const type = char.toLowerCase();
  return 'pnbrqk'.includes(type) ? { type, color } : null;
};

const charFromPiece = piece => {
  const char = piece.type.toUpperCase();
  return piece.color === WHITE ? char : char.toLowerCase();
};

export function squareToCoords(square) {
  if (typeof square !== 'string' || !/^[a-h][1-8]$/.test(square)) {
    throw new Error(`Case invalide : ${square}`);
  }
  return { row: 8 - Number(square[1]), col: FILES.indexOf(square[0]) };
}

export function coordsToSquare({ row, col }) {
  if (!inside(row, col)) {
    throw new Error(`Coordonnées invalides : ${row},${col}`);
  }
  return `${FILES[col]}${8 - row}`;
}

export function stateFromFEN(fen) {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) {
    throw new Error('FEN invalide');
  }
  const rows = parts[0].split('/');
  if (rows.length !== 8) {
    throw new Error('Le plateau FEN doit contenir 8 rangées');
  }
  const board = rows.map(rowText => {
    const row = [];
    for (const char of rowText) {
      if (/^[1-8]$/.test(char)) {
        row.push(...Array(Number(char)).fill(null));
      } else {
        const piece = pieceFromChar(char);
        if (!piece) {
          throw new Error(`Pièce FEN invalide : ${char}`);
        }
        row.push(piece);
      }
    }
    if (row.length !== 8) {
      throw new Error('Chaque rangée FEN doit contenir 8 cases');
    }
    return row;
  });
  if (parts[1] !== WHITE && parts[1] !== BLACK) {
    throw new Error('Trait FEN invalide');
  }
  const castling = { wK: false, wQ: false, bK: false, bQ: false };
  for (const right of parts[2]) {
    if (right === 'K') castling.wK = true;
    if (right === 'Q') castling.wQ = true;
    if (right === 'k') castling.bK = true;
    if (right === 'q') castling.bQ = true;
  }
  return {
    board,
    turn: parts[1],
    castling,
    enPassant: parts[3] === '-' ? null : squareToCoords(parts[3]),
    halfmove: Number(parts[4] ?? 0),
    fullmove: Number(parts[5] ?? 1)
  };
}

export function toFEN(state) {
  const rows = state.board.map(row => {
    let text = '';
    let empty = 0;
    for (const piece of row) {
      if (!piece) {
        empty += 1;
      } else {
        if (empty) text += empty;
        empty = 0;
        text += charFromPiece(piece);
      }
    }
    if (empty) text += empty;
    return text;
  });
  let rights = '';
  if (state.castling.wK) rights += 'K';
  if (state.castling.wQ) rights += 'Q';
  if (state.castling.bK) rights += 'k';
  if (state.castling.bQ) rights += 'q';
  return [
    rows.join('/'),
    state.turn,
    rights || '-',
    state.enPassant ? coordsToSquare(state.enPassant) : '-',
    state.halfmove,
    state.fullmove
  ].join(' ');
}

export function createInitialState() {
  return stateFromFEN(START_FEN);
}

function createMove(state, from, to, extra = {}) {
  return {
    from: { ...from },
    to: { ...to },
    piece: state.board[from.row][from.col],
    captured: state.board[to.row][to.col] ?? null,
    ...extra
  };
}

function addPawnMove(moves, state, from, to, extra = {}) {
  const color = state.board[from.row][from.col].color;
  const promotionRow = color === WHITE ? 0 : 7;
  if (to.row === promotionRow) {
    for (const promotion of PROMOTIONS) {
      moves.push(createMove(state, from, to, { ...extra, promotion }));
    }
  } else {
    moves.push(createMove(state, from, to, extra));
  }
}

function addSlidingMoves(state, from, directions, moves) {
  const piece = state.board[from.row][from.col];
  for (const [rowStep, colStep] of directions) {
    let row = from.row + rowStep;
    let col = from.col + colStep;
    while (inside(row, col)) {
      const target = state.board[row][col];
      if (!target) {
        moves.push(createMove(state, from, { row, col }));
      } else {
        if (target.color !== piece.color) {
          moves.push(createMove(state, from, { row, col }));
        }
        break;
      }
      row += rowStep;
      col += colStep;
    }
  }
}

function addCastlingMoves(state, color, from, moves) {
  const homeRow = color === WHITE ? 7 : 0;
  if (from.row !== homeRow || from.col !== 4 || isSquareAttacked(state, from.row, from.col, opposite(color))) {
    return;
  }
  const enemy = opposite(color);
  const kingRook = state.board[homeRow][7];
  if (
    state.castling[`${color}K`] &&
    kingRook?.type === 'r' && kingRook.color === color &&
    !state.board[homeRow][5] && !state.board[homeRow][6] &&
    !isSquareAttacked(state, homeRow, 5, enemy) &&
    !isSquareAttacked(state, homeRow, 6, enemy)
  ) {
    moves.push(createMove(state, from, { row: homeRow, col: 6 }, {
      isCastle: true,
      castleSide: 'k',
      rookFrom: { row: homeRow, col: 7 },
      rookTo: { row: homeRow, col: 5 }
    }));
  }
  const queenRook = state.board[homeRow][0];
  if (
    state.castling[`${color}Q`] &&
    queenRook?.type === 'r' && queenRook.color === color &&
    !state.board[homeRow][1] && !state.board[homeRow][2] && !state.board[homeRow][3] &&
    !isSquareAttacked(state, homeRow, 3, enemy) &&
    !isSquareAttacked(state, homeRow, 2, enemy)
  ) {
    moves.push(createMove(state, from, { row: homeRow, col: 2 }, {
      isCastle: true,
      castleSide: 'q',
      rookFrom: { row: homeRow, col: 0 },
      rookTo: { row: homeRow, col: 3 }
    }));
  }
}

export function generatePseudoMoves(state, color = state.turn) {
  const moves = [];
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = state.board[row][col];
      if (!piece || piece.color !== color) continue;
      const from = { row, col };
      if (piece.type === 'p') {
        const direction = color === WHITE ? -1 : 1;
        const startRow = color === WHITE ? 6 : 1;
        const oneRow = row + direction;
        if (inside(oneRow, col) && !state.board[oneRow][col]) {
          addPawnMove(moves, state, from, { row: oneRow, col });
          const twoRow = row + direction * 2;
          if (row === startRow && !state.board[twoRow][col]) {
            moves.push(createMove(state, from, { row: twoRow, col }));
          }
        }
        for (const colStep of [-1, 1]) {
          const targetRow = row + direction;
          const targetCol = col + colStep;
          if (!inside(targetRow, targetCol)) continue;
          const target = state.board[targetRow][targetCol];
          if (target && target.color !== color) {
            addPawnMove(moves, state, from, { row: targetRow, col: targetCol });
          } else if (
            !target && state.enPassant &&
            sameSquare(state.enPassant, { row: targetRow, col: targetCol })
          ) {
            const captured = state.board[row][targetCol];
            if (captured?.type === 'p' && captured.color !== color) {
              addPawnMove(moves, state, from, { row: targetRow, col: targetCol }, {
                isEnPassant: true,
                captured
              });
            }
          }
        }
      } else if (piece.type === 'n') {
        for (const [rowStep, colStep] of KNIGHT_OFFSETS) {
          const targetRow = row + rowStep;
          const targetCol = col + colStep;
          if (!inside(targetRow, targetCol)) continue;
          const target = state.board[targetRow][targetCol];
          if (!target || target.color !== color) {
            moves.push(createMove(state, from, { row: targetRow, col: targetCol }));
          }
        }
      } else if (piece.type === 'b') {
        addSlidingMoves(state, from, BISHOP_DIRECTIONS, moves);
      } else if (piece.type === 'r') {
        addSlidingMoves(state, from, ROOK_DIRECTIONS, moves);
      } else if (piece.type === 'q') {
        addSlidingMoves(state, from, [...BISHOP_DIRECTIONS, ...ROOK_DIRECTIONS], moves);
      } else if (piece.type === 'k') {
        for (const [rowStep, colStep] of KING_OFFSETS) {
          const targetRow = row + rowStep;
          const targetCol = col + colStep;
          if (!inside(targetRow, targetCol)) continue;
          const target = state.board[targetRow][targetCol];
          if (!target || target.color !== color) {
            moves.push(createMove(state, from, { row: targetRow, col: targetCol }));
          }
        }
        addCastlingMoves(state, color, from, moves);
      }
    }
  }
  return moves;
}

export function isSquareAttacked(state, row, col, byColor) {
  const pawnDirection = byColor === WHITE ? -1 : 1;
  const pawnRow = row - pawnDirection;
  for (const colStep of [-1, 1]) {
    const pawnCol = col + colStep;
    if (!inside(pawnRow, pawnCol)) continue;
    const piece = state.board[pawnRow][pawnCol];
    if (piece?.type === 'p' && piece.color === byColor) return true;
  }
  for (const [rowStep, colStep] of KNIGHT_OFFSETS) {
    const sourceRow = row + rowStep;
    const sourceCol = col + colStep;
    if (!inside(sourceRow, sourceCol)) continue;
    const piece = state.board[sourceRow][sourceCol];
    if (piece?.type === 'n' && piece.color === byColor) return true;
  }
  for (const [rowStep, colStep] of KING_OFFSETS) {
    const sourceRow = row + rowStep;
    const sourceCol = col + colStep;
    if (!inside(sourceRow, sourceCol)) continue;
    const piece = state.board[sourceRow][sourceCol];
    if (piece?.type === 'k' && piece.color === byColor) return true;
  }
  const scan = (directions, types) => {
    for (const [rowStep, colStep] of directions) {
      let sourceRow = row + rowStep;
      let sourceCol = col + colStep;
      while (inside(sourceRow, sourceCol)) {
        const piece = state.board[sourceRow][sourceCol];
        if (piece) {
          if (piece.color === byColor && types.includes(piece.type)) return true;
          break;
        }
        sourceRow += rowStep;
        sourceCol += colStep;
      }
    }
    return false;
  };
  return scan(ROOK_DIRECTIONS, ['r', 'q']) || scan(BISHOP_DIRECTIONS, ['b', 'q']);
}

export function findKing(state, color) {
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = state.board[row][col];
      if (piece?.type === 'k' && piece.color === color) return { row, col };
    }
  }
  return null;
}

export function isInCheck(state, color = state.turn) {
  const king = findKing(state, color);
  return king ? isSquareAttacked(state, king.row, king.col, opposite(color)) : false;
}

function updateRookRights(castling, piece, square) {
  if (piece?.type !== 'r') return;
  const homeRow = piece.color === WHITE ? 7 : 0;
  if (square.row !== homeRow) return;
  if (square.col === 0) castling[`${piece.color}Q`] = false;
  if (square.col === 7) castling[`${piece.color}K`] = false;
}

export function applyMove(state, move) {
  const board = state.board.map(row => row.slice());
  const castling = { ...state.castling };
  const { from, to } = move;
  const moving = board[from.row][from.col];
  if (!moving) throw new Error('Aucune pièce sur la case de départ');
  board[from.row][from.col] = null;
  let captured = board[to.row][to.col];
  let capturedSquare = to;
  if (move.isEnPassant) {
    capturedSquare = { row: from.row, col: to.col };
    captured = board[capturedSquare.row][capturedSquare.col];
    board[capturedSquare.row][capturedSquare.col] = null;
  }
  board[to.row][to.col] = move.promotion ? { type: move.promotion, color: moving.color } : moving;
  if (move.isCastle) {
    const rook = board[move.rookFrom.row][move.rookFrom.col];
    board[move.rookFrom.row][move.rookFrom.col] = null;
    board[move.rookTo.row][move.rookTo.col] = rook;
  }
  if (moving.type === 'k') {
    castling[`${moving.color}K`] = false;
    castling[`${moving.color}Q`] = false;
  }
  updateRookRights(castling, moving, from);
  updateRookRights(castling, captured, capturedSquare);
  const enPassant = moving.type === 'p' && Math.abs(to.row - from.row) === 2
    ? { row: (to.row + from.row) / 2, col: from.col }
    : null;
  return {
    board,
    turn: opposite(moving.color),
    castling,
    enPassant,
    halfmove: moving.type === 'p' || captured ? 0 : state.halfmove + 1,
    fullmove: state.fullmove + (moving.color === BLACK ? 1 : 0)
  };
}

export function getLegalMoves(state, from = null) {
  const color = state.turn;
  return generatePseudoMoves(state, color)
    .filter(move => !from || sameSquare(move.from, from))
    .filter(move => !isInCheck(applyMove(state, move), color));
}

export function playMove(state, from, to, promotion = null) {
  const fromCoords = typeof from === 'string' ? squareToCoords(from) : from;
  const toCoords = typeof to === 'string' ? squareToCoords(to) : to;
  const candidates = getLegalMoves(state).filter(move =>
    sameSquare(move.from, fromCoords) && sameSquare(move.to, toCoords)
  );
  const move = candidates.find(candidate => candidate.promotion === promotion) ??
    candidates.find(candidate => !candidate.promotion) ??
    (promotion === null ? candidates.find(candidate => candidate.promotion === 'q') : null);
  if (!move) throw new Error(`Coup illégal : ${coordsToSquare(fromCoords)} → ${coordsToSquare(toCoords)}`);
  return { state: applyMove(state, move), move };
}

export function isInsufficientMaterial(state) {
  const pieces = [];
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = state.board[row][col];
      if (piece && piece.type !== 'k') pieces.push({ ...piece, row, col });
    }
  }
  if (pieces.length === 0) return true;
  if (pieces.length === 1 && ['b', 'n'].includes(pieces[0].type)) return true;
  if (pieces.every(piece => piece.type === 'b')) {
    const colors = new Set(pieces.map(piece => (piece.row + piece.col) % 2));
    return colors.size === 1;
  }
  return false;
}

export function getGameStatus(state) {
  const legalMoves = getLegalMoves(state);
  const check = isInCheck(state);
  if (legalMoves.length === 0) {
    return check
      ? { type: 'checkmate', check: true, winner: opposite(state.turn), reason: 'checkmate' }
      : { type: 'stalemate', check: false, winner: null, reason: 'stalemate' };
  }
  if (isInsufficientMaterial(state)) {
    return { type: 'draw', check, winner: null, reason: 'material' };
  }
  if (state.halfmove >= 100) {
    return { type: 'draw', check, winner: null, reason: 'fifty-move' };
  }
  return { type: check ? 'check' : 'ongoing', check, winner: null, reason: null };
}

export function formatMove(before, move, after, status = getGameStatus(after)) {
  let text;
  if (move.isCastle) {
    text = move.castleSide === 'k' ? 'O-O' : 'O-O-O';
  } else {
    const capture = move.captured || move.isEnPassant;
    text = `${coordsToSquare(move.from)}${capture ? ' × ' : ' → '}${coordsToSquare(move.to)}`;
    if (move.promotion) text += `=${move.promotion.toUpperCase()}`;
  }
  if (status.type === 'checkmate') text += '#';
  else if (status.check) text += '+';
  return text;
}
