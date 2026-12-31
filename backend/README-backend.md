# ClimateGuard AI — Backend (Karnataka Western Ghats)

> **Decision-support prototype — not a certified warning service.**
> **Data Honesty:** The bundled dataset is **simulated sample data** (real place names across the Karnataka Western Ghats, synthetic climatic and soil readings).

ClimateGuard AI is a decision-support platform for landslide early warning across critical Karnataka Western Ghat corridors (Shiradi Ghat NH75, Charmadi Ghat NH73, Agumbe Ghat, Kodagu). It fuses rainfall, soil moisture, and terrain physics (Factor of Safety) with machine learning, drafts emergency response plans through an 18-agent DAG, and strictly enforces human-in-the-loop approval before issuing alerts or siren commands.

---

## Architecture

```mermaid
flowchart TD
    subgraph DataSources["Data Sources & Sensors"]
        EXCEL["Synthetic Ghat Climate Dataset (Excel)"]
        SIM["Software Node Simulator (simulator/sensor_sim.py)"]
        REP["Field Reporters (Geo-tagged reports + photos)"]
    end

    subgraph BackendCore["FastAPI Backend (localhost:8000)"]
        DB[(SQLite: climateguard.db)]
        ENG["Physics & Risk Engine (FS + Logistic Regression)"]
        DAG["18-Agent Incident Response DAG"]
        GATE["Human Approval Safety Gate (Approver Role)"]
        AUDIT["Tamper-Evident SHA-256 Audit Chain"]
        WS["WebSocket Server (/ws/live)"]
        MQTT_SVC["MQTT Bridge (paho-mqtt 2.x)"]
    end

    subgraph FrontendClients["Frontend & Control Room"]
        UI["React 18 Dashboard (localhost:5176)"]
        OPS["Operators / Incident Commanders"]
        APPROV["District Collector / DDMA Approver"]
    end

    EXCEL -->|Seed| DB
    SIM -->|HTTP / MQTT Ingest| BackendCore
    REP -->|Multipart Ingest + Quarantine| DB
    BackendCore -->|Real-time Events| WS --> UI

    OPS -->|Run Scenarios & Ask Questions| DAG
    DAG -->|Draft Plan & Alerts| DB
    APPROV -->|Explicit Approval Decision| GATE
    GATE -->|Signed Commands & CAP 1.2 XML| SIM
    GATE -->|Append Entry| AUDIT
```

---

## 1. Prerequisites & Setup

### Requirements
- **OS:** Windows 10/11 with PowerShell
- **Python:** 3.11+ / 3.12 64-bit
- **Mode:** 100% Software-in-the-Loop (no external hardware required)

### PowerShell Setup
```powershell
# 1. Navigate to backend workspace
cd backend

# 2. Activate virtual environment
.\.venv\Scripts\Activate.ps1

# 3. Install requirements
pip install -r requirements.txt

# 4. Copy configuration
Copy-Item .env.example .env
```

---

## 2. Configuration (`.env`)

| Variable | Default Value | Description |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./climateguard.db` | SQLite database file location |
| `DATA_FILE` | `data/Karnataka_Ghats_Climate_Model_3.xlsx` | 30-site synthetic dataset |
| `DEMO_AS_OF` | `2024-07-31` | Default demo scenario date |
| `CORS_ORIGINS` | `http://localhost:5173` | Allowed frontend origins |
| `MQTT_ENABLED` | `false` | Enable/disable MQTT broker connectivity |
| `MQTT_HOST` | `localhost` | MQTT broker hostname |
| `MQTT_PORT` | `1883` | MQTT broker port |
| `COMMAND_HMAC_SECRET` | `change-me` | Secret for signing device commands |
| `ANTHROPIC_API_KEY` | *(empty)* | Optional Anthropic key (falls back to deterministic templates) |
| `LLM_MODEL` | *(empty)* | Optional LLM model identifier |

---

## 3. Running the Backend

### Start Server
```powershell
# Using the helper script:
.\scripts\run-backend.ps1

# Or directly:
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
- **Health Check:** `GET http://localhost:8000/api/health`
- **Interactive Swagger Docs:** `http://localhost:8000/docs`
- **ReDoc Documentation:** `http://localhost:8000/redoc`

---

## 4. Resetting the Demo Environment

Run the automated reset script to clean the database, seed all 30 locations and 3,660 observations, train the ML risk pipeline, and clear uploaded photos:
```powershell
.\scripts\reset-demo.ps1
```

---

## 5. Running the Software Sensor Simulator

The included simulator emulates 3 software field sensor nodes (`node-shiradi-01`, `node-charmadi-01`, `node-agumbe-01`):
```powershell
.\.venv\Scripts\python.exe simulator\sensor_sim.py
```
- Ingests telemetry via HTTP or MQTT every 5 seconds.
- Automatically polls for signed siren/alert commands (`ALERT_HIGH`, `ALERT_CRITICAL`, `RESTORE`).
- Verifies cryptographic HMAC-SHA256 signatures before activating virtual sirens.
- Posts acknowledgment back to `/api/sensors/ack`.

---

## 6. Testing & Contract Verification

Run the complete test suite:
```powershell
# Run all tests (all green)
.\.venv\Scripts\python.exe -m pytest -q

# Run API contract verification suite (asserts all Contract §3 endpoints & §4 WS)
.\.venv\Scripts\python.exe -m pytest tests\test_contract.py -v

# Run full End-to-End operational lifecycle test
.\.venv\Scripts\python.exe -m pytest tests\test_e2e.py -v

# Run performance benchmarking script
.\.venv\Scripts\python.exe scripts\benchmark_perf.py
```

### Performance Benchmarks
| Endpoint / Operation | Target | Typical Measured Performance |
|---|---|---|
| `GET /api/locations` | `< 200 ms` | **~118 ms** |
| `GET /api/risk/overview` | `< 300 ms` | **~7 ms** |
| Plan Creation (18-Agent DAG) | `< 5.0 s` | **~0.27 s** |

---

## 7. Optional Docker Deployment

For containerized evaluation:
```bash
docker compose -f docker-compose.backend.yml up --build
```
Includes the FastAPI backend and an optional Mosquitto MQTT broker.

---

## 8. Troubleshooting

1. **PowerShell Script Execution Policy Error:**
   ```powershell
   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
   ```
2. **Port 8000 in use:**
   ```powershell
   Get-Process -Id (Get-NetTCPConnection -LocalPort 8000).OwningProcess | Stop-Process -Force
   ```
3. **MQTT Connection Failed:**
   By default, `MQTT_ENABLED=false` in `.env`. The backend falls back smoothly to HTTP ingestion without errors.
4. **LLM Disabled:**
   When `ANTHROPIC_API_KEY` is not set, all agents use deterministic templates and calculations with zero external network dependencies.
