// client/app.js

const { useState, useEffect, useRef } = React;

// Small helper so code zyada readable ho
function h(type, props, ...children) {
  return React.createElement(type, props || null, ...children);
}

// ---- Toolbar Component ----
function Toolbar({ tool, setTool, color, setColor, width, setWidth, onUndo, onRedo }) {
  const colors = ["#000000", "#e74c3c", "#3498db", "#2ecc71", "#f1c40f", "#9b59b6"];

  return h(
    "div",
    { className: "toolbar" },
    h(
      "div",
      { className: "toolbar-left" },
      h("div", { className: "logo" }, "Collab Canvas"),
      h(
        "div",
        { className: "chip" },
        "Real-time · Multi-user"
      )
    ),
    h(
      "div",
      { className: "toolbar-center" },
      h(
        "div",
        { className: "tool-group" },
        h(
          "button",
          {
            className: tool === "brush" ? "btn primary" : "btn",
            onClick: () => setTool("brush")
          },
          "Brush"
        ),
        h(
          "button",
          {
            className: tool === "eraser" ? "btn primary" : "btn",
            onClick: () => setTool("eraser")
          },
          "Eraser"
        )
      ),
      h(
        "div",
        { className: "tool-group" },
        h("span", { className: "label" }, "Colors"),
        colors.map((c) =>
          h("button", {
            key: c,
            className: "color-swatch" + (color === c ? " selected" : ""),
            style: { backgroundColor: c },
            onClick: () => setColor(c)
          })
        )
      ),
      h(
        "div",
        { className: "tool-group" },
        h("span", { className: "label" }, "Width"),
        h("input", {
          type: "range",
          min: 1,
          max: 20,
          value: width,
          onChange: (e) => setWidth(parseInt(e.target.value, 10))
        }),
        h("span", { className: "width-value" }, width)
      )
    ),
    h(
      "div",
      { className: "toolbar-right" },
      h(
        "button",
        { className: "btn subtle", onClick: onUndo },
        "Undo"
      ),
      h(
        "button",
        { className: "btn subtle", onClick: onRedo },
        "Redo"
      )
    )
  );
}

// ---- User List Component ----
function UserList({ users, self }) {
  return h(
    "div",
    { className: "user-panel" },
    h("div", { className: "user-panel-header" }, "Online Users"),
    users.length === 0
      ? h("div", { className: "user-empty" }, "Only you are here")
      : users.map((u) =>
          h(
            "div",
            { key: u.id, className: "user-row" },
            h("div", {
              className: "user-dot",
              style: { backgroundColor: u.color }
            }),
            h(
              "div",
              { className: "user-text" },
              h(
                "div",
                { className: "user-name" + (self && u.id === self.id ? " self" : "") },
                u.name,
                self && u.id === self.id ? " (You)" : ""
              )
            )
          )
        )
  );
}

