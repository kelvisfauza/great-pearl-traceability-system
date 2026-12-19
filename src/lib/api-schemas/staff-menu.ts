import { z } from "zod/v4";

export const StaffMenuOutput = z.object({
  // The departments this person may open on the website, grouped as the website groups them.
  sections: z.array(
    z.object({
      title: z.string(),
      items: z.array(
        z.object({
          // Stable per entry; the website path it opens.
          key: z.string(),
          name: z.string(),
          // The full address of the website screen, for opening inside the app.
          url: z.string(),
        }),
      ),
    }),
  ),
});
