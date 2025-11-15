// client/socket.js

// Simple wrapper so we don't create multiple connections
window.createSocket = function () {
  const socket = io(); // same origin, no URL needed

  return socket;
};
