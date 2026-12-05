import { DEFAULT_RATES, calculateCakePrice } from '@/lib/cakePricingRules';

const CONFIGURED_API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const AI_API_BASE_URL = CONFIGURED_API_BASE_URL || '/api';

const GUEST_SESSION_KEY = 'cake_ai_sandbox_guest_session';
const getGuestSessionId = () => {
  try {
    let id = sessionStorage.getItem(GUEST_SESSION_KEY);
    if (!id) {
      id = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
          });
      sessionStorage.setItem(GUEST_SESSION_KEY, id);
    }
    return id;
  } catch {
    return '00000000-0000-4000-8000-000000000001';
  }
};

const cakeAiHeaders = () => ({
  'Content-Type': 'application/json',
  'X-AI-Guest-Session': getGuestSessionId(),
});

const aiRetryText = (status, retryAfter) =>
  status === 429 && retryAfter ? ` Try again in ${Math.ceil(retryAfter)} seconds.` : '';

const parseJsonResponse = async (response) => {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || data.message || `Request failed (${response.status})`);
  }
  return data;
};

function buildLocalQuote(config = {}) {
  const quote = calculateCakePrice(config, DEFAULT_RATES);
  return {
    pricingVersion: 1,
    publicationReason: '',
    currency: 'PHP',
    effectiveAt: new Date().toISOString(),
    lineItems: quote.lineItems,
    totalMinor: quote.totalMinor,
    warnings: quote.warnings,
    changes: null,
  };
}

export const pricingApi = {
  quoteCake: async (config, platform = 'mamshie-bakery') => {
    if (CONFIGURED_API_BASE_URL) {
      try {
        const response = await fetch(`${CONFIGURED_API_BASE_URL}/pricing/quote`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ platform, config }),
        });
        return await parseJsonResponse(response);
      } catch {
        // Fall back to the built-in local pricing engine when remote backend is unreachable
      }
    }
    return buildLocalQuote(config);
  },
};

const cakeAiLimitResponse = async (response) => {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || data.message || `Cake AI request failed (${response.status})`);
    if (data.code?.startsWith('AI_') || [400, 401, 403, 429, 503].includes(response.status)) {
      error.validationMessage = `${data.error || data.message || 'Cake AI is unavailable.'}${aiRetryText(response.status, data.retryAfter)}`;
    }
    throw error;
  }
  return data;
};

export const cakeAiApi = {
  beginTurn: async () =>
    cakeAiLimitResponse(
      await fetch(`${AI_API_BASE_URL}/cake-ai/turn`, {
        method: 'POST',
        headers: cakeAiHeaders(),
      })
    ),

  endTurn: async (turnId) =>
    fetch(`${AI_API_BASE_URL}/cake-ai/turn/${encodeURIComponent(turnId)}`, {
      method: 'DELETE',
      headers: cakeAiHeaders(),
      keepalive: true,
      signal: AbortSignal.timeout(5000),
    }).catch(() => {}),

  describeReference: async (image, prompt, signal, turnId) => {
    const response = await fetch(`${AI_API_BASE_URL}/cake-ai/reference`, {
      method: 'POST',
      headers: cakeAiHeaders(),
      body: JSON.stringify({ image, prompt, turnId }),
      signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw Object.assign(new Error('Reference image failed'), {
        validationMessage: `${data.error || data.message || 'Reference image failed.'}${aiRetryText(response.status, data.retryAfter)}`,
      });
    }
    return data.description;
  },

  sendMessage: async (messages, config, turnId) => {
    const response = await fetch(`${AI_API_BASE_URL}/cake-ai/message`, {
      method: 'POST',
      headers: cakeAiHeaders(),
      body: JSON.stringify({ messages, config, turnId }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const error = new Error(`Cake AI request failed (${response.status})`);
      if (
        ['PROMPT_REJECTED', 'INVALID_AI_REQUEST'].includes(body.code) ||
        body.code?.startsWith('AI_') ||
        [401, 403, 502, 503].includes(response.status)
      ) {
        error.validationMessage = `${body.error || body.message || 'Cake AI is not configured.'}${aiRetryText(response.status, body.retryAfter)}`;
      }
      throw error;
    }
    return response.json();
  },
};
