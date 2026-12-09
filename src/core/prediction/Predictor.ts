import { Trie } from "./Trie.ts";

export interface PredictionSnapshot {
  version?: 2;
  learnedWords: Record<string, number>;
  bigrams: Record<string, Record<string, number>>;
}

const CORE_SPANISH_WORDS: Array<[string, number]> = [
  ["yo", 120],
  ["tú", 85],
  ["él", 60],
  ["ella", 60],
  ["nosotros", 55],
  ["quiero", 115],
  ["necesito", 110],
  ["estoy", 105],
  ["tengo", 100],
  ["puedo", 95],
  ["voy", 90],
  ["dame", 85],
  ["ayuda", 110],
  ["agua", 105],
  ["comer", 90],
  ["beber", 75],
  ["ir", 85],
  ["ver", 70],
  ["hacer", 75],
  ["decir", 65],
  ["sí", 120],
  ["no", 120],
  ["hola", 95],
  ["adiós", 80],
  ["gracias", 105],
  ["por favor", 100],
  ["bien", 95],
  ["mal", 80],
  ["feliz", 85],
  ["triste", 80],
  ["cansado", 85],
  ["cansada", 85],
  ["dolor", 95],
  ["baño", 100],
  ["casa", 90],
  ["mamá", 100],
  ["papá", 100],
  ["hoy", 85],
  ["ahora", 90],
  ["más", 85],
  ["mucho", 80],
  ["poco", 70],
  ["qué", 90],
  ["cómo", 80],
  ["dónde", 80],
  ["cuándo", 70],
  ["por qué", 75],
  ["porque", 70],
  ["con", 75],
  ["para", 80],
  ["en", 75],
  ["de", 75],
  ["a", 75],
  ["el", 75],
  ["la", 75],
  ["los", 70],
  ["las", 70],
  ["un", 70],
  ["una", 70],
  ["mi", 85],
  ["tu", 70],
  ["algo", 70],
  ["todo", 75],
  ["nada", 70],
  ["espera", 80],
  ["listo", 75],
  ["lista", 75],
  ["frío", 75],
  ["calor", 75],
];

const SEED_BIGRAMS: Record<string, Record<string, number>> = {
  yo: { quiero: 25, necesito: 22, estoy: 20, tengo: 18, puedo: 16, voy: 15 },
  quiero: { agua: 20, ir: 18, comer: 18, ver: 14, ayuda: 15, descansar: 12 },
  necesito: { ayuda: 25, ir: 20, agua: 18, descanso: 14, hablar: 12 },
  estoy: {
    bien: 22,
    cansado: 16,
    cansada: 16,
    feliz: 15,
    triste: 14,
    listo: 12,
    lista: 12,
  },
  tengo: { hambre: 18, sed: 18, frío: 16, calor: 16, dolor: 18, sueño: 15 },
  puedo: { ir: 18, ver: 15, tener: 14, salir: 12, hablar: 12 },
  voy: { a: 20, al: 18, para: 14 },
  ir: { al: 22, a: 18 },
  ir_al: { baño: 30 },
  ir_a: { casa: 20, dormir: 16, comer: 15 },
};

export class Predictor {
  private trie = new Trie();
  private bigrams = new Map<string, Map<string, number>>();
  private learnedWords = new Map<string, number>();
  private learnedBigrams = new Map<string, Map<string, number>>();

  constructor(snapshot?: PredictionSnapshot) {
    for (const [word, weight] of CORE_SPANISH_WORDS) {
      this.trie.insert(word, weight);
    }

    for (const [prev, nextMap] of Object.entries(SEED_BIGRAMS)) {
      for (const [next, count] of Object.entries(nextMap)) {
        this.addBigramTo(this.bigrams, prev, next, count);
      }
    }

    if (snapshot) {
      this.loadSnapshot(snapshot);
    }
  }

  public loadSnapshot(snapshot: PredictionSnapshot): void {
    for (const [word, weight] of Object.entries(snapshot.learnedWords)) {
      this.addLearnedWord(word, weight);
    }

    const isLegacySnapshot = snapshot.version !== 2;
    for (const [prev, nextMap] of Object.entries(snapshot.bigrams)) {
      for (const [next, count] of Object.entries(nextMap)) {
        const seedWeight = isLegacySnapshot
          ? (SEED_BIGRAMS[prev]?.[next] ?? 0)
          : 0;
        const learnedWeight = count - seedWeight;
        if (learnedWeight > 0) {
          this.recordLearnedBigram(prev, next, learnedWeight);
        }
      }
    }
  }

