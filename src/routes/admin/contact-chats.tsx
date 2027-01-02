import { createFileRoute } from "@tanstack/react-router";
import ContactChats from "@/pages/admin/ContactChats";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/contact-chats")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
      <ContactChats />
    </ProtectedRoute>
  ),
});
