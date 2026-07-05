import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// Initialize Gemini SDK with telemetry header
const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    })
  : null;

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "50mb" }));

  // API Route: AI-powered Image Vehicle Detection via Gemini Vision
  app.post("/api/gemini/detect", async (req, res) => {
    try {
      if (!ai) {
        return res.status(503).json({
          error: "Gemini API Key is not configured in Secrets. Using fallback simulation.",
          isFallback: true,
        });
      }

      const { imageBase64 } = req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: "Missing imageBase64 data" });
      }

      // Format image part for @google/genai
      const imagePart = {
        inlineData: {
          mimeType: "image/jpeg",
          data: imageBase64.replace(/^data:image\/\w+;base64,/, ""),
        },
      };

      const systemPrompt = `You are a computer vision vehicle detector for the Auckland Smart Parking Analytics System (ParkWise).
Your task is to analyze the parking image, count all vehicles (cars, trucks, buses, motorcycles), and locate them.
Provide vehicle counts and a list of detected vehicles with normalized bounding boxes [ymin, xmin, ymax, xmax] as numbers from 0 to 1000 representing coordinates.
You must return the output as a strict JSON object structure.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [
          imagePart,
          {
            text: "Detect all vehicles in this parking scene. Output the detected vehicle counts and their coordinates in strict JSON format.",
          },
        ],
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              vehicle_count: {
                type: Type.INTEGER,
                description: "Total number of vehicles detected",
              },
              vehicles: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: {
                      type: Type.STRING,
                      description: "Vehicle class (car, motorcycle, bus, truck)",
                    },
                    box: {
                      type: Type.ARRAY,
                      items: { type: Type.NUMBER },
                      description: "Bounding box coordinates [ymin, xmin, ymax, xmax] as values between 0 and 1000",
                    },
                    confidence: {
                      type: Type.NUMBER,
                      description: "Estimated detection confidence (between 0.0 and 1.0)",
                    },
                  },
                  required: ["type", "box", "confidence"],
                },
              },
            },
            required: ["vehicle_count", "vehicles"],
          },
        },
      });

      const responseText = response.text || "{}";
      const result = JSON.parse(responseText);
      res.json(result);
    } catch (error: any) {
      console.error("Gemini detection error:", error);
      res.status(500).json({
        error: error.message || "Failed to process image with AI",
        isFallback: true,
      });
    }
  });

  // API Route: AI-powered Intelligent Transportation System Advisor
  app.post("/api/gemini/advisor", async (req, res) => {
    try {
      if (!ai) {
        return res.status(503).json({
          error: "Gemini API Key is not configured. Fallback system in use.",
          isFallback: true,
        });
      }

      const { zoneName, vehicleCount, capacity, occupancyRate, availableSpaces, timeOfDay } = req.body;

      const prompt = `Provide professional Intelligent Transportation Systems (ITS) recommendations for the following parking scenario in Auckland:
- Zone Name: ${zoneName}
- Capacity: ${capacity} total spaces
- Current Occupancy: ${vehicleCount} vehicles parked (${occupancyRate.toFixed(1)}% occupied)
- Available Spaces: ${availableSpaces} spaces
- Current Time: ${timeOfDay}

Provide a structured JSON advice response. Analyze the congestion level (High/Moderate/Low), estimate average parking duration, suggest dynamic pricing adjustments, recommend traffic re-routing policies or transit incentives, and specify enforcement actions or privacy measures.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          systemInstruction: "You are an expert Intelligent Transportation Systems (ITS) Policy Advisor and urban planner specializing in Auckland traffic. Provide advice as a structured JSON object.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              congestionLevel: { type: Type.STRING, description: "Congestion level (Critical, High, Moderate, Optimal, Underutilized)" },
              pricingAction: { type: Type.STRING, description: "Recommended dynamic pricing action (e.g., Increase rate by $2.50/hr, Standard rate, Free transit credit)" },
              reroutingAlert: { type: Type.STRING, description: "Traffic re-routing advice for digital VMS (Variable Message Signs)" },
              enforcementRecommendation: { type: Type.STRING, description: "Parking enforcement deployment recommendation" },
              privacyCompliance: { type: Type.STRING, description: "Privacy and security compliance guidelines for camera feed" },
              demandForecast: { type: Type.STRING, description: "AI short-term demand forecast summary (e.g., Occupancy expected to drop in 1 hour)" },
              itsRationale: { type: Type.STRING, description: "Scientific rationale linking this recommendation to Auckland Transport ITS goals" },
            },
            required: ["congestionLevel", "pricingAction", "reroutingAlert", "enforcementRecommendation", "privacyCompliance", "demandForecast", "itsRationale"],
          },
        },
      });

      const responseText = response.text || "{}";
      const result = JSON.parse(responseText);
      res.json(result);
    } catch (error: any) {
      console.error("Gemini advisor error:", error);
      res.status(500).json({
        error: error.message || "Failed to generate ITS recommendations",
        isFallback: true
      });
    }
  });

  // Vite middleware for development, static assets for production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ParkWise Auckland server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
