export interface MasterPayload {
  sub: number;
  userId: number;
  telegramId: string | null;
  slug: string;
  epoch?: number;
}
