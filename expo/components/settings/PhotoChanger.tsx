import { useState } from "react";
import { View } from "react-native";

import { Avatar } from "@/components/chat/Avatar";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { saveMyPhoto, startMyPhoto } from "@/lib/api.gen";
import { pickPhoto, takePhoto, type PickResult } from "@/lib/attach";
import { uploadFile } from "@/lib/attach-types";
import { failureWords, signedOut } from "@/lib/failure";
import { success } from "@/lib/haptics";

/** The person's profile photo with the two ways to change it. The new photo shows only once it is saved. */
export function PhotoChanger({
  name,
  photo,
  onSaved,
  onSignedOut,
}: {
  name: string;
  photo: string | null;
  onSaved: (photo: string | null) => void;
  onSignedOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"camera" | "library" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const change = async (
    pick: () => Promise<PickResult>,
    from: "camera" | "library",
  ) => {
    if (busy) return;
    setProblem(null);
    setNotice(null);
    const picked = await pick().catch((): PickResult => ({ kind: "failed" }));
    if (picked.kind === "cancelled") return;
    if (picked.kind === "denied")
      return setProblem(
        from === "camera"
          ? "The app is not allowed to use the camera. Allow it in your phone's settings, or choose a photo instead."
          : "The app is not allowed to open your photos. Allow it in your phone's settings.",
      );
    if (picked.kind === "unavailable")
      return setProblem(
        from === "camera"
          ? "The camera cannot be used here. Choose a photo instead."
          : "Photos cannot be chosen here.",
      );
    if (picked.kind === "failed")
      return setProblem("That picture could not be read. Try another one.");
    setBusy(from);
    try {
      const start = await startMyPhoto({
        mime: picked.file.mime,
        bytes: picked.file.bytes,
      });
      if (!start.ok || !start.uploadUrl || !start.path)
        return setProblem(start.message);
      if (!(await uploadFile(start.uploadUrl, picked.file)))
        return setProblem(
          "The picture could not be sent. Check your connection and try again. Your photo was not changed.",
        );
      const saved = await saveMyPhoto({ path: start.path });
      if (!saved.ok) return setProblem(saved.message);
      success();
      setNotice(saved.message);
      setOpen(false);
      onSaved(saved.photo);
    } catch (error) {
      if (signedOut(error)) return onSignedOut();
      setProblem(failureWords(error, "save your photo", "your profile"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View>
      <View className="flex-row items-center gap-item">
        <Avatar name={name} photo={photo} size={72} />
        <View className="flex-1">
          <Text variant="caption">
            {photo
              ? "Colleagues see this photo in chats."
              : "You have no profile photo yet. Colleagues see your initials."}
          </Text>
          {!open ? (
            <Button
              variant="tinted"
              className="mt-stack min-h-[48px]"
              onPress={() => (setOpen(true), setNotice(null))}
            >
              {photo ? "Change photo" : "Add a photo"}
            </Button>
          ) : null}
        </View>
      </View>
      {open ? (
        <View className="mt-item gap-stack">
          <Button
            className="min-h-[48px]"
            disabled={busy !== null}
            onPress={() => void change(takePhoto, "camera")}
          >
            {busy === "camera" ? "Saving…" : "Take a photo"}
          </Button>
          <Button
            variant="tinted"
            className="min-h-[48px]"
            disabled={busy !== null}
            onPress={() => void change(pickPhoto, "library")}
          >
            {busy === "library" ? "Saving…" : "Choose a photo"}
          </Button>
          <Button
            variant="tinted"
            className="min-h-[48px]"
            disabled={busy !== null}
            onPress={() => (setOpen(false), setProblem(null))}
          >
            Cancel
          </Button>
        </View>
      ) : null}
      {problem ? (
        <Text accessibilityRole="alert" className="mt-stack text-destructive">
          {problem}
        </Text>
      ) : null}
      {notice ? <Text className="mt-stack">{notice}</Text> : null}
    </View>
  );
}
