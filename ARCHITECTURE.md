# 🎨 Real-Time Collaborative Drawing App — Architecture

This document explains the architecture and design decisions behind the real-time collaborative drawing application built using **React (CDN)**, **HTML Canvas**, **Node.js**, **Express**, and **Socket.io**.

The goal was to build a simple, understandable, and interview-friendly real-time system without using heavy libraries or frameworks.

---

# 1. 🏛 High-Level Architecture


### Summary:

- Each browser = one drawing client  
- Server = source of truth for **users** + **stroke history**  
- All drawings sync using **Socket.io** events  

---

# 2. 🔄 Data Flow (How Drawing Sync Works)

## 2.1 User starts drawing
- Client creates a new stroke object:
- Stores first point
- Instantly draws it on local canvas (no delay)

## 2.2 User moves pointer
- Add new points to stroke
- Draw new segment locally
- Send live update:

## 2.3 User stops drawing
- Emit full stroke:

## 2.4 Server:
- Saves stroke in global `strokes[]`
- Clears redo stack
- Broadcasts `stroke:committed` to all users

## 2.5 All clients:
- Update their history
- Re-draw canvas from global stroke list

This ensures **everybody sees exactly the same canvas**.

---

# 3. 💬 WebSocket Protocol (Events)

## Client → Server

| Event | Payload | Description |
|-------|---------|--------------|
| `cursor-move` | `{x, y}` | Live cursor sync |
| `stroke:point` | `{strokeId, x, y, ...}` | Live in-progress stroke |
| `stroke:commit` | `{id, points[], ...}` | Final stroke |
| `undo` | none | Undo last action globally |
| `redo` | none | Redo last undone action |

---

## Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `init` | `{self, users[], strokes[]}` | Initial state |
| `user-joined` | user | New user online |
| `user-left` | `{id}` | User disconnected |
| `cursor-update` | `{userId, x, y}` | Show remote cursor |
| `stroke:point` | live point | Real-time drawing |
| `stroke:committed` | stroke | Final stroke data |
| `history:update` | `{strokes[]}` | Undo/redo sync |

---

# 4. 🧠 Undo/Redo Implementation (Global)

Global undo/redo is handled by two arrays on the server:


### Undo:
1. Pop last stroke from `strokes`
2. Push into `undoneStrokes`
3. Broadcast new strokes list
4. All clients clear canvas & redraw everything

### Redo:
1. Pop from `undoneStrokes`
2. Push back into `strokes`
3. Broadcast updated history
4. All clients re-render

This is **global undo**, meaning:

> Undo always removes the last stroke — no matter which user drew it.

Simple, predictable, and easy to explain in interviews.

---

# 5. 🖼 Canvas Rendering Strategy

### While drawing:
- Only draw the **new line segment** to keep performance smooth.

### On stroke commit or undo/redo:
- Clear entire canvas
- Re-draw all strokes from `strokes[]`

This guarantees that all clients remain fully synchronized.

---

# 6. 👤 User Management

Server assigns each user:


Clients display:

- List of online users  
- Each user's assigned color  
- Small live cursor circle using `cursor-update`  

---

# 7. ⚡ Performance Considerations

### Efficient because:
- Very small WebSocket payloads (just x,y + tool info)
- Local prediction ensures no lag
- Canvas draws only minimal segments in real time
- Full re-render happens only on undo/redo (rare)

### Future improvements:
- Throttle stroke events  
- Use OffscreenCanvas for background rendering  
- Add batching with `requestAnimationFrame`  

---

# 8. 🔐 Conflict Resolution

### Overlapping drawings:
> “Last stroke wins” — whichever stroke is drawn later is visible on top.

### Undo during drawing:
- Undo never removes an active (in-progress) stroke  
- Only removes committed strokes  
- Drawing continues normally  

This keeps behavior predictable and simple.

---

# 9. 🔧 Why This Architecture?

- Easy to understand  
- Perfect for interviews  
- Simple state management (no Redux, no over-engineering)  
- Works exactly like Miro/Figma basic drawing logic  
- All logic is transparent and traceable  
- Codebase remains small and readable  

---

# 10. 🚀 Possible Future Enhancements

If asked in interview, you can say:

- Add Room System (`socket.join(roomId)`)
- Add MongoDB persistence (save strokes per room)
- Add per-user undo (complex but possible)
- Add shapes (rectangle, circle, text)
- Add replay mode (time-lapse of strokes)
- Add offline caching

---

# 🎉 Conclusion

This architecture balances **simplicity**, **real-time performance**, and **clean design**.  
It covers:

✔ Real-time drawing  
✔ Live cursors  
✔ Global undo/redo  
✔ User management  
✔ Consistent shared canvas state  
✔ Smooth and predictable UX  

Perfect for demonstrating real-time collaboration skills in an interview.

