import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";

import { brand } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** One coffee bean: an oval with its centre crease. */
function Bean({
  x,
  y,
  turn,
  size = 1,
  opacity,
}: {
  x: number;
  y: number;
  turn: number;
  size?: number;
  opacity: number;
}) {
  return (
    <G
      transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}
      opacity={opacity}
    >
      <Ellipse rx={15} ry={22} fill={brand.gold} />
      <Path
        d="M2 -20 C -9 -8, 9 6, -2 20"
        stroke={brand.deep}
        strokeWidth={3}
        strokeLinecap="round"
        fill="none"
      />
    </G>
  );
}

/** One coffee leaf with its midrib. */
function Leaf({
  x,
  y,
  turn,
  size = 1,
  opacity,
}: {
  x: number;
  y: number;
  turn: number;
  size?: number;
  opacity: number;
}) {
  return (
    <G
      transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}
      opacity={opacity}
    >
      <Path
        d="M0 0 C 26 -22, 62 -20, 86 0 C 62 20, 26 22, 0 0 Z"
        fill={brand.leaf}
      />
      <Path
        d="M4 0 L 80 0"
        stroke={brand.gold}
        strokeWidth={1.5}
        strokeLinecap="round"
        opacity={0.7}
      />
    </G>
  );
}

/** The brand picture behind emerald panels: a coffee branch with leaves and beans, drawn in the brand colours. */
export function CoffeeArt() {
  return (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 360 180"
        preserveAspectRatio="xMaxYMid slice"
      >
        <Circle cx={318} cy={24} r={92} fill={brand.leaf} opacity={0.28} />
        <Circle cx={352} cy={168} r={64} fill={brand.gold} opacity={0.1} />
        <Path
          d="M214 190 C 250 130, 286 96, 366 58"
          stroke={brand.gold}
          strokeWidth={2.5}
          strokeLinecap="round"
          fill="none"
          opacity={0.55}
        />
        <Leaf x={252} y={132} turn={-150} size={0.8} opacity={0.75} />
        <Leaf x={276} y={108} turn={-18} size={0.85} opacity={0.8} />
        <Leaf x={306} y={88} turn={-128} size={0.7} opacity={0.7} />
        <Bean x={322} y={128} turn={28} opacity={0.9} />
        <Bean x={292} y={152} turn={-22} size={0.8} opacity={0.75} />
        <Bean x={346} y={96} turn={64} size={0.65} opacity={0.6} />
      </Svg>
    </View>
  );
}

/** An emerald panel carrying the brand picture; its children sit on top, in cream and gold. */
export function BrandBanner({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <View
      className={cn(
        "overflow-hidden rounded-hero border border-brand-gold/30",
        className,
      )}
    >
      <LinearGradient
        colors={[brand.deep, brand.emerald, brand.leaf]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <CoffeeArt />
      <View className="p-margin">{children}</View>
    </View>
  );
}
