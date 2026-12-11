/** A fixed-size list that drops the oldest item when full. Holds the live chart history. */
export class LiveSeries<T> {
  private readonly items: T[] = [];

  constructor(private readonly capacity: number) {}

  push(item: T): void {
    this.items.push(item);
    if (this.items.length > this.capacity) this.items.splice(0, this.items.length - this.capacity);
  }

  /** Oldest first. A copy, so callers cannot change the series. */
  toArray(): T[] {
    return [...this.items];
  }

  get latest(): T | undefined {
    return this.items[this.items.length - 1];
  }
}
