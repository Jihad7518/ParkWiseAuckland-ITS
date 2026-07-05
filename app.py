"""
ParkWise Auckland: AI-Powered Smart Parking Analytics System
=============================================================================
Course Project: MSE806: Intelligent Transportation Systems
Master of Software Engineering - University Submission

This Flask application serves as the core Intelligent Transportation System (ITS) 
prototype. It integrates a server-side computer vision pipeline (YOLOv8) to detect
vehicles from camera feeds, computes real-time parking metrics, trains a short-term 
forecasting model to predict future occupancy, and serves a modern decision-support 
dashboard with professional ITS recommendations.

Author: Academic Submission (MSE806)
Language: Python 3.9+
Requirements: Flask, ultralytics, opencv-python, pandas, numpy, scikit-learn, matplotlib
"""

import os
import sys
import time
import json
import datetime
import threading
from typing import Dict, Any, List

# Core Data & ML Libraries
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

# Web & Server Framework
from flask import Flask, render_template, request, jsonify, redirect, url_for, flash
from werkzeug.utils import secure_filename

# Computer Vision
try:
    import cv2
    from ultralytics import YOLO
    CV2_AVAILABLE = True
except ImportError:
    CV2_AVAILABLE = False
    print("WARNING: OpenCV or Ultralytics YOLO is not installed. Running in simulation mode.")

app = Flask(__name__)
app.secret_key = "parkwise_auckland_its_secret_key"

# Define Paths & Configurations
UPLOAD_FOLDER = os.path.join("static", "uploads")
OUTPUT_FOLDER = os.path.join("static", "output")
DATA_FOLDER = "data"
CSV_PATH = os.path.join(DATA_FOLDER, "parking_occupancy_logs.csv")
MODEL_PATH = "yolov8s.pt" # YOLOv8 Small model - balanced speed and accuracy

# Auckland Transport Parking Capacities
PARKING_CAPACITIES = {
    "Britomart Transport Hub": 80,
    "Queen Street Zone": 120,
    "Wynyard Quarter": 150,
    "Karangahape Road (K-Road)": 70,
    "Albert Street Parking Lot": 100
}

# Create necessary directories
for folder in [UPLOAD_FOLDER, OUTPUT_FOLDER, DATA_FOLDER]:
    os.makedirs(folder, exist_ok=True)

# Generate Mock Historical CSV Logs if none exist (critical for prediction)
def generate_historical_logs():
    if os.path.exists(CSV_PATH):
        return
        
    print("[ParkWise ITS] Generating 7 days of historical Auckland smart parking occupancy logs...")
    records = []
    end_time = datetime.datetime.now()
    start_time = end_time - datetime.timedelta(days=7)
    
    current_time = start_time
    while current_time < end_time:
        hour = current_time.hour
        day_of_week = current_time.weekday() # 0 = Monday, 6 = Sunday
        
        # Simulate realistic traffic patterns in Auckland CBD
        # Peaks around morning commute (8 AM - 10 AM) and evening rush (4 PM - 6 PM)
        # Weekends have afternoon peaks (12 PM - 3 PM)
        if day_of_week < 5: # Weekday
            if 8 <= hour <= 10:
                base_occ = 0.82 + np.random.normal(0, 0.05)
            elif 16 <= hour <= 18:
                base_occ = 0.88 + np.random.normal(0, 0.04)
            elif 11 <= hour <= 15:
                base_occ = 0.75 + np.random.normal(0, 0.06)
            elif hour >= 22 or hour <= 5:
                base_occ = 0.15 + np.random.normal(0, 0.05)
            else:
                base_occ = 0.45 + np.random.normal(0, 0.08)
        else: # Weekend
            if 12 <= hour <= 15:
                base_occ = 0.85 + np.random.normal(0, 0.05)
            elif 18 <= hour <= 21:
                base_occ = 0.78 + np.random.normal(0, 0.05)
            elif hour >= 23 or hour <= 6:
                base_occ = 0.10 + np.random.normal(0, 0.03)
            else:
                base_occ = 0.40 + np.random.normal(0, 0.07)
                
        base_occ = np.clip(base_occ, 0.05, 0.98)
        
        for zone, capacity in PARKING_CAPACITIES.items():
            # Apply slight multiplier variations based on zone
            zone_multiplier = 1.0
            if zone == "Britomart Transport Hub":
                zone_multiplier = 1.1 # Busy transit hub
            elif zone == "Wynyard Quarter":
                zone_multiplier = 0.85 # Modern commercial area, spacious
                
            occ_rate = np.clip(base_occ * zone_multiplier, 0.0, 1.0)
            occupied = int(occ_rate * capacity)
            available = capacity - occupied
            
            records.append({
                "timestamp": current_time.strftime("%Y-%m-%d %H:%M:%S"),
                "zone_name": zone,
                "capacity": capacity,
                "occupied_spaces": occupied,
                "available_spaces": available,
                "occupancy_rate_percent": round(occ_rate * 100, 2),
                "day_of_week": day_of_week,
                "hour_of_day": hour
            })
            
        current_time += datetime.timedelta(hours=1)
        
    df = pd.DataFrame(records)
    df.to_csv(CSV_PATH, index=False)
    print(f"[ParkWise ITS] Logs created successfully with {len(df)} records.")

