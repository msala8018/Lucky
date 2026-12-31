
const express = require("express");
const OpenAI = require("openai");

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 10000;
const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GROQ_KEY = process.env.GROQ_API_KEY;
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

const ai = GROQ_KEY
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

const MENU = {
  inline_keyboard: [
    [{ text: "🎆✨ Happy New Year 2027", callback_data: "new_year" }],
[{ text: "🤖 ስለ AI ተማር", callback_data: "learn_ai" }],
    [{ text: "🧠 ChatGPT & Prompt", callback_data: "prompt" }],
    [{ text: "🎨 AI ምስል ፍጠር", callback_data: "image" }],
    [{ text: "🎬 AI ቪዲዮ ፍጠር", callback_data: "video" }],
    [{ text: "🌍 አጠቃላይ እውቀት", callback_data: "knowledge" }],
    [{ text: "💬 ነፃ ውይይት", callback_data: "chat" }]
  ]
};

const TOPICS = {
  learn_ai: "በቀላሉ AI (Artificial Intelligence) ምን እንደሆነ አስተምረኝ። ምሳሌዎችንም ጨምር።",
  prompt: "ChatGPT እና prompt engineering ምን እንደሆኑ አስተምረኝ። ጥሩ prompt ምሳሌ ስጠኝ።",
  image: "በAI ምስል እንዴት እንደሚፈጠር አስረዳኝ፤ ጥሩ image prompt ምሳሌ ስጠኝ።",
  video: "በAI ቪዲዮ እንዴት እንደሚፈጠር አስረዳኝ፤ የቪዲዮ prompt ምሳሌ ስጠኝ።",
  knowledge: "አጠቃላይ እውቀት ለመማር እርዳኝ።",
  chat: "እንደ AI ረዳት በነፃ እንድንወያይ እርዳኝ።"
};

async function telegramCall(method, body) {
  const response = await fetch(`${telegram}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const data = await response.json();

  if (!response.ok || !data.ok) {
    throw new Error(data.description || "Telegram API error");
  }

  return data;
}

async function sendText(chatId, text, replyMarkup) {
  const chunks =
    String(text || "Please try again.")
      .match(/[\s\S]{1,4000}/g) || [];

  for (let i = 0; i < chunks.length; i++) {
    const body = {
      chat_id: chatId,
      text: chunks[i]
    };

    if (replyMarkup && i === chunks.length - 1) {
      body.reply_markup = replyMarkup;
    }

    await telegramCall("sendMessage", body);
  }
}

async function askAI(chatId, userText) {
  if (!ai || !telegram) {
    throw new Error("Missing API configuration");
  }

  const result = await ai.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userText }
    ],
    max_tokens: 900
  });

  const answer =
    result.choices?.[0]?.message?.content ||
    "ይቅርታ፣ መልስ ማዘጋጀት አልቻልኩም።";

  await sendText(chatId, answer, MENU);
}

app.get("/", (req, res) => {
  res.send("Lucky AI Bot is running!");
});

app.get("/healthz", (req, res) => {
  res.json({ ok: true });
});

app.post("/telegram-webhook", async (req, res) => {
  res.sendStatus(200);

  try {
    const update = req.body;

    // Inline keyboard button handling
    if (update.callback_query) {
      const callback = update.callback_query;
      const chatId = callback.message?.chat?.id;
      const choice = callback.data;

      await telegramCall("answerCallbackQuery", {
        callback_query_id: callback.id
      });

      if (!chatId) return;

      if (choice === "new_year") {
        await sendText(
          chatId,
          "🎆✨ HAPPY NEW YEAR 2027! ✨🎆\\n\\nWishing you and your family a year filled with happiness, good health, peace, golden opportunities, and great success.\\n\\n💛 Thank you for being with Lucky AI Bot. May 2027 be your best year yet! 🥂",
          MENU
        );
        return;
      }

      if (choice === "menu") {
        await sendText(
          chatId,
          "🏠 ዋና ምናሌ፦ ከታች ያለውን ይምረጡ።",
          MENU
        );
        return;
      }

      if (TOPICS[choice]) {
        await askAI(chatId, TOPICS[choice]);
      }

      return;
    }

    // Normal Telegram messages
    const message = req.body.message;

    if (!message || !message.text) return;

    const chatId = message.chat.id;
    const userText = message.text.trim();

    if (
      userText === "/start" ||
      userText === "/menu" ||
      userText === "/help"
    ) {
      await sendText(
        chatId,
        "ሰላም! 👋 እኔ Lucky AI Bot ነኝ።\n\nከታች ካሉት ምርጫዎች አንዱን ይጫኑ፣ ወይም ጥያቄዎን በቀጥታ ይጻፉ።",
        MENU
      );
      return;
    }

    await askAI(chatId, userText);

  } catch (error) {
    console.error("Webhook error:", error);

    try {
      const chatId =
        req.body.message?.chat?.id ||
        req.body.callback_query?.message?.chat?.id;

      if (chatId && telegram) {
        await sendText(
          chatId,
          "ይቅርታ፣ ችግር ተፈጥሯል። እባክዎ እንደገና ይሞክሩ።",
          MENU
        );
      }
    } catch (sendError) {
      console.error("Telegram reply error:", sendError);
    }
  }
});

async function setupWebhook() {
  if (!telegram || !process.env.RENDER_EXTERNAL_URL) {
    console.log("Webhook setup skipped");
    return;
  }

  const url =
    process.env.RENDER_EXTERNAL_URL + "/telegram-webhook";

  const result = await telegramCall("setWebhook", {
    url,
    allowed_updates: ["message", "callback_query"]
  });

  console.log("Webhook configured:", result.ok);
}

app.listen(PORT, async () => {
  console.log("Lucky AI Bot started on port", PORT);

  try {
    await setupWebhook();
  } catch (error) {
    console.error("Webhook setup failed:", error);
  }
});
