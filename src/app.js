import {
  BLACK,
  WHITE,
  coordsToSquare,
  createInitialState,
  findKing,
  formatMove,
  getGameStatus,
  getLegalMoves,
  playMove
} from './chess.js';

const GLYPHS = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
};

const PIECE_NAMES = {
  k: 'roi',
  q: 'dame',
  r: 'tour',
  b: 'fou',
  n: 'cavalier',
  p: 'pion'
};

const boardElement = document.querySelector('#board');
const statusElement = document.querySelector('#game-status');
const detailElement = document.querySelector('#game-detail');
const turnDotElement = document.querySelector('#turn-dot');
const historyElement = document.querySelector('#move-history');
const undoButton = document.querySelector('#undo-button');
const newGameButton = document.querySelector('#new-game-button');
const flipButton = document.querySelector('#flip-button');
const promotionDialog = document.querySelector('#promotion-dialog');

let game = createInitialState();
let selected = null;
let selectedMoves = [];
let lastMove = null;
let orientation = WHITE;
let moveHistory = [];
let undoStack = [];
let pendingPromotion = null;

const colorLabel = color => color === WHITE ? 'Blancs' : 'Noirs';
const sameSquare = (a, b) => a.row === b.row && a.col === b.col;

function renderBoard(status) {
  const rows = orientation === WHITE ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const cols = orientation === WHITE ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const king = status.check ? findKing(game, game.turn) : null;
  const fragment = document.createDocumentFragment();
  rows.forEach((row, displayRow) => {
    cols.forEach((col, displayCol) => {
      const square = document.createElement('button');
      const piece = game.board[row][col];
      const coordinate = coordsToSquare({ row, col });
      const legalMove = selectedMoves.find(move => sameSquare(move.to, { row, col }));
      square.type = 'button';
      square.className = `square ${(row + col) % 2 === 0 ? 'light' : 'dark'}`;
      square.setAttribute('role', 'gridcell');
      square.dataset.square = coordinate;
      if (selected && sameSquare(selected, { row, col })) square.classList.add('selected');
      if (lastMove && (sameSquare(lastMove.from, { row, col }) || sameSquare(lastMove.to, { row, col }))) {
        square.classList.add('last-move');
      }
      if (king && sameSquare(king, { row, col })) square.classList.add('check');
      if (legalMove) {
        square.classList.add('legal');
        if (piece || legalMove.isEnPassant) square.classList.add('capture');
      }
      const label = [coordinate, piece ? `${piece.color === WHITE ? 'blanc' : 'noir'} ${PIECE_NAMES[piece.type]}` : 'vide'];
      if (legalMove) label.push('coup légal');
      square.setAttribute('aria-label', label.join(', '));
      if (displayRow === 7) {
        const file = document.createElement('span');
        file.className = 'coordinate file-coordinate';
        file.textContent = coordinate[0];
        square.append(file);
      }
      if (displayCol === 0) {
        const rank = document.createElement('span');
        rank.className = 'coordinate rank-coordinate';
        rank.textContent = coordinate[1];
        square.append(rank);
      }
      if (piece) {
        const glyph = document.createElement('span');
        glyph.className = `piece ${piece.color === WHITE ? 'white-piece' : 'black-piece'}`;
        glyph.textContent = GLYPHS[piece.color][piece.type];
        glyph.setAttribute('aria-hidden', 'true');
        square.append(glyph);
      }
      if (legalMove) {
        const indicator = document.createElement('span');
        indicator.className = 'legal-indicator';
        indicator.setAttribute('aria-hidden', 'true');
        square.append(indicator);
      }
      square.addEventListener('click', () => handleSquareClick(row, col));
      fragment.append(square);
    });
  });
  boardElement.replaceChildren(fragment);
}

