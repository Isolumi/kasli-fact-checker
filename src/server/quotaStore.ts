export interface QuotaStore {
  consume(userId: string): Promise<boolean>;
  getRemaining(userId: string): Promise<number>;
}

interface UsageBucket {
  day: string;
  count: number;
}

export class MemoryQuotaStore implements QuotaStore {
  private readonly usage = new Map<string, UsageBucket>();

  constructor(private readonly dailyLimit: number) {
    if (!Number.isInteger(dailyLimit) || dailyLimit <= 0) {
      throw new Error("dailyLimit must be a positive finite integer.");
    }
  }

  async consume(userId: string): Promise<boolean> {
    const bucket = this.getBucket(userId);

    if (bucket.count >= this.dailyLimit) {
      return false;
    }

    bucket.count += 1;
    this.usage.set(userId, bucket);
    return true;
  }

  async getRemaining(userId: string): Promise<number> {
    const bucket = this.getBucket(userId);
    return Math.max(0, this.dailyLimit - bucket.count);
  }

  private getBucket(userId: string): UsageBucket {
    const today = new Date().toISOString().slice(0, 10);
    const existing = this.usage.get(userId);

    if (existing?.day === today) {
      return existing;
    }

    return { day: today, count: 0 };
  }
}
