const mongoose = require('mongoose');

const GameSchema = new mongoose.Schema({
  roomId: {
    type: String,
    required: true
  },
  winner: {
    type: String, // username of winner
    required: false
  },
  players: [{
    username: String,
    score: Number
  }],
  roundsPlayed: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

module.exports = mongoose.model('Game', GameSchema);
