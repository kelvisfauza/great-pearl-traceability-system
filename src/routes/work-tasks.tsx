import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import WorkTasks from "@/pages/WorkTasks";

export const Route = createFileRoute("/work-tasks")({
  component: () => (
    <ProtectedRoute>
                        <WorkTasks />
                      </ProtectedRoute>
  ),
});
