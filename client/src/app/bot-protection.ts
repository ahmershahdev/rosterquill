export interface BotProof {
  website: string;
  version?: "v2" | "v3";
  token?: string;
}

export interface BotController {
  proof(website: string): Promise<BotProof>;
  requireChallenge(): Promise<void>;
  reset(): void;
  dispose(): void;
}

declare global {
  interface Window {
    rqBotProtection: {
      create(container: HTMLElement, action: string): BotController;
    };
  }
}
