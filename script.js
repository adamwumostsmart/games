/* Chess UI Game - lightweight engine and UI in one file
 * Features:
 * - Click or drag to move
 * - Legal move generation for all pieces (no castling, no en passant)
 * - Check and stalemate detection
 * - Auto-queen promotion
 * - Turn indicator, move list, reset
 */

/**
 * Coordinate system:
 * - Board is represented as 8x8 array [rank][file]
 * - rank: 0..7 corresponds to 8..1 (0=rank8, 7=rank1)
 * - file: 0..7 corresponds to a..h
 * - Squares are addressed by index 0..63 (rank * 8 + file)
 */

const WHITE = 'w';
const BLACK = 'b';

const PIECE = {
  EMPTY: '.',
  wP: 'wP', wN: 'wN', wB: 'wB', wR: 'wR', wQ: 'wQ', wK: 'wK',
  bP: 'bP', bN: 'bN', bB: 'bB', bR: 'bR', bQ: 'bQ', bK: 'bK',
};

const UNICODE = {
  wP: '♙', wN: '♘', wB: '♗', wR: '♖', wQ: '♕', wK: '♔',
  bP: '♟', bN: '♞', bB: '♝', bR: '♜', bQ: '♛', bK: '♚',
};

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w';

// --- Helpers ---
function squareToCoord(squareIndex) {
  const rank = Math.floor(squareIndex / 8);
  const file = squareIndex % 8;
  return { rank, file };
}

function coordToSquare(rank, file) {
  return rank * 8 + file;
}

function inBounds(rank, file) {
  return rank >= 0 && rank < 8 && file >= 0 && file < 8;
}

function parseFEN(fen) {
  const [placement, active] = fen.split(' ');
  const rows = placement.split('/');
  const board = new Array(64).fill(PIECE.EMPTY);
  rows.forEach((rowStr, rankIdx) => {
    let file = 0;
    for (const ch of rowStr) {
      if (/[1-8]/.test(ch)) {
        file += parseInt(ch, 10);
      } else {
        const isUpper = ch === ch.toUpperCase();
        const color = isUpper ? WHITE : BLACK;
        const pieceLetter = ch.toUpperCase();
        const key = color + pieceLetter;
        const square = coordToSquare(rankIdx, file);
        board[square] = key;
        file += 1;
      }
    }
  });
  return { board, activeColor: active === 'w' ? WHITE : BLACK };
}

function cloneBoard(board) {
  return board.slice();
}

function isWhite(piece) { return piece.startsWith('w'); }
function isBlack(piece) { return piece.startsWith('b'); }
function pieceColor(piece) { return piece === PIECE.EMPTY ? null : (isWhite(piece) ? WHITE : BLACK); }
function opposite(color) { return color === WHITE ? BLACK : WHITE; }

function algebraic(squareIndex) {
  const { rank, file } = squareToCoord(squareIndex);
  const fileChar = String.fromCharCode('a'.charCodeAt(0) + file);
  const rankChar = String(8 - rank);
  return fileChar + rankChar;
}

// --- Move Generation ---
function generateMoves(board, color) {
  const moves = [];
  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (piece === PIECE.EMPTY || pieceColor(piece) !== color) continue;
    const pieceType = piece[1];
    switch (pieceType) {
      case 'P': generatePawnMoves(board, sq, color, moves); break;
      case 'N': generateKnightMoves(board, sq, color, moves); break;
      case 'B': generateSlidingMoves(board, sq, color, moves, [ [-1,-1], [-1,1], [1,-1], [1,1] ]); break;
      case 'R': generateSlidingMoves(board, sq, color, moves, [ [-1,0], [1,0], [0,-1], [0,1] ]); break;
      case 'Q': generateSlidingMoves(board, sq, color, moves, [ [-1,-1], [-1,1], [1,-1], [1,1], [-1,0], [1,0], [0,-1], [0,1] ]); break;
      case 'K': generateKingMoves(board, sq, color, moves); break;
    }
  }
  // Filter illegal (king in check after move)
  return moves.filter(move => {
    const newBoard = applyMove(board, move);
    return !isKingInCheck(newBoard, color);
  });
}

