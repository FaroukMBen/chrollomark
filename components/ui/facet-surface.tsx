import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { DimensionValue, StyleSheet, View } from 'react-native';

export type FacetLayerProps = {
  /** Horizontal position of the fold, measured at the vertical center (px or %). */
  ridgeAt: DimensionValue;
  /** Tilt of the fold from vertical, in degrees. */
  angle?: number;
  /** Opaque fill of the lower facet. */
  lowerColor: string;
  /** Which side is raised. When 'right', ridgeAt is measured from the right edge. */
  elevated?: 'left' | 'right';
  /** Thin light line on the ridge. */
  crestColor?: string;
  /** Shadow cast by the raised side onto the lower facet. */
  shadowColor?: string;
  shadowWidth?: number;
  /** Soft light on the raised plane as it reaches the ridge. */
  rimLight?: string;
  rimWidth?: number;
  /** Optional background rendered inside the lower facet beneath lowerColor. */
  lowerBackground?: React.ReactNode;
};

/**
 * Decorative layer that makes a flat surface look folded along a ridge:
 * one side stays "raised", the other sits lower with a cast shadow and
 * a light crest on the fold. Place it inside a container with
 * `overflow: 'hidden'`, above the background and below the content.
 */
export function FacetLayer({
  ridgeAt,
  angle = 12,
  lowerColor,
  elevated = 'left',
  crestColor = 'rgba(255,255,255,0.22)',
  shadowColor = 'rgba(0,0,0,0.55)',
  shadowWidth = 26,
  rimLight = 'rgba(255,255,255,0.10)',
  rimWidth = 36,
  lowerBackground,
}: FacetLayerProps) {
  const rotate = `${angle}deg`;

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, elevated === 'right' && { transform: [{ scaleX: -1 }] }]}>
      {/* Raised plane catching light near the ridge (pivots on the ridge) */}
      <View
        style={[
          styles.rim,
          { left: ridgeAt, width: rimWidth, marginLeft: -rimWidth, transform: [{ rotate }] },
        ]}>
        <LinearGradient
          colors={['transparent', rimLight]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </View>

      {/* Lower facet (pivots on the ridge) */}
      <View
        style={[styles.lower, { left: ridgeAt, transform: [{ rotate }] }]}>
        {lowerBackground}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: lowerColor }]} />
        <LinearGradient
          colors={[shadowColor, 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.shadow, { width: shadowWidth }]}
        />
        <View style={[styles.crest, { backgroundColor: crestColor }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // top -150% + height 400% → the pivot sits exactly at the parent's vertical center
  rim: {
    position: 'absolute',
    top: '-150%',
    height: '400%',
    transformOrigin: '100% 50%',
  },
  lower: {
    position: 'absolute',
    top: '-150%',
    height: '400%',
    width: '400%',
    overflow: 'hidden',
    transformOrigin: '0% 50%',
  },
  shadow: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
  crest: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 1.5,
  },
});
