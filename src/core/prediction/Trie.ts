export interface WordEntry {
  word: string;
  weight: number;
}

class TrieNode {
  children = new Map<string, TrieNode>();
  /** Almacena la palabra canónica (con acentos) y su peso si este nodo termina una palabra */
  word: string | null = null;
  weight = 0;
}

/**
 * Elimina diacríticos para permitir buscar sin acentos (ej. "mama" -> "mamá"),
 * preservando la 'ñ' del español.
 */
export function normalizeForSearch(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/ñ/g, "__ENIE__")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/__ENIE__/g, "ñ");
}

export class Trie {
  private root = new TrieNode();
  private wordWeights = new Map<string, number>();

  public insert(word: string, weight = 1): void {
    const cleanWord = word.toLowerCase().trim();
    if (!cleanWord) return;

    const currentWeight = (this.wordWeights.get(cleanWord) ?? 0) + weight;
    this.wordWeights.set(cleanWord, currentWeight);

    const key = normalizeForSearch(cleanWord);
    let node = this.root;

    for (const char of key) {
      let next = node.children.get(char);
      if (!next) {
        next = new TrieNode();
        node.children.set(char, next);
      }
      node = next;
    }

    node.word = cleanWord;
    node.weight = currentWeight;
  }

  public boostWord(word: string, delta = 3): void {
    this.insert(word, delta);
  }

  public predictPrefix(prefix: string, limit = 5): string[] {
    const normalizedPrefix = normalizeForSearch(prefix);
    if (!normalizedPrefix) return [];

    let node: TrieNode | undefined = this.root;
    for (const char of normalizedPrefix) {
      node = node.children.get(char);
      if (!node) return [];
    }

    const matches: WordEntry[] = [];
    this.collectWords(node, matches);

    matches.sort((a, b) => {
      if (b.weight !== a.weight) return b.weight - a.weight;
      return a.word.localeCompare(b.word, "es");
    });

    return matches.slice(0, limit).map((m) => m.word);
  }

  private collectWords(node: TrieNode, results: WordEntry[]): void {
    if (node.word) {
      results.push({ word: node.word, weight: node.weight });
    }
    for (const child of node.children.values()) {
      this.collectWords(child, results);
    }
  }
}
