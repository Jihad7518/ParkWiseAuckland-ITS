// ParkWise Auckland - Intelligent Transportation Systems Mockup Data
// Course Project: MSE806: University Submission

export interface ParkingZone {
  name: string;
  capacity: number;
  baseOccupancy: number; // baseline percentage
  multiplier: number;
  location: string;
  description: string;
  cctvImageUrl: string;
}

export const AUCKLAND_ZONES: ParkingZone[] = [
  {
    name: "Britomart Transport Hub",
    capacity: 80,
    baseOccupancy: 0.92,
    multiplier: 1.15,
    location: "Lower Albert Street, Auckland CBD",
    description: "Critical multimodal transit station linking trains, buses, and ferries. Features high commuter turnover and rapid peak spikes.",
    cctvImageUrl: "https://images.unsplash.com/photo-1549490349-8643362247b5?auto=format&fit=crop&w=800&q=80"
  },
  {
    name: "Queen Street Zone",
    capacity: 120,
    baseOccupancy: 0.76,
    multiplier: 1.0,
    location: "Queen St / Shortland St, Auckland CBD",
    description: "Core retail and commercial spine. Subject to commercial vehicle double-parking and moderate pedestrian-obstructed views.",
    cctvImageUrl: "https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=800&q=80"
  },
  {
    name: "Wynyard Quarter",
    capacity: 150,
    baseOccupancy: 0.45,
    multiplier: 0.8,
    location: "Halsey Street, Auckland Waterfront",
    description: "Modern waterfront commercial, leisure, and residential hub. Features wider bays, modern off-street garages, and optimal flow.",
    cctvImageUrl: "https://images.unsplash.com/photo-1506521788723-8681148af7bf?auto=format&fit=crop&w=800&q=80"
  },
  {
    name: "Karangahape Road (K-Road)",
    capacity: 70,
    baseOccupancy: 0.84,
    multiplier: 1.05,
    location: "K-Road / Pitt Street, Auckland City",
    description: "Vibrant dining, nightlife, and cultural corridor. Narrow streets, high evening-peak parking pressure, and tight roadside cells.",
    cctvImageUrl: "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?auto=format&fit=crop&w=800&q=80"
  },
  {
    name: "Auckland Viaduct",
    capacity: 100,
    baseOccupancy: 0.62,
    multiplier: 0.95,
    location: "Customs Street West, Auckland CBD",
    description: "Popular entertainment precinct. Subject to high weekend recreational peaks and evening dining congestion surges.",
    cctvImageUrl: "https://images.unsplash.com/photo-1590674899484-d5640e854abe?auto=format&fit=crop&w=800&q=80"
  }
];

// Generates 24-hour historical logs for the charts
export function generate24HourTrend(zone: ParkingZone) {
  const data = [];
  const now = new Date();
  
  for (let i = 23; i >= 0; i--) {
    const time = new Date(now.getTime() - i * 60 * 60 * 1000);
    const hour = time.getHours();
    
    // Auckland commute peaks: morning (8-10 AM) and evening (4-6 PM)
    let peakFactor = 0.4;
    if (hour >= 8 && hour <= 10) peakFactor = 0.85;
    else if (hour >= 16 && hour <= 18) peakFactor = 0.90;
    else if (hour >= 11 && hour <= 15) peakFactor = 0.72;
    else if (hour >= 22 || hour <= 5) peakFactor = 0.15;
    else peakFactor = 0.50;

    // Apply zone multiplier and clip
    const occupancyRate = Math.min(Math.max(peakFactor * zone.multiplier * 100 + (Math.random() * 8 - 4), 5), 98);
    const occupied = Math.round((occupancyRate / 100) * zone.capacity);
    const available = zone.capacity - occupied;

    data.push({
      time: time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      occupancy: parseFloat(occupancyRate.toFixed(1)),
      occupied: occupied,
      available: available,
    });
  }
  return data;
}

// Generate future forecasts for next 4 hours
export function generateFutureForecast(zone: ParkingZone) {
  const predictions = [];
  const now = new Date();

  for (let i = 1; i <= 4; i++) {
    const futureTime = new Date(now.getTime() + i * 60 * 60 * 1000);
    const hour = futureTime.getHours();

    let peakFactor = 0.4;
    if (hour >= 8 && hour <= 10) peakFactor = 0.85;
    else if (hour >= 16 && hour <= 18) peakFactor = 0.90;
    else if (hour >= 11 && hour <= 15) peakFactor = 0.72;
    else if (hour >= 22 || hour <= 5) peakFactor = 0.15;
    else peakFactor = 0.50;

    const occupancyRate = Math.min(Math.max(peakFactor * zone.multiplier * 100 + (Math.random() * 6 - 3), 5), 98);
    const occupied = Math.round((occupancyRate / 100) * zone.capacity);
    const available = zone.capacity - occupied;

    predictions.push({
      hourLabel: futureTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      predictedOccupancy: parseFloat(occupancyRate.toFixed(1)),
      predictedAvailable: available,
      predictedOccupied: occupied,
    });
  }
  return predictions;
}

