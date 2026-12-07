import { Predictor } from '../../core/prediction/Predictor.ts';
import { ScannableItem } from '../../core/scanning/ScannerEngine.ts';

export interface KeyboardCallbacks {
  onCommitWord: (word: string) => void;
  onSpeakSentence: () => void;
  onCloseKeyboard: () => void;
  onBufferChanged: (currentBuffer: string, suggestions: string[]) => void;
}

const KEY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', '⌫', 'ESPACIO'],
  ['á', 'é', 'í', 'ó', 'ú', '?'],
];

export class KeyboardView {
  private container: HTMLElement;
  private predictor: Predictor;
  private callbacks: KeyboardCallbacks;
  private currentBuffer = '';
  private previousWords: string[] = [];
  private suggestions: string[] = [];
  private items: ScannableItem[] = [];

  constructor(container: HTMLElement, predictor: Predictor, callbacks: KeyboardCallbacks) {
    this.container = container;
    this.predictor = predictor;
    this.callbacks = callbacks;
  }

  public open(previousWords: string[]): void {
    this.previousWords = [...previousWords];
    this.currentBuffer = '';
    this.refreshSuggestions();
    this.container.classList.remove('hidden');
  }

  public close(): void {
    this.container.classList.add('hidden');
  }

  public getScannableItems(): ScannableItem[] {
    return this.items;
  }

  private refreshSuggestions(): void {
    this.suggestions = this.predictor.getSuggestions(this.currentBuffer, this.previousWords, 5);
    this.buildScannableItems();
    this.render();
    this.callbacks.onBufferChanged(this.currentBuffer, this.suggestions);
  }

  private buildScannableItems(): void {
    const list: ScannableItem[] = [
      { id: 'kb-back-board', label: 'Volver al tablero' },
      { id: 'kb-speak', label: 'Hablar frase' },
    ];

    this.suggestions.forEach((word, idx) => {
      list.push({ id: `kb-sug-${idx}`, label: word });
    });

    KEY_ROWS.forEach((row) => {
      row.forEach((key) => {
        const spoken =
          key === '⌫' ? 'Borrar letra' : key === 'ESPACIO' ? 'Completar palabra' : key.toLowerCase();
        list.push({ id: `kb-key-${key}`, label: spoken });
      });
    });

    this.items = list;
  }

  public handleSelect(itemId: string): void {
    if (itemId === 'kb-back-board') {
      if (this.currentBuffer.trim()) {
        this.commitCurrentBuffer();
      }
      this.callbacks.onCloseKeyboard();
      return;
    }

    if (itemId === 'kb-speak') {
      if (this.currentBuffer.trim()) {
        this.commitCurrentBuffer();
      }
      this.callbacks.onSpeakSentence();
      return;
    }

    if (itemId.startsWith('kb-sug-')) {
      const idx = Number(itemId.replace('kb-sug-', ''));
      const chosen = this.suggestions[idx];
      if (chosen) {
        this.currentBuffer = '';
        this.previousWords.push(chosen);
        this.callbacks.onCommitWord(chosen);
        this.refreshSuggestions();
      }
      return;
    }

    if (itemId.startsWith('kb-key-')) {
      const key = itemId.replace('kb-key-', '');
      if (key === '⌫') {
        this.currentBuffer = this.currentBuffer.slice(0, -1);
      } else if (key === 'ESPACIO') {
        this.commitCurrentBuffer();
      } else {
        this.currentBuffer += key.toLowerCase();
      }
      this.refreshSuggestions();
    }
  }

  private commitCurrentBuffer(): void {
    const word = this.currentBuffer.trim();
    if (!word) return;
    this.currentBuffer = '';
    this.previousWords.push(word);
    this.callbacks.onCommitWord(word);
  }

  public highlightIndex(activeIndex: number): void {
    const nodes = this.container.querySelectorAll<HTMLElement>('[data-scan-idx]');
    nodes.forEach((el) => {
      const idx = Number(el.dataset.scanIdx);
      el.classList.toggle('active', idx === activeIndex);
    });
  }

  private render(): void {
    let scanCounter = 0;

    const topActionsHtml = `
      <div class="kb-top-actions">
        <button type="button" class="kb-btn action-back" data-scan-idx="${scanCounter++}" data-id="kb-back-board">⬅️ TABLERO</button>
        <div class="kb-buffer-box">${this.currentBuffer || '<span class="placeholder">Escribiendo...</span>'}</div>
        <button type="button" class="kb-btn action-speak" data-scan-idx="${scanCounter++}" data-id="kb-speak">🗣️ HABLAR</button>
      </div>
    `;

    const suggestionsHtml = `
      <div class="kb-suggestions">
        ${this.suggestions
          .map(
            (word, idx) =>
              `<button type="button" class="kb-btn kb-sug-btn" data-scan-idx="${scanCounter++}" data-id="kb-sug-${idx}">${word}</button>`
          )
          .join('')}
      </div>
    `;

    const rowsHtml = KEY_ROWS.map(
      (row) => `
        <div class="kb-row">
          ${row
            .map(
              (key) =>
                `<button type="button" class="kb-btn kb-key ${key === 'ESPACIO' ? 'wide' : ''}" data-scan-idx="${scanCounter++}" data-id="kb-key-${key}">${key}</button>`
            )
            .join('')}
        </div>
      `
    ).join('');

    this.container.innerHTML = `
      <div class="keyboard-wrapper">
        ${topActionsHtml}
        ${suggestionsHtml}
        <div class="kb-grid">${rowsHtml}</div>
      </div>
    `;

    this.container.querySelectorAll<HTMLElement>('[data-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (id) this.handleSelect(id);
      });
    });
  }
}