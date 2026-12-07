import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { atr, ATR_MULT, ATR_PERIOD, ema, EMA_FAST, EMA_SLOW, sessionVwap, stopBands } from "./math";
import { heikinAshi, studyById } from "./studies";

export interface ActiveStudy {
  id: string;
  params: Record<string, number>;
}
import type { Candle } from "./hyperliquid";

export type ChartStyle = "candle" | "bar" | "line" | "area" | "heikin";

export interface ThemeColors {
  bg: string;
  ink: string;
  muted: string;
  rule: string;
  grid: string;
  accent: string;
  up: string;
  down: string;
}

export interface OverlayFlags {
  vwap: boolean;
  ema21: boolean;
  ema50: boolean;
  bands: boolean;
  volume: boolean;
}

export type LineKind = "herd" | "wallet" | "entry" | "liq" | "tpsl" | "wall";

export interface PriceLineSpec {
  price: number;
  title: string;
  kind: LineKind;
  axisLabel?: boolean;
}

const LABEL_BG = "#1C1B17";

function stamp(time: UTCTimestamp): string {
  const d = new Date(time * 1000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${hh}:${mm}`;
}

function toTime(ms: number): UTCTimestamp {
  return Math.floor(ms / 1000) as UTCTimestamp;
}

function linePoints(candles: readonly Candle[], values: readonly (number | null)[]) {
  const out: { time: UTCTimestamp; value: number }[] = [];
  for (let i = 0; i < candles.length; i += 1) {
    const value = values[i];
    if (value === null || value === undefined || !Number.isFinite(value)) continue;
    out.push({ time: toTime(candles[i].time), value });
  }
  return out;
}

export function readThemeColors(): ThemeColors {
  const style = getComputedStyle(document.documentElement);
  const pick = (name: string) => style.getPropertyValue(name).trim();
  return {
    bg: pick("--bg"),
    ink: pick("--ink"),
    muted: pick("--muted"),
    rule: pick("--rule"),
    grid: pick("--grid"),
    accent: pick("--accent"),
    up: pick("--up"),
    down: pick("--down"),
  };
}

export class BtcChart {
  private chart: IChartApi;
  private candles: ISeriesApi<"Candlestick">;
  private volume: ISeriesApi<"Histogram">;
  private vwap: ISeriesApi<"Line">;
  private ema21: ISeriesApi<"Line">;
  private ema50: ISeriesApi<"Line">;
  private upper: ISeriesApi<"Line">;
  private lower: ISeriesApi<"Line">;
  private colors: ThemeColors;
  private priceLines: IPriceLine[] = [];
  private lastCandles: Candle[] = [];
  private followOnNext = true;
  private style: ChartStyle = "candle";
  private bars: ISeriesApi<"Bar">;
  private closeLine: ISeriesApi<"Line">;
  private area: ISeriesApi<"Area">;
  private studySeries: ISeriesApi<"Line">[] = [];
  private oscReady = false;
  private viewListeners: Array<() => void> = [];
  private activeStudies: ActiveStudy[] = [];
  private pineSeries: ISeriesApi<"Line">[] = [];
  private pineLines: { pane: "price" | "osc"; values: Array<number | null> }[] = [];

  constructor(container: HTMLElement, colors: ThemeColors) {
    this.colors = colors;
    this.chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: colors.bg },
        textColor: colors.muted,
        fontFamily: '"IBM Plex Sans", sans-serif',
        fontSize: 12,
        attributionLogo: true,
      },
      grid: {
        vertLines: { color: colors.grid },
        horzLines: { color: colors.grid },
      },
      rightPriceScale: { borderColor: colors.rule, scaleMargins: { top: 0.08, bottom: 0.22 } },
      timeScale: {
        borderColor: colors.rule,
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: (time: Time) => (typeof time === "number" ? stamp(time as UTCTimestamp) : null),
      },
      localization: {
        timeFormatter: (time: Time) => (typeof time === "number" ? stamp(time as UTCTimestamp) : ""),
      },
      crosshair: {
        vertLine: { color: colors.ink, width: 1, style: LineStyle.Solid, labelBackgroundColor: LABEL_BG },
        horzLine: { color: colors.ink, width: 1, style: LineStyle.Solid, labelBackgroundColor: LABEL_BG },
      },
    });
    this.candles = this.chart.addSeries(CandlestickSeries, this.candleOptions(colors));
    this.volume = this.chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      priceLineVisible: false,
      lastValueVisible: false,
    });
    this.chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 }, borderVisible: false });
    this.vwap = this.chart.addSeries(LineSeries, this.lineOptions(colors.accent, LineStyle.Solid));
    this.ema21 = this.chart.addSeries(LineSeries, this.lineOptions(colors.ink, LineStyle.Solid));
    this.ema50 = this.chart.addSeries(LineSeries, this.lineOptions(colors.muted, LineStyle.Dashed));
    this.upper = this.chart.addSeries(LineSeries, this.lineOptions(colors.rule, LineStyle.Dashed));
    this.lower = this.chart.addSeries(LineSeries, this.lineOptions(colors.rule, LineStyle.Dashed));
    this.bars = this.chart.addSeries(BarSeries, { upColor: colors.up, downColor: colors.down, visible: false });
    this.closeLine = this.chart.addSeries(LineSeries, { color: colors.ink, lineWidth: 2, visible: false, priceLineVisible: false, lastValueVisible: false });
    this.area = this.chart.addSeries(AreaSeries, {
      lineColor: colors.ink,
      topColor: colors.muted,
      bottomColor: colors.bg,
      visible: false,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    this.chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      for (const listener of this.viewListeners) listener();
    });
  }

  private candleOptions(colors: ThemeColors) {
    return {
      upColor: colors.bg,
      downColor: colors.down,
      borderUpColor: colors.up,
      borderDownColor: colors.down,
      wickUpColor: colors.up,
      wickDownColor: colors.down,
      priceFormat: { type: "price" as const, precision: 1, minMove: 0.1 },
    };
  }

  private lineOptions(color: string, style: LineStyle) {
    return {
      color,
      lineWidth: 1 as const,
      lineStyle: style,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    };
  }

  setTheme(colors: ThemeColors): void {
    this.colors = colors;
    this.chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: colors.bg },
        textColor: colors.muted,
      },
      grid: { vertLines: { color: colors.grid }, horzLines: { color: colors.grid } },
      rightPriceScale: { borderColor: colors.rule },
      timeScale: { borderColor: colors.rule },
      crosshair: {
        vertLine: { color: colors.ink, labelBackgroundColor: LABEL_BG },
        horzLine: { color: colors.ink, labelBackgroundColor: LABEL_BG },
      },
    });
    this.candles.applyOptions(this.candleOptions(colors));
    this.vwap.applyOptions({ color: colors.accent });
    this.ema21.applyOptions({ color: colors.ink });
    this.ema50.applyOptions({ color: colors.muted });
    this.upper.applyOptions({ color: colors.rule });
    this.lower.applyOptions({ color: colors.rule });
    if (this.lastCandles.length) this.setCandles(this.lastCandles, false);
  }

  setCompact(compact: boolean): void {
    this.chart.priceScale("right").applyOptions({ minimumWidth: compact ? 48 : 72 });
  }

  setStyle(style: ChartStyle): void {
    this.style = style;
    if (this.lastCandles.length) this.setCandles(this.lastCandles, false);
  }

  setLog(on: boolean): void {
    this.chart.priceScale("right").applyOptions({ mode: on ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal });
  }

  onView(listener: () => void): void {
    this.viewListeners.push(listener);
  }

  xOf(timeMs: number): number | null {
    const x = this.chart.timeScale().timeToCoordinate(toTime(timeMs));
    return x === null ? null : x;
  }

  yOf(price: number): number | null {
    const y = this.candles.priceToCoordinate(price);
    return y === null ? null : y;
  }

  timeOf(x: number): number | null {
    const time = this.chart.timeScale().coordinateToTime(x);
    return typeof time === "number" ? time * 1000 : null;
  }

  priceOf(y: number): number | null {
    const price = this.candles.coordinateToPrice(y);
    return price === null ? null : price;
  }

  setActiveStudies(studies: readonly ActiveStudy[]): void {
    this.activeStudies = studies.map((study) => ({ id: study.id, params: { ...study.params } }));
    this.paintStudies();
  }

  private paintStudies(): void {
    for (const series of this.studySeries) this.chart.removeSeries(series);
    this.studySeries = [];
    const price: { values: Array<number | null> }[] = [];
    const osc: { values: Array<number | null> }[] = [];
    for (const item of this.activeStudies) {
      const def = studyById(item.id);
      if (!def) continue;
      const lines = def.compute(this.lastCandles, item.params);
      (def.pane === "osc" ? osc : price).push(...lines);
    }
    const palette = [this.colors.accent, this.colors.up, this.colors.down, this.colors.ink, this.colors.muted];
    price.forEach((line, index) => {
      const series = this.chart.addSeries(LineSeries, {
        color: palette[index % palette.length],
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      series.setData(linePoints(this.lastCandles, line.values));
      this.studySeries.push(series);
    });
    let oscPane = this.chart.panes()[1];
    if (osc.length && !oscPane) {
      oscPane = this.chart.addPane();
      this.oscReady = true;
    }
    const panes = this.chart.panes();
    if (panes.length > 1) {
      const total = panes.reduce((sum, pane) => sum + pane.getHeight(), 0) || 640;
      panes[0].setHeight(Math.max(220, Math.round(total * 0.72)));
      panes[1].setHeight(Math.max(100, Math.round(total * 0.28)));
    }
    osc.forEach((line, index) => {
      const host = this.chart.panes()[1];
      if (!host) return;
      const series = host.addSeries(LineSeries, {
        color: palette[index % palette.length],
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: true,
      });
      series.setData(linePoints(this.lastCandles, line.values));
      this.studySeries.push(series);
    });
  }

  setOverlays(flags: OverlayFlags): void {
    this.vwap.applyOptions({ visible: flags.vwap });
    this.ema21.applyOptions({ visible: flags.ema21 });
    this.ema50.applyOptions({ visible: flags.ema50 });
    this.upper.applyOptions({ visible: flags.bands });
    this.lower.applyOptions({ visible: flags.bands });
    this.volume.applyOptions({ visible: flags.volume });
  }

  setCandles(candles: readonly Candle[], fit: boolean): void {
    const prevCount = this.lastCandles.length;
    this.lastCandles = candles.slice();
    const logical = this.chart.timeScale().getVisibleLogicalRange();
    const following = !logical || logical.to >= prevCount - 1.5 || fit;
    const shown = this.style === "heikin" ? heikinAshi(candles) : candles;
    const closes = shown.map((bar) => bar.close);
    const fast = ema(closes, EMA_FAST);
    const slow = ema(closes, EMA_SLOW);
    const ranges = atr(candles, ATR_PERIOD);
    const bands = stopBands(closes, ranges, ATR_MULT);
    const vwap = sessionVwap(candles);
    const ohlc = shown.map((bar) => ({
      time: toTime(bar.time),
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
    }));
    const showCandles = this.style === "candle" || this.style === "heikin";
    this.candles.applyOptions({ visible: showCandles });
    this.bars.applyOptions({ visible: this.style === "bar" });
    this.closeLine.applyOptions({ visible: this.style === "line" });
    this.area.applyOptions({ visible: this.style === "area" });
    this.candles.setData(ohlc);
    this.bars.setData(ohlc);
    this.closeLine.setData(ohlc.map((bar) => ({ time: bar.time, value: bar.close })));
    this.area.setData(ohlc.map((bar) => ({ time: bar.time, value: bar.close })));
    this.volume.setData(
      candles.map((bar) => ({
        time: toTime(bar.time),
        value: bar.volume,
        color: bar.close < bar.open ? this.colors.down : this.colors.muted,
      })),
    );
    this.vwap.setData(linePoints(candles, vwap));
    this.ema21.setData(linePoints(candles, fast));
    this.ema50.setData(linePoints(candles, slow));
    this.upper.setData(linePoints(candles, bands.upper));
    this.lower.setData(linePoints(candles, bands.lower));
    if (fit || this.followOnNext) {
      const bars = candles.length;
      const span = Math.min(180, bars);
      this.chart.timeScale().setVisibleLogicalRange({ from: bars - span, to: bars + 3 });
      this.followOnNext = false;
    } else if (!following && logical) {
      this.chart.timeScale().setVisibleLogicalRange(logical);
    }
    this.paintStudies();
    this.paintPine();
  }

  setPine(lines: readonly { pane: "price" | "osc"; values: Array<number | null> }[]): void {
    this.pineLines = lines.map((line) => ({ pane: line.pane, values: line.values.slice() }));
    this.paintPine();
  }

  private paintPine(): void {
    for (const series of this.pineSeries) this.chart.removeSeries(series);
    this.pineSeries = [];
    if (!this.pineLines.length || !this.lastCandles.length) return;
    if (this.pineLines.some((line) => line.pane === "osc") && this.chart.panes().length < 2) this.chart.addPane();
    const palette = [this.colors.accent, this.colors.ink, this.colors.up, this.colors.down];
    this.pineLines.forEach((line, index) => {
      const host = line.pane === "osc" ? this.chart.panes()[1] : this.chart.panes()[0];
      if (!host) return;
      const series = host.addSeries(LineSeries, {
        color: palette[index % palette.length],
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: true,
      });
      series.setData(linePoints(this.lastCandles, line.values));
      this.pineSeries.push(series);
    });
  }

  setPriceLines(lines: readonly PriceLineSpec[]): void {
    for (const line of this.priceLines) this.candles.removePriceLine(line);
    this.priceLines = [];
    for (const spec of lines) {
      if (!Number.isFinite(spec.price)) continue;
      const style = this.styleFor(spec.kind);
      this.priceLines.push(
        this.candles.createPriceLine({
          price: spec.price,
          title: spec.title,
          color: style.color,
          lineWidth: style.width,
          lineStyle: style.style,
          axisLabelVisible: spec.axisLabel !== false,
        }),
      );
    }
  }

  private styleFor(kind: LineKind): { color: string; style: LineStyle; width: 1 | 2 } {
    if (kind === "herd") return { color: this.colors.accent, style: LineStyle.Dashed, width: 1 };
    if (kind === "liq") return { color: this.colors.accent, style: LineStyle.Dotted, width: 1 };
    if (kind === "entry") return { color: this.colors.ink, style: LineStyle.Solid, width: 2 };
    if (kind === "wall") return { color: this.colors.muted, style: LineStyle.Dotted, width: 1 };
    return { color: this.colors.ink, style: LineStyle.Dashed, width: 1 };
  }

  onCrosshair(listener: (timeMs: number, price: number) => void): void {
    this.chart.subscribeCrosshairMove((param) => {
      if (typeof param.time !== "number") return;
      const row = param.seriesData.get(this.candles) as { close?: number } | undefined;
      listener(param.time * 1000, row?.close ?? this.lastCandles.at(-1)?.close ?? 0);
    });
  }

  showTime(timeMs: number, price: number): void {
    this.chart.setCrosshairPosition(price, toTime(timeMs), this.candles);
  }

  destroy(): void {
    this.chart.remove();
  }
}

export class CandlePane {
  private chart: IChartApi;
  private series: ISeriesApi<"Candlestick">;

  constructor(container: HTMLElement, colors: ThemeColors) {
    this.chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: colors.bg },
        textColor: colors.muted,
        fontFamily: '"IBM Plex Sans", sans-serif',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: { vertLines: { color: colors.grid }, horzLines: { color: colors.grid } },
      rightPriceScale: { borderColor: colors.rule },
      timeScale: { borderColor: colors.rule, timeVisible: true },
    });
    this.series = this.chart.addSeries(CandlestickSeries, {
      upColor: colors.bg,
      downColor: colors.down,
      borderUpColor: colors.up,
      borderDownColor: colors.down,
      wickUpColor: colors.up,
      wickDownColor: colors.down,
    });
  }

  setCandles(candles: readonly Candle[]): void {
    this.series.setData(
      candles.map((bar) => ({
        time: toTime(bar.time),
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
      })),
    );
    const span = Math.min(120, candles.length);
    this.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, candles.length - span), to: candles.length + 2 });
  }

  showTime(timeMs: number, price: number): void {
    this.chart.setCrosshairPosition(price, toTime(timeMs), this.series);
  }

  onCrosshair(listener: (timeMs: number, price: number) => void): void {
    this.chart.subscribeCrosshairMove((param) => {
      if (typeof param.time !== "number") return;
      const row = param.seriesData.get(this.series) as { close?: number } | undefined;
      if (row?.close === undefined) return;
      listener(param.time * 1000, row.close);
    });
  }

  destroy(): void {
    this.chart.remove();
  }
}
