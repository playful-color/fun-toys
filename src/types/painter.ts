/**
 * 【ぬり絵共通型定義】
 * 色・座標・キャラクター・描画操作・描画履歴管理に関する
 * 共通の型を定義する。
 *
 * NOTE:
 * - カラー情報はRGBA形式で統一する。
 * - 描画シーンの基準サイズはCanvasの表示サイズと分離する。
 * - ブラシ描画とバケツ塗りをPaintActionのUnion型で管理する。
 * - UI・描画処理・Store間で共通の型定義を使用する。
 */

/** アプリ共通のRGBAカラー型：UI、ブラシ、バケツ塗りのすべての色彩基準として共有 */
export interface Color {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** キャラクター描画モデル：画像の実体（HTMLImageElement）とCanvas上のレイアウト・配置情報を一元管理 */
export interface Character {
  img: HTMLImageElement;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 描画開始時の基準サイズと線画ID。表示サイズとは独立。 */
export interface PaintingScene {
  key: string;
  width: number;
  height: number;
}

/** Canvas上の共通2次元座標モデル */
export interface Point {
  x: number;
  y: number;
}

/** ブラシの描画アルゴリズムを切り替える識別子（normal: 通常ペン / marker: 透過・重ね塗り） */
export type BrushType = 'normal' | 'marker';

/** ユーザーの1回の連続したストローク（描画操作）を保持するモデル：Undo/Redoの最小単位 */
export interface BrushAction {
  type: 'brush';
  points: Point[];
  color: Color;
  size: number;
  isEraser: boolean;
  brushType: BrushType;

  // 描画方式のバージョン（未指定は旧描画方式）
  renderVersion?: 1 | 2;

  startColor?: Color; // NOTE: グラデーションや補助機能を見据えた将来的な拡張枠（現状未使用）
}

/** 塗りつぶし領域の横方向に連続したピクセル範囲 */
export interface BucketFillSpan {
  x: number;
  y: number;
  width: number;
}

/** 縁補完の範囲と、その位置にある元のブラシ色 */
export interface BucketFillFringeSpan extends BucketFillSpan {
  // 各ピクセルのRGBA値を横方向の順番で保持する。
  brushRgba: number[];

  // 各ピクセルにおけるブラシの被覆率（0～255）。
  brushCoverage?: number[];
}

/** 縮小・移動時に縁と接続するブラシ側の元の描画ピクセル */
export interface BucketFillJoinSpan extends BucketFillSpan {
  rgba: number[];
}

/** バケツ操作時に確定した塗りつぶし範囲 */
export interface BucketFillArea {
  spans: BucketFillSpan[];
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };

  // ブラシの半透明の縁を補完するためのデータ。
  fringeSpans?: BucketFillFringeSpan[];

  // 表示時の縁との接続に使う。基準座標の描画・領域判定には使わない。
  joinSpans?: BucketFillJoinSpan[];
}

/** ピクセル単位の塗りつぶし操作モデル：Undo/Redoの単位として扱う */
export interface BucketAction {
  type: 'bucket';
  startPoint: Point;
  fillColor: Color;

  // 自由描画の塗りつぶし範囲（未指定は従来の領域判定）
  fillArea?: BucketFillArea;
}

/** すべての描画操作を「1つの時系列履歴」として一元管理するためのUnion型（PainterStoreで使用） */
export type PaintAction = BrushAction | BucketAction;

/**
 * 【ペインターデータ管理コア（Store）】
 * アプリ全体の描画履歴、現在の再生位置（インデックス）、Undo/Redo、永続化（保存/復元）を司る中心的な状態管理インターフェース。
 */
export interface PainterStore {
  isPainting: boolean;
  actions: PaintAction[];
  actionIndex: number;
  currentAction: PaintAction | null;

  addAction(action: PaintAction): void;
  undo(): void;
  redo(): void;
  save(): void;
  restore(): void | Promise<void>;
}