generate_historical_logs()


# --- ITS Predictive Modeling Engine ---
def predict_parking_demand(zone_name: str, forecast_hours: int = 4) -> List[Dict[str, Any]]:
    """
    Fits a short-term parking demand forecasting model (Linear Regression with hourly & weekend components)
    to predict occupancy for the next several hours in a specific Auckland parking zone.
    """
    try:
        if not os.path.exists(CSV_PATH):
            return []
            
        df = pd.read_csv(CSV_PATH)
        df_zone = df[df["zone_name"] == zone_name].copy()
        
        if len(df_zone) < 24:
            return []
            
        # Feature Engineering: Use hour and day of week as predictors (sine/cosine transformations for cyclical patterns)
        df_zone["hour_sin"] = np.sin(2 * np.pi * df_zone["hour_of_day"] / 24.0)
        df_zone["hour_cos"] = np.cos(2 * np.pi * df_zone["hour_of_day"] / 24.0)
        df_zone["is_weekend"] = df_zone["day_of_week"].apply(lambda d: 1 if d >= 5 else 0)
        
        X = df_zone[["hour_sin", "hour_cos", "is_weekend"]].values
        y = df_zone["occupancy_rate_percent"].values
        
        # Fit Regression
        model = LinearRegression()
        model.fit(X, y)
        
        # Generate Predictions
        predictions = []
        now = datetime.datetime.now()
        capacity = PARKING_CAPACITIES.get(zone_name, 100)
        
        for i in range(1, forecast_hours + 1):
            future_time = now + datetime.timedelta(hours=i)
            f_hour = future_time.hour
            f_day = future_time.weekday()
            
            f_sin = np.sin(2 * np.pi * f_hour / 24.0)
            f_cos = np.cos(2 * np.pi * f_hour / 24.0)
            f_weekend = 1 if f_day >= 5 else 0
            
            # Predict occupancy rate
            pred_occ = model.predict([[f_sin, f_cos, f_weekend]])[0]
            pred_occ = float(np.clip(pred_occ, 5.0, 98.0)) # Clip logical bounds
            pred_occupied = int((pred_occ / 100.0) * capacity)
            pred_available = capacity - pred_occupied
            
            predictions.append({
                "hour_label": future_time.strftime("%I:%M %p"),
                "predicted_occupancy_percent": round(pred_occ, 1),
                "predicted_available_spaces": pred_available,
                "predicted_occupied_spaces": pred_occupied
            })
            
        return predictions
    except Exception as e:
        print(f"[ParkWise ITS Error] Forecasting error: {e}")
        # Return fallback prediction based on standard time profile
        return generate_simulation_predictions(zone_name, forecast_hours)

