import { createBrowserRouter } from "react-router-dom";
import { AppLayout } from "@/components/layout";
import Landing from "@/pages/Landing";
import MissionControl from "@/pages/MissionControl";
import DigitalTwin from "@/pages/DigitalTwin";
import LocationDetail from "@/pages/LocationDetail";
import SimulationLab from "@/pages/SimulationLab";
import AgentConsole from "@/pages/AgentConsole";
import Approvals from "@/pages/Approvals";
import AlertCenter from "@/pages/AlertCenter";
import SensorNetwork from "@/pages/SensorNetwork";
import FieldReports from "@/pages/FieldReports";
import DataInsights from "@/pages/DataInsights";
import ClimateAction from "@/pages/ClimateAction";
import AuditLog from "@/pages/AuditLog";
import About from "@/pages/About";
import DevUi from "@/pages/DevUi";
import DevContract from "@/pages/DevContract";
import LoRaPortal from "@/pages/LoRaPortal";
import NotFound from "@/pages/NotFound";

export const router = createBrowserRouter([
  {
    path: "/lora-portal",
    element: <LoRaPortal />,
  },
  {
    path: "/",
    element: <AppLayout />,
    children: [
      { index: true, element: <Landing /> },
      { path: "mission", element: <MissionControl /> },
      { path: "digital-twin", element: <DigitalTwin /> },
      { path: "locations/:id", element: <LocationDetail /> },
      { path: "simulation", element: <SimulationLab /> },
      { path: "agents", element: <AgentConsole /> },
      { path: "approvals", element: <Approvals /> },
      { path: "alerts", element: <AlertCenter /> },
      { path: "sensors", element: <SensorNetwork /> },
      { path: "field-reports", element: <FieldReports /> },
      { path: "insights", element: <DataInsights /> },
      { path: "risk-data", element: <DataInsights /> },
      { path: "climate-action", element: <ClimateAction /> },
      { path: "audit", element: <AuditLog /> },
      { path: "about", element: <About /> },
      { path: "dev/ui", element: <DevUi /> },
      { path: "dev/contract", element: <DevContract /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);
