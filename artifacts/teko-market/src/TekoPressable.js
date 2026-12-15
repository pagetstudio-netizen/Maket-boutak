import React from 'react';
import { Animated, Easing, Platform, Pressable as NativePressable, StyleSheet, View } from 'react-native';

const defaultRipple = {
  color: 'rgba(145, 220, 112, 0.34)',
  borderless: false,
  foreground: true,
};

function isBackdropStyle(style) {
  const styles = Array.isArray(style) ? style : [style];
  return styles.some((item) => item
    && typeof item === 'object'
    && item.position === 'absolute'
    && item.top === 0
    && item.right === 0
    && item.bottom === 0
    && item.left === 0);
}

export function Pressable({
  style,
  disabled = false,
  feedback = true,
  android_ripple,
  onLayout,
  onPressIn,
  children,
  ...props
}) {
  const noFeedback = !feedback || disabled || isBackdropStyle(style) || android_ripple === false;
  const ripple = android_ripple && android_ripple !== false ? android_ripple : defaultRipple;
  const [layoutWidth, setLayoutWidth] = React.useState(0);
  const sweep = React.useRef(new Animated.Value(0)).current;
  const sweepWidth = Math.min(Math.max(layoutWidth * 0.38, 22), 150, layoutWidth);
  const sweepTravel = Math.max(0, layoutWidth - sweepWidth);

  const handleLayout = (event) => {
    const nextWidth = event.nativeEvent.layout.width;
    setLayoutWidth((current) => Math.abs(current - nextWidth) > 1 ? nextWidth : current);
    onLayout?.(event);
  };
  const handlePressIn = (event) => {
    if (!noFeedback && layoutWidth > 0) {
      sweep.stopAnimation();
      sweep.setValue(0);
      Animated.timing(sweep, {
        toValue: 1,
        duration: 600,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: Platform.OS !== 'web',
      }).start(({ finished }) => {
        if (finished) sweep.setValue(0);
      });
    }
    onPressIn?.(event);
  };

  return (
    <NativePressable
      {...props}
      disabled={disabled}
      android_ripple={Platform.OS === 'android' && !noFeedback ? ripple : undefined}
      onLayout={handleLayout}
      onPressIn={handlePressIn}
      style={(state) => [
        typeof style === 'function' ? style(state) : style,
        !noFeedback && state.pressed && styles.pressed,
      ]}
    >
      {children}
      {!noFeedback && layoutWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sweep,
            {
              width: sweepWidth,
              opacity: sweep.interpolate({
                inputRange: [0, 0.18, 0.68, 1],
                outputRange: [0, 0.5, 0.28, 0],
                extrapolate: 'clamp',
              }),
              transform: [{
                translateX: sweep.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, sweepTravel],
                  extrapolate: 'clamp',
                }),
              }],
            },
          ]}
        >
          <View style={styles.sweepEdge} />
        </Animated.View>
      )}
    </NativePressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.96 },
  sweep: {
    position: 'absolute',
    top: 1,
    bottom: 1,
    left: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: 'rgba(145, 220, 112, 0.2)',
  },
  sweepEdge: {
    width: 3,
    height: '72%',
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.58)',
  },
});
