const mongoose = require('mongoose');

const WordSchema = new mongoose.Schema({
  word: {
    type: String,
    required: true,
    unique: true
  },
  category: {
    type: String,
    default: 'General'
  }
});

module.exports = mongoose.model('Word', WordSchema);
