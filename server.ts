import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// Initialize Gemini SDK
const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "parkwise-backend-client",
        },
      },
    })
  : null;

// Helper to retry Gemini API calls with exponential backoff
async function generateContentWithRetry(params: any, retries = 2, delayMs = 800): Promise<any> {
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    try {
      if (!ai) throw new Error("Gemini AI client not initialized");
      return await ai.models.generateContent(params);
    } catch (error: any) {
      const isUnavailable = error.status === 503 || 
                            error.status === 429 || 
                            String(error).includes("503") || 
                            String(error).includes("UNAVAILABLE") || 
                            String(error).includes("high demand") || 
                            String(error).includes("temporary");
                            
      console.warn(`Gemini API call warning (attempt ${attempt}/${retries + 1}):`, error.message || error);
      
      if (attempt <= retries && isUnavailable) {
        const waitTime = delayMs * Math.pow(2, attempt - 1);
        console.log(`Retrying in ${waitTime}ms due to temporary API unavailability...`);
        await new Promise((resolve) => setTimeout(resolve, waitTime));
        continue;
      }
      throw error;
    }
  }
}

// Local server-side fallback advisor to keep app bulletproof during API spikes
function getLocalAdvisorFallback(
  zoneName: string,
  vehicleCount: number,
  capacity: number,
  occupancyRate: number,
  availableSpaces: number,
  timeOfDay: string
) {
  let congestionLevel = "Optimal";
  let pricingAction = "Standard Auckland CBD rate ($4.00/hour) active";
  let reroutingAlert = "DOWNTOWN CORRIDOR SECURE — BAYS ACCESSIBLE";
  let enforcementRecommendation = "Routine: Standard cyclical patrols checks for expired sessions.";
  let privacyCompliance = "License plates automatically blurred at edge node before transit in compliance with NZ Privacy Act.";
  let demandForecast = "Occupancy expected to remain stable for next 2 hours.";
  let itsRationale = "Balanced parking occupancy minimizes crawling loops and supports local commercial density.";

  if (occupancyRate >= 90.0) {
    congestionLevel = "Critical";
    pricingAction = "Increase rate by $4.50/hr (Peak Congestion Premium)";
    reroutingAlert = `ALERT: ${zoneName.toUpperCase()} AREA AT CAPACITY. USE MEOLA REEF PARK-AND-RIDE.`;
    enforcementRecommendation = "Critical priority: Clear transit routes and double-parked delivery slots immediately.";
    privacyCompliance = "High-density stream optimization engaged: 512-bit hash plate obfuscation verified.";
    demandForecast = "Critical demand expected to persist for the next 90 minutes.";
    itsRationale = "Escalating pricing structures incentivize shorter stays and encourage shifting to public light rail.";
  } else if (occupancyRate >= 75.0) {
    congestionLevel = "High";
    pricingAction = "Increase rate by $2.00/hr (Congestion Surcharge)";
    reroutingAlert = `CONGESTION DETECTED IN ${zoneName.toUpperCase()}. USE ALBERT ST DIVERSION.`;
    enforcementRecommendation = "High priority: Deploy motorized enforcement scooters to clear lane bottlenecks.";
    privacyCompliance = "CCTV Edge obfuscation active. No localized facial metadata cached.";
    demandForecast = "Parking pressure high. Inflow expected to stabilize in 30 minutes.";
    itsRationale = "Targeted dynamic tariffs optimize parking spot availability and reduce search-related emissions.";
  } else if (occupancyRate < 40.0) {
    congestionLevel = "Underutilized";
    pricingAction = "Apply $1.50/hr Early-Bird Discount";
    reroutingAlert = `WELCOME TO ${zoneName.toUpperCase()} — VACANT BAYS PLENTIFUL.`;
    enforcementRecommendation = "Low priority: Routine cyclical enforcement patrols.";
    privacyCompliance = "Standard edge-inference frame masking fully active.";
    demandForecast = "Inflow expected to rise moderately over the next hour.";
    itsRationale = "Incentive pricing attracts regional shoppers directly to designated local business zones.";
  }

  return {
    congestionLevel,
    pricingAction,
    reroutingAlert,
    enforcementRecommendation,
    privacyCompliance,
    demandForecast,
    itsRationale,
    isLocalFallback: true,
  };
}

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
You must return the output as a strict JSON object structure structure.`;

      const response = await generateContentWithRetry({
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
      }, 2, 800);

      const responseText = response.text || "{}";
      const result = JSON.parse(responseText);
      res.json(result);
    } catch (error: any) {
      console.error("Gemini detection failed completamente, applying fallback:", error);
      res.status(200).json({
        error: error.message || "Failed to process image with AI",
        isFallback: true,
      });
    }
  });

  // API Route: AI-powered Intelligent Transportation System Advisor
  app.post("/api/gemini/advisor", async (req, res) => {
    const { zoneName, vehicleCount, capacity, occupancyRate, availableSpaces, timeOfDay } = req.body;
    
    try {
      if (!ai) {
        console.log("No Gemini API key available. Serving local fallback advice.");
        const fallbackAdvice = getLocalAdvisorFallback(zoneName, vehicleCount, capacity, occupancyRate, availableSpaces, timeOfDay);
        return res.json(fallbackAdvice);
      }

      const prompt = `Provide professional Intelligent Transportation Systems (ITS) recommendations for the following parking scenario in Auckland:
- Zone Name: ${zoneName}
- Capacity: ${capacity} total spaces
- Current Occupancy: ${vehicleCount} vehicles parked (${occupancyRate.toFixed(1)}% occupied)
- Available Spaces: ${availableSpaces} spaces
- Current Time: ${timeOfDay}

Provide a structured JSON advice response. Analyze the congestion level (High/Moderate/Low), estimate average parking duration, suggest dynamic pricing adjustments, recommend traffic re-routing policies or transit incentives, and specify enforcement actions or privacy measures.`;

      const response = await generateContentWithRetry({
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
      }, 2, 800);

      const responseText = response.text || "{}";
      const result = JSON.parse(responseText);
      res.json(result);
    } catch (error: any) {
      console.error("Gemini advisor failed completely. Serving high-fidelity local fallback. Error:", error);
      // Return high-quality localized fallback so presentation continues seamlessly
      const fallbackAdvice = getLocalAdvisorFallback(zoneName, vehicleCount, capacity, occupancyRate, availableSpaces, timeOfDay);
      res.json(fallbackAdvice);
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