function generatePawnMoves(board, from, color, moves) {
  const { rank, file } = squareToCoord(from);
  const dir = color === WHITE ? -1 : 1;
  const startRank = color === WHITE ? 6 : 1;
  const promoRank = color === WHITE ? 0 : 7;

  // Single push
  const fwdRank = rank + dir;
  if (inBounds(fwdRank, file)) {
    const fwdSq = coordToSquare(fwdRank, file);
    if (board[fwdSq] === PIECE.EMPTY) {
      if (fwdRank === promoRank) {
        moves.push({ from, to: fwdSq, promote: color + 'Q' });
      } else {
        moves.push({ from, to: fwdSq });
      }
      // Double push
      if (rank === startRank) {
        const fwd2Rank = rank + 2 * dir;
        const fwd2 = coordToSquare(fwd2Rank, file);
        if (board[fwd2] === PIECE.EMPTY) {
          moves.push({ from, to: fwd2 });
        }
      }
    }
  }
  // Captures
  for (const df of [-1, 1]) {
    const tr = rank + dir;
    const tf = file + df;
    if (!inBounds(tr, tf)) continue;
    const toSq = coordToSquare(tr, tf);
    const target = board[toSq];
    if (target !== PIECE.EMPTY && pieceColor(target) === opposite(color)) {
      if (tr === promoRank) {
        moves.push({ from, to: toSq, capture: target, promote: color + 'Q' });
      } else {
        moves.push({ from, to: toSq, capture: target });
      }
    }
  }
  // No en passant in this version
}

function generateKnightMoves(board, from, color, moves) {
  const deltas = [
    [-2,-1], [-2,1], [2,-1], [2,1],
    [-1,-2], [-1,2], [1,-2], [1,2]
  ];
  const { rank, file } = squareToCoord(from);
  for (const [dr, df] of deltas) {
    const r = rank + dr, f = file + df;
    if (!inBounds(r, f)) continue;
    const to = coordToSquare(r, f);
    const target = board[to];
    if (target === PIECE.EMPTY || pieceColor(target) === opposite(color)) {
      moves.push({ from, to, capture: target !== PIECE.EMPTY ? target : undefined });
    }
  }
}

function generateSlidingMoves(board, from, color, moves, directions) {
  const { rank, file } = squareToCoord(from);
  for (const [dr, df] of directions) {
    let r = rank + dr, f = file + df;
    while (inBounds(r, f)) {
      const to = coordToSquare(r, f);
      const target = board[to];
      if (target === PIECE.EMPTY) {
        moves.push({ from, to });
      } else {
        if (pieceColor(target) === opposite(color)) {
          moves.push({ from, to, capture: target });
        }
        break;
      }
      r += dr; f += df;
    }
  }
}

function generateKingMoves(board, from, color, moves) {
  const { rank, file } = squareToCoord(from);
  for (let dr = -1; dr <= 1; dr++) {
    for (let df = -1; df <= 1; df++) {
      if (dr === 0 && df === 0) continue;
      const r = rank + dr, f = file + df;
      if (!inBounds(r, f)) continue;
      const to = coordToSquare(r, f);
      const target = board[to];
      if (target === PIECE.EMPTY || pieceColor(target) === opposite(color)) {
        moves.push({ from, to, capture: target !== PIECE.EMPTY ? target : undefined });
      }
    }
  }
  // No castling in this version
}

function findKingSquare(board, color) {
  const king = color === WHITE ? PIECE.wK : PIECE.bK;
  for (let i = 0; i < 64; i++) if (board[i] === king) return i;
  return -1;
}

function isSquareAttacked(board, square, byColor) {
  // Temporarily generate all moves byColor and see if any target square
  // Optimization opportunities ignored for clarity.
  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (piece === PIECE.EMPTY || pieceColor(piece) !== byColor) continue;
    const type = piece[1];
    const pseudo = [];
    switch (type) {
      case 'P': generatePawnMovesThreatOnly(board, sq, byColor, pseudo); break;
      case 'N': generateKnightMoves(board, sq, byColor, pseudo); break;
      case 'B': generateSlidingMoves(board, sq, byColor, pseudo, [ [-1,-1], [-1,1], [1,-1], [1,1] ]); break;
      case 'R': generateSlidingMoves(board, sq, byColor, pseudo, [ [-1,0], [1,0], [0,-1], [0,1] ]); break;
      case 'Q': generateSlidingMoves(board, sq, byColor, pseudo, [ [-1,-1], [-1,1], [1,-1], [1,1], [-1,0], [1,0], [0,-1], [0,1] ]); break;
      case 'K': generateKingMoves(board, sq, byColor, pseudo); break;
    }
    for (const m of pseudo) {
      if (m.to === square) return true;
    }
  }
  return false;
}

