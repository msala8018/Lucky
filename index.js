const express = require("express");
const OpenAI = require("openai");

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 10000;
const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GROQ_KEY = process.env.GROQ_API_KEY;
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

const openai = GROQ_KEY
  ? new OpenAI({
      apiKey: GROQ_KEY,
      baseURL: "https://api.groq.com/openai/v1"
    })
  : null;

const telegram = TELEGRAM_TOKEN
  ? `https://api.telegram.org/bot${TELEGRAM_TOKEN}`
  : null;

const SYSTEM_PROMPT = `
You are Lucky AI Bot, a friendly AI assistant and teacher.
Answer in Amharic or English depending on the user's language.
Teach AI, ChatGPT, prompt engineering, AI image and video creation.
Answer general knowledge questions clearly and simply.
Be friendly, patient and helpful.
`;

app.get("/", (req, res) => {
  res.send("Lucky AI Bot is running!");
});

app.get("/healthz", (req, res) => {
  res.json({ ok: true });
});

app.post("/telegram-webhook", async (req, res) => {
  res.sendStatus(200);

  const message = req.body.message;
  if (!message || !message.text) return;

  const chatId = message.chat.id;
  const userText = message.text;

  try {
    if (!openai || !telegram) {
      throw new Error("Missing API configuration");
    }

    const result = await openai.chat.completions.create({
      model: MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userText }
      ],
      max_tokens: 900
    });

    const answer =
      result.choices[0].message.content ||
      "Please try again.";

    const chunks = answer.match(/[\s\S]{1,4000}/g) || [];

    for (const chunk of chunks) {
      await fetch(`${telegram}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: chunk
        })
      });
    }

  } catch (error) {
    console.error(error);

    if (telegram) {
      await fetch(`${telegram}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: "ይቅርታ፣ ችግር ተፈጥሯል። እንደገና ይሞክሩ።"
        })
      });
    }
  }
});

async function setupWebhook() {
  if (!telegram || !process.env.RENDER_EXTERNAL_URL) return;

  const url =
    process.env.RENDER_EXTERNAL_URL + "/telegram-webhook";

  const response = await fetch(`${telegram}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url })
  });

  console.log("Webhook:", await response.text());
}

app.listen(PORT, async () => {
  console.log("Lucky AI Bot started on port", PORT);
  await setupWebhook();
});
