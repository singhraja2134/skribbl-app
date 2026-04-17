import React from 'react';

const Leaderboard = ({ players, gameStarted, onStartGame }) => {
  return (
    <aside className="leaderboard glass-panel">
      <h3>Players</h3>
      <ul id="player-list">
        {players.map((p, idx) => (
          <li key={idx} className="player-item">
            <span className="player-name">
              {p.username}
              {p.totalScore !== undefined && (
                <span style={{ display: 'block', fontSize: '0.75em', color: '#b0b0b0', fontWeight: 'normal', marginTop: '2px' }}>
                  Lvl: {p.totalScore} pt
                </span>
              )}
            </span> 
            <span className="player-score">{p.score} pt</span>
          </li>
        ))}
      </ul>
      <div className="header-actions">
        {!gameStarted && players.length >= 2 && (
          <button 
            id="btn-start-game" 
            className="btn primary-btn" 
            style={{width: '100%', marginTop: '20px'}}
            onClick={onStartGame}
          >
            Start Game
          </button>
        )}
      </div>
    </aside>
  );
};

export default Leaderboard;
