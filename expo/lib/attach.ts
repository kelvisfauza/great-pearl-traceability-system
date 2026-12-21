import { requireOptionalNativeModule } from "expo";
import type * as DocumentPickerModule from "expo-document-picker";
import type * as ImagePickerModule from "expo-image-picker";

import type { PickResult } from "./attach-types";

export type { PickedFile, PickResult } from "./attach-types";

// Choosing a photo or a document uses parts an installed app from before attachments were added does not
// have, so each is loaded only when present and the button says so otherwise.
const ImagePicker: typeof ImagePickerModule | null =
  requireOptionalNativeModule("ExponentImagePicker")
    ? require("expo-image-picker")
    : null;
const DocumentPicker: typeof DocumentPickerModule | null =
  requireOptionalNativeModule("ExpoDocumentPicker")
    ? require("expo-document-picker")
    : null;

// The kinds the website's chat accepts.
const DOCUMENTS = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
];

async function read(
  uri: string,
  name: string,
  mime: string,
): Promise<PickResult> {
  try {
    const blob = await (await fetch(uri)).blob();
    return { kind: "picked", file: { name, mime, bytes: blob.size, blob } };
  } catch {
    return { kind: "failed" };
  }
}

export async function pickPhoto(): Promise<PickResult> {
  if (!ImagePicker) return { kind: "unavailable" };
  const chosen = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.7,
  });
  const asset = chosen.assets?.[0];
  if (chosen.canceled || !asset) return { kind: "cancelled" };
  const mime = asset.mimeType ?? "image/jpeg";
  return read(
    asset.uri,
    asset.fileName ?? `photo.${mime.split("/")[1] ?? "jpg"}`,
    mime,
  );
}

export async function pickDocument(): Promise<PickResult> {
  if (!DocumentPicker) return { kind: "unavailable" };
  const chosen = await DocumentPicker.getDocumentAsync({
    type: DOCUMENTS,
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = chosen.assets?.[0];
  if (chosen.canceled || !asset) return { kind: "cancelled" };
  return read(asset.uri, asset.name, asset.mimeType ?? "");
}

/** A new photo from the camera, for scanning a paper document into the system. */
export async function takePhoto(): Promise<PickResult> {
  if (!ImagePicker) return { kind: "unavailable" };
  const allowed = await ImagePicker.requestCameraPermissionsAsync();
  if (!allowed.granted) return { kind: "denied" };
  const taken = await ImagePicker.launchCameraAsync({
    mediaTypes: ["images"],
    quality: 0.7,
  });
  const asset = taken.assets?.[0];
  if (taken.canceled || !asset) return { kind: "cancelled" };
  return read(
    asset.uri,
    asset.fileName ?? `scan-${Date.now()}.jpg`,
    asset.mimeType ?? "image/jpeg",
  );
}

export async function pickPdf(): Promise<PickResult> {
  if (!DocumentPicker) return { kind: "unavailable" };
  const chosen = await DocumentPicker.getDocumentAsync({
    type: ["application/pdf"],
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = chosen.assets?.[0];
  if (chosen.canceled || !asset) return { kind: "cancelled" };
  return read(asset.uri, asset.name, asset.mimeType ?? "application/pdf");
}
