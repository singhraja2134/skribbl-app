import React, { useRef, useEffect, useState } from 'react';

const CanvasBoard = ({ socket, isDrawer, wordChoices, onWordSelect, revealedWord, overlayMessage }) => {
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [brushColor, setBrushColor] = useState('#000000');
  const [brushSize, setBrushSize] = useState(3);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // Fill background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const handleRemoteDraw = (data) => {
      if (data.type === 'start') {
        ctx.beginPath();
        ctx.moveTo(data.x, data.y);
      } else if (data.type === 'draw') {
        ctx.lineTo(data.x, data.y);
        ctx.strokeStyle = data.color;
        ctx.lineWidth = data.size;
        ctx.lineCap = 'round';
        ctx.stroke();
      } else if (data.type === 'end') {
        ctx.beginPath();
      }
    };

    const handleClearCanvas = () => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    };

    socket.on('draw', handleRemoteDraw);
    socket.on('clear_canvas', handleClearCanvas);

    return () => {
      socket.off('draw', handleRemoteDraw);
      socket.off('clear_canvas', handleClearCanvas);
    };
  }, [socket]);

  const getCursorPosition = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const startDraw = (e) => {
    if (!isDrawer) return;
    setIsDrawing(true);
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const pos = getCursorPosition(e);
    
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    socket.emit('draw', { x: pos.x, y: pos.y, color: brushColor, size: brushSize, type: 'start' });
  };

  const draw = (e) => {
    if (!isDrawer || !isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const pos = getCursorPosition(e);
    
    ctx.lineTo(pos.x, pos.y);
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.stroke();
    socket.emit('draw', { x: pos.x, y: pos.y, color: brushColor, size: brushSize, type: 'draw' });
  };

  const endDraw = () => {
    if (!isDrawer || !isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    canvas.getContext('2d').beginPath();
    socket.emit('draw', { type: 'end' });
  };

  const clearCanvas = () => {
    if (!isDrawer) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    socket.emit('clear_canvas');
  };

  const colors = ['#000000', '#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#ffffff'];

  return (
    <main className="canvas-container glass-panel">
        
      {wordChoices.length > 0 && (
        <div className="overlay">
          <h2>Choose a word to draw!</h2>
          <div className="word-options">
            {wordChoices.map((w, i) => (
              <button key={i} className="word-option" onClick={() => onWordSelect(w)}>{w}</button>
            ))}
          </div>
        </div>
      )}

      {revealedWord && (
        <div className="overlay">
          <h2>{overlayMessage}</h2>
          <h1 id="revealed-word">{revealedWord}</h1>
        </div>
      )}

      <canvas 
        ref={canvasRef}
        id="drawing-board" 
        width="800" 
        height="600"
        style={{ touchAction: 'none' }}
        onPointerDown={startDraw}
        onPointerMove={draw}
        onPointerUp={endDraw}
        onPointerOut={endDraw}
        onPointerCancel={endDraw}
      />
      
      <div 
        className="toolbar" 
        style={{ 
          opacity: isDrawer ? 1 : 0.5, 
          pointerEvents: isDrawer ? 'auto' : 'none' 
        }}
      >
        <div className="color-picker">
          {colors.map(col => (
            <button 
              key={col} 
              className={`color-btn ${brushColor === col ? 'active' : ''}`} 
              style={{ background: col }} 
              onClick={() => setBrushColor(col)}
            />
          ))}
        </div>
        <div className="brush-sizes">
          <button className={`size-btn small ${brushSize === 3 ? 'active' : ''}`} onClick={() => setBrushSize(3)} />
          <button className={`size-btn medium ${brushSize === 8 ? 'active' : ''}`} onClick={() => setBrushSize(8)} />
          <button className={`size-btn large ${brushSize === 15 ? 'active' : ''}`} onClick={() => setBrushSize(15)} />
        </div>
        <div className="actions">
          <button className="tool-btn" onClick={clearCanvas}>Clear</button>
        </div>
      </div>
    </main>
  );
};

export default CanvasBoard;