// Simulated CCTV visual detection frames
// Bounding boxes coordinates normalized [ymin, xmin, ymax, xmax] from 0 to 100
export interface SimulatedVehicle {
  type: "car" | "motorcycle" | "bus" | "truck";
  box: [number, number, number, number];
  confidence: number;
}

export const SIMULATED_VEHICLES_BY_ZONE: Record<string, SimulatedVehicle[]> = {
  "Britomart Transport Hub": [
    { type: "car", box: [15, 10, 40, 32], confidence: 0.94 },
    { type: "car", box: [18, 35, 42, 55], confidence: 0.92 },
    { type: "car", box: [20, 60, 44, 82], confidence: 0.89 },
    { type: "bus", box: [45, 5, 80, 48], confidence: 0.96 },
    { type: "truck", box: [50, 52, 85, 95], confidence: 0.91 },
    { type: "car", box: [82, 10, 98, 30], confidence: 0.85 }
  ],
  "Queen Street Zone": [
    { type: "car", box: [10, 15, 30, 35], confidence: 0.91 },
    { type: "car", box: [12, 40, 32, 60], confidence: 0.88 },
    { type: "truck", box: [35, 5, 75, 45], confidence: 0.95 },
    { type: "car", box: [40, 50, 65, 80], confidence: 0.93 },
    { type: "motorcycle", box: [75, 20, 92, 35], confidence: 0.82 },
    { type: "car", box: [72, 48, 95, 75], confidence: 0.87 }
  ],
  "Wynyard Quarter": [
    { type: "car", box: [22, 12, 48, 38], confidence: 0.93 },
    { type: "car", box: [25, 50, 52, 78], confidence: 0.90 },
    { type: "motorcycle", box: [55, 10, 72, 24], confidence: 0.86 },
    { type: "car", box: [60, 40, 88, 70], confidence: 0.94 }
  ],
  "Karangahape Road (K-Road)": [
    { type: "car", box: [12, 5, 32, 28], confidence: 0.91 },
    { type: "car", box: [15, 32, 38, 56], confidence: 0.93 },
    { type: "car", box: [18, 60, 42, 85], confidence: 0.89 },
    { type: "bus", box: [42, 10, 75, 55], confidence: 0.97 },
    { type: "car", box: [78, 12, 98, 38], confidence: 0.84 },
    { type: "car", box: [80, 45, 99, 72], confidence: 0.88 },
    { type: "motorcycle", box: [82, 80, 96, 92], confidence: 0.81 }
  ],
  "Auckland Viaduct": [
    { type: "car", box: [15, 15, 38, 40], confidence: 0.92 },
    { type: "car", box: [18, 45, 42, 70], confidence: 0.95 },
    { type: "car", box: [45, 10, 72, 38], confidence: 0.88 },
    { type: "truck", box: [48, 45, 82, 85], confidence: 0.94 },
    { type: "car", box: [75, 20, 95, 52], confidence: 0.91 }
  ]
};

// Preset images for instant testing on the browser custom detector
export const IMAGE_PRESETS = [
  {
    name: "Albert Street Surface Lot",
    url: "https://images.unsplash.com/photo-1506521788723-8681148af7bf?auto=format&fit=crop&w=800&q=80",
    simulatedDetections: [
      { type: "car", box: [15, 12, 38, 32], confidence: 0.95 },
      { type: "car", box: [18, 38, 42, 58], confidence: 0.92 },
      { type: "car", box: [20, 64, 44, 84], confidence: 0.89 },
      { type: "truck", box: [48, 8, 78, 45], confidence: 0.94 },
      { type: "car", box: [52, 50, 78, 72], confidence: 0.91 },
      { type: "car", box: [55, 75, 81, 95], confidence: 0.88 },
      { type: "motorcycle", box: [82, 20, 96, 34], confidence: 0.83 },
      { type: "car", box: [80, 44, 98, 68], confidence: 0.87 }
    ]
  },
  {
    name: "Auckland High Street On-Street Bay",
    url: "https://images.unsplash.com/photo-1543465077-db45d34b88a5?auto=format&fit=crop&w=800&q=80",
    simulatedDetections: [
      { type: "car", box: [20, 10, 55, 40], confidence: 0.96 },
      { type: "car", box: [25, 45, 60, 75], confidence: 0.91 },
      { type: "motorcycle", box: [65, 15, 85, 30], confidence: 0.85 },
      { type: "car", box: [62, 42, 92, 70], confidence: 0.89 }
    ]
  },
  {
    name: "Wynyard Garage Level 2",
    url: "https://images.unsplash.com/photo-1573348722427-f1d6819fdf98?auto=format&fit=crop&w=800&q=80",
    simulatedDetections: [
      { type: "car", box: [30, 5, 65, 30], confidence: 0.94 },
      { type: "car", box: [32, 35, 68, 62], confidence: 0.96 },
      { type: "car", box: [35, 68, 72, 95], confidence: 0.91 },
      { type: "car", box: [75, 15, 98, 45], confidence: 0.88 },
      { type: "car", box: [78, 55, 99, 85], confidence: 0.90 }
    ]
  }
];
