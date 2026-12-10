/**
 * Data loader for Sanjai S Wizarding World Portfolio.
 * Fetches ./data/portfolio-data.json with clean validation and error reporting.
 */

const DEFAULT_DATA_URL = './data/portfolio-data.json';

/**
 * Fetch and parse the portfolio JSON payload.
 * @param {string} [url]
 * @returns {Promise<object>}
 */
export async function loadPortfolioData(url = DEFAULT_DATA_URL) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to load portfolio data (${response.status} ${response.statusText})`);
  }

  const data = await response.json();
  if (!data || typeof data !== 'object' || !data.hero || !Array.isArray(data.projects)) {
    throw new Error('Portfolio data payload is missing required sections.');
  }

  return data;
}
