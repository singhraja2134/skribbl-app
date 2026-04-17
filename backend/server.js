require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const mongoose = require('mongoose');
const gameLogic = require('./gameLogic');

const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/skribbl';

mongoose.connect(mongoUri)
  .then(() => {
    console.log("Connected to MongoDB successfully!");
    gameLogic.loadWordsFromDB();
  })
  .catch(err => console.error("MongoDB connection fail:", err));

const app = express();
app.use(cors());
app.use(express.json());

// Phase 16: API Endpoints
app.get('/rooms', (req, res) => {
    try {
        const roomsList = gameLogic.getAllRooms();
        res.status(200).json({ success: true, rooms: roomsList });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch rooms" });
    }
});

app.post('/create-room', (req, res) => {
    try {
        const { isPrivate, explicitId } = req.body || {};
        const roomId = gameLogic.createRoom(isPrivate, explicitId);
        res.status(201).json({ success: true, roomId });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to create room" });
    }
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  socket.on('join_room', async ({ username, roomId }) => {
    // Attempt to join
    const room = await gameLogic.joinRoom(roomId, username, socket.id);
    if (!room) {
      socket.emit('error', 'Room is full');
      return;
    }
    
    const actualRoomId = room.id;
    
    socket.join(actualRoomId);
    
    // the socket might need a generic room variable to persist across events
    socket.roomId = actualRoomId;
    socket.username = username;
    
    // Broadcast to room that player joined
    io.to(actualRoomId).emit('player_joined', {
      players: gameLogic.getPlayers(actualRoomId),
      message: `${username} joined the room!`
    });
  });

  socket.on('start_game', () => {
    const targetRoomId = socket.roomId;
    const room = gameLogic.startRound(targetRoomId);
    if (room) {
       io.to(targetRoomId).emit('game_started');
       io.to(targetRoomId).emit('score_update', gameLogic.getPlayers(targetRoomId));
       startNextTurn(targetRoomId);
    }
  });

  socket.on('word_selected', ({ word }) => {
    const targetRoomId = socket.roomId;
    gameLogic.setWord(targetRoomId, word);
    const room = gameLogic.getRoom(targetRoomId);
    
    // Hint System Initialization
    room.hintRevealedIndices = new Set();
    
    // notify others of the hint
    const hint = word.replace(/[a-zA-Z]/g, '_');
    socket.to(targetRoomId).emit('turn_started', {
      drawer: gameLogic.getCurrentDrawer(targetRoomId)?.username,
      hint: hint,
      timeRemaining: room.timeRemaining
    });

    // notify drawer
    socket.emit('turn_started_drawer', {
      word: word,
      timeRemaining: room.timeRemaining
    });

    // Handle timer here or inside gameLogic
    if (room.turnTimer) clearInterval(room.turnTimer);
    room.turnTimer = setInterval(() => {
        room.timeRemaining--;
        
        // Live update Points during the drawing phase
        const currentDrawerId = room.turnQueue[room.currentDrawerIndex];
        if (currentDrawerId) {
            gameLogic.addPoints(targetRoomId, currentDrawerId, 2); // Drawer gets 2 pts/sec for staying active
            io.to(targetRoomId).emit('score_update', gameLogic.getPlayers(targetRoomId));
        }

        io.to(targetRoomId).emit('timer_update', room.timeRemaining);
        
        // Phase 8: Hint System - Reveal a letter every 15 seconds
        if (room.timeRemaining % 15 === 0 && room.timeRemaining > 0 && room.timeRemaining < 60) {
            const unrevealedIndices = [];
            for (let i = 0; i < room.currentWord.length; i++) {
                if (/[a-zA-Z]/.test(room.currentWord[i]) && !room.hintRevealedIndices.has(i)) {
                    unrevealedIndices.push(i);
                }
            }
            
            // Require at least 2 remaining unrevealed letters to preserve some difficulty
            if (unrevealedIndices.length >= 2) {
                const randomIndex = unrevealedIndices[Math.floor(Math.random() * unrevealedIndices.length)];
                room.hintRevealedIndices.add(randomIndex);
                
                const currentHintArray = room.currentWord.split('').map((char, index) => {
                    if (/[a-zA-Z]/.test(char)) {
                        return room.hintRevealedIndices.has(index) ? char : '_';
                    }
                    return char;
                });
                
                io.to(targetRoomId).emit('hint_update', { hint: currentHintArray.join('') });
            }
        }
        
        if (room.timeRemaining <= 0) {
            if (room.turnTimer) {
                clearInterval(room.turnTimer);
                room.turnTimer = null;
                endTurn(targetRoomId);
            }
        }
    }, 1000);
  });

  socket.on('draw', (data) => {
    // data contains { x, y, type, color, size } or similar
    socket.to(socket.roomId).emit('draw', data);
  });
  
  socket.on('clear_canvas', () => {
    socket.to(socket.roomId).emit('clear_canvas');
  });

  socket.on('chat_message', (message) => {
    const roomId = socket.roomId;
    if (!roomId) return;
    
    const room = gameLogic.getRoom(roomId);
    if (!room || !room.isPlaying) {
      io.to(roomId).emit('chat_message', { username: socket.username, message });
      return;
    }

    // Check if drawer
    const isDrawer = room.turnQueue[room.currentDrawerIndex] === socket.id;
    if (isDrawer) {
      if (room.currentWord && message.toLowerCase().includes(room.currentWord.toLowerCase())) {
          socket.emit('system_message', { message: "You cannot type the word while you are drawing!", color: "red" });
      } else {
          io.to(roomId).emit('chat_message', { username: socket.username, message });
      }
      return; // Drawer can't earn points for guessing
    }

    if (room.guessedPlayers.has(socket.id)) {
      // already guessed! Maybe we still broadcast normal message but don't re-check word
      if (room.currentWord && message.toLowerCase().includes(room.currentWord.toLowerCase())) {
          socket.emit('system_message', { message: "You already guessed the word!", color: "red" });
      } else {
          io.to(roomId).emit('chat_message', { username: socket.username, message });
      }
      return;
    }

    if (room.currentWord && message.toLowerCase().trim() === room.currentWord.toLowerCase()) {
      room.guessedPlayers.add(socket.id);
      
      // allocate score based on time remaining
      const points = Math.max(10, room.timeRemaining * 5);
      gameLogic.addPoints(roomId, socket.id, points);
      
      // also give drawer some points
      const drawerId = room.turnQueue[room.currentDrawerIndex];
      gameLogic.addPoints(roomId, drawerId, Math.floor(points / 2));

      io.to(roomId).emit('system_message', { message: `${socket.username} guessed the word! (+${points} pt)`, color: 'green' });
      io.to(roomId).emit('score_update', gameLogic.getPlayers(roomId));

      // check if all guessed
      if (room.guessedPlayers.size >= gameLogic.getPlayers(roomId).length - 1) { // -1 for drawer
        if (room.turnTimer) {
            clearInterval(room.turnTimer);
            room.turnTimer = null;
            endTurn(roomId);
        }
      }
    } else {
       io.to(roomId).emit('chat_message', { username: socket.username, message });
    }
  });

  socket.on('disconnect', () => {
    if (socket.roomId) {
      gameLogic.leaveRoom(socket.roomId, socket.id);
      io.to(socket.roomId).emit('player_left', {
        players: gameLogic.getPlayers(socket.roomId),
        message: `${socket.username} left the room.`
      });
      console.log(`User ${socket.id} left room ${socket.roomId}`);
    }
  });

  function startNextTurn(roomId) {
     const nextStep = gameLogic.nextTurn(roomId);
     
     if (nextStep === 'end_game') {
         io.to(roomId).emit('game_ended', gameLogic.getPlayers(roomId));
         gameLogic.resetRoom(roomId);
         return;
     }

     const room = gameLogic.getRoom(roomId);
     const currentDrawerId = room.turnQueue[room.currentDrawerIndex];
     
     // Select words
     const wordsToChoose = gameLogic.getRandomWords(3);
     room.currentChoices = wordsToChoose;
     
     // Get drawer socket
     const drawerSocket = io.sockets.sockets.get(currentDrawerId);
     
     io.to(roomId).emit('turn_pre_start', { 
        drawer: gameLogic.getCurrentDrawer(roomId)?.username,
        message: `${gameLogic.getCurrentDrawer(roomId)?.username} is choosing a word...`
     });
     
     if (drawerSocket) {
         drawerSocket.emit('choose_word', wordsToChoose);
     } else {
         endTurn(roomId); // skip if disconnected
     }
  }

  function endTurn(roomId) {
      const room = gameLogic.getRoom(roomId);
      if (!room) return;
      
      io.to(roomId).emit('turn_ended', { 
         word: room.currentWord 
      });
      
      setTimeout(() => {
          startNextTurn(roomId);
      }, 5000); // 5 sec break between turns
  }

});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
