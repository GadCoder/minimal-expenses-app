import { type ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { colors } from '../../ui/tokens';

/** `shy` covers both eyes, `peek` uncovers the monocle, and `shocked` drops it. */
export type CatMood = 'calm' | 'shy' | 'peek' | 'shocked';

const useNativeDriver = Platform.OS !== 'web';
const WIDTH = 220;
const HEIGHT = 190;
const DESK = 170;
const ink = '#111111';
const fur = '#1E3A8A';
const furLight = '#93B4FF';
const white = '#FFFFFF';
const gold = '#FACC15';

function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => subscription.remove();
  }, []);
  return reduced;
}

function Drawing({ children }: { children: ReactNode }) {
  return (
    <Svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </Svg>
  );
}

/** A decorative cat accountant that looks away while a hidden password is typed. */
export function CatMascot({ mood }: { mood: CatMood }) {
  const reducedMotion = useReducedMotion();
  const breath = useRef(new Animated.Value(0)).current;
  const tail = useRef(new Animated.Value(0)).current;
  const blink = useRef(new Animated.Value(1)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const leftPaw = useRef(new Animated.Value(0)).current;
  const rightPaw = useRef(new Animated.Value(0)).current;
  const monocle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion) return;
    const move = (value: Animated.Value, toValue: number, duration: number) =>
      Animated.timing(value, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver });

    const loops = [
      Animated.loop(Animated.sequence([move(breath, 1, 1500), move(breath, 0, 1500)])),
      Animated.loop(Animated.sequence([move(tail, 1, 900), move(tail, -1, 1800), move(tail, 0, 900)])),
      Animated.loop(Animated.sequence([Animated.delay(3200), move(blink, 0.08, 90), move(blink, 1, 130)])),
    ];
    loops.forEach((loop) => loop.start());
    return () => {
      loops.forEach((loop) => loop.stop());
      breath.setValue(0);
      tail.setValue(0);
      blink.setValue(1);
    };
  }, [reducedMotion, breath, tail, blink]);

  useEffect(() => {
    const targets: [Animated.Value, number][] = [
      [leftPaw, mood === 'shy' || mood === 'peek' ? 1 : 0],
      [rightPaw, mood === 'shy' ? 1 : 0],
      [monocle, mood === 'shocked' ? 1 : 0],
    ];
    if (reducedMotion) {
      targets.forEach(([value, toValue]) => value.setValue(toValue));
      return;
    }
    const moves = targets.map(([value, toValue]) =>
      Animated.spring(value, { toValue, friction: 7, tension: 70, useNativeDriver }),
    );
    if (mood === 'shocked') {
      const steps = [1, -1, 1, -1, 0].map((toValue) =>
        Animated.timing(shake, { toValue, duration: 70, useNativeDriver }),
      );
      moves.push(Animated.sequence(steps));
    }
    const reaction = Animated.parallel(moves);
    reaction.start();
    return () => reaction.stop();
  }, [mood, reducedMotion, leftPaw, rightPaw, monocle, shake]);

  const between = (value: Animated.Value, from: number, to: number) =>
    value.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const shocked = mood === 'shocked';

  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.scene}>
      {/* Everything behind the desk is cut off at its top edge. */}
      <View style={styles.behindDesk}>
        <Animated.View
          style={[
            styles.layer,
            styles.tail,
            { transform: [{ rotate: tail.interpolate({ inputRange: [-1, 1], outputRange: ['-7deg', '7deg'] }) }] },
          ]}
        >
          <Drawing>
            <Path d="M66 172C28 172 14 146 26 128S46 106 34 94" stroke={ink} strokeWidth={21} />
            <Path d="M66 172C28 172 14 146 26 128S46 106 34 94" stroke={fur} strokeWidth={13} />
            <Path d="M37 99Q36 96 34 94" stroke={white} strokeWidth={13} />
          </Drawing>
        </Animated.View>

        <View style={styles.layer}>
          <Drawing>
            <Path d="M56 176c0-36 18-54 54-54s54 18 54 54z" fill={fur} stroke={ink} strokeWidth={4} />
            <Path d="M88 124h44l-22 48z" fill={white} />
            <Path d="M84 124l26 50H70q-2-34 14-50zM136 124l-26 50h40q2-34-14-50z" fill={colors.accent} stroke={ink} strokeWidth={3} />
            <Path d="M132 152h13" stroke={ink} strokeWidth={3} />
          </Drawing>
        </View>

        <Animated.View
          style={[
            styles.layer,
            {
              transform: [
                { translateY: between(breath, 0, -3) },
                { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-7, 7] }) },
              ],
            },
          ]}
        >
          <View style={styles.layer}>
            <Drawing>
              {shocked ? (
                <G fill={fur} stroke={ink} strokeWidth={4}>
                  <Path d="M60 70L36 30l50 6z" />
                  <Path d="M160 70l24-40-50 6z" />
                </G>
              ) : (
                <>
                  <G fill={fur} stroke={ink} strokeWidth={4}>
                    <Path d="M62 62L60 14l38 22z" />
                    <Path d="M158 62l2-48-38 22z" />
                  </G>
                  <Path d="M69 42l-1-15 13 9zM151 42l1-15-13 9z" fill={furLight} />
                </>
              )}
              <Ellipse cx={110} cy={76} rx={56} ry={45} fill={fur} stroke={ink} strokeWidth={4} />
              <Path d="M110 48c5 20 12 28 24 36 8 18-6 34-24 34s-32-16-24-34c12-8 19-16 24-36z" fill={white} />
              <Path d="M104 86h12l-6 7z" fill={ink} stroke={ink} strokeWidth={2} />
              {shocked ? (
                <Ellipse cx={110} cy={105} rx={5} ry={6} fill={ink} />
              ) : (
                <Path d="M110 93v5M99 102q6 1 11-4 5 5 11 4" stroke={ink} strokeWidth={3} />
              )}
              <Path d="M66 92l-22-3M67 99l-20 5M154 92l22-3M153 99l20 5" stroke={ink} strokeWidth={2.5} />
            </Drawing>
          </View>

          {/* The layer is centered on the eyes, so blinking scales around them. */}
          <Animated.View style={[styles.eyes, { transform: [{ scaleY: blink }] }]}>
            <Svg width={100} height={36} viewBox="0 0 100 36">
              <G fill={white} stroke={ink} strokeWidth={3}>
                <Circle cx={26} cy={18} r={13} />
                <Circle cx={74} cy={18} r={13} />
              </G>
              {shocked ? (
                <G fill={ink}>
                  <Circle cx={26} cy={18} r={3.5} />
                  <Circle cx={74} cy={18} r={3.5} />
                </G>
              ) : (
                <>
                  <G fill={ink}>
                    <Ellipse cx={28} cy={20} rx={4.5} ry={7.5} />
                    <Ellipse cx={72} cy={20} rx={4.5} ry={7.5} />
                  </G>
                  {/* Half-closed lids give the cat its serious look. */}
                  <G fill={fur} stroke={ink} strokeWidth={3} strokeLinejoin="round">
                    <Path d="M13 14A13 13 0 0 1 39 14z" />
                    <Path d="M61 14A13 13 0 0 1 87 14z" />
                  </G>
                </>
              )}
            </Svg>
          </Animated.View>

          <View style={styles.layer}>
            <Drawing>
              <Path
                d={shocked ? 'M74 46q10-8 20-2M126 44q10-6 20 2' : 'M73 51l21 5M124 47q12-9 24-1'}
                stroke={furLight}
                strokeWidth={4.5}
              />
            </Drawing>
          </View>
        </Animated.View>

        <View style={styles.layer}>
          <Drawing>
            <Path d="M110 130l-19-9v19zM110 130l19-9v19z" fill={gold} stroke={ink} strokeWidth={3} />
            <Circle cx={110} cy={130} r={5} fill={gold} stroke={ink} strokeWidth={3} />
            <Path
              d={shocked ? 'M142 152q12-2 8-14' : 'M149 82q14 40-7 70'}
              stroke={gold}
              strokeWidth={2.5}
              strokeDasharray="1 5"
            />
          </Drawing>
        </View>

        <Animated.View
          style={[
            styles.layer,
            {
              transform: [
                { translateY: Animated.add(between(monocle, 0, 56), between(breath, 0, -3)) },
                { translateX: between(monocle, 0, 14) },
              ],
            },
          ]}
        >
          <Drawing>
            <Circle cx={134} cy={72} r={18} stroke={ink} strokeWidth={8} />
            <Circle cx={134} cy={72} r={18} fill={white} fillOpacity={0.15} stroke={gold} strokeWidth={4} />
            <Path d="M124 66q3-6 8-7" stroke={white} strokeWidth={3} />
          </Drawing>
        </Animated.View>

        <Paw raised={leftPaw} x={68} coverX={86} />
        <Paw raised={rightPaw} x={152} coverX={134} />
      </View>

      <View style={styles.layer}>
        <Drawing>
          <G fill={gold} stroke={ink} strokeWidth={3}>
            <Rect x={174} y={161} width={32} height={9} rx={4} />
            <Rect x={177} y={152} width={32} height={9} rx={4} />
            <Rect x={173} y={143} width={32} height={9} rx={4} />
          </G>
          <Rect x={6} y={DESK} width={208} height={12} rx={4} fill={furLight} stroke={ink} strokeWidth={4} />
        </Drawing>
      </View>
    </View>
  );
}

