import { createFileRoute } from "@tanstack/react-router";
import EmployeeProfile from "@/pages/EmployeeProfile";

export const Route = createFileRoute("/employee/$id")({
  component: EmployeeProfile,
});