function generatePawnMovesThreatOnly(board, from, color, moves) {
  const { rank, file } = squareToCoord(from);
  const dir = color === WHITE ? -1 : 1;
  for (const df of [-1, 1]) {
    const tr = rank + dir;
    const tf = file + df;
    if (!inBounds(tr, tf)) continue;
    const toSq = coordToSquare(tr, tf);
    // Threat squares regardless of occupancy
    moves.push({ from, to: toSq });
  }
}

function isKingInCheck(board, color) {
  const kingSq = findKingSquare(board, color);
  if (kingSq === -1) return false; // should not happen
  return isSquareAttacked(board, kingSq, opposite(color));
}

function applyMove(board, move) {
  const newBoard = cloneBoard(board);
  const fromPiece = newBoard[move.from];
  newBoard[move.from] = PIECE.EMPTY;
  newBoard[move.to] = move.promote ? move.promote : fromPiece;
  return newBoard;
}

function getLegalMovesForSquare(board, color, from) {
  return generateMoves(board, color).filter(m => m.from === from);
}

function isGameOver(board, colorToMove) {
  const moves = generateMoves(board, colorToMove);
  if (moves.length > 0) return { over: false };
  if (isKingInCheck(board, colorToMove)) return { over: true, reason: 'Checkmate' };
  return { over: true, reason: 'Stalemate' };
}

// --- UI ---
const boardEl = document.getElementById('board');
const turnIndicatorEl = document.getElementById('turnIndicator');
const gameStateEl = document.getElementById('gameState');
const moveListEl = document.getElementById('moveList');
const resetButton = document.getElementById('resetButton');

let gameState = {
  board: [],
  activeColor: WHITE,
  selectedSquare: null,
  legalMovesFromSelected: [],
  moveHistory: [],
};

function init() {
  const { board, activeColor } = parseFEN(START_FEN);
  gameState.board = board;
  gameState.activeColor = activeColor;
  gameState.selectedSquare = null;
  gameState.legalMovesFromSelected = [];
  gameState.moveHistory = [];
  moveListEl.innerHTML = '';
  renderBoard();
  updateStatus();
}

function renderBoard() {
  boardEl.innerHTML = '';
  boardEl.setAttribute('aria-rowcount', '8');
  boardEl.setAttribute('aria-colcount', '8');

  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const squareIndex = coordToSquare(rank, file);
      const isDark = (rank + file) % 2 === 1;
      const squareEl = document.createElement('div');
      squareEl.className = `square ${isDark ? 'dark' : 'light'}`;
      squareEl.dataset.square = String(squareIndex);
      squareEl.setAttribute('role', 'gridcell');
      squareEl.setAttribute('aria-colindex', String(file + 1));
      squareEl.setAttribute('aria-rowindex', String(rank + 1));

      const piece = gameState.board[squareIndex];
      if (piece !== PIECE.EMPTY) {
        const pieceEl = document.createElement('div');
        pieceEl.className = 'piece';
        pieceEl.textContent = UNICODE[piece];
        pieceEl.draggable = true;
        pieceEl.dataset.square = String(squareIndex);
        pieceEl.addEventListener('dragstart', onDragStart);
        pieceEl.addEventListener('dragend', onDragEnd);
        squareEl.appendChild(pieceEl);
      }

      squareEl.addEventListener('click', onSquareClick);
      squareEl.addEventListener('dragover', onDragOver);
      squareEl.addEventListener('drop', onDrop);

      // highlight if selected
      if (gameState.selectedSquare === squareIndex) {
        squareEl.classList.add('selected');
      }

      // legal move dots
      const possible = gameState.legalMovesFromSelected.find(m => m.to === squareIndex);
      if (possible) {
        const targetPiece = gameState.board[squareIndex];
        if (targetPiece !== PIECE.EMPTY) squareEl.classList.add('capture');
        squareEl.classList.add('highlight-legal');
      }

      boardEl.appendChild(squareEl);
    }
  }
}

function updateStatus(extra = '') {
  const turnText = gameState.activeColor === WHITE ? 'White to move' : 'Black to move';
  turnIndicatorEl.textContent = turnText;
  gameStateEl.textContent = extra;

  const end = isGameOver(gameState.board, gameState.activeColor);
  if (end.over) {
    const reason = end.reason;
    const winner = reason === 'Checkmate' ? (gameState.activeColor === WHITE ? 'Black' : 'White') + ' wins' : 'Draw';
    gameStateEl.textContent = `${reason}. ${winner}.`;
  }
}

