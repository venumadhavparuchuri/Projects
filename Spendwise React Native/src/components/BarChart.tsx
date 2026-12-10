import { useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { G, Line, Rect } from 'react-native-svg';

interface Props {
  values: number[];
  height?: number;
  color: string;
  mutedColor: string;
  gridColor: string;
  /** Index to highlight, e.g. today. */
  highlight?: number;
  /** Optional horizontal reference line, e.g. the daily budget. */
  reference?: number;
  referenceColor?: string;
  /** Values above this are drawn full height with a marker, so one huge day doesn't flatten the rest. */
  ceiling?: number;
}

/** Simple responsive bar chart: measures its own width, then draws one bar per value. */
export default function BarChart({ values, height = 120, color, mutedColor, gridColor, highlight, reference, referenceColor, ceiling }: Props) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const max = ceiling ?? Math.max(...values, reference ?? 0, 1);
  const top = 8; // room for the clipped-bar marker
  const slot = width / Math.max(values.length, 1);
  const barWidth = Math.max(slot * 0.62, 2);

  return (
    <View onLayout={onLayout} style={{ height }}>
      {width > 0 && (
        <Svg width={width} height={height}>
          <Line x1={0} x2={width} y1={height - 0.5} y2={height - 0.5} stroke={gridColor} strokeWidth={1} />
          {values.map((v, i) => {
            const clipped = v > max;
            const h = v > 0 ? Math.max((Math.min(v, max) / max) * (height - top), 3) : 0;
            const x = i * slot + (slot - barWidth) / 2;
            const fill = highlight === undefined || i === highlight ? color : mutedColor;
            return (
              <G key={i}>
                <Rect x={x} y={height - h} width={barWidth} height={h} rx={Math.min(barWidth / 2, 3)} fill={fill} />
                {clipped && <Rect x={x - 1} y={height - h - 6} width={barWidth + 2} height={3} rx={1.5} fill={color} />}
              </G>
            );
          })}
          {reference !== undefined && reference > 0 && (
            <Line
              x1={0}
              x2={width}
              y1={height - (Math.min(reference, max) / max) * (height - top)}
              y2={height - (Math.min(reference, max) / max) * (height - top)}
              stroke={referenceColor ?? gridColor}
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
          )}
        </Svg>
      )}
    </View>
  );
}