// ---- Canvas Component ----
function CanvasBoard({ socket, self }) {
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);

  const [tool, setTool] = useState("brush");
  const [color, setColor] = useState("#000000");
  const [width, setWidth] = useState(4);

  const [users, setUsers] = useState([]);
  const [strokes, setStrokes] = useState([]);
  const [remoteCursors, setRemoteCursors] = useState({}); // userId -> {x,y,color}

  const drawingRef = useRef(false);
  const currentStrokeRef = useRef(null);

  // ---- Canvas init: fixed size, no weird resize ----
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Fixed size so drawing resize se gayab na ho
    canvas.width = 1000;
    canvas.height = 600;

    const ctx = canvas.getContext("2d");
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctxRef.current = ctx;

    // Initial white background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  // Whenever strokes change → redraw from history
  useEffect(() => {
    const ctx = ctxRef.current;
    const canvas = canvasRef.current;
    if (!ctx || !canvas) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    strokes.forEach((stroke) => {
      drawStroke(ctx, stroke);
    });
  }, [strokes]);

  // ---- Socket listeners ----
  useEffect(() => {
    if (!socket) return;

    const handleInit = (payload) => {
      setUsers(payload.users || []);
      setStrokes(payload.strokes || []);
    };

    const handleUserJoined = (user) => {
      setUsers((prev) => [...prev, user]);
    };

    const handleUserLeft = ({ id }) => {
      setUsers((prev) => prev.filter((u) => u.id !== id));
      setRemoteCursors((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    };

    const handleCursorUpdate = ({ userId, x, y }) => {
      setRemoteCursors((prev) => ({
        ...prev,
        [userId]: { x, y, color: findUserColor(userId, users) }
      }));
    };

    const handleStrokePoint = (data) => {
      const ctx = ctxRef.current;
      const canvas = canvasRef.current;
      if (!ctx || !canvas) return;

      // Live point drawing
      drawLivePoint(ctx, data);
    };

    const handleStrokeCommitted = (stroke) => {
      // Update local history; Canvas redraw useEffect handle karega
      setStrokes((prev) => [...prev, stroke]);
    };

    const handleHistoryUpdate = ({ strokes }) => {
      setStrokes(strokes || []);
    };

    socket.on("init", handleInit);
    socket.on("user-joined", handleUserJoined);
    socket.on("user-left", handleUserLeft);
    socket.on("cursor-update", handleCursorUpdate);
    socket.on("stroke:point", handleStrokePoint);
    socket.on("stroke:committed", handleStrokeCommitted);
    socket.on("history:update", handleHistoryUpdate);

    return () => {
      socket.off("init", handleInit);
      socket.off("user-joined", handleUserJoined);
      socket.off("user-left", handleUserLeft);
      socket.off("cursor-update", handleCursorUpdate);
      socket.off("stroke:point", handleStrokePoint);
      socket.off("stroke:committed", handleStrokeCommitted);
      socket.off("history:update", handleHistoryUpdate);
    };
  }, [socket, users]);

  function findUserColor(userId, usersList) {
    const u = usersList.find((usr) => usr.id === userId);
    return u ? u.color : "#555";
  }

  function drawStroke(ctx, stroke) {
    if (!stroke.points || stroke.points.length === 0) return;
    const isEraser = stroke.tool === "eraser";

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }

    ctx.lineWidth = stroke.width;
    ctx.strokeStyle = isEraser ? "#ffffff" : stroke.color;
    ctx.globalCompositeOperation = isEraser ? "destination-out" : "source-over";
    ctx.stroke();
    ctx.restore();
  }

  function drawLivePoint(ctx, data) {
    const isEraser = data.tool === "eraser";
    ctx.save();
    ctx.beginPath();
    ctx.arc(data.x, data.y, data.width / 2, 0, Math.PI * 2);
    ctx.fillStyle = isEraser ? "#ffffff" : data.color;
    ctx.globalCompositeOperation = isEraser ? "destination-out" : "source-over";
    ctx.fill();
    ctx.restore();
  }

  function getCanvasCoords(e) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();

    let clientX, clientY;
    if (e.touches && e.touches[0]) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  }

  function handlePointerDown(e) {
    e.preventDefault();
    if (!ctxRef.current) return;

    drawingRef.current = true;
    const { x, y } = getCanvasCoords(e);

    const newStroke = {
      id: Date.now().toString() + "-" + Math.random().toString(36).slice(2),
      points: [{ x, y }],
      color,
      width,
      tool
    };
    currentStrokeRef.current = newStroke;

    // Draw first point
    drawStroke(ctxRef.current, newStroke);

    // Send preview
    socket.emit("stroke:point", {
      strokeId: newStroke.id,
      x,
      y,
      color: newStroke.color,
      width: newStroke.width,
      tool: newStroke.tool
    });
  }

  function handlePointerMove(e) {
    const { x, y } = getCanvasCoords(e);

    // Cursor update even if not drawing
    socket.emit("cursor-move", { x, y });

    if (!drawingRef.current || !ctxRef.current) return;
    e.preventDefault();

    const stroke = currentStrokeRef.current;
    stroke.points.push({ x, y });

    const ctx = ctxRef.current;
    const len = stroke.points.length;
    const p1 = stroke.points[len - 2];
    const p2 = stroke.points[len - 1];

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineWidth = stroke.width;
    const isEraser = stroke.tool === "eraser";
    ctx.strokeStyle = isEraser ? "#ffffff" : stroke.color;
    ctx.globalCompositeOperation = isEraser ? "destination-out" : "source-over";
    ctx.stroke();
    ctx.restore();

    socket.emit("stroke:point", {
      strokeId: stroke.id,
      x,
      y,
      color: stroke.color,
      width: stroke.width,
      tool: stroke.tool
    });
  }

  function handlePointerUp(e) {
    if (!drawingRef.current) return;
    drawingRef.current = false;

    const stroke = currentStrokeRef.current;
    if (!stroke) return;

    socket.emit("stroke:commit", stroke);
    currentStrokeRef.current = null;
  }

  function handlePointerLeave(e) {
    if (drawingRef.current) {
      handlePointerUp(e);
    }
  }

  function handleUndo() {
    socket.emit("undo");
  }

  function handleRedo() {
    socket.emit("redo");
  }

  const cursorElements = Object.entries(remoteCursors).map(([userId, c]) => {
    const style = {
      left: c.x + "px",
      top: c.y + "px",
      borderColor: c.color
    };
    return h("div", { key: userId, className: "remote-cursor", style });
  });

  return h(
    "div",
    { className: "app-shell" },
    h(Toolbar, {
      tool,
      setTool,
      color,
      setColor,
      width,
      setWidth,
      onUndo: handleUndo,
      onRedo: handleRedo
    }),
    h(
      "div",
      { className: "content-row" },
      h(
        "div",
        { className: "canvas-card" },
        h("div", { className: "canvas-header" }, "Shared Canvas"),
        h(
          "div",
          { className: "canvas-inner" },
          h("canvas", {
            ref: canvasRef,
            className: "drawing-canvas",
            onMouseDown: handlePointerDown,
            onMouseMove: handlePointerMove,
            onMouseUp: handlePointerUp,
            onMouseLeave: handlePointerLeave,
            onTouchStart: handlePointerDown,
            onTouchMove: handlePointerMove,
            onTouchEnd: handlePointerUp
          }),
          cursorElements
        )
      ),
      h(UserList, { users, self })
    )
  );
}

