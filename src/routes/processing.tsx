import { createFileRoute } from "@tanstack/react-router";
import Processing from "@/pages/Processing";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/processing")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Processing"]}>
                        <Processing />
                      </ProtectedRoute>
  ),
});
