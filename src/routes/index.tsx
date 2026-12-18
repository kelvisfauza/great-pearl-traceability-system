import { createFileRoute } from "@tanstack/react-router";
import Index from "@/pages/Index";
import Landing from "@/pages/Landing";
import ProtectedRoute from "@/components/ProtectedRoute";

import { useAuth } from "@/contexts/AuthContext";

// Public marketing landing page for visitors; workspace dashboard for staff.
const HomeRoute = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Landing />;
  return (
    <ProtectedRoute>
      <Index />
    </ProtectedRoute>
  );
};

export const Route = createFileRoute("/")({
  component: () => <HomeRoute />,
});
