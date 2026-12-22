
import express from "express";
import helmet from "helmet";
import dotenv from "dotenv";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || "";
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";
const DATA_FILE = path.join(process.cwd(), "messages.json");

app.use(helmet({ contentSecurityPolicy: false }));

// Default settings
const DEFAULT_SETTINGS = {
  auto_send: false,
  manual_approval: true,
  duplicate_protection: true,
  channel_jid: "120363403958418756@newsletter",
  channel_link: "https://whatsapp.com/channel/0029VbBxpbWGehEFobmStf1s"
};

let dataLock = Promise.resolve();

async function readData() {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);

    // Support old messages.json array format
    if (Array.isArray(parsed)) {
      return {
        messages: parsed.map(item => ({
          id: crypto.randomUUID(),
          title: String(item.title || "Untitled"),
          text: String(item.message || ""),
          mode: "manual",
          status: "pending",
          createdAt: new Date().toISOString()
        })),
        settings: { ...DEFAULT_SETTINGS },
        history: []
      };
    }

    return {
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {})
      },
      history: Array.isArray(parsed.history) ? parsed.history : []
    };
  } catch (error) {
    if (error.code === "ENOENT") {
      return {
        messages: [],
        settings: { ...DEFAULT_SETTINGS },
        history: []
      };
    }
    throw error;
  }
}

async function saveData(data) {
  const operation = dataLock.then(async () => {
    const tempFile = DATA_FILE + ".tmp";
    await fs.writeFile(tempFile, JSON.stringify(data, null, 2));
    await fs.rename(tempFile, DATA_FILE);
  });

  dataLock = operation.catch(() => {});
  return operation;
}

function adminOnly(req, res, next) {
  const key = req.get("x-admin-key") || "";

  if (!ADMIN_KEY || key !== ADMIN_KEY) {
    return res.status(401).json({
      error: "Admin key si sahihi."
    });
  }

  next();
}

app.get("/", (req, res) => {
  res.sendFile(path.join(process.cwd(), "dashboard.html"));
});

app.get("/health", (req, res) => {
  res.json({
    status: "online",
    service: "MAKER CHANNEL MESSAGES"
  });
});

// Admin login verification
app.post("/api/login", express.json(), (req, res) => {
  const key = String(req.body.key || "");

  if (!ADMIN_KEY || key !== ADMIN_KEY) {
    return res.status(401).json({
      success: false,
      error: "Admin key si sahihi."
    });
  }

  res.json({ success: true });
});

// Get messages
app.get("/api/messages", adminOnly, async (req, res) => {
  try {
    const data = await readData();
    res.json(data.messages);
  } catch {
    res.status(500).json({ error: "Imeshindwa kusoma ujumbe." });
  }
});

// Add new message
app.post("/api/messages", adminOnly, async (req, res) => {
  try {
    const text = String(req.body.text || "").trim();
    const title = String(req.body.title || "MAKER CHANNEL MESSAGE").trim();

    if (!text) {
      return res.status(400).json({
        error: "Andika ujumbe kwanza."
      });
    }

    const data = await readData();

    if (
      data.settings.duplicate_protection &&
      data.messages.some(item => item.text === text)
    ) {
      return res.status(409).json({
        error: "Ujumbe huu tayari upo."
      });
    }

    const message = {
      id: crypto.randomUUID(),
      title,
      text,
      mode: req.body.mode === "auto" ? "auto" : "manual",
      status: "pending",
      createdAt: new Date().toISOString()
    };

    data.messages.unshift(message);
    await saveData(data);

    res.status(201).json({
      success: true,
      message
    });
  } catch {
    res.status(500).json({ error: "Imeshindwa kuhifadhi ujumbe." });
  }
});

