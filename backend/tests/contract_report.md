# ClimateGuard AI — API Contract Verification Report

| Endpoint | Method | Contract Status | Notes |
|---|---|---|---|
| `/api/health` | GET | **PASS** |  |
| `/api/meta` | GET | **PASS** |  |
| `/api/locations` | GET | **PASS** |  |
| `/api/locations/{id}` | GET | **PASS** |  |
| `/api/locations/{id}/observations` | GET | **PASS** |  |
| `/api/locations/{id}/features` | GET | **PASS** |  |
| `/api/locations/{id}/timeline` | GET | **PASS** |  |
| `/api/risk/overview` | GET | **PASS** |  |
| `/api/risk/timeline` | GET | **PASS** |  |
| `/api/risk/simulate` | POST | **PASS** |  |
| `/api/sensors/nodes` | GET | **PASS** |  |
| `/api/sensors/{node_id}/readings` | GET | **PASS** |  |
| `/api/sensors/ingest` | POST | **PASS** |  |
| `/api/sensors/{node_id}/commands` | GET | **PASS** |  |
| `/api/incidents` | POST | **PASS** |  |
| `/api/incidents` | GET | **PASS** |  |
| `/api/incidents/{id}` | GET | **PASS** |  |
| `/api/incidents/{id}/events` | POST | **PASS** |  |
| `/api/incidents/{id}/plans` | GET | **PASS** |  |
| `/api/plans/pending` | GET | **PASS** |  |
| `/api/plans/{id}` | GET | **PASS** |  |
| `/api/alerts` | GET | **PASS** |  |
| `/api/alerts/{id}` | PATCH | **PASS** |  |
| `/api/alerts/{id}/cap` | GET | **PASS** |  |
| `/api/plans/{id}/decision` | POST | **PASS** |  |
| `/api/plans/{id}/restore` | POST | **PASS** |  |
| `/api/sensors/ack` | POST | **PASS** |  |
| `/api/field-reports` | POST | **PASS** |  |
| `/api/field-reports` | GET | **PASS** |  |
| `/api/field-reports/{id}/verify` | POST | **PASS** |  |
| `/api/field-reports/{id}/photo` | GET | **PASS** |  |
| `/api/audit` | GET | **PASS** |  |
| `/api/audit/verify` | GET | **PASS** |  |
| `/api/ask` | POST | **PASS** |  |
| `/api/insights/summary` | GET | **PASS** |  |
| `/api/insights/monthly` | GET | **PASS** |  |
| `/api/insights/sites` | GET | **PASS** |  |
| `/api/insights/rain-class` | GET | **PASS** |  |
| `/api/insights/threshold-grid` | GET | **PASS** |  |
| `/api/insights/windows` | GET | **PASS** |  |
| `/api/insights/model` | GET | **PASS** |  |
| `/ws/live` | WS | **PASS** |  |

**Total Tested Endpoints:** 42 | **All Passed:** True