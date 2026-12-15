type Waiter = { bucketId: string, limit: number, resolve: (acquired: boolean) => void }

export class PendingDataControlInMemory implements PendingDataControl {
  public size = 0
  private buckets = new Map<string, number>()
  private waiters: Waiter[] = []

  increment(bucketId: string, value = 1): void {
    this.size += value
    const current = this.buckets.get(bucketId) ?? 0
    this.buckets.set(bucketId, current + value)
  }

  decrement(bucketId: string, value = 1): void {
    this.size -= value
    const current = this.buckets.get(bucketId) ?? 0
    this.buckets.set(bucketId, current - value)
    this.admitWaiters()
  }

  releaseSlot(bucketId: string): void {
    if (!this.buckets.has(bucketId)) {
      return
    }
    this.decrement(bucketId)
  }

  destroyBucket(bucketId: string): void {
    const inBucket = this.buckets.get(bucketId) ?? 0
    this.size -= inBucket
    this.buckets.delete(bucketId)
    // Settle torn-down waiters as false so suspended generators can close cleanly.
    const canceled = this.waiters.filter((waiter) => waiter.bucketId === bucketId)
    this.waiters = this.waiters.filter((waiter) => waiter.bucketId !== bucketId)
    canceled.forEach((waiter) => waiter.resolve(false))
    this.admitWaiters()
  }

  acquireSlot(bucketId: string, limit: number): Promise<boolean> {
    if (this.size < limit) {
      this.increment(bucketId)
      return Promise.resolve(true)
    }
    return new Promise((resolve) => {
      this.waiters.push({ bucketId, limit, resolve })
    })
  }

  private admitWaiters(): void {
    while (this.waiters.length > 0 && this.size < this.waiters[0].limit) {
      const waiter = this.waiters.shift() as Waiter
      this.increment(waiter.bucketId)
      waiter.resolve(true)
    }
  }
}

export type PendingDataControl = {
  size: number
  increment: (bucketId: string, value?: number) => void
  decrement: (bucketId: string, value?: number) => void
  releaseSlot: (bucketId: string) => void
  destroyBucket: (bucketId: string) => void
  acquireSlot: (bucketId: string, limit: number) => Promise<boolean>
}
