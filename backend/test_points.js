const { io } = require("socket.io-client");

const socket1 = io("http://localhost:3000");
const socket2 = io("http://localhost:3000");

let currentWord = "";

socket1.on("connect", () => {
    console.log("Socket 1 connected");
    socket1.emit("join_room", { username: "Alice", roomId: "TEST_ROOM" });
});

socket2.on("connect", () => {
    console.log("Socket 2 connected");
    socket2.emit("join_room", { username: "Bob", roomId: "TEST_ROOM" });
});

socket1.on("player_joined", () => {
    // start game
    setTimeout(() => {
        console.log("Starting game");
        socket1.emit("start_game");
    }, 1000);
});

socket1.on("choose_word", (words) => {
    console.log("Socket 1 choose_word:", words);
    currentWord = words[0];
    socket1.emit("word_selected", { word: currentWord });
});
socket2.on("choose_word", (words) => {
    console.log("Socket 2 choose_word:", words);
    currentWord = words[0];
    socket2.emit("word_selected", { word: currentWord });
});

socket1.on("turn_started", (data) => {
    console.log("Socket 1 turn_started:", data);
});
socket2.on("turn_started", (data) => {
    console.log("Socket 2 turn_started:", data);
    // Bob guesses the word
    setTimeout(() => {
        console.log("Bob guessing word:", currentWord);
        socket2.emit("chat_message", currentWord);
    }, 500);
});

socket1.on("score_update", (p) => {
    console.log("SCORE UPDATE:", p.map(x => `${x.username}: ${x.score}`));
});

setTimeout(() => {
    process.exit(0);
}, 5000);