// Approve message
app.post("/api/messages/:id/approve", adminOnly, async (req, res) => {
  try {
    const data = await readData();
    const message = data.messages.find(item => item.id === req.params.id);

    if (!message) {
      return res.status(404).json({ error: "Ujumbe haujapatikana." });
    }

    message.status = "approved";
    message.approvedAt = new Date().toISOString();

    data.history.unshift({
      messageId: message.id,
      action: "approved",
      date: new Date().toISOString()
    });

    await saveData(data);

    res.json({
      success: true,
      message: "Ujumbe umeidhinishwa."
    });
  } catch {
    res.status(500).json({ error: "Imeshindwa kuidhinisha ujumbe." });
  }
});

// Reject message
app.post("/api/messages/:id/reject", adminOnly, async (req, res) => {
  try {
    const data = await readData();
    const message = data.messages.find(item => item.id === req.params.id);

    if (!message) {
      return res.status(404).json({ error: "Ujumbe haujapatikana." });
    }

    message.status = "rejected";

    data.history.unshift({
      messageId: message.id,
      action: "rejected",
      date: new Date().toISOString()
    });

    await saveData(data);

    res.json({
      success: true,
      message: "Ujumbe umekataliwa."
    });
  } catch {
    res.status(500).json({ error: "Imeshindwa kukataa ujumbe." });
  }
});

// Delete message
app.delete("/api/messages/:id", adminOnly, async (req, res) => {
  try {
    const data = await readData();
    const index = data.messages.findIndex(
      item => item.id === req.params.id
    );

    if (index === -1) {
      return res.status(404).json({ error: "Ujumbe haujapatikana." });
    }

    data.messages.splice(index, 1);
    await saveData(data);

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Imeshindwa kufuta ujumbe." });
  }
});

// Read settings
app.get("/api/settings", adminOnly, async (req, res) => {
  const data = await readData();
  res.json(data.settings);
});

// Update settings
app.put("/api/settings", adminOnly, async (req, res) => {
  try {
    const data = await readData();

    data.settings = {
      ...data.settings,
      auto_send: Boolean(req.body.auto_send),
      manual_approval: Boolean(req.body.manual_approval),
      duplicate_protection: Boolean(req.body.duplicate_protection)
    };

    await saveData(data);
    res.json({ success: true, settings: data.settings });
  } catch {
    res.status(500).json({ error: "Imeshindwa kuhifadhi settings." });
  }
});

// Message history
app.get("/api/history", adminOnly, async (req, res) => {
  const data = await readData();
  res.json(data.history);
});

// GitHub webhook
app.post(
  "/webhook/github",
  express.raw({ type: "application/json", limit: "1mb" }),
  async (req, res) => {
    if (!WEBHOOK_SECRET) {
      return res.status(503).json({
        error: "Webhook secret haijawekwa."
      });
    }

    const signature = req.get("x-hub-signature-256") || "";

    const expected = "sha256=" + crypto
      .createHmac("sha256", WEBHOOK_SECRET)
      .update(req.body)
      .digest("hex");

    const a = Buffer.from(signature);
    const b = Buffer.from(expected);

    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({
        error: "Invalid signature."
      });
    }

    try {
      const payload = JSON.parse(req.body.toString("utf8"));
      const event = req.get("x-github-event") || "unknown";

      if (event === "ping") {
        return res.json({ received: true });
      }

      const repo = payload.repository?.full_name || "GitHub";
      const commit = payload.head_commit?.message || "New update";
      const sourceId = payload.after || crypto.randomUUID();

      const data = await readData();

      if (!data.messages.some(item => item.sourceId === sourceId)) {
        data.messages.unshift({
          id: crypto.randomUUID(),
          sourceId,
          title: "GITHUB UPDATE",
          text: `GitHub update: ${repo}\n${commit}`,
          mode: "manual",
          status: "pending",
          createdAt: new Date().toISOString()
        });

        await saveData(data);
      }

      res.json({ received: true, saved: true });
    } catch {
      res.status(400).json({ error: "Invalid webhook payload." });
    }
  }
);

app.use(express.json({ limit: "1mb" }));

app.listen(PORT, () => {
  console.log(`MAKER CHANNEL MESSAGES running on port ${PORT}`);
});