  public exportSnapshot(): PredictionSnapshot {
    const bigramsObj: Record<string, Record<string, number>> = {};
    for (const [prev, map] of this.learnedBigrams.entries()) {
      bigramsObj[prev] = Object.fromEntries(map.entries());
    }
    return {
      version: 2,
      learnedWords: Object.fromEntries(this.learnedWords),
      bigrams: bigramsObj,
    };
  }

  /**
   * Devuelve sugerencias según el contexto actual:
   * - Si `currentPrefix` tiene letras, autocompleta por prefijo.
   * - Si `currentPrefix` está vacío, sugiere siguientes palabras según las últimas palabras dichas.
   */
  public getSuggestions(
    currentPrefix: string,
    previousWords: string[],
    limit = 5,
  ): string[] {
    const trimmed = currentPrefix.trim();
    if (trimmed.length > 0) {
      return this.trie.predictPrefix(trimmed, limit);
    }

    if (previousWords.length === 0) {
      return ["yo", "quiero", "necesito", "estoy", "ayuda"].slice(0, limit);
    }

    const lastWord = previousWords[previousWords.length - 1].toLowerCase();
    const prevTwo =
      previousWords.length >= 2
        ? `${previousWords[previousWords.length - 2].toLowerCase()}_${lastWord}`
        : null;

    const candidates = new Map<string, number>();

    if (prevTwo) {
      const twoMap = this.bigrams.get(prevTwo);
      if (twoMap) {
        for (const [word, score] of twoMap.entries()) {
          candidates.set(word, (candidates.get(word) ?? 0) + score * 1.5);
        }
      }
    }

    const oneMap = this.bigrams.get(lastWord);
    if (oneMap) {
      for (const [word, score] of oneMap.entries()) {
        candidates.set(word, (candidates.get(word) ?? 0) + score);
      }
    }

    const ranked = Array.from(candidates.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([word]) => word);

    if (ranked.length >= limit) {
      return ranked;
    }

    // Completa con palabras frecuentes de inicio si hay pocas coincidencias de bigrama
    const fallback = ["por favor", "ahora", "mucho", "bien", "sí", "no"];
    for (const fb of fallback) {
      if (!ranked.includes(fb)) {
        ranked.push(fb);
      }
      if (ranked.length === limit) break;
    }

    return ranked;
  }

  /** Registra una palabra o frase completa para mejorar futuras predicciones */
  public learnSentence(words: string[]): void {
    const cleaned = words
      .map((w) => w.trim().toLowerCase())
      .filter((w) => w.length > 0);

    for (let i = 0; i < cleaned.length; i++) {
      const word = cleaned[i];
      this.addLearnedWord(word, 2);

      if (i > 0) {
        this.recordLearnedBigram(cleaned[i - 1], word, 2);
      }
      if (i > 1) {
        this.recordLearnedBigram(
          `${cleaned[i - 2]}_${cleaned[i - 1]}`,
          word,
          3,
        );
      }
    }
  }

  public recordBigram(prev: string, next: string, weight = 1): void {
    this.recordLearnedBigram(prev, next, weight);
  }

  private addLearnedWord(word: string, weight: number): void {
    const normalizedWord = word.toLowerCase().trim();
    if (!normalizedWord) return;

    this.trie.insert(normalizedWord, weight);
    this.learnedWords.set(
      normalizedWord,
      (this.learnedWords.get(normalizedWord) ?? 0) + weight,
    );
  }

  private recordLearnedBigram(prev: string, next: string, weight: number): void {
    this.addBigramTo(this.bigrams, prev, next, weight);
    this.addBigramTo(this.learnedBigrams, prev, next, weight);
  }

  private addBigramTo(
    target: Map<string, Map<string, number>>,
    prev: string,
    next: string,
    weight: number,
  ): void {
    const p = prev.toLowerCase().trim();
    const n = next.toLowerCase().trim();
    if (!p || !n) return;

    let map = target.get(p);
    if (!map) {
      map = new Map<string, number>();
      target.set(p, map);
    }
    map.set(n, (map.get(n) ?? 0) + weight);
  }
}
