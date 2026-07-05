# ParkWise Auckland: AI-Powered Smart Parking Analytics System
### Academic Prototype Submission — MSE806: Intelligent Transportation Systems (Master of Software Engineering)

---

## 1. Project Conceptualization & ITS Alignment

### How this Project Fits Intelligent Transportation Systems (ITS)
Modern urban centers, particularly the Auckland CBD, suffer from severe traffic congestion. Urban planning studies indicate that **up to 30% of downtown congestion is directly caused by motorists looping corridors in search of a parking space**. This "parking search" traffic increases travel times, fuel consumption, CO₂ emissions, and driver frustration.

**ParkWise Auckland** resolves this challenge through an **Advanced Traffic Management Systems (ATMS)** paradigm, serving as a core ITS sensory and decision-making system. 
1. **Sensory Node Layer (Computer Vision):** Instead of installing expensive, maintenance-heavy inductive loop sensors in individual asphalt parking cells (which require road closures), ParkWise utilizes existing municipal CCTV security networks. Bounding boxes are processed on live frames via the **YOLOv8** deep-learning convolutional neural network to count parked vehicles and calculate real-time occupancy.
2. **Predictive Analytics Layer:** Real-time metrics are logged and fed into a **Scikit-Learn Predictive Model** to estimate short-term parking demand over a rolling 4-hour horizon. This forecast equips transit centers with early warnings of upcoming localized congestion peaks.
3. **Automated Decision-Support System (DSS):** By translating raw occupancy data into automated municipal policies (such as **Dynamic Pricing**, real-time **Variable Message Sign (VMS)** routing advisories, **AT Hop Card transit subsidies**, and prioritized parking-enforcement dispatches), ParkWise directly curbs the parking search loop, stabilizing corridor throughput and promoting public transport elasticity.

---

## 2. Directory Structure & Major File Directory

Below is the directory mapping for the local deployment workspace:

```text
/ParkWise-Auckland/
│
├── app.py                      # Flask Application Server (Inference loop, Predictive engine, DSS Routing)
├── requirements.txt            # Python Dependencies Manifest (YOLOv8, Flask, OpenCV, Scikit-Learn)
├── README.md                   # Academic Documentation & Submission Guide (This file)
│
├── static/
│   ├── css/
│   │   └── style.css           # Custom Dashboard Stylesheet (Auckland Transport theme design system)
│   ├── uploads/                # Temporary directory for uploaded customer photos/videos
│   └── output/                 # Destination for annotated YOLOv8 output visuals (bounding boxes, blurred ROIs)
│
├── templates/
│   └── dashboard.html          # Full-Page Smart Dashboard Template (Interactive tabs, Chart.js integrations)
│
└── data/
    └── parking_occupancy_logs.csv # Database simulating 7 days of rolling Auckland smart parking logs
```

### What Each Major File Does:
*   **`app.py`**: The central application controller. Orchestrates the computer vision YOLOv8 inference pipeline, handles base64 streaming files, trains a Linear Regression algorithm to calculate future coefficients, runs the rule-based DSS logic, and hosts the routing endpoints.
*   **`templates/dashboard.html`**: The frontend viewport. Developed using clean semantic HTML5, stylized with CSS, and integrated with Chart.js to draw real-time interactive line/area graphs of occupancy trends.
*   **`static/css/style.css`**: Establishes the professional look and feel. Implements high-contrast indicators, dynamic state panels, grid structures, and responsive styles using Auckland Transport's official brand navy and teal.
*   **`data/parking_occupancy_logs.csv`**: A historical occupancy log file of Auckland CBD zones (Britomart, Wynyard Quarter, Queen Street). This data serves as the historical corpus required to train the Scikit-Learn forecasting models on localized hourly and weekend parking waves.

---

## 3. Step-by-Step Local Deployment Guide (Windows / macOS)

Follow these steps to deploy and present the prototype locally on your laptop:

### Prerequisites:
Make sure you have **Python 3.9 to 3.11** installed on your Windows machine. (Python 3.12 is supported but 3.9–3.11 is recommended for smooth Ultralytics/OpenCV installation).

### Step 1: Clone or Extract the Project
Extract the exported project ZIP file to a workspace folder, e.g., `C:\AcademicProjects\ParkWise-Auckland`.

### Step 2: Open Terminal / Command Prompt
Open your terminal (PowerShell or Command Prompt as Administrator on Windows) and navigate to the project directory:
```bash
cd C:\AcademicProjects\ParkWise-Auckland
```

### Step 3: Create and Activate a Virtual Environment (Highly Recommended)
```bash
# Create environment
python -m venv venv

# Activate on Windows
venv\Scripts\activate

# Activate on macOS/Linux
source venv/bin/activate
```

### Step 4: Install Dependencies
Run the pip installer to download and build all mandatory computer vision and data science libraries:
```bash
pip install -r requirements.txt
```

