import React, { useState } from 'react';

const ChatBox = ({ socket, messages }) => {
  const [inputVal, setInputVal] = useState('');

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      const msg = inputVal.trim();
      if (msg) {
        socket.emit('chat_message', msg);
        setInputVal('');
      }
    }
  };

  return (
    <aside className="chat-container glass-panel">
      <div className="chat-messages">
        {messages.map((msg, idx) => {
          if (msg.type === 'system') {
            return (
              <div key={idx} className={`system-msg ${msg.color || ''}`}>
                {msg.message}
              </div>
            );
          }
          return (
            <div key={idx} className="msg">
              <span className="author">{msg.username}:</span> {msg.message}
            </div>
          );
        })}
      </div>
      <div className="chat-input-wrapper">
        <input 
          type="text" 
          id="chat-input" 
          placeholder="Type your guess here..." 
          autoComplete="off"
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyPress={handleKeyPress}
        />
      </div>
    </aside>
  );
};

export default ChatBox;
