import type { PickResult } from "./attach-types";

export type { PickedFile, PickResult } from "./attach-types";

// Quick view runs in a browser, which chooses files through its own file box.
function choose(accept: string): Promise<PickResult> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0];
      resolve(
        file
          ? {
              kind: "picked",
              file: {
                name: file.name,
                mime: file.type,
                bytes: file.size,
                blob: file,
              },
            }
          : { kind: "cancelled" },
      );
    };
    input.oncancel = () => resolve({ kind: "cancelled" });
    input.click();
  });
}

export const pickPhoto = () => choose("image/*");
export const pickDocument = () => choose(".pdf,.doc,.docx,.txt");
// Quick view has no camera of its own: the browser's file box stands in, and offers the camera on a phone browser.
export const takePhoto = () => choose("image/*");
export const pickPdf = () => choose(".pdf,application/pdf");
