import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost, apiPut } from "@/lib/api-route";
import { FinishPhotoInput, FinishPhotoOutput, StartPhotoInput, StartPhotoOutput } from "@/lib/api-schemas/settings";
import { finishMyPhoto, startMyPhoto } from "@/lib/staff-photos.server";

// Changing one's own profile photo from the phone: the picture is uploaded into the person's own folder,
// then checked and saved through the routine that only changes the caller's own record.
export const Route = createFileRoute("/api/public/my-photo")({
  server: {
    handlers: apiHandlers(
      apiPost({ name: "startMyPhoto", input: StartPhotoInput, output: StartPhotoOutput, handler: async ({ supabase, userId, input }) => startMyPhoto(supabase, userId, input) }),
      apiPut({ name: "saveMyPhoto", input: FinishPhotoInput, output: FinishPhotoOutput, handler: async ({ supabase, userId, input }) => finishMyPhoto(supabase, userId, input.path) }),
    ),
  },
});
