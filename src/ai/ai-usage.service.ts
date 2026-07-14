import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { User } from '../user/user.entity';
import {
  AiUsageSummary,
  EMPTY_AI_USAGE,
  UserAiUsage,
} from './types/ai-usage.types';
import {
  AI_BUDGET_EXCEEDED_MESSAGE,
  AI_GLOBAL_COST_LIMIT_USD_ENV,
  AI_USER_COST_LIMIT_USD_ENV,
  DEFAULT_AI_GLOBAL_COST_LIMIT_USD,
  DEFAULT_AI_USER_COST_LIMIT_USD,
} from '../common/constants/production-limits';

@Injectable()
export class AiUsageService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly configService: ConfigService,
  ) {}

  getRates() {
    return {
      inputPerMTok: parseFloat(
        this.configService.get<string>('AI_INPUT_COST_PER_MTOK') || '1',
      ),
      outputPerMTok: parseFloat(
        this.configService.get<string>('AI_OUTPUT_COST_PER_MTOK') || '5',
      ),
    };
  }

  getGlobalCostLimitUsd(): number {
    return parseFloat(
      this.configService.get<string>(AI_GLOBAL_COST_LIMIT_USD_ENV) ||
        String(DEFAULT_AI_GLOBAL_COST_LIMIT_USD),
    );
  }

  getUserCostLimitUsd(): number {
    return parseFloat(
      this.configService.get<string>(AI_USER_COST_LIMIT_USD_ENV) ||
        String(DEFAULT_AI_USER_COST_LIMIT_USD),
    );
  }

  async getGlobalTotalCostUsd(): Promise<number> {
    const rows = await this.userRepository.query(
      `SELECT COALESCE(SUM((u."aiUsage"->'costs'->>'total')::numeric), 0) AS total FROM users u`,
    );
    const total = parseFloat(rows?.[0]?.total ?? '0');
    return this.roundUsd(Number.isFinite(total) ? total : 0);
  }

  async assertAiBudgetAllowed(userId: string): Promise<void> {
    const globalLimit = this.getGlobalCostLimitUsd();
    const userLimit = this.getUserCostLimitUsd();
    const globalTotal = await this.getGlobalTotalCostUsd();
    const userUsage = await this.getUserUsage(userId);

    console.log(
      `[AI Budget] Global: $${globalTotal.toFixed(4)} / $${globalLimit} | ` +
        `User ${userId}: $${userUsage.costs.total.toFixed(4)} / $${userLimit}`,
    );

    if (globalTotal >= globalLimit) {
      throw new ServiceUnavailableException(AI_BUDGET_EXCEEDED_MESSAGE);
    }

    if (userUsage.costs.total >= userLimit) {
      throw new ServiceUnavailableException(AI_BUDGET_EXCEEDED_MESSAGE);
    }
  }

  calculateCosts(inputTokens: number, outputTokens: number) {
    const rates = this.getRates();
    const inputCost = (inputTokens / 1_000_000) * rates.inputPerMTok;
    const outputCost = (outputTokens / 1_000_000) * rates.outputPerMTok;
    const total = inputCost + outputCost;

    return {
      inputCost: this.roundUsd(inputCost),
      outputCost: this.roundUsd(outputCost),
      totalCost: this.roundUsd(total),
      rates,
    };
  }

  normalizeUsage(raw: UserAiUsage | null | undefined): UserAiUsage {
    if (!raw?.tokens || !raw?.costs) {
      const rates = this.getRates();
      return {
        tokens: { input: 0, output: 0 },
        costs: { input: 0, output: 0, total: 0 },
        rates,
      };
    }

    return {
      tokens: {
        input: raw.tokens.input ?? 0,
        output: raw.tokens.output ?? 0,
      },
      costs: {
        input: raw.costs.input ?? 0,
        output: raw.costs.output ?? 0,
        total: raw.costs.total ?? 0,
      },
      rates: raw.rates ?? this.getRates(),
    };
  }

  toSummary(raw: UserAiUsage | null | undefined): AiUsageSummary {
    const usage = this.normalizeUsage(raw);
    const rates = this.getRates();

    return {
      tokens: usage.tokens,
      costs: usage.costs,
      rates,
    };
  }

  extractUsageFromAnthropicResponse(response: {
    usage?: { input_tokens?: number; output_tokens?: number };
  }) {
    return {
      inputTokens: response.usage?.input_tokens ?? 0,
      outputTokens: response.usage?.output_tokens ?? 0,
    };
  }

  extractUsageFromHeaders(
    headers?: Headers | Record<string, string | string[] | undefined>,
  ) {
    if (!headers) {
      return { inputTokens: 0, outputTokens: 0 };
    }

    const normalized =
      headers instanceof Headers
        ? this.headersToRecord(headers)
        : headers;

    const input = this.readHeaderNumber(normalized, [
      'anthropic-input-tokens',
      'x-input-tokens',
    ]);
    const output = this.readHeaderNumber(normalized, [
      'anthropic-output-tokens',
      'x-output-tokens',
    ]);

    return { inputTokens: input, outputTokens: output };
  }

  async recordUsage(
    userId: string,
    inputTokens: number,
    outputTokens: number,
  ): Promise<AiUsageSummary> {
    if (inputTokens <= 0 && outputTokens <= 0) {
      return this.getUserUsage(userId);
    }

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      return this.toSummary(EMPTY_AI_USAGE);
    }

    const current = this.normalizeUsage(user.aiUsage);
    const delta = this.calculateCosts(inputTokens, outputTokens);

    const updated: UserAiUsage = {
      tokens: {
        input: current.tokens.input + inputTokens,
        output: current.tokens.output + outputTokens,
      },
      costs: {
        input: this.roundUsd(current.costs.input + delta.inputCost),
        output: this.roundUsd(current.costs.output + delta.outputCost),
        total: this.roundUsd(current.costs.total + delta.totalCost),
      },
      rates: delta.rates,
    };

    user.aiUsage = updated;
    await this.userRepository.save(user);

    return this.toSummary(updated);
  }

  async getUserUsage(userId: string): Promise<AiUsageSummary> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    return this.toSummary(user?.aiUsage);
  }

  private headersToRecord(headers: Headers): Record<string, string> {
    const record: Record<string, string> = {};
    headers.forEach((value, key) => {
      record[key] = value;
    });
    return record;
  }

  private readHeaderNumber(
    headers: Record<string, string | string[] | undefined>,
    keys: string[],
  ): number {
    for (const key of keys) {
      const direct = headers[key];
      const lower = headers[key.toLowerCase()];
      const value = direct ?? lower;
      if (value === undefined) continue;

      const parsed = parseInt(Array.isArray(value) ? value[0] : value, 10);
      if (!Number.isNaN(parsed)) return parsed;
    }
    return 0;
  }

  private roundUsd(value: number): number {
    return Math.round(value * 1_000_000) / 1_000_000;
  }
}