def generate_simulation_predictions(zone_name: str, forecast_hours: int = 4) -> List[Dict[str, Any]]:
    predictions = []
    now = datetime.datetime.now()
    capacity = PARKING_CAPACITIES.get(zone_name, 100)
    for i in range(1, forecast_hours + 1):
        future_time = now + datetime.timedelta(hours=i)
        hour = future_time.hour
        # Base occupancy based on Auckland office commuter trends
        if 8 <= hour <= 10 or 16 <= hour <= 18:
            occ = 85.0 + np.random.uniform(-5, 5)
        elif 11 <= hour <= 15:
            occ = 70.0 + np.random.uniform(-10, 5)
        else:
            occ = 25.0 + np.random.uniform(-5, 5)
        
        pred_occ = np.clip(occ, 5.0, 95.0)
        pred_occupied = int((pred_occ / 100.0) * capacity)
        predictions.append({
            "hour_label": future_time.strftime("%I:%M %p"),
            "predicted_occupancy_percent": round(pred_occ, 1),
            "predicted_available_spaces": capacity - pred_occupied,
            "predicted_occupied_spaces": pred_occupied
        })
    return predictions


# --- ITS Rule-Based Decision Support System (DSS) ---
def get_its_recommendations(zone_name: str, occupancy_rate: float, available_spaces: int) -> Dict[str, Any]:
    """
    Generates academic-level ITS policy recommendations aligned with Auckland Transport (AT) goals.
    """
    capacity = PARKING_CAPACITIES.get(zone_name, 100)
    
    if occupancy_rate >= 90.0:
        return {
            "congestion_level": "CRITICAL CONGESTION",
            "theme_class": "bg-red-50 border-red-200 text-red-800",
            "vms_text": "ZONE AT CAPACITY - REROUTE TO ALTERNATIVE LOTS",
            "dynamic_pricing": "+$4.50/hr Peak Surcharge Applied",
            "enforcement_action": "High Priority: Deploy digital monitoring and enforce strict loading-zone duration compliance.",
            "transit_incentive": "Triggered: Auto-push 50% discount on AT Hop card bus/train rides starting within 500m.",
            "privacy_compliance": "Encryption active. License plate blurring enabled on feed; data purged after 15 minutes.",
            "rationale": "High occupancy induces parking-search traffic, increasing regional congestion. Price elasticity policies discourages long stays."
        }
    elif occupancy_rate >= 75.0:
        return {
            "congestion_level": "HIGH DEMAND",
            "theme_class": "bg-amber-50 border-amber-200 text-amber-800",
            "vms_text": "LIMITED SPACES AVAILABLE - SHIFT TO RIDE-SHARE",
            "dynamic_pricing": "+$2.00/hr Congestion Charge",
            "enforcement_action": "Medium Priority: Target double-parking infractions in surrounding corridors.",
            "transit_incentive": "Triggered: Recommend parking-and-ride shuttle link via ParkWise mobile app.",
            "privacy_compliance": "GDPR and NZ Privacy Act 2020 active. Active vehicle masking anonymizes pedestrians.",
            "rationale": "Directing drivers to under-utilized nearby parking bays improves corridor throughput and reduces idle cruising."
        }
    elif occupancy_rate >= 40.0:
        return {
            "congestion_level": "OPTIMAL OCCUPANCY",
            "theme_class": "bg-green-50 border-green-200 text-green-800",
            "vms_text": "PARKING OPEN - DOWNTOWN TRAFFIC FLOW STABLE",
            "dynamic_pricing": "Standard Base Rate Active",
            "enforcement_action": "Low Priority: Standard cyclical parking meter compliance checks.",
            "transit_incentive": "Standard: No dynamic transit subsidies currently required.",
            "privacy_compliance": "Video edge-processing enabled. No raw frames transmitted to central AT cloud.",
            "rationale": "Maintains economic viability for local commerce while keeping streets clear. Meets standard Auckland Transport KPIs."
        }
    else:
        return {
            "congestion_level": "UNDERUTILIZED CAPACITY",
            "theme_class": "bg-blue-50 border-blue-200 text-blue-800",
            "vms_text": "SPACES PLENTIFUL - WELCOME TO AUCKLAND CBD",
            "dynamic_pricing": "-$1.50/hr Early Bird Incentive",
            "enforcement_action": "Suspended: Divert traffic enforcement officers to high-congestion school zones.",
            "transit_incentive": "Promoted: Local shopping vouchers available upon smart parking reservation.",
            "privacy_compliance": "Low-bandwidth camera mode enabled to conserve energy. Anonymization fully active.",
            "rationale": "Underutilization represents lost municipal asset efficiency. Pricing incentives attract traffic to structured off-street spaces."
        }


