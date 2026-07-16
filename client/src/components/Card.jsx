const SUIT_SYMBOLS = { h: '♥', d: '♦', c: '♣', s: '♠' };
const SUIT_COLORS = { h: 'red', d: 'red', c: 'black', s: 'black' };

export default function Card({ card, small }) {
  if (!card || card.hidden) {
    return <div className={`playing-card card-back ${small ? 'small' : ''}`} />;
  }

  const suit = SUIT_SYMBOLS[card.suit] || '';
  const color = SUIT_COLORS[card.suit] || 'black';

  return (
    <div className={`playing-card ${color} ${small ? 'small' : ''}`}>
      <span className="card-rank">{card.rank}</span>
      <span className="card-suit">{suit}</span>
    </div>
  );
}
