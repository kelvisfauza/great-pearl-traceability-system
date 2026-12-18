import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2DepartmentRouter from "@/components/v2/V2DepartmentRouter";

export const Route = createFileRoute("/v2/")({
  component: () => (
    <ProtectedRoute><V2DepartmentRouter /></ProtectedRoute>
  ),
});
