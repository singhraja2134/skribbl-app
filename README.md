# 🎨 Skribbl.io Clone - Full Stack Multiplayer Game

Welcome to the **Skribbl Clone Pro** repository! This is a real-time collaborative drawing and guessing game engineered to be lightning fast and exceptionally well-designed.

## ⚙️ Core Architecture & Flow

This application is structurally divided into two deeply interconnected systems, bound together via `WebSocket` streaming.

### 1. Frontend (React 18 + Vite)
The User Interface is built as a Single Page Application in React. It has been visually enhanced with a premium, glassmorphism aesthetic strictly utilizing native CSS.

- **`App.jsx`**: Acts as the centralized conductor. It hosts the root WebSocket instance (`socket.io-client`), tracks global states (such as active lobby view vs gameplay view, scoring, and user metadata), and pipes props downwards.
- **`CanvasBoard`**: Extracts the HTML5 Canvas logic gracefully using the `useRef` hook. As users draw natively in their DOM, the coordinates and stroke definitions (color, size, `start`/`draw`/`end` identifiers) are simultaneously piped `onMouseMove` back out strictly across the WebSocket pipeline. Reciprocally, when WebSocket frames stream in dynamically from the Node.js backend, they map strictly onto the local `2DContext` to ensure exact, lag-free visual mirroring with other remote connected players.
- **`ChatBox` & `Leaderboard`**: Isolate the respective interface layers and handle event broadcasting out to the server on enter-keys to register guesses against the game rules.

### 2. Backend (Node.js + Express)
A fast, lightweight server architecture. The Socket.IO server acts as the primary gateway, sitting immediately atop an active HTTP server.

- **`server.js`**: Houses endpoint initialization. Listens to discrete payload emitters from all client streams (`join_room`, `draw`, `word_selected`, `chat_message`), subsequently passing state mutation over to the state manager, and subsequently broadcasting results backwards globally `io.to(roomId).emit(...)`.
- **`gameLogic.js`**: Houses the raw logic and volatile memory. Manages complex groupings of unique users across `privateRooms` and `publicPools`. Orchestrates cyclical turns across bounded player arrays, dynamically generates string-based word masks for clients, and independently calculates numerical score inflation securely behind the scenes (independent of client-side validation!).

## 📦 Setup Instructions

Requires Node.js installed on your machine.

**1. Launch the Backend Server**
```bash
cd backend
npm install
node server.js
```
*The WebSocket endpoints will immediately start broadcasting on port 3000.*

**2. Launch the Frontend React UI**
```bash
cd frontend
npm install
npm run dev
```

**3. Play the Game!**
Open the provided Vite Localhost URL in multiple varying browser tabs. Type a unique name, join a "Public" room sequentially in both, and click Start Game once 2 or more players populate the lobby leaderboard!