### Step 5: Launch the Server
Start the local Flask app server:
```bash
python app.py
```
*Note: Upon initial startup, the Flask server will detect that `yolov8s.pt` (YOLOv8 Small) weights are missing and will automatically download them from the official Ultralytics GitHub assets page (~21MB). This ensures the neural network model is fully loaded and ready.*

### Step 6: Access the Dashboard
Open your preferred web browser and go to:
**[http://127.0.0.1:5000](http://127.0.0.1:5000)**

---

## 4. Academic Evaluation: Security and Privacy Engineering

A critical criteria for any modern Intelligent Transportation System is **Security & Privacy by Design**, specifically compliance with the **New Zealand Privacy Act 2020** and **GDPR**. Cameras recording public roads inevitably capture highly sensitive personal identifiable information (PII), such as pedestrian faces and vehicle license plates. 

To address this, ParkWise Auckland implements several strict privacy-preserving architectural patterns:
1.  **AI-Powered Vision Anonymization (Active Blurring):** Inside our computer vision pipeline (`app.py`), the moment a vehicle bounding box is extracted with high confidence, a localized **Gaussian Blur** filter is applied over the inner region of the bounding box. This permanently anonymizes license plates and driver identities before the visual frame is sent to storage or displayed on public terminals.
2.  **Edge-Computing Architecture:** To prevent the risks associated with transmitting high-definition, raw, unencrypted video feeds to a centralized city cloud server, the system is designed to perform model parsing locally on the **Edge Node** (e.g., CCTV pole processors). Raw video streams are parsed immediately at the camera edge, and only anonymized meta-scalars (e.g., `vehicle_count: 52`) are transmitted over wireless mesh network channels.
3.  **Encrypted Metadata Ephemerality:** All visual assets are stored on encrypted partitions and automatically purged after 15 minutes of session processing, preventing third-party surveillance abuses.

---

## 5. Recommended Report Screenshots (Academic Figures)

To secure top marks in your MSE806 report, include the following screenshots of your working prototype:

1.  **Figure 1: Main Auckland Transport Smart Parking Dashboard**
    *   *Capture:* The complete landing dashboard displaying Auckland CBD zones (Britomart, Wynyard Quarter, Queen Street) selected.
    *   *Report Discussion:* Discuss the professional UX, layout grids, high-contrast KPI cards showing vehicle count and occupancy ratios, and how this data provides immediate urban visibility.
2.  **Figure 2: Real-Time Bounding Box & Privacy Anonymization**
    *   *Capture:* The *Computer Vision Feed* panel after uploading an image. Show the green vehicle rectangles and the active license plate blurring regions.
    *   *Report Discussion:* Focus on security compliance. Explain how the Gaussian Blur algorithm satisfies the New Zealand Privacy Act 2020.
3.  **Figure 3: Scikit-Learn Regression Forecasting Engine**
    *   *Capture:* The predictive forecast table displaying the 4-hour forecast horizon side-by-side with the 12-hour occupancy trend chart.
    *   *Report Discussion:* Highlight the integration of machine learning for short-term prediction. Explain how temporal feature engineering (sine/cosine hour waves, weekend flags) enables the system to capture Auckland's morning/evening traffic waves.
4.  **Figure 4: Dynamic ITS Decision Support Cards**
    *   *Capture:* The *ITS Policy Advice Center* panel showing the dynamic adjustment recommendations (e.g., dynamic pricing surcharges, VMS display logs, AT Hop Card subsidies) as you toggle between high-occupancy and low-occupancy zones.
    *   *Report Discussion:* Explain how this system implements dynamic demand management, encouraging motorists to shift to alternative transit routes when zones reach critical thresholds.

---

## 6. System Limitations & Future Extensions

For a Master's level submission, critical self-evaluation is essential. You can discuss these limitations and future extensions in your assignment report's "Future Work" chapter:

### Current Limitations:
1.  **Perspective Distortion and Occlusion:** Cameras positioned at low angles suffer from occlusion, where a parked bus blocks multiple compact cars behind it. Furthermore, vehicles further away from the lens appear smaller, lowering YOLO detection confidence scores.
2.  **Weather and Illumination Degradation:** Convolutional feature extraction is sensitive to environmental degradation. Heavy Auckland rain, morning fog, or night shifts alter lighting profiles, which can lead to false negatives in detection rates.

### Future Roadmap Extensions:
1.  **3D Homography and Spatial Calibration:** Calibrating camera lenses with a 2D-to-3D projection matrix (homography transformation) allows the system to map vehicles onto actual GPS coordinates on an Auckland CBD grid map, resolving perspective scaling issues.
2.  **V2X Communication Integration:** Integrate with vehicle-to-everything (V2X) communication. Autonomous or connected cars can query the ParkWise API via 5G network slices or DSRC channels to reserve free parking spaces in real-time before arrival.
3.  **NVIDIA Jetson Edge Deployment:** Transition from Python Flask-based server loops to high-performance C++ edge runtimes on NVIDIA Jetson nano computers, enabling continuous 30 FPS processing on ultra-low-power consumption metrics.
