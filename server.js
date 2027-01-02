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
const BOT_URL = (process.env.BOT_URL || "").replace(/\/+$/, "");
const BOT_API_KEY = process.env.BOT_API_KEY || "";
const CHANNELS = Object.freeze({
  'maker-tech': { id: 'maker-tech', name: 'MAKER-TECH AND ONLINE SERVICES', link: 'https://whatsapp.com/channel/0029VbChGL7Id7nSC7r26Y28' },
  'lipa-supervisor': { id: 'lipa-supervisor', name: 'LIPA SUPERVISOR VODACOM', link: 'https://whatsapp.com/channel/0029VbBxpbWGehEFobmStf1s' }
});
const DEFAULT_CHANNEL_ID = 'lipa-supervisor';
const DATA_FILE = path.join(process.cwd(), "messages.json");

app.use(helmet({ contentSecurityPolicy: false }));

const DEFAULT_SETTINGS = {
  auto_send: false,
  manual_approval: true,
  duplicate_protection: true,
  channel_jid: "120363405329519857@newsletter",
  channel_link: "https://whatsapp.com/channel/0029VbBxpbWGehEFobmStf1s"
};

let dataLock = Promise.resolve();
let migrationPromise = null;

const approvalLocks = new Set();

async function saveData(data) {
  const operation = dataLock.then(async () => {
    const tempFile = DATA_FILE + ".tmp";

    await fs.writeFile(
      tempFile,
      JSON.stringify(data, null, 2)
    );

    await fs.rename(tempFile, DATA_FILE);
  });

  dataLock = operation.catch(() => {});
  return operation;
}

async function readData() {
  let raw;

  try {
    raw = await fs.readFile(DATA_FILE, "utf8");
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

  const parsed = JSON.parse(raw);

  // Rekebisha legacy messages.json mara moja.
  if (Array.isArray(parsed)) {
    if (migrationPromise) {
      await migrationPromise;
      return readData();
    }

    migrationPromise = (async () => {
      const migrated = {
        messages: parsed.map(item => ({
          id: String(item.id || crypto.randomUUID()),
          title: String(item.title || "Untitled"),
          text: String(item.text ?? item.message ?? ""),
          mode: "manual",
          status: item.status || "pending",
          createdAt: item.createdAt || new Date().toISOString()
        })),
        settings: { ...DEFAULT_SETTINGS },
        history: []
      };

      await saveData(migrated);
      return migrated;
    })();

    try {
      return await migrationPromise;
    } finally {
      migrationPromise = null;
    }
  }

  return {
    messages: Array.isArray(parsed.messages)
      ? parsed.messages
      : [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings || {})
    },
    history: Array.isArray(parsed.history)
      ? parsed.history
      : []
  };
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

// GitHub Webhook
app.post(
  "/webhook/github",
  express.raw({
    type: "application/json",
    limit: "1mb"
  }),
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

    if (
      a.length !== b.length ||
      !crypto.timingSafeEqual(a, b)
    ) {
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

      return res.json({
        received: true,
        saved: true
      });

    } catch (error) {
      console.error("[GITHUB WEBHOOK]", error.message);

      return res.status(400).json({
        error: "Invalid webhook payload."
      });
    }
  }
);

app.use(express.json({ limit: "1mb" }));

app.get("/", (req, res) => {
  res.sendFile(path.join(process.cwd(), "dashboard.html"));
});

app.get("/health", (req, res) => {
  res.json({
    status: "online",
    service: "MAKER CHANNEL MESSAGES"
  });
});