// ---- Root App ----
function App() {
  const [socket, setSocket] = useState(null);
  const [self, setSelf] = useState(null);

  useEffect(() => {
    const s = window.createSocket();
    setSocket(s);

    const handleInit = (payload) => {
      setSelf(payload.self);
    };

    s.on("init", handleInit);

    return () => {
      s.off("init", handleInit);
      s.disconnect();
    };
  }, []);

  // Keyboard shortcuts: Ctrl+Z = undo, Ctrl+Y / Ctrl+Shift+Z = redo
  useEffect(() => {
    if (!socket) return;

    function handleKeyDown(e) {
      // Ctrl+Z (undo)
      if (e.ctrlKey && !e.shiftKey && (e.key === "z" || e.key === "Z")) {
        e.preventDefault();
        socket.emit("undo");
      }

      // Ctrl+Y or Ctrl+Shift+Z (redo)
      if (
        (e.ctrlKey && (e.key === "y" || e.key === "Y")) ||
        (e.ctrlKey && e.shiftKey && (e.key === "z" || e.key === "Z"))
      ) {
        e.preventDefault();
        socket.emit("redo");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [socket]);

  if (!socket || !self) {
    return h(
      "div",
      { className: "loading-screen" },
      h("div", { className: "loading-card" }, "Connecting to collaborative canvas...")
    );
  }

  return h(CanvasBoard, { socket, self });
}

// Mount
const rootElement = document.getElementById("root");
ReactDOM.createRoot(rootElement).render(h(App));
