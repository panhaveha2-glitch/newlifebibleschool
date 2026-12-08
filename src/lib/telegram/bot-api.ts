import 'server-only';
import type {
  TelegramAnswerCallbackParams,
  TelegramBotClient,
  TelegramEditMessageParams,
  TelegramInlineKeyboardMarkup,
  TelegramReplyKeyboardMarkup,
  TelegramReplyMarkup,
  TelegramSendMessageParams,
} from './bot-types';

type TelegramApiResponse<T = unknown> = {
  ok: boolean;
  result?: T;
  error_code?: number;
  description?: string;
};

type FetchLike = typeof fetch;

function hasStyledButtons(markup?: TelegramReplyMarkup): boolean {
  if (!markup) return false;
  if ('inline_keyboard' in markup) {
    return markup.inline_keyboard.some(row => row.some(btn => Boolean(btn.style)));
  }
  return markup.keyboard.some(row => row.some(btn => Boolean(btn.style)));
}

export function stripButtonStyles<T extends TelegramReplyMarkup>(markup: T): T {
  if ('inline_keyboard' in markup) {
    const inline_keyboard = markup.inline_keyboard.map(row =>
      row.map(btn => {
        const copy = {...btn};
        delete copy.style;
        return copy;
      }),
    );
    return {...markup, inline_keyboard} satisfies TelegramInlineKeyboardMarkup as T;
  }
  const keyboard = markup.keyboard.map(row =>
    row.map(btn => {
      const copy = {...btn};
      delete copy.style;
      return copy;
    }),
  );
  return {...markup, keyboard} satisfies TelegramReplyKeyboardMarkup as T;
}

function isStyleUnsupportedError(res: TelegramApiResponse): boolean {
  if (res.error_code !== 400 || !res.description) return false;
  return /\bstyle\b|button_style/i.test(res.description);
}

async function callTelegramApi<T>(
  botToken: string,
  method: string,
  payload: unknown,
  fetchImpl: FetchLike,
): Promise<TelegramApiResponse<T>> {
  const token = botToken.trim();
  if (!token) {
    return {ok: false, error_code: 500, description: 'Bot token not configured'};
  }

  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });

    const json = (await res.json().catch(() => null)) as TelegramApiResponse<T> | null;
    if (!json || typeof json.ok !== 'boolean') {
      return {ok: false, error_code: res.status || 502, description: 'Invalid response from Telegram API'};
    }
    return json;
  } catch (error) {
    const message = error instanceof Error ? error.name : 'Network error';
    return {ok: false, error_code: 504, description: `Telegram API request failed (${message})`};
  }
}

export function createTelegramBotClient(botToken: string, fetchImpl: FetchLike = fetch): TelegramBotClient {
  return {
    async sendMessage(params: TelegramSendMessageParams) {
      let result = await callTelegramApi<{message_id?: number}>(botToken, 'sendMessage', params, fetchImpl);
      if (!result.ok && params.reply_markup && hasStyledButtons(params.reply_markup) && isStyleUnsupportedError(result)) {
        result = await callTelegramApi<{message_id?: number}>(
          botToken,
          'sendMessage',
          {...params, reply_markup: stripButtonStyles(params.reply_markup)},
          fetchImpl,
        );
      }
      if (!result.ok) {
        console.error(`[telegram-bot] sendMessage failed (${result.error_code ?? 'unknown'}): ${result.description ?? ''}`);
        return {ok: false};
      }
      return {ok: true, message_id: result.result?.message_id};
    },

    async editMessageText(params: TelegramEditMessageParams) {
      let result = await callTelegramApi<{message_id?: number}>(botToken, 'editMessageText', params, fetchImpl);
      if (!result.ok && params.reply_markup && hasStyledButtons(params.reply_markup) && isStyleUnsupportedError(result)) {
        result = await callTelegramApi<{message_id?: number}>(
          botToken,
          'editMessageText',
          {...params, reply_markup: stripButtonStyles(params.reply_markup)},
          fetchImpl,
        );
      }
      if (!result.ok) {
        if (result.description && /message is not modified/i.test(result.description)) {
          return {ok: true, notModified: true};
        }
        return {ok: false, failed: true};
      }
      return {ok: true};
    },

    async answerCallbackQuery(params: TelegramAnswerCallbackParams) {
      const result = await callTelegramApi<boolean>(botToken, 'answerCallbackQuery', params, fetchImpl);
      return {ok: result.ok};
    },
  };
}
