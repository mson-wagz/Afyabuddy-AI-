# AfyaBuddy 🩺

**AI-Powered Emergency First-Aid Assistant & Rapid Care Router**

AfyaBuddy bridges the critical gap between medical emergencies and professional clinical care. Built for low-connectivity and resource-constrained environments, it delivers instant, step-by-step first-aid triage, visual situation assessment, nearby clinic routing, and automated emergency contact alerts across both smartphones and basic feature phones via **USSD and SMS**.

---

## Core Capabilities

* **Agentic First-Aid Triage (LangGraph):** Multi-step clinical reasoning workflow that assesses symptom severity, flags red-flag emergencies, and outputs clear, actionable first-aid steps.
* **Omnichannel Access (Web PWA + USSD/SMS):** Works on low-end smartphones with offline caching and via **Africa's Talking** USSD/SMS menus for users without mobile data.
* **Clinic & Hospital Routing:** Locates the nearest open health facilities based on emergency type, distance, and care level.
* **Emergency Contact Escalation:** Dispatches automated SMS alerts with user coordinates and incident summaries to pre-registered emergency contacts.
* **Custom Model Context Protocol (MCP) Servers:** Exposes verified first-aid protocols and regional facility directories as structured tools for the AI triage agent.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, TypeScript, Tailwind CSS |
| **Backend** | NestJS, Node.js, TypeScript |
| **AI & Agents** | LangGraph, Model Context Protocol (MCP) |
| **Telecom & Messaging** | Africa's Talking API (USSD & SMS Webhooks) |
| **Database** | PostgreSQL |

---

## Getting Started

### Prerequisites
* Node.js >= 20.x
* PostgreSQL >= 15.x (or Docker)
* Africa's Talking Sandbox/Live API credentials
* LLM API key (for LangGraph triage engine)

### 1. Clone & Install Dependencies
```bash
git clone [https://github.com/](https://github.com/)<your-username>/afyabuddy.git
cd afyabuddy
npm install