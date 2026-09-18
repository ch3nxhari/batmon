import { useRef, useEffect, useMemo } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { BatteryReading } from '../../types';
import { format } from 'date-fns';

interface BatteryChartProps {
  readings: BatteryReading[];
  deviceName: string;
  height?: number;
}

export function BatteryChart({ readings, deviceName, height = 300 }: BatteryChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const uplotRef = useRef<uPlot | null>(null);

  const data = useMemo(() => {
    if (readings.length === 0) {
      return [[], []];
    }
    
    // Sort by timestamp ascending
    const sorted = [...readings].sort((a, b) => a.timestamp - b.timestamp);
    
    const timestamps = sorted.map(r => r.timestamp / 1000); // uPlot expects seconds
    const levels = sorted.map(r => r.level);
    
    return [timestamps, levels];
  }, [readings]);

  const options = useMemo(() => ({
    width: containerRef.current?.clientWidth || 800,
    height,
    title: `${deviceName} - Battery History`,
    series: [
      {}, // x-axis (timestamps)
      {
        label: 'Battery %',
        stroke: '#3b82f6',
        width: 2,
        fill: 'rgba(59, 130, 246, 0.1)',
        paths: () => ({}),
        points: {
          show: true,
          size: 4,
          stroke: '#3b82f6',
          fill: '#fff',
          width: 2
        }
      }
    ],
    axes: [
      {
        // x-axis - time
        scale: 'x',
        space: 40,
        values: (u: uPlot) => {
          const { min, max } = u.scales.x;
          const range = max - min;
          const interval = range > 86400 ? 3600 * 6 : range > 3600 ? 900 : 300;
          const ticks = [];
          for (let t = Math.ceil(min / interval) * interval; t <= max; t += interval) {
            ticks.push([t, format(new Date(t * 1000), 'HH:mm')]);
          }
          return ticks;
        },
        grid: { stroke: '#e5e7eb' }
      },
      {
        // y-axis - battery level
        scale: 'y',
        space: 50,
        range: [0, 105],
        values: (u: uPlot) => {
          const ticks = [];
          for (let v = 0; v <= 100; v += 20) {
            ticks.push([v, `${v}%`]);
          }
          return ticks;
        },
        grid: { stroke: '#e5e7eb' }
      }
    ],
    scales: {
      x: { time: true },
      y: { min: 0, max: 100 }
    },
    cursor: {
      show: true,
      focus: {
        prox: 10
      },
      points: {
        show: true,
        size: 6
      },
      drag: {
        setScale: false
      }
    },
    hooks: {
      draw: [
        (u: uPlot) => {
          // Draw threshold lines
          const ctx = u.ctx;
          const { left, top, width, height } = u.bbox;
          
          // Low battery threshold (20%)
          const y20 = u.valToPos(20, 'y', true);
          ctx.beginPath();
          ctx.moveTo(left, y20);
          ctx.lineTo(left + width, y20);
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
          ctx.setLineDash([5, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
          
          // Critical threshold (10%)
          const y10 = u.valToPos(10, 'y', true);
          ctx.beginPath();
          ctx.moveTo(left, y10);
          ctx.lineTo(left + width, y10);
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
          ctx.setLineDash([5, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      ]
    }
  }), [height, deviceName, readings.length]);

  useEffect(() => {
    if (!containerRef.current) return;

    uplotRef.current = new uPlot(options, data, containerRef.current);

    return () => {
      uplotRef.current?.destroy();
      uplotRef.current = null;
    };
  }, [options, data]);

  useEffect(() => {
    if (uplotRef.current) {
      uplotRef.current.setData(data);
      uplotRef.current.redraw();
    }
  }, [data]);

  return <div ref={containerRef} className="battery-chart-container" />;
}