// Private integration diagnostics. Never return the BOT_API_KEY or its value.
app.get("/api/integration-status", adminOnly, async (req, res) => {
  const configured = {
    botUrl: Boolean(BOT_URL),
    botApiKey: Boolean(BOT_API_KEY)
  };

  if (!configured.botUrl || !configured.botApiKey) {
    return res.json({
      configured,
      botReachable: false,
      whatsappConnected: null,
      status: "not_configured",
      message: "Weka BOT_URL na BOT_API_KEY kwenye Config Vars za MAKER CHANNEL MESSAGES."
    });
  }

  try {
    const response = await fetch(`${BOT_URL}/health`, {
      headers: { "Accept": "application/json" },
      signal: AbortSignal.timeout(10000)
    });
    const health = await response.json().catch(() => ({}));

    return res.json({
      configured,
      botReachable: response.ok,
      httpOk: response.ok,
      botStatus: health.status || "unknown",
      whatsappConnected: typeof health.whatsappConnected === "boolean" ? health.whatsappConnected : null,
      commandsLoaded: Number.isFinite(health.commandsLoaded) ? health.commandsLoaded : null,
      pluginsFailed: Number.isFinite(health.pluginsFailed) ? health.pluginsFailed : null,
      diagnostics: health.diagnostics || null,
      release: health.release || null,
      message: response.ok
        ? (health.status === "ok" ? "MAKER-BOT imefikiwa na ukaguzi wa afya umefaulu." : "MAKER-BOT imefikiwa lakini kuna mambo yanahitaji kufuatiliwa.")
        : "MAKER-BOT imejibu lakini health check haijafaulu."
    });
  } catch (error) {
    return res.json({
      configured,
      botReachable: false,
      whatsappConnected: null,
      status: "unreachable",
      message: "Imeshindikana kufikia MAKER-BOT: " + String(error?.message || error).slice(0, 180)
    });
  }
});

app.post("/api/login", (req, res) => {
  const key = String(req.body?.key || "");

  if (!ADMIN_KEY || key !== ADMIN_KEY) {
    return res.status(401).json({
      success: false,
      error: "Admin key si sahihi."
    });
  }

  res.json({ success: true });
});

// Managed WhatsApp Channels shown in the dashboard.
app.get("/api/channels", adminOnly, (req, res) => {
  res.json(Object.values(CHANNELS));
});

