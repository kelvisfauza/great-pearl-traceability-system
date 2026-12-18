import { createFileRoute } from "@tanstack/react-router";
import EURDocumentationPage from "@/pages/EUDRDocumentation";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/eudr-documentation")({
  component: () => (
    <ProtectedRoute requiredPermissions={["EUDR Documentation", "Store Management"]}>
                        <EURDocumentationPage />
                      </ProtectedRoute>
  ),
});