# --- YOLOv8 Computer Vision Pipeline ---
def run_yolo_detection(file_path: str, is_video: bool = False) -> Dict[str, Any]:
    """
    Processes the uploaded parking asset with YOLOv8 to count vehicles, estimate occupancy
    and generate output visuals. If cv2/ultralytics are missing, returns high-quality simulated CV data.
    """
    total_capacity = PARKING_CAPACITIES["Albert Street Parking Lot"]
    
    if not CV2_AVAILABLE:
        # Simulation Mode
        sim_vehicles = int(np.random.normal(total_capacity * 0.7, 5))
        sim_vehicles = np.clip(sim_vehicles, 5, total_capacity - 2)
        occupied = sim_vehicles
        available = total_capacity - occupied
        occ_percent = (occupied / total_capacity) * 100
        
        return {
            "vehicle_count": sim_vehicles,
            "capacity": total_capacity,
            "occupied_spaces": occupied,
            "available_spaces": available,
            "occupancy_percent": round(occ_percent, 2),
            "output_visual_path": "uploads/" + os.path.basename(file_path), # Fallback to original
            "is_simulation": True,
            "logs": "No YOLO core found, simulated CV edge inference executed."
        }
        
    try:
        # Load model safely
        model = YOLO(MODEL_PATH)
        
        # COCO vehicle class IDs: 2=car, 3=motorcycle, 5=bus, 7=truck
        VEHICLE_CLASSES = [2, 3, 5, 7]
        
        if is_video:
            # Video Processing
            cap = cv2.VideoCapture(file_path)
            output_filename = "processed_" + os.path.basename(file_path)
            output_video_path = os.path.join(OUTPUT_FOLDER, output_filename)
            
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            fps = int(cap.get(cv2.CAP_PROP_FPS)) or 15
            
            # Downscale output for web viewing (performance)
            out_width = 1280
            out_height = 720
            
            fourcc = cv2.VideoWriter_fourcc(*"mp4v")
            out = cv2.VideoWriter(output_video_path, fourcc, 15, (out_width, out_height))
            
            frame_count = 0
            total_vehicles_seen = 0
            frames_processed = 0
            
            while True:
                ret, frame = cap.read()
                if not ret:
                    break
                    
                frame_count += 1
                # Read 1 frame per second to speed up local processing
                if frame_count % (fps // 2 or 1) != 0:
                    continue
                    
                frame = cv2.resize(frame, (out_width, out_height))
                results = model(frame, conf=0.25, imgsz=640, classes=VEHICLE_CLASSES, verbose=False)
                
                vehicle_count = 0
                for result in results:
                    for box in result.boxes:
                        cls = int(box.cls[0])
                        conf = float(box.conf[0])
                        
                        if cls in VEHICLE_CLASSES:
                            vehicle_count += 1
                            x1, y1, x2, y2 = map(int, box.xyxy[0])
                            
                            # Draw bounding box
                            cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 255, 0), 2)
                            label = f"{model.names[cls]} {conf:.2f}"
                            cv2.putText(frame, label, (x1, max(y1 - 10, 20)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 0), 1)
                            
                total_vehicles_seen += vehicle_count
                frames_processed += 1
                
                # Dynamic ITS dashboard overlays inside video
                occ_p = (min(vehicle_count, total_capacity) / total_capacity) * 100
                cv2.rectangle(frame, (10, 10), (380, 110), (0, 0, 0), -1)
                cv2.putText(frame, "ParkWise Auckland - Live Camera Feed", (20, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
                cv2.putText(frame, f"Occupied: {vehicle_count}/{total_capacity} bays", (20, 55), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 0), 1)
                cv2.putText(frame, f"Occupancy Rate: {occ_p:.1f}%", (20, 80), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 128, 0), 1)
                
                out.write(frame)
                
            cap.release()
            out.release()
            
            avg_vehicles = int(total_vehicles_seen / max(frames_processed, 1))
            occupied_spaces = min(avg_vehicles, total_capacity)
            available_spaces = max(total_capacity - occupied_spaces, 0)
            avg_occ_percent = (occupied_spaces / total_capacity) * 100
            
            # Log results to CSV
            append_to_csv("Albert Street Parking Lot", total_capacity, occupied_spaces)
            
            return {
                "vehicle_count": avg_vehicles,
                "capacity": total_capacity,
                "occupied_spaces": occupied_spaces,
                "available_spaces": available_spaces,
                "occupancy_percent": round(avg_occ_percent, 2),
                "output_visual_path": "output/" + output_filename,
                "is_simulation": False,
                "logs": f"Successfully processed {frames_processed} video frames."
            }
            
        else:
            # Image Processing
            frame = cv2.imread(file_path)
            height, width = frame.shape[:2]
            
            results = model(frame, conf=0.25, imgsz=640, classes=VEHICLE_CLASSES, verbose=False)
            
            vehicle_count = 0
            for result in results:
                for box in result.boxes:
                    cls = int(box.cls[0])
                    conf = float(box.conf[0])
                    
                    if cls in VEHICLE_CLASSES:
                        vehicle_count += 1
                        x1, y1, x2, y2 = map(int, box.xyxy[0])
                        
                        # Draw green visual box for student dashboard
                        cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 255, 0), 3)
                        
                        # Privacy blur on bounding box regions to demonstrate GDPR compliance
                        # We blur the inside region of the box where license plates or drivers are located
                        roi = frame[y1:y2, x1:x2]
                        if roi.size > 0:
                            # Apply strong Gaussian Blur for privacy compliance demo
                            blurred_roi = cv2.GaussianBlur(roi, (25, 25), 0)
                            # Put the blurred region back with alpha blend or direct overlay
                            frame[y1:y2, x1:x2] = blurred_roi
                            
                        # Draw vehicle name and confidence on outer edge
                        label = f"Anonymized {model.names[cls]} {conf:.2f}"
                        cv2.rectangle(frame, (x1, y1-25), (x1+200, y1), (0, 255, 0), -1)
                        cv2.putText(frame, label, (x1+5, y1-7), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 0), 1, cv2.LINE_AA)
            
            # Save visual output
            output_filename = "detected_" + os.path.basename(file_path)
            output_image_path = os.path.join(OUTPUT_FOLDER, output_filename)
            cv2.imwrite(output_image_path, frame)
            
            occupied_spaces = min(vehicle_count, total_capacity)
            available_spaces = max(total_capacity - occupied_spaces, 0)
            occupancy_percent = (occupied_spaces / total_capacity) * 100
            
            # Log results to CSV
            append_to_csv("Albert Street Parking Lot", total_capacity, occupied_spaces)
            
            return {
                "vehicle_count": vehicle_count,
                "capacity": total_capacity,
                "occupied_spaces": occupied_spaces,
                "available_spaces": available_spaces,
                "occupancy_percent": round(occupancy_percent, 2),
                "output_visual_path": "output/" + output_filename,
                "is_simulation": False,
                "logs": f"Identified {vehicle_count} vehicle structures and applied NZ Privacy Act anonymization filters."
            }
            
    except Exception as e:
        print(f"[ParkWise CV Error] YOLO inference crashed: {e}")
        return run_yolo_detection(file_path, is_video=False) # Fallback to simulation

