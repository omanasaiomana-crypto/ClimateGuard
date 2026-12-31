# ClimateGuard AI

**Offline-first landslide early-warning decision support for the Karnataka Western Ghats.**

ClimateGuard AI fuses rainfall, soil-moisture and terrain-physics signals with machine learning to estimate landslide risk across critical Ghat corridors, then uses an 18-agent workflow to draft response plans for human approval before any alert or siren command is issued.

> **Prototype notice:** ClimateGuard is a decision-support prototype, not a certified warning service. The bundled dataset uses real place names with simulated climatic and soil readings.

![ClimateGuard Western Ghats](frontend/public/images/hero-mountain.jpg)

## Why ClimateGuard?

Landslide-prone corridors such as Shiradi Ghat, Charmadi Ghat, Agumbe and Kodagu need warning systems that keep working when connectivity, visibility and time are limited. ClimateGuard is built around three principles:

- **Physics + ML:** Factor-of-Safety terrain modelling combined with learned risk signals.
- **Human in the loop:** agents draft plans and alerts; an authorised approver decides before dispatch.
- **Offline-ready operations:** local data, sensor simulation, LoRa workflows and signed device commands for constrained environments.

## Features

- Real-time risk dashboard with maps, digital-twin views and live sensor feeds
- 18-agent incident-response DAG for planning, verification, routing and dispatch
- Human approval gate before alerts, CAP messages or siren commands
- Tamper-evident SHA-256 audit chain
- Field reports with quarantine and review workflows
- LoRa node/server simulation and signed command handling
- Multilingual alert and voice workflows through optional Sarvam integration
- FastAPI backend with WebSocket live updates and MQTT bridge support
- React, TypeScript, Tailwind CSS, Leaflet and Three.js frontend

## Architecture

```text
Sensors / simulators / field reports
                |
                v
FastAPI backend + SQLite + physics & ML risk engine
                |
                v
18-agent response workflow -> human approval gate
                |
                v
Alerts / CAP XML / signed LoRa commands / audit chain
                |
                v
React mission-control dashboard
```

## Repository structure

```text
ClimateGuard/
|-- backend/    FastAPI API, agents, risk engine, simulators and tests
|-- frontend/   React + TypeScript mission-control dashboard
`-- README.md
```

## Quick start

### Backend

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

API documentation will be available at `http://localhost:8000/docs`.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

The dashboard will be available at the Vite URL shown in the terminal, typically `http://localhost:5173`.

## Tests

```bash
cd backend
pytest
```

## Configuration

Copy `backend/.env.example` to `backend/.env` and set local values. Optional integrations include Anthropic for LLM narratives and Sarvam for Indian-language translation, chat and voice alerts. The system falls back to deterministic templates when optional LLM keys are not configured.

Never commit a real `.env` file or API keys.

## Safety and data honesty

- Bundled readings are simulated sample data, not live certified measurements.
- Agent-generated plans require explicit human approval before dispatch.
- Device commands are signed; audit events are hash-chained.
- Field reports pass through quarantine and review before operational use.

## Built by

**Omana Sai** — student builder at NIE Institute of Technology, Mysore, focused on offline, private and constraint-first AI systems.

- GitHub: [@omanasaiomana-crypto](https://github.com/omanasaiomana-crypto)
- LinkedIn: [Omana Sai](https://www.linkedin.com/in/omana-sai-838411378)

## Status

Hackathon prototype under active development. Contributions, issue reports and research collaboration are welcome through GitHub Issues.
