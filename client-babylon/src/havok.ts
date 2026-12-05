// Havok: il motore fisico è un file .wasm da 2 MB servito accanto alla pagina.
// Si carica una volta sola anche se la scena viene ricostruita.
import HavokPhysics from '@babylonjs/havok';
import wasmUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url';

let ready: Promise<any> | null = null;

export function loadHavok(): Promise<any> {
  ready ??= HavokPhysics({ locateFile: () => wasmUrl });
  return ready;
}
