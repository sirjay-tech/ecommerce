import express, { Request, Response } from "express";
import path from "path";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Set up body parsers with limits for handling base64 uploads
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ limit: "15mb", extended: true }));

// Lazy initializer for Google GenAI SDK to prevent crashes if key is missing on startup
let aiClient: GoogleGenAI | null = null;
function getAi(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY has not been configured in Secrets or Environment.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// ----------------------------------------------------
// API ENDPOINTS
// ----------------------------------------------------

// 1. Health status check
app.get("/api/health", (req: Request, res: Response) => {
  res.json({ status: "healthy", time: new Date().toISOString() });
});

// 2. Image generation endpoint utilizing gemini-3.1-flash-image
app.post("/api/gemini/generate-image", async (req: Request, res: Response) => {
  try {
    const { prompt, aspectRatio = "1:1", imageSize = "1K" } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: "A prompt is required to generate an image." });
    }

    const ai = getAi();
    
    // We utilize the nano banana high quality generation pattern mapping to 'gemini-3.1-flash-image'
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-image",
      contents: [
        {
          text: `Generate a high-quality product photo for: ${prompt}. Clean white studio background, professional lighting, ecommerce product style.`,
        },
      ],
      config: {
        imageConfig: {
          aspectRatio,
          imageSize,
        },
      },
    });

    // Traverse candidates to locate the inlineData image format
    let base64Image = "";
    if (response.candidates && response.candidates[0]?.content?.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData && part.inlineData.data) {
          base64Image = part.inlineData.data;
          break;
        }
      }
    }

    if (!base64Image) {
      return res.status(500).json({ error: "The model did not return image bytes in the response." });
    }

    return res.json({ imageUrl: `data:image/png;base64,${base64Image}` });
  } catch (error: any) {
    console.error("Image generation error:", error);
    return res.status(500).json({ error: error.message || "An error occurred during image generation." });
  }
});

// 3. Gemini Assistant endpoint (gemini-3.5-flash for speed and recommendations)
app.post("/api/gemini/assistant", async (req: Request, res: Response) => {
  try {
    const { message, context } = req.body;
    if (!message) {
      return res.status(400).json({ error: "Message content cannot be blank." });
    }

    const ai = getAi();
    const systemPrompt = `You are "Aura", an elegant, human-like, helpful AI E-commerce Assistant for our premium storefront.
We sell minimalist, high-quality, modern lifestyle items (similar to Apple, Stripe, and Shopify aesthetic).
Provide concise, beautiful, warm responses. Include formatted lists, brief styling tips, and friendly recommendations.
Keep responses engaging, simple, and strictly authentic. Avoid robotic greeting boilerplate.
Current catalog overview for context: ${JSON.stringify(context || [])}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: message,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.7,
      },
    });

    return res.json({ text: response.text });
  } catch (error: any) {
    console.error("Gemini assistant error:", error);
    return res.status(500).json({ error: error.message || "An error occurred in client assistant route." });
  }
});

// 4. Gemini Pro Deep Reasoning / Thinking Analyzer (gemini-3.1-pro-preview with HIGH thinking)
app.post("/api/gemini/analyze", async (req: Request, res: Response) => {
  try {
    const { inventory, queryType } = req.body;
    if (!inventory) {
      return res.status(400).json({ error: "Inventory data context required for deep reasoning analysis." });
    }

    const ai = getAi();
    let promptSubject = "";
    if (queryType === "pricing") {
      promptSubject = "Formulate a dynamic pricing, coupon strategy, and pricing optimization audit based on current market trends for our product catalog.";
    } else if (queryType === "stock") {
      promptSubject = "Analyze current inventory level distribution, identify potential supply chain risks, highlight fast-selling or dying assets, and propose restock priority guidelines.";
    } else {
      promptSubject = "Structure a comprehensive, high-level business growth strategy, targeting marketing strategies, customer acquisition channels, and catalog aesthetic alignment.";
    }

    const fullPrompt = `${promptSubject}\n\nInventory list:\n${JSON.stringify(inventory)}\n\nPlease provide an in-depth, structured, mathematically and logically sound analytical study. Map risks clearly, compute optimization numbers, and display precise strategy directives in readable Markdown.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
      contents: fullPrompt,
      config: {
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.HIGH,
        },
        systemInstruction: "You are an elite, razor-sharp Chief Operating Officer and Business Mathematician. Provide a clinical, precise, and highly actionable markdown report. Avoid generic advice.",
      },
    });

    return res.json({ text: response.text });
  } catch (error: any) {
    console.error("Gemini analysis error:", error);
    return res.status(500).json({ error: error.message || "An error occurred during deep thinking analysis." });
  }
});

// ----------------------------------------------------
// VITE AND STATIC ASSETS HANDLING
// ----------------------------------------------------
async function initializeVite() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Mounted Vite middleware (Development Mode)");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("Mounted static build serving (Production Mode)");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express application active on http://localhost:${PORT}`);
  });
}

initializeVite().catch((error) => {
  console.error("Failed to start fullstack application server:", error);
});