function onSquareClick(e) {
  const sq = Number(e.currentTarget.dataset.square);
  handleInputSelectOrMove(sq);
}

function onDragStart(e) {
  const sq = Number(e.currentTarget.dataset.square);
  const piece = gameState.board[sq];
  if (!piece || piece === PIECE.EMPTY) { e.preventDefault(); return; }
  if (pieceColor(piece) !== gameState.activeColor) { e.preventDefault(); return; }
  gameState.selectedSquare = sq;
  gameState.legalMovesFromSelected = getLegalMovesForSquare(gameState.board, gameState.activeColor, sq);
  renderBoard();
  e.dataTransfer.setData('text/plain', String(sq));
}

function onDragEnd() {
  gameState.selectedSquare = null;
  gameState.legalMovesFromSelected = [];
  renderBoard();
}

function onDragOver(e) {
  e.preventDefault();
}

function onDrop(e) {
  e.preventDefault();
  const fromSq = gameState.selectedSquare ?? Number(e.dataTransfer.getData('text/plain'));
  const toSq = Number(e.currentTarget.dataset.square);
  if (Number.isNaN(fromSq) || Number.isNaN(toSq)) return;
  tryCommitMove(fromSq, toSq);
}

function handleInputSelectOrMove(squareIndex) {
  const piece = gameState.board[squareIndex];
  if (gameState.selectedSquare === null) {
    if (piece !== PIECE.EMPTY && pieceColor(piece) === gameState.activeColor) {
      gameState.selectedSquare = squareIndex;
      gameState.legalMovesFromSelected = getLegalMovesForSquare(gameState.board, gameState.activeColor, squareIndex);
      renderBoard();
    }
    return;
  }

  if (squareIndex === gameState.selectedSquare) {
    gameState.selectedSquare = null;
    gameState.legalMovesFromSelected = [];
    renderBoard();
    return;
  }

  const legal = gameState.legalMovesFromSelected.find(m => m.to === squareIndex);
  if (legal) {
    commitMove(legal);
  } else {
    const pieceAtNew = gameState.board[squareIndex];
    if (pieceAtNew !== PIECE.EMPTY && pieceColor(pieceAtNew) === gameState.activeColor) {
      gameState.selectedSquare = squareIndex;
      gameState.legalMovesFromSelected = getLegalMovesForSquare(gameState.board, gameState.activeColor, squareIndex);
      renderBoard();
    } else {
      gameState.selectedSquare = null;
      gameState.legalMovesFromSelected = [];
      renderBoard();
    }
  }
}

function tryCommitMove(from, to) {
  const legal = getLegalMovesForSquare(gameState.board, gameState.activeColor, from).find(m => m.to === to);
  if (!legal) return;
  commitMove(legal);
}

function commitMove(move) {
  const piece = gameState.board[move.from];
  gameState.board = applyMove(gameState.board, move);

  const moveSan = buildSimpleSan(piece, move);
  gameState.moveHistory.push(moveSan);
  appendMoveToList(moveSan);

  gameState.selectedSquare = null;
  gameState.legalMovesFromSelected = [];

  gameState.activeColor = opposite(gameState.activeColor);

  const over = isGameOver(gameState.board, gameState.activeColor);
  if (over.over) {
    updateStatus();
  } else if (isKingInCheck(gameState.board, gameState.activeColor)) {
    updateStatus('Check');
  } else {
    updateStatus();
  }
  renderBoard();
}

function buildSimpleSan(piece, move) {
  const pieceLetter = piece[1] === 'P' ? '' : piece[1];
  const captureSymbol = move.capture ? 'x' : '';
  const suffix = move.promote ? '=Q' : '';
  return `${pieceLetter}${captureSymbol}${algebraic(move.to)}${suffix}`;
}

function appendMoveToList(text) {
  // Pair moves 1., 1... in single list item (simple formatting)
  const liIndex = Math.floor((gameState.moveHistory.length - 1) / 2);
  let li = moveListEl.children[liIndex];
  if (!li) {
    li = document.createElement('li');
    li.textContent = `${liIndex + 1}. ${gameState.moveHistory[gameState.moveHistory.length - 1]}`;
    moveListEl.appendChild(li);
  } else {
    li.textContent += `  ${gameState.moveHistory[gameState.moveHistory.length - 1]}`;
  }
  moveListEl.scrollTop = moveListEl.scrollHeight;
}

resetButton.addEventListener('click', init);

// Initialize
init();