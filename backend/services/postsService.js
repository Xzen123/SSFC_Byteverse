/**
 * Posts Service — calls ML service /posts/:ticker
 */

const axios = require("axios");

const ML_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

async function getAuthorityPosts(ticker, maxResults = 30) {
  try {
    const resp = await axios.get(`${ML_URL}/posts/${ticker}`, {
      params: { max_results: maxResults },
      timeout: 25000,
    });
    return resp.data;
  } catch (err) {
    console.error(`[PostsService] ML service error for ${ticker}:`, err.message);
    throw new Error(`Failed to fetch posts for ${ticker}: ${err.message}`);
  }
}

module.exports = { getAuthorityPosts };
