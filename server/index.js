
"use strict";

require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();

app.use(cors());
app.use(express.json());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

const PORT = process.env.PORT || 3001;

// Valid recipe IDs
const recipeIds = [1, 2, 3, 4, 5, 6];

// Store the clients who liked each recipe.
const recipeLikes = {};

recipeIds.forEach((id) => {
  recipeLikes[id] = new Set();
});

// Calculate the total likes for each recipe.
function getLikeCounts() {
  const counts = {};

  recipeIds.forEach((id) => {
    counts[id] = recipeLikes[id].size;
  });

  return counts;
}

// Broadcast updated counts to every connected client.
function broadcastLikes() {
  io.emit("likes:update", getLikeCounts());
}

// Test route
app.get("/", (req, res) => {
  res.json({
    message: "Herencia server is running",
  });
});

// Connect clients to the hub.
io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  const clientId = socket.handshake.auth.clientId;

  if (
    typeof clientId !== "string" ||
    !clientId ||
    clientId.length > 100
  ) {
    socket.disconnect(true);
    return;
  }

  // Send current counts to newly connected clients.
  socket.emit("likes:update", getLikeCounts());

  // Send the client's previously liked recipes.
  const likedRecipes = recipeIds.filter((id) =>
    recipeLikes[id].has(clientId)
  );

  socket.emit("likes:personal", likedRecipes);

  // Listen for a recipe like.
  socket.on("recipe:like", (data) => {
    const recipeId = data?.recipeId;

    if (!recipeIds.includes(recipeId)) return;

    recipeLikes[recipeId].add(clientId);

    console.log("Recipe liked:", recipeId);

    socket.emit(
      "likes:personal",
      recipeIds.filter((id) =>
        recipeLikes[id].has(clientId)
      )
    );

    broadcastLikes();
  });

  // Listen for a recipe unlike.
  socket.on("recipe:unlike", (data) => {
    const recipeId = data?.recipeId;

    if (!recipeIds.includes(recipeId)) return;

    recipeLikes[recipeId].delete(clientId);

    console.log("Recipe unliked:", recipeId);

    socket.emit(
      "likes:personal",
      recipeIds.filter((id) =>
        recipeLikes[id].has(clientId)
      )
    );

    broadcastLikes();
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

// Listen for network connections.
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Herencia server running on port ${PORT}`);
});
