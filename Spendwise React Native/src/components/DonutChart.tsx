import { View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

export interface Slice {
  value: number;
  color: string;
}

interface Props {
  slices: Slice[];
  size?: number;
  thickness?: number;
  trackColor: string;
  children?: React.ReactNode;
}

/** Donut chart drawn with SVG stroke dashes: each slice is an arc of one circle. */
export default function DonutChart({ slices, size = 160, thickness = 22, trackColor, children }: Props) {
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const gap = slices.length > 1 ? 2 : 0; // small gap between slices

  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={trackColor} strokeWidth={thickness} fill="none" />
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          {total > 0 &&
            slices.map((slice, i) => {
              const length = (slice.value / total) * circumference;
              const dash = Math.max(length - gap, 0.5);
              const el = (
                <Circle
                  key={i}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  stroke={slice.color}
                  strokeWidth={thickness}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                  fill="none"
                />
              );
              offset += length;
              return el;
            })}
        </G>
      </Svg>
      {children}
    </View>
  );
}
