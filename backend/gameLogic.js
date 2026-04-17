const wordsBank = [
    "apple", "cat", "house", "sun", "tree", "car", "dog", "book", "chair", "moon",
    "flower", "computer", "pizza", "guitar", "mountain", "ocean", "star", "plane", "train", "bird",
    "banana", "elephant", "fish", "hat", "shoe", "snake", "spider", "clock", "cup", "door",
    "castle", "island", "rocket", "volcano", "telescope", "bridge", "robot", "camera", "ghost"
];

const rooms = new Map();

function generateRoomId() {
    let id = "";
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    for(let i = 0; i < 6; i++) {
        id += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return id;
}

function createRoom(isPrivate = false, explicitId = null) {
    const roomId = explicitId || generateRoomId();
    rooms.set(roomId, {
        id: roomId,
        isPrivate: isPrivate,
        players: new Map(), // socketId -> { username, score, id }
        round: 0,
        maxRounds: 3,
        isPlaying: false,
        
        turnQueue: [], 
        currentDrawerIndex: -1,
        
        currentWord: null,
        currentChoices: [],
        turnTimer: null,
        timeRemaining: 0,
        guessedPlayers: new Set()
    });
    return roomId;
}

async function joinRoom(roomId, username, socketId) {
    if (roomId === 'public') {
        // find a public room that's not full, or create one
        let targetId = null;
        for (const [id, room] of rooms.entries()) {
            if (!room.isPrivate && room.players.size < 8) { // max 8 players
                targetId = id;
                break;
            }
        }
        if (!targetId) {
            targetId = createRoom(false);
        }
        roomId = targetId;
    } else {
        const room = rooms.get(roomId);
        if (!room) {
            createRoom(true, roomId);
        } else if (room.players.size >= 8) {
            return null; // Room is full
        }
    }

    const room = rooms.get(roomId);
    if (!room) return null;
    
    let totalScore = 0;
    try {
        const User = require('./models/User');
        const user = await User.findOne({ username });
        if (user) {
            totalScore = user.cumulativeScore;
        }
    } catch (err) {
        console.error("[DB ERROR] finding user score on join:", err);
    }
    
    room.players.set(socketId, {
        id: socketId,
        username,
        score: 0,
        totalScore: totalScore
    });
    
    if (room.isPlaying) {
        // dynamically append to turn queue? Let's just add them
        room.turnQueue.push(socketId);
    }
    
    return room;
}

function leaveRoom(roomId, socketId) {
    const room = rooms.get(roomId);
    if (!room) return;
    
    room.players.delete(socketId);
    room.turnQueue = room.turnQueue.filter(id => id !== socketId);
    room.guessedPlayers.delete(socketId);
    
    if (room.players.size === 0) {
        clearInterval(room.turnTimer);
        rooms.delete(roomId);
    }
}

function getPlayers(roomId) {
    const room = rooms.get(roomId);
    if (!room) return [];
    return Array.from(room.players.values()).sort((a,b) => b.score - a.score);
}

function startRound(roomId) {
    const room = rooms.get(roomId);
    if (!room) return null;
    
    room.isPlaying = true;
    room.round = 1;
    room.turnQueue = Array.from(room.players.keys());
    room.currentDrawerIndex = -1;
    
    // reset scores
    for (const player of room.players.values()) {
        player.score = 0;
    }
    return room;
}

function nextTurn(roomId) {
    const room = rooms.get(roomId);
    if (!room) return null;

    room.currentDrawerIndex++;
    if (room.currentDrawerIndex >= room.turnQueue.length) {
        // next round
        room.round++;
        room.currentDrawerIndex = 0;
        
        if (room.round > room.maxRounds) {
            room.isPlaying = false;
            return 'end_game';
        }
    }
    
    room.guessedPlayers.clear();
    room.currentWord = null;
    room.timeRemaining = 60; // 60 seconds per turn
    return 'next_turn';
}

function setWord(roomId, word) {
    const room = rooms.get(roomId);
    if (room) {
        room.currentWord = word;
    }
}

function getCurrentDrawer(roomId) {
    const room = rooms.get(roomId);
    if (!room || room.currentDrawerIndex === -1) return null;
    const socketId = room.turnQueue[room.currentDrawerIndex];
    return room.players.get(socketId);
}

function getRandomWords(count) {
    const shuffled = [...wordsBank].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
}

function getRoom(roomId) {
    return rooms.get(roomId);
}

function addPoints(roomId, socketId, points) {
    const room = rooms.get(roomId);
    if (room) {
        const player = room.players.get(socketId);
        if (player) {
            player.score += points;
            if (player.totalScore !== undefined) {
                player.totalScore += points;
            }
        }
    }
}

const User = require('./models/User');
const Game = require('./models/Game');
const Word = require('./models/Word');

async function saveGameStats(roomId) {
    const room = rooms.get(roomId);
    if (!room) return;
    
    try {
       const playerArr = Array.from(room.players.values());
       const winner = playerArr.sort((a,b) => b.score - a.score)[0];
       
       const newGame = new Game({
           roomId: room.id,
           winner: winner ? winner.username : null,
           players: playerArr.map(p => ({ username: p.username, score: p.score })),
           roundsPlayed: room.round
       });
       await newGame.save();
       console.log(`[DB] Saved Match History for Room ${room.id}`);
       
       for(const p of playerArr) {
           await User.findOneAndUpdate(
               { username: p.username },
               { $inc: { totalGamesPlayed: 1, cumulativeScore: p.score } },
               { upsert: true, returnDocument: 'after' }
           );
       }
    } catch(err) {
        console.error("[DB ERROR] stats save failed:", err);
    }
}

async function loadWordsFromDB() {
    try {
        const count = await Word.countDocuments();
        if (count === 0) {
            const docs = wordsBank.map(w => ({ word: w }));
            await Word.insertMany(docs);
            console.log("[DB] Seeded initial wordsBank.");
        }
        
        const words = await Word.find({});
        wordsBank.length = 0; // Clear memory bank
        words.forEach(w => wordsBank.push(w.word));
        console.log(`[DB] Loaded ${wordsBank.length} words into active memory.`);
    } catch(err) {
        console.error("[DB ERROR] init words failed:", err);
    }
}

function resetRoom(roomId) {
    saveGameStats(roomId); // Fire and forget async
    const room = rooms.get(roomId);
    if (!room) return;
    room.isPlaying = false;
    room.round = 0;
    room.currentWord = null;
    room.guessedPlayers.clear();
    if (room.turnTimer) clearInterval(room.turnTimer);
}

function getAllRooms() {
    return Array.from(rooms.values()).map(r => ({
        id: r.id,
        isPrivate: r.isPrivate,
        playerCount: r.players.size,
        isPlaying: r.isPlaying,
        round: r.round
    }));
}

module.exports = {
    createRoom,
    joinRoom,
    leaveRoom,
    getPlayers,
    startRound,
    nextTurn,
    setWord,
    getCurrentDrawer,
    getRandomWords,
    getRoom,
    addPoints,
    resetRoom,
    loadWordsFromDB,
    getAllRooms
};