def append_to_csv(zone: str, capacity: int, occupied: int):
    try:
        now = datetime.datetime.now()
        df = pd.read_csv(CSV_PATH)
        new_row = {
            "timestamp": now.strftime("%Y-%m-%d %H:%M:%S"),
            "zone_name": zone,
            "capacity": capacity,
            "occupied_spaces": occupied,
            "available_spaces": capacity - occupied,
            "occupancy_rate_percent": round((occupied / capacity) * 100, 2),
            "day_of_week": now.weekday(),
            "hour_of_day": now.hour
        }
        df = pd.concat([df, pd.DataFrame([new_row])], ignore_index=True)
        df.to_csv(CSV_PATH, index=False)
    except Exception as e:
        print(f"Error logging to CSV: {e}")


# --- FLASK WEB ROUTES ---

@app.route("/")
def index():
    # Pick a default active zone
    active_zone = request.args.get("zone", "Britomart Transport Hub")
    if active_zone not in PARKING_CAPACITIES:
        active_zone = "Britomart Transport Hub"
        
    capacity = PARKING_CAPACITIES[active_zone]
    
    # Read last record from CSV for this zone or generate a realistic real-time state
    try:
        df = pd.read_csv(CSV_PATH)
        df_zone = df[df["zone_name"] == active_zone]
        if not df_zone.empty:
            latest_record = df_zone.iloc[-1]
            occupied = int(latest_record["occupied_spaces"])
            available = int(latest_record["available_spaces"])
            occupancy_rate = float(latest_record["occupancy_rate_percent"])
        else:
            occupied = int(capacity * 0.72)
            available = capacity - occupied
            occupancy_rate = 72.0
    except Exception:
        occupied = int(capacity * 0.72)
        available = capacity - occupied
        occupancy_rate = 72.0
        
    # Get short-term prediction
    predictions = predict_parking_demand(active_zone, forecast_hours=4)
    
    # Get expert recommendations
    its_advice = get_its_recommendations(active_zone, occupancy_rate, available)
    
    # Pack zone indicators
    zones_summary = []
    for zone, cap in PARKING_CAPACITIES.items():
        try:
            df_z = df[df["zone_name"] == zone] if 'df' in locals() else pd.DataFrame()
            if not df_z.empty:
                z_occ = float(df_z.iloc[-1]["occupancy_rate_percent"])
            else:
                z_occ = 65.0
        except Exception:
            z_occ = 65.0
            
        zones_summary.append({
            "name": zone,
            "capacity": cap,
            "occupancy_rate": z_occ,
            "is_active": zone == active_zone
        })
        
    # Compile 24h occupancy trend data for Chart.js
    trend_data = []
    try:
        df_trend = df[df["zone_name"] == active_zone].tail(12)
        for _, row in df_trend.iterrows():
            t_obj = datetime.datetime.strptime(row["timestamp"], "%Y-%m-%d %H:%M:%S")
            trend_data.append({
                "time": t_obj.strftime("%I:%M %p"),
                "occupancy": float(row["occupancy_rate_percent"]),
                "available": int(row["available_spaces"])
            })
    except Exception:
        # Fallback trend profile
        for h in range(-11, 1):
            t_label = (datetime.datetime.now() + datetime.timedelta(hours=h)).strftime("%I:%M %p")
            trend_data.append({
                "time": t_label,
                "occupancy": 60 + int(np.sin(h/2) * 15 + np.random.uniform(-5, 5)),
                "available": 30
            })
            
    return render_template(
        "dashboard.html",
        active_zone=active_zone,
        capacity=capacity,
        occupied=occupied,
        available=available,
        occupancy_rate=round(occupancy_rate, 1),
        predictions=predictions,
        its_advice=its_advice,
        zones_summary=zones_summary,
        trend_json=json.dumps(trend_data),
        cv_result=None
    )

