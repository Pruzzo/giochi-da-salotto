// Tutti i numeri dell'auto in un posto solo. Con ?debug=1 si cambiano dal pannello mentre si guida.
// Utilitaria bianca a 5 porte, proporzioni da Polo di sesta serie (senza riprodurne il design).

export const carConfig = {
  // ---------- forma (m) ----------
  length: 4.05,
  width: 1.75,
  height: 1.46,
  wheelbase: 2.55,
  track: 1.50, // carreggiata, da centro ruota a centro ruota
  wheelRadius: 0.31, // ruote da 62 cm
  /** GLB con licenza d'uso valida da mettere al posto del modello disegnato; null = modello procedurale. */
  modelUrl: null as string | null,

  // ---------- telaio ----------
  mass: 1150, // kg
  comDrop: 0.2, // baricentro abbassato rispetto al centro del box (m)
  comForward: 0.22, // e spostato in avanti: il motore è davanti (circa 60 % del peso sull'asse anteriore)
  angularDamping: 0.6,

  // ---------- sospensioni ----------
  restLength: 0.3, // corsa a riposo, dall'attacco al centro ruota scarico (m)
  stiffness: 26000, // N/m per ruota: circa 1,5 Hz
  damping: 2400, // N·s/m per ruota
  maxSuspensionForce: 16000, // N

  // ---------- motore e freni ----------
  engineForce: 4300, // N alle ruote, partendo da fermi: circa 3,7 m/s²
  power: 48000, // W: oltre una certa velocità comanda la potenza
  topSpeed: 25, // m/s, 90 km/h: oltre si taglia il gas
  brakeForce: 10500, // N in tutto
  reverseForce: 3200,
  topReverse: 6, // m/s
  rolling: 180, // N di resistenza al rotolamento
  drag: 0.42, // N/(m/s)²: resistenza dell'aria

  // ---------- sterzo ----------
  maxSteer: 0.62, // rad a passo d'uomo
  steerFade: 9, // m/s: a questa velocità lo sterzo massimo è dimezzato
  steerRate: 2.6, // rad/s: quanto velocemente gira il volante
  steerReturn: 4.5, // rad/s: quanto velocemente torna dritto

  // ---------- aderenza ----------
  gripFront: 1.15, // coefficiente di attrito (μ)
  gripRear: 1.1,
  lateralStiffness: 4200, // N per m/s di scivolamento laterale, per ruota
  rollInfluence: 0.25, // 0: le forze laterali spingono al baricentro (non si ribalta), 1: al suolo

  // ---------- aiuti alla guida (attivi per i comandi touch) ----------
  traction: true, // controllo di trazione: in curva il motore spinge solo quanto lascia l'aderenza laterale
  stability: 0.65, // 0..1: frena la rotazione quando l'auto gira più di quanto chiede lo sterzo
  antiRoll: 0.8, // 0..1: tiene dritta l'auto in curva e sulle cunette
  autoRight: true, // rimette in piedi l'auto se si ribalta

  // ---------- trazione e derapata (cambiano con l'auto scelta, vedi carChoice.ts) ----------
  rearDrive: false, // trazione posteriore
  drift: 0, // 0..1: quanta aderenza perde il retrotreno quando si sterza forte in velocità (0 = niente derapata)
  driftSpeed: 9, // m/s: sotto questa velocità non si entra in derapata
  driftAngle: 0.55, // rad: angolo di derapata oltre il quale l'aiuto riporta il muso verso la strada
  counterSteer: 0, // 0..1: in derapata le ruote davanti controsterzano da sole
};

export type CarConfig = typeof carConfig;

/** Le voci regolabili dal pannello di debug: [chiave, minimo, massimo, passo]. */
export const TUNABLE: [keyof CarConfig, number, number, number][] = [
  ['engineForce', 2000, 12000, 100],
  ['power', 20000, 120000, 1000],
  ['topSpeed', 10, 45, 0.5],
  ['brakeForce', 3000, 20000, 250],
  ['maxSteer', 0.2, 0.9, 0.01],
  ['steerFade', 2, 30, 0.5],
  ['steerRate', 0.5, 8, 0.1],
  ['gripFront', 0.4, 2, 0.05],
  ['gripRear', 0.4, 2, 0.05],
  ['lateralStiffness', 500, 12000, 100],
  ['rollInfluence', 0, 1, 0.05],
  ['stiffness', 8000, 60000, 500],
  ['damping', 500, 8000, 100],
  ['stability', 0, 1, 0.05],
  ['antiRoll', 0, 1, 0.05],
  ['drag', 0, 2, 0.02],
  ['drift', 0, 1, 0.05],
  ['driftSpeed', 3, 20, 0.5],
  ['driftAngle', 0.2, 1.2, 0.05],
  ['counterSteer', 0, 1, 0.05],
];