/** An arm that rests on the desk and rises to cover the eye at `coverX`. */
function Paw({ raised, x, coverX }: { raised: Animated.Value; x: number; coverX: number }) {
  const travel = (to: number) => raised.interpolate({ inputRange: [0, 1], outputRange: [0, to] });

  return (
    <Animated.View
      style={[styles.paw, { left: x - 22, transform: [{ translateX: travel(coverX - x) }, { translateY: travel(-100) }] }]}
    >
      <Svg width={44} height={140} viewBox="0 0 44 140" fill="none" strokeLinecap="round">
        <Rect x={6} y={10} width={32} height={140} rx={16} fill={fur} stroke={ink} strokeWidth={4} />
        <Rect x={2} y={2} width={40} height={34} rx={17} fill={white} stroke={ink} strokeWidth={4} />
        <Path d="M16 6v9M28 6v9" stroke={ink} strokeWidth={3} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scene: { width: WIDTH, height: HEIGHT, alignSelf: 'center', pointerEvents: 'none' },
  behindDesk: { position: 'absolute', top: 0, left: 0, width: WIDTH, height: DESK, overflow: 'hidden' },
  layer: { position: 'absolute', top: 0, left: 0, width: WIDTH, height: HEIGHT },
  tail: { transformOrigin: [66, DESK, 0] },
  eyes: { position: 'absolute', top: 54, left: 60, width: 100, height: 36 },
  paw: { position: 'absolute', top: 152, width: 44, height: 140 },
});
