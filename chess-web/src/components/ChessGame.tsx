import { useRef, useState } from 'react'
import { Chess, type Square, type Move } from 'chess.js'
import { Chessboard } from 'react-chessboard'

export default function ChessGame() {
  const gameRef = useRef<Chess>(new Chess())
  const [fen, setFen] = useState<string>(() => gameRef.current.fen())
  const [status, setStatus] = useState<string>('')
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')

  const updateStateFromGame = () => {
    const current = gameRef.current
    setFen(current.fen())

    if (current.isGameOver()) {
      if (current.isCheckmate()) {
        setStatus(`Checkmate. ${current.turn() === 'w' ? 'Black' : 'White'} wins.`)
      } else if (current.isStalemate()) {
        setStatus('Stalemate.')
      } else if (current.isDraw()) {
        setStatus('Draw.')
      } else if (current.isThreefoldRepetition()) {
        setStatus('Draw by threefold repetition.')
      } else if (current.isInsufficientMaterial()) {
        setStatus('Draw by insufficient material.')
      } else {
        setStatus('Game over.')
      }
    } else if (current.inCheck()) {
      setStatus(`${current.turn() === 'w' ? 'White' : 'Black'} to move — check!`)
    } else {
      setStatus(`${current.turn() === 'w' ? 'White' : 'Black'} to move`)
    }
  }

  const safeGameMove = (from: Square, to: Square) => {
    const piece = gameRef.current.get(from)
    const isPawn = piece?.type === 'p'

    const isPromotion =
      isPawn && ((piece?.color === 'w' && to[1] === '8') || (piece?.color === 'b' && to[1] === '1'))

    const move = gameRef.current.move({ from, to, promotion: isPromotion ? 'q' : undefined })
    if (move) {
      updateStateFromGame()
      return true
    }
    return false
  }

  const resetGame = () => {
    gameRef.current.reset()
    updateStateFromGame()
  }

  const undoMove = () => {
    gameRef.current.undo()
    updateStateFromGame()
  }

  const randomAIMove = () => {
    const moves = gameRef.current.moves({ verbose: true }) as Move[]
    if (moves.length === 0) return
    const randomIndex = Math.floor(Math.random() * moves.length)
    gameRef.current.move(moves[randomIndex])
    updateStateFromGame()
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'auto 280px', gap: '24px', alignItems: 'start' }}>
      <div>
        <Chessboard
          options={{
            id: 'basicBoard',
            position: fen,
            boardOrientation: orientation,
            darkSquareStyle: { backgroundColor: '#769656' },
            lightSquareStyle: { backgroundColor: '#eeeed2' },
            animationDurationInMs: 200,
            onPieceDrop: ({ sourceSquare, targetSquare }) => {
              if (!targetSquare) return false
              return safeGameMove(sourceSquare as Square, targetSquare as Square)
            },
          }}
        />
        <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button onClick={resetGame}>Reset</button>
          <button onClick={undoMove}>Undo</button>
          <button onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}>
            Flip Board
          </button>
          <button onClick={randomAIMove}>Random AI Move</button>
        </div>
      </div>
      <aside style={{ textAlign: 'left' }}>
        <h2 style={{ marginTop: 0 }}>Chess</h2>
        <p style={{ marginTop: 4, marginBottom: 16 }}>{status}</p>
        <div>
          <h3 style={{ marginBottom: 8 }}>Moves</h3>
          <ol style={{ maxHeight: 360, overflowY: 'auto', paddingLeft: 18, margin: 0 }}>
            {gameRef.current.history().map((san, idx) => (
              <li key={idx} style={{ padding: '2px 0' }}>{san}</li>
            ))}
          </ol>
        </div>
      </aside>
    </div>
  )
}