// Securely proxy the conversation through the existing MAKER BOT Groq integration.
app.post("/api/ai-chat", adminOnly, async (req, res) => {
  try {
    if (!BOT_URL || !BOT_API_KEY) {
      return res.status(503).json({ error: 'MAKER BOT haijaunganishwa. Kagua BOT_URL na BOT_API_KEY.' });
    }
    const channelId = String(req.body?.channelId || '');
    if (!Object.prototype.hasOwnProperty.call(CHANNELS, channelId)) {
      return res.status(400).json({ error: 'Channel haijatambulika. Fungua dashboard ya Channel husika kisha ujaribu tena.' });
    }
    const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-16) : [];
    const safeMessages = messages
      .filter(item => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string')
      .map(item => ({ role: item.role, content: item.content.trim().slice(0, 4000) }))
      .filter(item => item.content);
    if (!safeMessages.length || safeMessages[safeMessages.length - 1].role !== 'user') {
      return res.status(400).json({ error: 'Andika ujumbe kwanza.' });
    }
    const response = await fetch(`${BOT_URL}/api/automation/content-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': BOT_API_KEY },
      body: JSON.stringify({ channelId, messages: safeMessages }),
      signal: AbortSignal.timeout(45000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(response.status).json({ error: result.error || 'AI haijaweza kujibu.' });
    return res.json({ reply: result.reply });
  } catch (error) {
    console.error('[AI CHAT PROXY]', error.message);
    return res.status(502).json({ error: 'Imeshindikana kuwasiliana na AI ya MAKER BOT.' });
  }
});

// GET MESSAGES
app.get("/api/messages", adminOnly, async (req, res) => {
  try {
    const data = await readData();
    res.json(data.messages);
  } catch (error) {
    console.error("[GET MESSAGES]", error.message);

    res.status(500).json({
      error: "Imeshindwa kusoma ujumbe."
    });
  }
});

// CREATE MESSAGE
app.post("/api/messages", adminOnly, async (req, res) => {
  try {
    const text = String(req.body?.text || "").trim();

    const title = String(
      req.body?.title || "MAKER CHANNEL MESSAGE"
    ).trim();

    if (!text) {
      return res.status(400).json({
        error: "Andika ujumbe kwanza."
      });
    }

    const channelId = String(req.body?.channelId || DEFAULT_CHANNEL_ID);
    if (!Object.prototype.hasOwnProperty.call(CHANNELS, channelId)) {
      return res.status(400).json({ error: 'Chagua Channel iliyopo kwenye orodha.' });
    }

    const data = await readData();

    if (
      data.settings.duplicate_protection &&
      data.messages.some(item => item.text === text && (item.channelId || DEFAULT_CHANNEL_ID) === channelId)
    ) {
      return res.status(409).json({
        error: "Ujumbe huu tayari upo."
      });
    }

    const message = {
      id: crypto.randomUUID(),
      title,
      text,
      channelId,
      channelName: CHANNELS[channelId].name,
      mode: "manual",
      status: "pending",
      createdAt: new Date().toISOString()
    };

    data.messages.unshift(message);

    await saveData(data);

    res.status(201).json({
      success: true,
      message
    });

  } catch (error) {
    console.error("[CREATE MESSAGE]", error.message);

    res.status(500).json({
      error: "Imeshindwa kuhifadhi ujumbe."
    });
  }
});

// APPROVE AND SEND TO MAKER BOT
app.post("/api/messages/:id/approve", adminOnly, async (req, res) => {
  const messageId = req.params.id;

  if (approvalLocks.has(messageId)) {
    return res.status(409).json({
      success: false,
      status: "sending",
      error: "Ujumbe huu tayari unatuma."
    });
  }

  approvalLocks.add(messageId);

  try {
    if (!BOT_URL || !BOT_API_KEY) {
      return res.status(503).json({
        success: false,
        error: "BOT_URL au BOT_API_KEY haijawekwa."
      });
    }

    const data = await readData();

    const message = data.messages.find(
      item => item.id === messageId
    );

    if (!message) {
      return res.status(404).json({
        error: "Ujumbe haujapatikana."
      });
    }

    if (message.status === "sending") {
      const startedAt = Date.parse(message.approvedAt || "");
      const ageMs = Number.isFinite(startedAt) ? Date.now() - startedAt : 0;
      if (ageMs > 120000) {
        message.status = "unknown";
        message.deliveryNote = "Muda wa kutuma umepita bila uthibitisho. Kagua Channel kabla ya kujaribu tena ili kuepuka ujumbe kujirudia.";
        data.history.unshift({ messageId: message.id, action: "unknown", date: new Date().toISOString() });
        await saveData(data);
        return res.status(409).json({
          success: false,
          status: "unknown",
          error: message.deliveryNote
        });
      }
      return res.status(409).json({
        success: false,
        status: "sending",
        error: "Ujumbe bado unachakatwa. Subiri kidogo kabla ya kuangalia tena."
      });
    }

    if (message.status !== "pending") {
      return res.status(409).json({
        success: false,
        status: message.status,
        error: message.deliveryNote || "Ujumbe huu tayari umechakatwa. Kagua hali yake kabla ya kutuma tena."
      });
    }

    message.status = "sending";
    message.approvedAt = new Date().toISOString();

    data.history.unshift({
      messageId: message.id,
      action: "sending",
      date: new Date().toISOString()
    });

    await saveData(data);

    try {
      const response = await fetch(
        `${BOT_URL}/api/automation/channel-send`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": BOT_API_KEY
          },
          body: JSON.stringify({
            messageId: message.id,
            title: message.title,
            text: message.text,
            channelId: message.channelId || DEFAULT_CHANNEL_ID
          }),
          signal: AbortSignal.timeout(60000)
        }
      );

      const result = await response.json().catch(() => ({}));

      if (response.ok && result.status === "sent") {
        message.status = "sent";
        message.sentAt = new Date().toISOString();

      } else if (response.status === 503) {
        message.status = "failed";

      } else if (
        result.status === "sent" ||
        result.status === "sending" ||
        result.status === "unknown" ||
        result.status === "failed"
      ) {
        message.status = result.status;

      } else if (
        response.status === 400 ||
        response.status === 401
      ) {
        message.status = "failed";

      } else {
        message.status = "unknown";
      }

      data.history.unshift({
        messageId: message.id,
        action: message.status,
        date: new Date().toISOString()
      });

      await saveData(data);

      return res.status(
        message.status === "sent" ? 200 : 502
      ).json({
        success: message.status === "sent",
        status: message.status,
        message: message.status === "sent"
          ? "Ujumbe umetumwa WhatsApp Channel."
          : (result.error || "Hali ya kutuma: " + message.status),
        error: message.status === "sent" ? undefined : (result.error || "Hali ya kutuma: " + message.status)
      });

    } catch (error) {
      message.status = "unknown";

      data.history.unshift({
        messageId: message.id,
        action: "unknown",
        date: new Date().toISOString()
      });

      await saveData(data);

      console.error("[CHANNEL DELIVERY]", error.message);

      return res.status(502).json({
        success: false,
        status: "unknown",
        error: "Hali ya ujumbe haijathibitishwa. Usijaribu kutuma tena."
      });
    }

  } catch (error) {
    console.error("[CHANNEL APPROVE]", error.message);

    return res.status(500).json({
      success: false,
      error: "Imeshindwa kuchakata idhini."
    });

  } finally {
    approvalLocks.delete(messageId);
  }
});

// REJECT
app.post("/api/messages/:id/reject", adminOnly, async (req, res) => {
  try {
    const data = await readData();

    const message = data.messages.find(
      item => item.id === req.params.id
    );

    if (!message) {
      return res.status(404).json({
        error: "Ujumbe haujapatikana."
      });
    }

    if (
      message.status !== "pending" ||
      approvalLocks.has(message.id)
    ) {
      return res.status(409).json({
        success: false,
        status: message.status,
        error: "Ujumbe huu tayari umechakatwa au unatuma."
      });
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

  } catch (error) {
    console.error("[REJECT]", error.message);

    res.status(500).json({
      error: "Imeshindwa kukataa ujumbe."
    });
  }
});

// DELETE
app.delete("/api/messages/:id", adminOnly, async (req, res) => {
  try {
    const data = await readData();

    const index = data.messages.findIndex(
      item => item.id === req.params.id
    );

    if (index === -1) {
      return res.status(404).json({
        error: "Ujumbe haujapatikana."
      });
    }

    const message = data.messages[index];

    if (
      message.status === "sending" ||
      approvalLocks.has(message.id)
    ) {
      return res.status(409).json({
        success: false,
        error: "Subiri mchakato wa kutuma ukamilike kabla ya kufuta."
      });
    }

    data.messages.splice(index, 1);

    await saveData(data);

    res.json({ success: true });

  } catch (error) {
    console.error("[DELETE MESSAGE]", error.message);

    res.status(500).json({
      error: "Imeshindwa kufuta ujumbe."
    });
  }
});

// AI AUTOPOST SETTINGS (proxied securely to MAKER-BOT)
app.get("/api/ai-autopost-settings", adminOnly, async (req, res) => {
  try {
    if (!BOT_URL || !BOT_API_KEY) return res.status(503).json({ error: "BOT_URL au BOT_API_KEY haijawekwa." });
    const response = await fetch(`${BOT_URL}/api/automation/autopost-settings`, {
      headers: { "x-api-key": BOT_API_KEY },
      signal: AbortSignal.timeout(15000)
    });
    const result = await response.json().catch(() => ({}));
    return res.status(response.status).json(result);
  } catch (error) {
    return res.status(502).json({ error: "Imeshindwa kuwasiliana na MAKER-BOT: " + error.message });
  }
});

app.put("/api/ai-autopost-settings", adminOnly, async (req, res) => {
  try {
    if (!BOT_URL || !BOT_API_KEY) return res.status(503).json({ error: "BOT_URL au BOT_API_KEY haijawekwa." });
    const response = await fetch(`${BOT_URL}/api/automation/autopost-settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-api-key": BOT_API_KEY },
      body: JSON.stringify({
        enabled: req.body?.enabled === true,
        intervalMinutes: Number(req.body?.intervalMinutes),
        channelId: String(req.body?.channelId || DEFAULT_CHANNEL_ID)
      }),
      signal: AbortSignal.timeout(15000)
    });
    const result = await response.json().catch(() => ({}));
    return res.status(response.status).json(result);
  } catch (error) {
    return res.status(502).json({ error: "Imeshindwa kuhifadhi mipangilio ya MAKER-BOT: " + error.message });
  }
});

// SETTINGS
app.get("/api/settings", adminOnly, async (req, res) => {
  try {
    const data = await readData();
    res.json(data.settings);
  } catch {
    res.status(500).json({
      error: "Imeshindwa kusoma settings."
    });
  }
});

app.put("/api/settings", adminOnly, async (req, res) => {
  try {
    const data = await readData();

    data.settings = {
      ...data.settings,
      auto_send: Boolean(req.body?.auto_send),
      manual_approval: Boolean(req.body?.manual_approval),
      duplicate_protection: Boolean(req.body?.duplicate_protection)
    };

    await saveData(data);

    res.json({
      success: true,
      settings: data.settings
    });

  } catch {
    res.status(500).json({
      error: "Imeshindwa kuhifadhi settings."
    });
  }
});

// HISTORY
app.get("/api/history", adminOnly, async (req, res) => {
  try {
    const data = await readData();
    res.json(data.history);
  } catch {
    res.status(500).json({
      error: "Imeshindwa kusoma history."
    });
  }
});

app.listen(PORT, () => {
  console.log(
    `MAKER CHANNEL MESSAGES running on port ${PORT}`
  );
});