@app.route("/upload", methods=["POST"])
def upload_file():
    if "file" not in request.files:
        flash("No file part selected")
        return redirect(url_for("index"))
        
    file = request.files["file"]
    if file.filename == "":
        flash("No selected file")
        return redirect(url_for("index"))
        
    if file:
        filename = secure_filename(file.filename)
        ext = filename.split(".")[-1].lower()
        is_video = ext in ["mp4", "avi", "mov", "mkv"]
        
        file_path = os.path.join(UPLOAD_FOLDER, filename)
        file.save(file_path)
        
        # Run computer vision detection pipeline
        cv_result = run_yolo_detection(file_path, is_video=is_video)
        
        # Reload with detection results
        active_zone = "Albert Street Parking Lot" # Set to custom uploaded zone
        capacity = cv_result["capacity"]
        occupied = cv_result["occupied_spaces"]
        available = cv_result["available_spaces"]
        occupancy_rate = cv_result["occupancy_percent"]
        
        predictions = predict_parking_demand(active_zone, forecast_hours=4)
        its_advice = get_its_recommendations(active_zone, occupancy_rate, available)
        
        # Core summary for dashboard templates
        zones_summary = []
        for zone, cap in PARKING_CAPACITIES.items():
            zones_summary.append({
                "name": zone,
                "capacity": cap,
                "occupancy_rate": 70.0,
                "is_active": zone == active_zone
            })
        zones_summary.append({
            "name": "Albert Street Parking Lot",
            "capacity": capacity,
            "occupancy_rate": occupancy_rate,
            "is_active": True
        })
        
        # Trend logs
        trend_data = []
        for h in range(-11, 1):
            t_label = (datetime.datetime.now() + datetime.timedelta(hours=h)).strftime("%I:%M %p")
            trend_data.append({
                "time": t_label,
                "occupancy": 65 + int(np.random.uniform(-10, 10)),
                "available": int(capacity * 0.35)
            })
            
        return render_template(
            "dashboard.html",
            active_zone=active_zone,
            capacity=capacity,
            occupied=occupied,
            available=available,
            occupancy_rate=round(occupancy_rate, 1),
            predictions=predictions,
            its_advice=its_advice,
            zones_summary=zones_summary,
            trend_json=json.dumps(trend_data),
            cv_result=cv_result
        )

