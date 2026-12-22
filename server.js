
import express from "express";
import helmet from "helmet";
import dotenv from "dotenv";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;
const DATA_FILE = path.join(process.cwd(), "messages.json");

app.use(helmet());
app.use(express.json({ limit: "1mb" }));

async function readMessages() {
  try {
    return JSON.parse(await fs.readFile(DATA_FILE, "utf8"));
  } catch {
    return [];
  }
}

async function saveMessages(messages) {
  await fs.writeFile(DATA_FILE, JSON.stringify(messages, null, 2));
}

function adminOnly(req, res, next) {
  const key = req.headers["x-admin-key"];
  if (!ADMIN_KEY || key !== ADMIN_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

app.get("/", (req, res) => {
  res.json({
    name: "MAKER CHANNEL MESSAGES",
    status: "online",
    mode: "AUTO + MANUAL"
  });
});

app.get("/api/messages", adminOnly, async (req, res) => {
  res.json(await readMessages());
});

app.post("/api/messages", adminOnly, async (req, res) => {
  const { text, mode = "manual" } = req.body;

  if (!text || typeof text !== "string") {
    return res.status(400).json({ error: "Message text required" });
  }

  if (!["manual", "auto"].includes(mode)) {
    return res.status(400).json({ error: "Invalid mode" });
  }

  const messages = await readMessages();

  const item = {
    id: crypto.randomUUID(),
    text: text.trim(),
    mode,
    status: "pending",
    createdAt: new Date().toISOString()
  };

  messages.unshift(item);
  await saveMessages(messages);

  res.status(201).json({ success: true, message: item });
});

app.post("/webhook/github", async (req, res) => {
  if (!WEBHOOK_SECRET) {
    return res.status(503).json({ error: "Webhook not configured" });
  }

  const signature = req.headers["x-hub-signature-256"];
  const expected = "sha256=" + crypto
    .createHmac("sha256", WEBHOOK_SECRET)
    .update(req.body)
    .digest("hex");

  const actual = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");

  if (!signature || !crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expected)
  )) {
    return res.status(401).json({ error: "Invalid signature" });
  }

  res.json({ received: true, note: "Webhook received; sending is not enabled yet." });
});

app.listen(PORT, () => {
  console.log(`MAKER CHANNEL MESSAGES running on port ${PORT}`);
});
