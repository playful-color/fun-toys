/**
 * 【Canvas表示・レイアウト管理 Composable】
 * Canvasの基準サイズ、表示レイアウト、パンの範囲制限、
 * 線画の再描画を管理する。
 *
 * NOTE:
 * - 内部Canvasのサイズは線画の初期化時に設定する。
 * - リサイズ時はCSS表示サイズのみを変更し、縦横比と内部ピクセルを維持する。
 * - パンの移動範囲は内部Canvasの座標系を基準に制限する。
 * - 線画の再描画にはズーム倍率とパンを反映する。
 */

import { ref, type Ref } from 'vue';
import type { Character, PaintingScene } from '@/types/painter';

interface Props {
  characters: Character[];
}

export interface CanvasDisplayLayout {
  fit: number;
  left: number;
  top: number;
}

export function useCanvas(
  props: Props,
  canvasWrapper: Ref<HTMLElement | null>,
  lineCanvas: Ref<HTMLCanvasElement | null>,
  paintCanvas: Ref<HTMLCanvasElement | null>,
  scale: Ref<number>,
  panX: Ref<number>,
  panY: Ref<number>
) {
  const displayLayout = ref<CanvasDisplayLayout>({ fit: 1, left: 0, top: 0 });

  function measureWrapper(): { width: number; height: number } | null {
    const rect = canvasWrapper.value?.getBoundingClientRect();
    if (!rect || rect.width < 1 || rect.height < 1) return null;
    return { width: Math.floor(rect.width), height: Math.floor(rect.height) };
  }

  // 新しい線画の初期化時のみ、内部Canvasのサイズを設定する。
  function setDocumentSize(
    scene: Pick<PaintingScene, 'width' | 'height'>
  ): void {
    for (const canvas of [lineCanvas.value, paintCanvas.value]) {
      if (!canvas) continue;
      if (canvas.width !== scene.width) canvas.width = scene.width;
      if (canvas.height !== scene.height) canvas.height = scene.height;
    }
  }

  // リサイズ時はCSS表示だけを変更する。縦横比と内部ピクセルを維持する。
  function fitToWrapper(extraCanvas?: HTMLCanvasElement | null): void {
    const view = measureWrapper();
    const canvas = paintCanvas.value;
    if (!view || !canvas?.width || !canvas.height) return;
    const fit = Math.min(
      view.width / canvas.width,
      view.height / canvas.height
    );
    const width = canvas.width * fit;
    const height = canvas.height * fit;
    const left = (view.width - width) / 2;
    const top = (view.height - height) / 2;
    for (const layer of [lineCanvas.value, canvas, extraCanvas]) {
      if (!layer) continue;
      layer.style.width = `${width}px`;
      layer.style.height = `${height}px`;
      layer.style.left = `${left}px`;
      layer.style.top = `${top}px`;
    }
    displayLayout.value = { fit, left, top };
  }

  // パンの単位は内部Canvasのピクセル。CSS上の余白は描画範囲に含めない。
  function clampPan(): void {
    const canvas = lineCanvas.value;
    if (!canvas) return;
    const minX = Math.min(0, canvas.width * (1 - scale.value));
    const minY = Math.min(0, canvas.height * (1 - scale.value));
    panX.value = Math.min(0, Math.max(panX.value, minX));
    panY.value = Math.min(0, Math.max(panY.value, minY));
  }

  // ズーム・パンを反映して線画を再描画する。
  function redrawLineCanvas(): void {
    const canvas = lineCanvas.value;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale.value, 0, 0, scale.value, panX.value, panY.value);
    for (const ch of props.characters) {
      if (ch.img.complete && ch.img.naturalWidth > 0)
        ctx.drawImage(ch.img, ch.x, ch.y, ch.width, ch.height);
    }
  }

  return {
    measureWrapper,
    setDocumentSize,
    fitToWrapper,
    displayLayout,
    clampPan,
    redrawLineCanvas,
  };
}