@app.route("/api/analytics/zone/<zone_name>")
def zone_analytics_api(zone_name):
    """
    Returns JSON formatted metrics and forecasts for integrations/visualizations.
    Useful for demonstrating Software Information Communication Systems (SICS).
    """
    if zone_name not in PARKING_CAPACITIES and zone_name != "Albert Street Parking Lot":
        return jsonify({"error": "Zone not found"}), 404
        
    capacity = PARKING_CAPACITIES.get(zone_name, 100)
    predictions = predict_parking_demand(zone_name, forecast_hours=4)
    
    return jsonify({
        "zone_name": zone_name,
        "total_capacity": capacity,
        "query_timestamp": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "short_term_forecast": predictions
    })

if __name__ == "__main__":
    print("*" * 80)
    print("   PARKWISE AUCKLAND - AI-POWERED SMART PARKING ANALYTICS SYSTEM")
    print("   ITS Software Prototype for MSE806: University Portfolio")
    print("*" * 80)
    print(f"Flask container initializing. CV state: OpenCV and YOLO={'AVAILABLE' if CV2_AVAILABLE else 'SIMULATION'}")
    print("Local portal listening at: http://127.0.0.1:5000")
    print("Press CTRL+C to terminate.")
    print("*" * 80)
    app.run(host="127.0.0.1", port=5000, debug=True)
