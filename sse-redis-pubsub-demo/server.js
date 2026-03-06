// server.js (CommonJS, Node 18+ recommended)
const express = require("express");
const { createClient } = require("redis");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3123;
const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

let clients = []; // Array of res objects (SSE clients)

async function start() {
  // Create base client and duplicate for pub/sub
  const baseClient = createClient({ url: REDIS_URL });
  baseClient.on("error", (err) => console.error("Redis base client error", err));
  await baseClient.connect();

  const subscriber = baseClient.duplicate();
  const publisher = baseClient.duplicate();
  subscriber.on("error", (err) => console.error("Redis subscriber error", err));
  publisher.on("error", (err) => console.error("Redis publisher error", err));
  await subscriber.connect();
  await publisher.connect();

  // Serve static client
  app.use(express.static(path.join(__dirname, "public")));

  // SSE endpoint
  app.get("/events", (req, res) => {
    // Required headers for SSE
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    // Send a comment to confirm connection (optional)
    res.write(": connected\n\n");

    // Push to clients array
    clients.push(res);
    console.log("SSE client connected — total:", clients.length);

    // Keep-alive ping every 20s to avoid proxies closing the connection
    const keepAlive = setInterval(() => {
      try { res.write(": ping\n\n"); } catch (err) { /* ignore */ }
    }, 20000);

    // Cleanup when connection closes
    req.on("close", () => {
      clearInterval(keepAlive);
      clients = clients.filter(c => c !== res);
      console.log("SSE client disconnected — total:", clients.length);
    });
  });

  // Subscribe to Redis channel and broadcast to all SSE clients when message arrives
  await subscriber.subscribe("global_updates", (message) => {
    console.log("Received from Redis:", message);
        let id = message * 5 + 3 ;
        const data = `{"id":"${id}", "time":"${new Date().toLocaleTimeString()}", "type": "${message}"}`;
    const payload = `data: ${data}\n\n`;
    clients.forEach((clientRes) => {
      try {
        clientRes.write(payload);
      } catch (err) {
        // In case of error, remove the client
        clients = clients.filter(c => c !== clientRes);
      }
    });
  });

  // Publish endpoint for testing (publishes to Redis -> triggers subscriber callback)
  app.get("/publish", async (req, res) => {
    const msg = req.query.msg || "Hello from /publish";
    try {
      await publisher.publish("global_updates", msg);
      res.json({ status: "published", message: msg });
    } catch (err) {
      console.error("Publish error", err);
      res.status(500).json({ status: "error", error: String(err) });
    }
  });

  app.listen(PORT, () => {
    console.log(`Server listening at http://localhost:${PORT}`);
    console.log(`SSE endpoint: http://localhost:${PORT}/events`);
    console.log(`Publish test:  http://localhost:${PORT}/publish?msg=Hello`);
  });
}

// start the server
start().catch(err => {
  console.error("Fatal error starting server:", err);
  process.exit(1);
});

