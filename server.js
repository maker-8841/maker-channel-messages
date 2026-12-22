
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

app.use(helmet({ contentSecurityPolicy: false }));

async function readData() {
  try {
    const data = JSON.parse(await fs.readFile(DATA_FILE, "utf8"));
    if (Array.isArray(data)) {
      return { messages: data, settings: {}, history: [] };
    }
    return {
      messages: Array.isArray(data.messages) ? data.messages : [],
      settings: data.settings || {},
      history: Array.isArray(data.history) ? data.history : []
    };
  } catch {
    return { messages: [], settings: {}, history: [] };
  }
}

async function saveData(data) {
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
}

function adminOnly(req, res, next) {
  const key = req.get("x-admin-key") || "";
  if (!ADMIN_KEY || key !== ADMIN_KEY) {
    return res.status(401).json({ error: "Admin key si sahihi." });
  }
  next();
}

app.get("/", (req, res) => {
  res.sendFile(path.join(process.cwd(), "dashboard.html"));
});

app.get("/health", (req, res) => {
  res.json({ status: "online", service: "MAKER CHANNEL MESSAGES" });
});

app.post(
  "/webhook/github",
  express.raw({ type: "application/json", limit: "1mb" }),
  async (req, res) => {
    if (!WEBHOOK_SECRET) {
      return res.status(503).json({ error: "Webhook secret haijawekwa." });
    }

    const signature = req.get("x-hub-signature-256") || "";
    const expected = "sha256=" + crypto
      .createHmac("sha256", WEBHOOK_SECRET)
      .update(req.body)
      .digest("hex");

    const a = Buffer.from(signature);
    const b = Buffer.from(expected);

    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: "Invalid signature." });
    }

    let payload;
    try {
      payload = JSON.parse(req.body.toString("utf8"));
    } catch {
      return res.status(400).json({ error: "Invalid JSON." });
    }

    const event = req.get("x-github-event") || "unknown";
    if (event === "ping") return res.json({ received: true });

    const repo = payload.repository?.full_name || "GitHub repository";
    const commit = payload.head_commit?.message || "New repository update";
    const id = payload.after || crypto.randomUUID();

    const data = await readData();
    if (!data.messages.some(item => item.sourceId === id)) {
      data.messages.unshift({
        id: crypto.randomUUID(),
        sourceId: id,
        text: `GitHub update: ${repo}\n${commit}`,
        mode: "manual",
        status: "pending",
        createdAt: new Date().toISOString()
      });
      await saveData(data);
    }

    res.json({ received: true, saved: true });
  }
);

app.use(express.json({ limit: "1mb" }));

app.get("/api/messages", adminOnly, async (req, res) => {
  const data = await readData();
  res.json(data.messages);
});

app.post("/api/messages", adminOnly, async (req, res) => {
  const text = String(req.body.text || "").trim();
  const mode = req.body.mode === "auto" ? "auto" : "manual";

  if (!text) {
    return res.status(400).json({ error: "Andika ujumbe kwanza." });
  }

  const data = await readData();
  const message = {
    id: crypto.randomUUID(),
    text,
    mode,
    status: "pending",
    createdAt: new Date().toISOString()
  };

  data.messages.unshift(message);
  await saveData(data);
  res.status(201).json({ success: true, message });
});

app.listen(PORT, () => {
  console.log(`MAKER CHANNEL MESSAGES running on port ${PORT}`);
});