function renderStatus(status) {
  turnDotElement.className = `turn-dot ${game.turn === WHITE ? 'white-turn' : 'black-turn'}`;
  if (status.type === 'checkmate') {
    statusElement.textContent = 'Échec et mat !';
    detailElement.textContent = `${status.winner === WHITE ? 'Les Blancs' : 'Les Noirs'} gagnent.`;
  } else if (status.type === 'stalemate') {
    statusElement.textContent = 'Pat';
    detailElement.textContent = 'Match nul.';
  } else if (status.type === 'draw' && status.reason === 'material') {
    statusElement.textContent = 'Match nul';
    detailElement.textContent = 'Matériel insuffisant pour mater.';
  } else if (status.type === 'draw' && status.reason === 'fifty-move') {
    statusElement.textContent = 'Match nul';
    detailElement.textContent = 'Règle des 50 coups.';
  } else if (status.type === 'check') {
    statusElement.textContent = `Échec ! Au trait : ${colorLabel(game.turn)}`;
    detailElement.textContent = `Coup ${game.fullmove}`;
  } else {
    statusElement.textContent = `Au trait : ${colorLabel(game.turn)}`;
    detailElement.textContent = `Coup ${game.fullmove}`;
  }
}

function renderHistory() {
  if (moveHistory.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-history';
    empty.textContent = 'Aucun coup pour le moment.';
    historyElement.replaceChildren(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  for (let index = 0; index < moveHistory.length; index += 2) {
    const row = document.createElement('div');
    row.className = 'history-row';
    const number = document.createElement('span');
    number.className = 'history-number';
    number.textContent = `${index / 2 + 1}.`;
    const whiteMove = document.createElement('span');
    whiteMove.textContent = moveHistory[index]?.text ?? '';
    const blackMove = document.createElement('span');
    blackMove.textContent = moveHistory[index + 1]?.text ?? '';
    row.append(number, whiteMove, blackMove);
    fragment.append(row);
  }
  historyElement.replaceChildren(fragment);
  historyElement.scrollTop = historyElement.scrollHeight;
}

function render() {
  const status = getGameStatus(game);
  renderBoard(status);
  renderStatus(status);
  renderHistory();
  undoButton.disabled = undoStack.length === 0;
}

function commitMove(from, to, promotion = null) {
  const before = game;
  try {
    const result = playMove(before, from, to, promotion);
    const status = getGameStatus(result.state);
    undoStack.push({ state: before, lastMove, historyLength: moveHistory.length });
    moveHistory.push({ color: before.turn, text: formatMove(before, result.move, result.state, status) });
    game = result.state;
    lastMove = { from: result.move.from, to: result.move.to };
    selected = null;
    selectedMoves = [];
    render();
  } catch (error) {
    selected = null;
    selectedMoves = [];
    render();
  }
}

function showPromotionDialog(color) {
  for (const button of promotionDialog.querySelectorAll('[data-promotion]')) {
    button.querySelector('span').textContent = GLYPHS[color][button.dataset.promotion];
  }
  promotionDialog.showModal();
}

function handleSquareClick(row, col) {
  const status = getGameStatus(game);
  if (['checkmate', 'stalemate', 'draw'].includes(status.type)) return;
  const target = { row, col };
  if (selected) {
    const candidates = selectedMoves.filter(move => sameSquare(move.to, target));
    if (candidates.length > 0) {
      if (candidates.some(move => move.promotion)) {
        pendingPromotion = { from: selected, to: target };
        showPromotionDialog(game.turn);
      } else {
        commitMove(selected, target);
      }
      return;
    }
  }
  const piece = game.board[row][col];
  if (piece && piece.color === game.turn) {
    selected = target;
    selectedMoves = getLegalMoves(game, selected);
  } else {
    selected = null;
    selectedMoves = [];
  }
  render();
}

newGameButton.addEventListener('click', () => {
  if (moveHistory.length > 0 && !window.confirm('Commencer une nouvelle partie ?')) return;
  game = createInitialState();
  selected = null;
  selectedMoves = [];
  lastMove = null;
  moveHistory = [];
  undoStack = [];
  render();
});

undoButton.addEventListener('click', () => {
  const previous = undoStack.pop();
  if (!previous) return;
  game = previous.state;
  lastMove = previous.lastMove;
  moveHistory.length = previous.historyLength;
  selected = null;
  selectedMoves = [];
  render();
});

flipButton.addEventListener('click', () => {
  orientation = orientation === WHITE ? BLACK : WHITE;
  render();
});

for (const button of promotionDialog.querySelectorAll('[data-promotion]')) {
  button.addEventListener('click', () => {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    const promotion = button.dataset.promotion;
    pendingPromotion = null;
    promotionDialog.close();
    commitMove(from, to, promotion);
  });
}

promotionDialog.addEventListener('cancel', () => {
  pendingPromotion = null;
  selected = null;
  selectedMoves = [];
  render();
});

render();
