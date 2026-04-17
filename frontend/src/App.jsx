import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import CanvasBoard from './components/CanvasBoard';
import ChatBox from './components/ChatBox';
import Leaderboard from './components/Leaderboard';

// Dynamically connect to the backend server
const SOCKET_URL = import.meta.env.VITE_BACKEND_URL || (import.meta.env.DEV ? 'http://localhost:3000' : 'https://skribbl-app-1.onrender.com');
const socket = io(SOCKET_URL);

function App() {
  const [view, setView] = useState('lobby');
  const [username, setUsername] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [currentRoom, setCurrentRoom] = useState('');
  
  const [players, setPlayers] = useState([]);
  const [chatMessages, setChatMessages] = useState([{ type: 'system', message: 'Welcome to the chat!' }]);
  
  const [isDrawer, setIsDrawer] = useState(false);
  const [wordHint, setWordHint] = useState('Waiting for round...');
  const [timerRemaining, setTimerRemaining] = useState(60);
  
  const [gameStarted, setGameStarted] = useState(false);
  
  // Overlays
  const [wordChoices, setWordChoices] = useState([]);
  const [revealedWord, setRevealedWord] = useState('');
  const [overlayMessage, setOverlayMessage] = useState('');

  useEffect(() => {
    socket.on('player_joined', (data) => {
      if (view === 'lobby') setView('game');
      setPlayers(data.players);
      addChat('', data.message, 'system');
    });

    socket.on('player_left', (data) => {
      setPlayers(data.players);
      addChat('', data.message, 'system');
    });

    socket.on('error', (msg) => {
      alert(msg);
    });

    socket.on('game_started', () => {
      setGameStarted(true);
      addChat('', 'The game has started!', 'system', 'green');
    });

    socket.on('turn_pre_start', (data) => {
      setIsDrawer(false);
      setWordHint(`Waiting for ${data.drawer}...`);
      addChat('', data.message, 'system');
      setWordChoices([]);
      setRevealedWord('');
      setOverlayMessage('');
      socket.emit('clear_canvas');
    });

    socket.on('choose_word', (words) => {
      setWordChoices(words);
    });

    socket.on('turn_started', (data) => {
      setWordHint(data.hint.split('').join(' '));
      setTimerRemaining(data.timeRemaining);
      setRevealedWord('');
      setWordChoices([]);
    });

    socket.on('turn_started_drawer', (data) => {
      setIsDrawer(true);
      setWordHint(`Draw this: ${data.word}`);
      setTimerRemaining(data.timeRemaining);
      setRevealedWord('');
      setWordChoices([]);
      addChat('', `It's your turn to draw! The word is: ${data.word}`, 'system', 'green');
    });

    socket.on('timer_update', (time) => {
      setTimerRemaining(time);
    });

    socket.on('hint_update', (data) => {
      setWordHint(prev => {
        // Prevent overwriting the drawer's text
        if (prev.startsWith('Draw this:')) return prev;
        return data.hint.split('').join(' ');
      });
    });

    socket.on('chat_message', (data) => {
      addChat(data.username, data.message, 'user');
    });

    socket.on('system_message', (data) => {
      addChat('', data.message, 'system', data.color);
    });

    socket.on('score_update', (p) => {
      setPlayers(p);
    });

    socket.on('turn_ended', (data) => {
      setIsDrawer(false);
      setOverlayMessage('The word was:');
      setRevealedWord(data.word);
      addChat('', `The word was: ${data.word}`, 'system', 'blue');
    });

    socket.on('game_ended', (p) => {
      setOverlayMessage('Game Over! Winner:');
      const winner = p.length > 0 ? p[0] : null;
      const winnerName = winner && winner.score > 0 ? winner.username : 'No one';
      setRevealedWord(winnerName);
      
      addChat('', `🏆 Game Over! Winner: ${winnerName} with ${winner ? winner.score : 0} points!`, 'system', 'gold');

      setTimeout(() => {
        setRevealedWord('');
        setOverlayMessage('');
        setGameStarted(false);
        addChat('', 'Game has ended. Lobby reopened.', 'system');
      }, 8000);
    });

    return () => {
      socket.off('player_joined');
      socket.off('player_left');
      socket.off('error');
      socket.off('game_started');
      socket.off('turn_pre_start');
      socket.off('choose_word');
      socket.off('turn_started');
      socket.off('turn_started_drawer');
      socket.off('timer_update');
      socket.off('hint_update');
      socket.off('chat_message');
      socket.off('system_message');
      socket.off('score_update');
      socket.off('turn_ended');
      socket.off('game_ended');
    };
  }, [view]);

  const addChat = (username, message, type, color = '') => {
    setChatMessages((prev) => [...prev, { username, message, type, color }]);
  };

  const handleJoinPublic = () => {
    if (!username) return alert('Enter a username');
    setCurrentRoom('PUBLIC');
    socket.emit('join_room', { username, roomId: 'public' });
  };

  const handleJoinPrivate = () => {
    if (!username) return alert('Enter a username');
    if (!roomCode) return alert('Enter a room code');
    setCurrentRoom(roomCode);
    socket.emit('join_room', { username, roomId: roomCode.toUpperCase() });
  };

  const handleStartGame = () => {
    socket.emit('start_game', currentRoom);
  };

  const handleWordSelect = (word) => {
    socket.emit('word_selected', { roomId: currentRoom, word });
  };

  if (view === 'lobby') {
    return (
      <div className="view active">
        <div className="glass-panel main-menu">
          <h1 className="title">SKRIBBL PRO</h1>
          <p className="subtitle">Draw. Guess. Win.</p>
          <div className="input-group">
            <input 
              type="text" 
              placeholder="Enter your username..." 
              value={username} 
              onChange={e => setUsername(e.target.value)} 
              maxLength="15" 
            />
          </div>
          <div className="action-buttons">
            <button className="btn primary-btn" onClick={handleJoinPublic}>Play Public</button>
            <div className="divider">OR</div>
            <div className="private-room-group">
              <input 
                type="text" 
                placeholder="Room Code" 
                value={roomCode} 
                onChange={e => setRoomCode(e.target.value)} 
                maxLength="6" 
              />
              <button className="btn secondary-btn" onClick={handleJoinPrivate}>Join / Create</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div id="game-view" className="view active" style={{flexDirection: 'column'}}>
      <header className="game-header glass-panel">
        <div className="header-info">
          <span>Room: {currentRoom}</span>
        </div>
        <div>
          <h2 id="word-hint">{wordHint}</h2>
        </div>
        <div className="timer-container">
          <div className="timer">{timerRemaining}</div>
        </div>
      </header>

      <div className="game-content">
        <Leaderboard 
          players={players} 
          gameStarted={gameStarted} 
          onStartGame={handleStartGame} 
        />
        
        <CanvasBoard 
          socket={socket} 
          isDrawer={isDrawer} 
          wordChoices={wordChoices} 
          onWordSelect={handleWordSelect}
          revealedWord={revealedWord}
          overlayMessage={overlayMessage}
        />
        
        <ChatBox socket={socket} messages={chatMessages} />
      </div>
    </div>
  );
}

export default App;
