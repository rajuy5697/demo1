// publisher.js
const { createClient } = require("redis");

// CHANGE this message or pass via command line
const message = process.argv[2] || '100';

async function publishMessage(msg) {
  const client = createClient({ url: "redis://localhost:6379" });

  client.on("error", (err) => console.error("Redis error:", err));

  await client.connect();

  await client.publish("global_updates", msg);

  console.log("Redis pub-sub Message Published:", msg);

  await client.disconnect();
}

publishMessage(message);

