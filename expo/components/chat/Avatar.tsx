import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";

import { initials } from "@/components/calls/CallScreens";
import { Text } from "@/components/ui/Text";
import { apiBaseUrl } from "@/lib/lovable-api";
import { brand } from "@/lib/theme";

/** The address to load a profile photo from; pictures kept with the website are read from the website. */
function photoUri(photo: string | null | undefined): string | null {
  if (!photo) return null;
  if (!photo.startsWith("/")) return photo;
  try {
    return apiBaseUrl() + photo;
  } catch {
    return null;
  }
}

/** A person's profile photo in a circle, or their initials when they have none, with a dot when they are online. */
export function Avatar({
  name,
  photo,
  online = false,
  size = 48,
}: {
  name: string;
  photo?: string | null;
  online?: boolean;
  size?: number;
}) {
  const uri = photoUri(photo);
  // The link to a stored photo changes every time it is issued; the picture behind it is the same.
  const key = uri ? (uri.split("?")[0] ?? uri) : null;
  const [failed, setFailed] = useState<string | null>(null);
  const showPhoto = uri !== null && key !== null && failed !== key;
  return (
    <View style={{ width: size, height: size }}>
      <View
        className="items-center justify-center overflow-hidden rounded-full bg-primary/15"
        style={{ width: size, height: size }}
      >
        {showPhoto ? (
          <Image
            accessibilityLabel={`${name}'s photo`}
            source={{ uri, cacheKey: key }}
            contentFit="cover"
            transition={150}
            onError={() => setFailed(key)}
            style={{ width: size, height: size }}
          />
        ) : (
          <Text
            className="font-body-semibold text-primary"
            style={{ fontSize: size * 0.36 }}
          >
            {initials(name)}
          </Text>
        )}
      </View>
      {online ? (
        <View
          accessibilityLabel="Online"
          className="absolute bottom-0 right-0 h-[14px] w-[14px] rounded-full border-2 border-background"
          style={{ backgroundColor: brand.leaf }}
        />
      ) : null}
    </View>
  );
}
